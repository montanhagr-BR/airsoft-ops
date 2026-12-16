// QR das etapas (outputs/airsoft-qr.js): código estável, muda por etapa/partida e o QR gerado é legível.
const assert = require('node:assert/strict');
global.qrcode = require('../outputs/vendor/qrcode-generator.js');
const qr = require('../outputs/airsoft-qr.js');

const base = { resetId: 1765000000000, qrStageNonce: 3, mode: 'Bomba clássica' };
const code = qr.stageCode(base);
assert.match(code, new RegExp('^[' + qr.ALPHABET + ']{6}$'));
assert.equal(qr.stageCode({ ...base }), code, 'mesmo estado, mesmo código');
assert.notEqual(qr.stageCode({ ...base, qrStageNonce: 4 }), code, 'próxima etapa muda o código');
assert.notEqual(qr.stageCode({ ...base, resetId: base.resetId + 1 }), code, 'nova partida muda o código');
const seen = new Set();
for (let n = 0; n < 500; n++) seen.add(qr.stageCode({ ...base, qrStageNonce: n }));
assert.ok(seen.size > 495, 'códigos quase nunca se repetem');

assert.equal(qr.parseStage(qr.stagePayload(base)), code, 'lê o texto do QR');
assert.equal(qr.parseStage(' ' + code.toLowerCase().slice(0, 3) + '-' + code.slice(3) + ' '), code, 'aceita digitado com espaço/traço e minúsculas');
assert.equal(qr.parseStage('https://exemplo.test/?room=ABC123'), '', 'link de sala não vale como etapa');
assert.equal(qr.parseStage('ABC10O'), '', 'caracteres fora do alfabeto recusados');

const svg = qr.svg(qr.stagePayload(base), 200, 'QR "etapa"');
assert.match(svg, /^<svg[^>]+viewBox="0 0 \d+ \d+"/);
assert.ok(!svg.includes('"etapa"'), 'rótulo sem aspas soltas');
assert.match(qr.dataUrl('x'), /^data:image\/svg\+xml/);
console.log('PASS: QR das etapas');
