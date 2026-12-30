package br.com.airsoftops

import android.Manifest
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.os.PowerManager
import android.provider.Settings
import android.view.WindowManager
import androidx.activity.result.contract.ActivityResultContracts
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import br.com.airsoftops.ui.AirsoftOpsApp
import br.com.airsoftops.ui.theme.AirsoftOpsTheme

class MainActivity : ComponentActivity() {
    private var updateCheckStarted = false
    private var pendingUpdate: AppUpdate? = null
    private var activityResumed = false
    private var updateDialog: AlertDialog? = null

    private val updater by lazy { AppUpdater(this) }
    private var lastUpdateCheck = 0L

    private fun checkUpdates() {
        if (!BuildConfig.SELF_UPDATE || updateCheckStarted || isFinishing || isDestroyed) return
        updateCheckStarted = true
        lastUpdateCheck = System.currentTimeMillis()
        Thread({
            val update = AppUpdateService.fetch(BuildConfig.VERSION_CODE)
            runOnUiThread {
                if (!isFinishing && !isDestroyed) {
                    pendingUpdate = update
                    updateCheckStarted = false
                    showUpdateIfReady()
                }
            }
        }, "app-update-check").start()
    }

    private fun showUpdateIfReady() {
        if (!activityResumed || isFinishing || isDestroyed) return
        val update = pendingUpdate ?: return
        pendingUpdate = null
        val notes = if (update.notes.isNotBlank()) "\n\nNovidades: ${update.notes}" else ""
        updateDialog = AlertDialog.Builder(this)
            .setTitle("Atualização disponível")
            .setMessage("A versão ${update.versionName} está disponível. O app baixa a atualização e o Android pede para você confirmar a instalação.$notes")
            .setPositiveButton("Atualizar agora") { _, _ -> updater.start(update) }
            .setNegativeButton("Agora não", null)
            .show()
    }

    override fun onResume() {
        super.onResume()
        activityResumed = true
        updater.onResume()
        showUpdateIfReady()
        // Volta ao app depois de um tempo: procura de novo (no máximo a cada 30 minutos).
        if (lastUpdateCheck > 0 && System.currentTimeMillis() - lastUpdateCheck > 30 * 60 * 1000L) checkUpdates()
    }

    override fun onPause() {
        activityResumed = false
        super.onPause()
    }

    override fun onDestroy() {
        updateDialog?.dismiss()
        super.onDestroy()
    }
    companion object {
        var pendingAuthUrl: String? = null
    }

    private val setupPermissions = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { showBatterySetup() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setShowWhenLocked(true)
        setTurnScreenOn(true)
        enableEdgeToEdge()
        handleIntent(intent)
        Thread({ AppUpdater.cleanup(applicationContext) }, "app-update-cleanup").start()
        prepareDeviceOnFirstOpen()
        setContent {
            AirsoftOpsTheme {
                AirsoftOpsApp()
            }
        }
    }

    private fun prepareDeviceOnFirstOpen() {
        val preferences = getSharedPreferences("device-preparation", MODE_PRIVATE)
        if (preferences.getBoolean("setup-v1", false)) {
            checkUpdates()
            return
        }
        AlertDialog.Builder(this)
            .setTitle("Preparar aparelho para a partida")
            .setMessage("A tela ficará ligada enquanto o Airsoft Field Ops estiver aberto. Localização permite o mapa e GPS; câmera permite ler QR codes. Depois você poderá revisar a economia de bateria para este app. O Android pede sua confirmação para essas autorizações.")
            .setPositiveButton("Configurar") { _, _ ->
                preferences.edit().putBoolean("setup-v1", true).apply()
                val permissions = arrayOf(Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.CAMERA)
                    .filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
                if (permissions.isEmpty()) showBatterySetup()
                else setupPermissions.launch(permissions.toTypedArray())
            }
            .setNegativeButton("Agora não") { _, _ ->
                preferences.edit().putBoolean("setup-v1", true).apply()
                checkUpdates()
            }
            .setOnCancelListener { checkUpdates() }
            .show()
    }

    private fun showBatterySetup() {
        val power = getSystemService(POWER_SERVICE) as PowerManager
        if (power.isIgnoringBatteryOptimizations(packageName)) {
            checkUpdates()
            return
        }
        AlertDialog.Builder(this)
            .setTitle("Economia de bateria")
            .setMessage("Nas configurações do Android, procure Airsoft Field Ops e permita uso sem restrições de bateria, se essa opção estiver disponível. Durante o jogo, mantenha o app aberto. Esta configuração não garante funcionamento após fechar o app ou bloquear manualmente a tela.")
            .setPositiveButton("Abrir configurações") { _, _ ->
                try { startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) }
                catch (_: Exception) {
                    startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        android.net.Uri.parse("package:$packageName")))
                }
            }
            .setNegativeButton("Continuar", null)
            .setOnDismissListener { checkUpdates() }
            .show()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntent(intent)
        if (pendingAuthUrl != null) recreate()
    }

    private fun handleIntent(intent: Intent?) {
        val data = intent?.data
        if (data != null && data.scheme == "airsoftops" && data.host == "auth-callback") {
            pendingAuthUrl = data.buildUpon().scheme("https")
                .authority("warm-hummingbird-8988f6.netlify.app").path("/index.html")
                .build().toString()
        } else if (data != null && data.scheme == "https" &&
            data.host == "warm-hummingbird-8988f6.netlify.app") {
            pendingAuthUrl = data.toString()
        }
    }
}
