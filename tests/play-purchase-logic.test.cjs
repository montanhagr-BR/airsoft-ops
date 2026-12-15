// Regras de validação da compra da Google Play (supabase/functions/verify-play-purchase/logic.js).
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const logic = await import(pathToFileURL(path.join(__dirname, '../supabase/functions/verify-play-purchase/logic.js')).href);
  const hash = await logic.accountHash('11111111-1111-1111-1111-111111111111');
  assert.match(hash, /^[0-9a-f]{64}$/, 'hash de 64 caracteres (limite da Play)');
  assert.notEqual(hash, await logic.accountHash('22222222-2222-2222-2222-222222222222'));

  assert.deepEqual(logic.checkRequest({ purchaseToken: 'abc.DEF-ghi_123:x', productId: 'montanha_monthly' }), { token: 'abc.DEF-ghi_123:x', productId: 'montanha_monthly' });
  assert.ok(logic.checkRequest({ purchaseToken: 'curto', productId: 'montanha_monthly' }).error);
  assert.ok(logic.checkRequest({ purchaseToken: 'abc/../../x123456', productId: 'montanha_monthly' }).error, 'token com barra recusado');
  assert.ok(logic.checkRequest({ purchaseToken: 'abcdefghijkl', productId: 'outro' }).error);
  assert.ok(logic.checkRequest(null).error);

  const expiry = new Date(Date.now() + 30 * 864e5).toISOString();
  const sub = {
    subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE', acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING',
    externalAccountIdentifiers: { obfuscatedExternalAccountId: hash },
    lineItems: [{ productId: 'montanha_monthly', expiryTime: expiry }]
  };
  let r = logic.evaluate(sub, hash, 'montanha_monthly');
  assert.equal(r.state, 'SUBSCRIPTION_STATE_ACTIVE'); assert.equal(r.expiry, expiry); assert.equal(r.needsAck, true);
  assert.equal(logic.evaluate({ ...sub, acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED' }, hash, 'montanha_monthly').needsAck, false);
  assert.ok(logic.evaluate(sub, await logic.accountHash('outra'), 'montanha_monthly').error, 'compra de outra conta recusada');
  assert.ok(logic.evaluate({ ...sub, externalAccountIdentifiers: undefined }, hash, 'montanha_monthly').error, 'compra sem conta recusada');
  assert.ok(logic.evaluate({ ...sub, lineItems: [{ productId: 'outro', expiryTime: expiry }] }, hash, 'montanha_monthly').error);
  assert.ok(logic.evaluate({ ...sub, subscriptionState: 'XYZ' }, hash, 'montanha_monthly').error);
  r = logic.evaluate({ ...sub, subscriptionState: 'SUBSCRIPTION_STATE_CANCELED', linkedPurchaseToken: 'antigo-123456' }, hash, 'montanha_monthly');
  assert.equal(r.needsAck, false); assert.equal(r.linkedToken, 'antigo-123456');
  console.log('PASS: regras da compra pela Google Play');
})().catch(e => { console.error(e); process.exit(1); });
