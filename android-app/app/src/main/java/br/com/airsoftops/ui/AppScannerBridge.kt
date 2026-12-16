package br.com.airsoftops.ui

import android.app.Activity
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebView
import com.google.android.gms.common.moduleinstall.ModuleInstall
import com.google.android.gms.common.moduleinstall.ModuleInstallRequest
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import org.json.JSONObject

/**
 * Leitor de QR do Google Play Services para as páginas do app (window.AirsoftScanner).
 * Não pede permissão de câmera: a tela de leitura é do Google e devolve só o texto lido.
 * O resultado volta em window.AirsoftScannerResult(json).
 */
internal class AppScannerBridge(
    private val activity: Activity,
    private val webView: WebView
) {
    private val handler = Handler(Looper.getMainLooper())
    private val options = GmsBarcodeScannerOptions.Builder()
        .setBarcodeFormats(Barcode.FORMAT_QR_CODE)
        .build()

    init {
        // Baixa o módulo do leitor em segundo plano, para a primeira leitura já abrir rápido.
        runCatching {
            val scanner = GmsBarcodeScanning.getClient(activity, options)
            ModuleInstall.getClient(activity).installModules(
                ModuleInstallRequest.newBuilder().addApi(scanner).build()
            )
        }
    }

    @JavascriptInterface fun available(): Boolean = true

    @JavascriptInterface fun scan() {
        handler.post {
            if (!trustedPage()) return@post
            GmsBarcodeScanning.getClient(activity, options).startScan()
                .addOnSuccessListener { barcode ->
                    send(JSONObject().put("type", "code").put("value", barcode.rawValue.orEmpty()))
                }
                .addOnCanceledListener { send(JSONObject().put("type", "canceled")) }
                .addOnFailureListener {
                    send(JSONObject().put("type", "error").put("message", "Não foi possível abrir o leitor de QR. Digite o código."))
                }
        }
    }

    private fun trustedPage(): Boolean = isTrustedAppUrl(webView.url?.let(Uri::parse))

    private fun send(event: JSONObject) {
        handler.post {
            if (!trustedPage()) return@post
            val script = "window.AirsoftScannerResult&&window.AirsoftScannerResult(" + JSONObject.quote(event.toString()) + ")"
            webView.evaluateJavascript(script, null)
        }
    }
}
