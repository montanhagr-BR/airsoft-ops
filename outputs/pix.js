// Pix "copia e cola" estático (BR Code do Banco Central) e QR desenhado localmente.
(function (root) {
  function field(id, value) {
    const text = String(value);
    return id + String(text.length).padStart(2, '0') + text;
  }
  // Names and cities go without accents, in upper case, as most bank apps expect.
  function clean(value, max) {
    return String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9 .@\-+_]/g, '').trim().toUpperCase().slice(0, max);
  }
  function crc16(payload) {
    let crc = 0xFFFF;
    for (let i = 0; i < payload.length; i++) {
      crc ^= payload.charCodeAt(i) << 8;
      for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
  }
  function normalizeKey(key) {
    const value = String(key || '').trim();
    const digits = value.replace(/\D/g, '');
    if (/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(value)) return value.toLowerCase();       // e-mail
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) return value.toLowerCase(); // chave aleatória
    if (/^\+55\d{10,11}$/.test(value.replace(/[\s()-]/g, ''))) return value.replace(/[\s()-]/g, '');
    if (digits.length === 11 && /^[\d.\-\s]+$/.test(value)) return digits;              // CPF
    if (digits.length === 14) return digits;                                             // CNPJ
    if (digits.length === 10 || digits.length === 11) return '+55' + digits;             // celular sem +55
    return value;
  }
  /** Builds the payload. amount in reais (number); txid up to 25 letters/digits. */
  function payload({ key, name, city, amount, txid, description }) {
    const account = field('00', 'br.gov.bcb.pix') + field('01', normalizeKey(key)) +
      (description ? field('02', clean(description, 40)) : '');
    const ref = String(txid || '***').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';
    let body = field('00', '01') + field('26', account) + field('52', '0000') + field('53', '986') +
      (amount > 0 ? field('54', Number(amount).toFixed(2)) : '') +
      field('58', 'BR') + field('59', clean(name, 25) || 'RECEBEDOR') + field('60', clean(city, 15) || 'BRASIL') +
      field('62', field('05', ref)) + '6304';
    return body + crc16(body);
  }
  /** Returns an <svg> string with the QR code (needs vendor/qrcode-generator.js). */
  function qrSvg(text, size = 220) {
    if (typeof root.qrcode !== 'function') return '';
    const qr = root.qrcode(0, 'M'); qr.addData(text); qr.make();
    const count = qr.getModuleCount(), cell = size / (count + 8);
    let path = '';
    for (let r = 0; r < count; r++) for (let c = 0; c < count; c++)
      if (qr.isDark(r, c)) path += 'M' + ((c + 4) * cell).toFixed(2) + ' ' + ((r + 4) * cell).toFixed(2) + 'h' + cell.toFixed(2) + 'v' + cell.toFixed(2) + 'h-' + cell.toFixed(2) + 'z';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size + '" role="img" aria-label="QR Code Pix"><rect width="100%" height="100%" fill="#fff"/><path d="' + path + '" fill="#000"/></svg>';
  }
  const api = { payload, crc16, normalizeKey, qrSvg };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.AirsoftPix = api;
})(typeof window !== 'undefined' ? window : globalThis);
