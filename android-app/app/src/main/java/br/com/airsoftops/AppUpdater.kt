package br.com.airsoftops

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.LinearLayout
import androidx.core.content.FileProvider
import java.io.File
import java.net.HttpURLConnection
import java.net.URI

/**
 * Baixa o APK novo dentro do próprio app e abre o instalador do Android.
 * O Android sempre pede a confirmação do usuário (não existe instalação silenciosa
 * para apps fora da Play Store); na primeira vez também pede para liberar
 * "instalar apps desta origem" para o Montanha Bomb System.
 */
class AppUpdater(private val activity: Activity) {
    companion object {
        /** Apaga APKs já baixados de versões iguais ou anteriores à instalada (sobras de atualização). */
        fun cleanup(context: android.content.Context) {
            File(context.cacheDir, "updates").listFiles()?.forEach { file ->
                val code = Regex("""montanha-(\d+)\.apk""").matchEntire(file.name)?.groupValues?.get(1)?.toIntOrNull()
                if (code == null || code <= BuildConfig.VERSION_CODE) file.delete()
            }
        }
    }

    private var downloadThread: Thread? = null
    private var readyApk: File? = null
    private var waitingInstallPermission = false

    fun start(update: AppUpdate) {
        if (downloadThread?.isAlive == true) return
        val bar = ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal).apply { max = 100; isIndeterminate = true }
        val label = TextView(activity).apply { text = "Baixando a versão ${update.versionName}…"; setPadding(0, 0, 0, 24) }
        val box = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            val pad = (24 * resources.displayMetrics.density).toInt()
            setPadding(pad, pad, pad, pad / 2)
            addView(label); addView(bar)
        }
        var cancelled = false
        val dialog = AlertDialog.Builder(activity)
            .setTitle("Atualizando o app")
            .setView(box)
            .setCancelable(false)
            .setNegativeButton("Cancelar") { _, _ -> cancelled = true }
            .show()

        downloadThread = Thread({
            val result = runCatching { download(update, { cancelled }) { percent ->
                activity.runOnUiThread {
                    bar.isIndeterminate = percent < 0
                    if (percent >= 0) { bar.progress = percent; label.text = "Baixando a versão ${update.versionName}… $percent%" }
                }
            } }
            activity.runOnUiThread {
                if (activity.isFinishing || activity.isDestroyed) return@runOnUiThread
                runCatching { dialog.dismiss() }
                if (cancelled) return@runOnUiThread
                result.onSuccess { apk -> readyApk = apk; install() }
                    .onFailure { error ->
                        AlertDialog.Builder(activity)
                            .setTitle("Não foi possível atualizar")
                            .setMessage((error.message ?: "Falha no download.") + "\n\nConfira a internet e tente de novo.")
                            .setPositiveButton("Tentar de novo") { _, _ -> start(update) }
                            .setNegativeButton("Agora não", null)
                            .show()
                    }
            }
        }, "app-update-download").also { it.start() }
    }

    /** Chamar no onResume: se o usuário acabou de liberar a permissão de instalar, continua. */
    fun onResume() {
        if (waitingInstallPermission) { waitingInstallPermission = false; install() }
    }

    private fun install() {
        val apk = readyApk ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !activity.packageManager.canRequestPackageInstalls()) {
            AlertDialog.Builder(activity)
                .setTitle("Permitir a atualização")
                .setMessage("O Android vai abrir uma tela: ative \"Permitir desta fonte\" para o Montanha Bomb System e volte ao app. Isso só é pedido uma vez.")
                .setPositiveButton("Abrir") { _, _ ->
                    waitingInstallPermission = true
                    activity.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:${activity.packageName}")))
                }
                .setNegativeButton("Agora não", null)
                .show()
            return
        }
        val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.updates", apk)
        val intent = Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        runCatching { activity.startActivity(intent) }
            .onFailure { android.widget.Toast.makeText(activity, "Não foi possível abrir o instalador.", android.widget.Toast.LENGTH_LONG).show() }
    }

    private fun download(update: AppUpdate, cancelled: () -> Boolean, progress: (Int) -> Unit): File {
        val dir = File(activity.cacheDir, "updates").apply { mkdirs() }
        dir.listFiles()?.forEach { it.delete() }
        val target = File(dir, "montanha-${update.versionCode}.apk")
        var url = URI(update.apkUrl).toURL()
        var connection: HttpURLConnection
        var redirects = 0
        while (true) {
            connection = url.openConnection() as HttpURLConnection
            connection.instanceFollowRedirects = false
            connection.connectTimeout = 15000
            connection.readTimeout = 30000
            val code = connection.responseCode
            if (code in 300..399) {
                val next = connection.getHeaderField("Location") ?: error("Download sem endereço.")
                connection.disconnect()
                url = URI(url.toString()).resolve(next).toURL()
                if (url.protocol != "https" || ++redirects > 5) error("Endereço de download inválido.")
                continue
            }
            if (code != 200) { connection.disconnect(); error("O servidor respondeu $code.") }
            break
        }
        try {
            val total = connection.contentLengthLong
            if (total > 200L * 1024 * 1024) error("Arquivo grande demais.")
            connection.inputStream.use { input ->
                target.outputStream().use { output ->
                    val buffer = ByteArray(64 * 1024)
                    var done = 0L
                    var last = -2
                    while (true) {
                        if (cancelled()) error("Cancelado.")
                        val count = input.read(buffer)
                        if (count < 0) break
                        output.write(buffer, 0, count)
                        done += count
                        if (done > 200L * 1024 * 1024) error("Arquivo grande demais.")
                        val percent = if (total > 0) (done * 100 / total).toInt() else -1
                        if (percent != last) { last = percent; progress(percent) }
                    }
                }
            }
        } finally {
            connection.disconnect()
        }
        // Confere que é mesmo o nosso app, numa versão mais nova (a assinatura o Android confere ao instalar).
        @Suppress("DEPRECATION")
        val info = activity.packageManager.getPackageArchiveInfo(target.path, 0)
            ?: run { target.delete(); error("O arquivo baixado não é um APK válido.") }
        val archiveCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) info.longVersionCode else @Suppress("DEPRECATION") info.versionCode.toLong()
        if (info.packageName != activity.packageName || archiveCode <= BuildConfig.VERSION_CODE) {
            target.delete(); error("O arquivo baixado não é uma versão nova deste app.")
        }
        return target
    }
}
