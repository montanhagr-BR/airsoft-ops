// Regras puras da validação de compra da Google Play (testadas em tests/play-purchase-logic.test.cjs).
export const PACKAGE_NAME = 'br.com.airsoftops';
export const PRODUCTS = ['montanha_monthly'];
const VALID_STATES = new Set([
  'SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD', 'SUBSCRIPTION_STATE_CANCELED',
  'SUBSCRIPTION_STATE_ON_HOLD', 'SUBSCRIPTION_STATE_PAUSED', 'SUBSCRIPTION_STATE_EXPIRED', 'SUBSCRIPTION_STATE_PENDING'
]);

/** Identificador da conta enviado à Play (obfuscatedAccountId): SHA-256 do id do usuário, em hexadecimal. */
export async function accountHash(userId) {
  const bytes = new TextEncoder().encode('montanha:' + String(userId));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export function checkRequest(body) {
  const token = body && typeof body.purchaseToken === 'string' ? body.purchaseToken.trim() : '';
  const productId = body && typeof body.productId === 'string' ? body.productId.trim() : '';
  if (token.length < 10 || token.length > 4096 || /[^A-Za-z0-9._\-:]/.test(token)) return { error: 'Compra inválida.' };
  if (!PRODUCTS.includes(productId)) return { error: 'Produto desconhecido.' };
  return { token, productId };
}

/**
 * Confere a resposta de purchases.subscriptionsv2.get.
 * Devolve { state, expiry, linkedToken, needsAck } ou { error }.
 */
export function evaluate(sub, expectedHash, productId) {
  if (!sub || typeof sub !== 'object') return { error: 'Resposta vazia do Google.' };
  const state = String(sub.subscriptionState || '');
  if (!VALID_STATES.has(state)) return { error: 'Situação da assinatura desconhecida: ' + state };
  const owner = sub.externalAccountIdentifiers && sub.externalAccountIdentifiers.obfuscatedExternalAccountId;
  if (!owner || owner !== expectedHash) return { error: 'Esta compra não foi feita por esta conta.' };
  const items = Array.isArray(sub.lineItems) ? sub.lineItems : [];
  const item = items.find(i => i && i.productId === productId);
  if (!item) return { error: 'A compra não é do produto esperado.' };
  const expiry = item.expiryTime ? new Date(item.expiryTime) : null;
  if (!expiry || Number.isNaN(expiry.getTime())) return { error: 'Compra sem data de validade.' };
  if (sub.testPurchase && typeof sub.testPurchase === 'object') { /* compras de teste valem nas faixas de teste */ }
  return {
    state,
    expiry: expiry.toISOString(),
    linkedToken: typeof sub.linkedPurchaseToken === 'string' ? sub.linkedPurchaseToken : null,
    needsAck: sub.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING' &&
      (state === 'SUBSCRIPTION_STATE_ACTIVE' || state === 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD')
  };
}
