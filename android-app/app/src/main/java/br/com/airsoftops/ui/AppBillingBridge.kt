package br.com.airsoftops.ui

import android.app.Activity
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebView
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import org.json.JSONArray
import org.json.JSONObject

/**
 * Assinatura pela Google Play para as páginas do app (window.AirsoftBilling).
 * A página pede a compra; o resultado volta em window.AirsoftBillingEvent(json).
 * Quem libera o acesso é o servidor (Edge Function verify-play-purchase), nunca o app.
 */
internal class AppBillingBridge(
    private val activity: Activity,
    private val webView: WebView
) : PurchasesUpdatedListener {
    private val handler = Handler(Looper.getMainLooper())
    private var details: ProductDetails? = null
    private var connecting = false
    private val waiting = mutableListOf<() -> Unit>()
    private val client: BillingClient = BillingClient.newBuilder(activity)
        .setListener(this)
        .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
        .build()

    @JavascriptInterface fun productId(): String = PRODUCT_ID

    /** Busca o preço na Play. Responde com {type:"product", price} ou {type:"error"}. */
    @JavascriptInterface fun loadProduct() = handler.post {
        if (!trustedPage()) return@post
        withConnection {
            val params = QueryProductDetailsParams.newBuilder().setProductList(listOf(
                QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(PRODUCT_ID).setProductType(BillingClient.ProductType.SUBS).build()
            )).build()
            client.queryProductDetailsAsync(params) { result, list ->
                val product = list.productDetailsList.firstOrNull()
                if (result.responseCode != BillingClient.BillingResponseCode.OK || product == null) {
                    send(error("product", result, "Assinatura não encontrada na Google Play."))
                    return@queryProductDetailsAsync
                }
                handler.post { details = product }
                send(JSONObject().put("type", "product").put("price", priceOf(product)))
            }
        }
    }

    /** Abre a tela de compra da Play. accountHash identifica a conta (SHA-256, 64 caracteres). */
    @JavascriptInterface fun buy(accountHash: String) = handler.post {
        if (!trustedPage()) return@post
        if (!accountHash.matches(Regex("^[0-9a-f]{64}$"))) { send(error("purchase", null, "Conta inválida.")); return@post }
        val product = details
        val offer = product?.subscriptionOfferDetails?.let { offers ->
            offers.firstOrNull { it.basePlanId == BASE_PLAN_ID && it.offerId == null } ?: offers.firstOrNull()
        }
        if (product == null || offer == null) { send(error("purchase", null, "Assinatura ainda não carregou. Tente de novo.")); return@post }
        withConnection {
            val params = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(listOf(
                    BillingFlowParams.ProductDetailsParams.newBuilder()
                        .setProductDetails(product).setOfferToken(offer.offerToken).build()
                ))
                .setObfuscatedAccountId(accountHash)
                .build()
            val result = client.launchBillingFlow(activity, params)
            if (result.responseCode != BillingClient.BillingResponseCode.OK) send(error("purchase", result, "Não foi possível abrir a compra."))
        }
    }

    /** Lista as assinaturas desta conta Google para o servidor conferir (renovações e compras não confirmadas). */
    @JavascriptInterface fun restore() = handler.post {
        if (!trustedPage()) return@post
        withConnection {
            client.queryPurchasesAsync(
                QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build()
            ) { result, purchases ->
                if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                    send(error("restore", result, "Não foi possível consultar a Google Play.")); return@queryPurchasesAsync
                }
                send(JSONObject().put("type", "restore").put("purchases", toJson(purchases)))
            }
        }
    }

    override fun onPurchasesUpdated(result: BillingResult, purchases: MutableList<Purchase>?) {
        handler.post {
            when (result.responseCode) {
                BillingClient.BillingResponseCode.OK ->
                    send(JSONObject().put("type", "purchase").put("purchases", toJson(purchases.orEmpty())))
                BillingClient.BillingResponseCode.USER_CANCELED ->
                    send(JSONObject().put("type", "canceled"))
                BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED -> restore()
                else -> send(error("purchase", result, "A compra não foi concluída."))
            }
        }
    }

    fun close() {
        handler.removeCallbacksAndMessages(null)
        waiting.clear()
        if (client.isReady) client.endConnection()
    }

    private fun withConnection(action: () -> Unit) {
        if (client.isReady) { action(); return }
        waiting += action
        if (connecting) return
        connecting = true
        client.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(result: BillingResult) {
                handler.post {
                    connecting = false
                    val actions = waiting.toList(); waiting.clear()
                    if (result.responseCode == BillingClient.BillingResponseCode.OK) actions.forEach { it() }
                    else send(error("connection", result, "Google Play indisponível neste aparelho."))
                }
            }
            override fun onBillingServiceDisconnected() { handler.post { connecting = false } }
        })
    }

    private fun trustedPage(): Boolean = isTrustedAppUrl(webView.url?.let(Uri::parse))

    private fun send(event: JSONObject) {
        if (Looper.myLooper() != Looper.getMainLooper()) { handler.post { send(event) }; return }
        if (!trustedPage()) return
        val script = "window.AirsoftBillingEvent&&window.AirsoftBillingEvent(" + JSONObject.quote(event.toString()) + ")"
        webView.evaluateJavascript(script, null)
    }

    private fun toJson(purchases: List<Purchase>) = JSONArray().apply {
        purchases.filter { it.purchaseState == Purchase.PurchaseState.PURCHASED && PRODUCT_ID in it.products }.forEach {
            put(JSONObject().put("token", it.purchaseToken).put("productId", PRODUCT_ID).put("acknowledged", it.isAcknowledged))
        }
    }

    private fun priceOf(product: ProductDetails): String =
        product.subscriptionOfferDetails?.firstOrNull { it.basePlanId == BASE_PLAN_ID }
            ?.pricingPhases?.pricingPhaseList?.lastOrNull()?.formattedPrice.orEmpty()

    private fun error(stage: String, result: BillingResult?, message: String) = JSONObject()
        .put("type", "error").put("stage", stage).put("message", message)
        .put("code", result?.responseCode ?: -1)

    companion object {
        const val PRODUCT_ID = "montanha_monthly"
        const val BASE_PLAN_ID = "monthly"
    }
}
