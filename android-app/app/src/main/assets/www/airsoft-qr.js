// QR das etapas e da sala: código da etapa, desenho do QR (local, sem internet) e leitor.
// Leitor: no app Android usa o leitor do Google (window.AirsoftScanner); no navegador usa a câmera
// com BarcodeDetector; sempre dá para digitar o código impresso embaixo do QR.
(function (root) {
  'use strict';
  const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem 0/O e 1/I, fácil de digitar
  const PREFIX = 'MBS-QR:';

  function hash(text) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) {
      const ch = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return [h1 >>> 0, h2 >>> 0];
  }

  /** Código de 6 caracteres da etapa atual. Muda quando a etapa termina (qrStageNonce) e a cada partida (resetId). */
  function stageCode(state) {
    const s = state || {};
    const [a, b] = hash(['etapa', s.resetId || 0, Number(s.qrStageNonce || 0), s.mode || ''].join('|'));
    let n = a, m = b, out = '';
    for (let i = 0; i < 6; i++) {
      out += ALPHABET[(i < 3 ? n : m) & 31];
      if (i < 3) n >>>= 5; else m >>>= 5;
    }
    return out;
  }
  function stagePayload(state) { return PREFIX + stageCode(state); }

  /** Lê o texto de um QR de etapa ou um código digitado. Devolve o código (6 caracteres) ou ''. */
  function parseStage(text) {
    let value = String(text || '').trim().toUpperCase();
    if (value.startsWith(PREFIX)) value = value.slice(PREFIX.length);
    value = value.replace(/[\s-]/g, '');
    return new RegExp('^[' + ALPHABET + ']{6}$').test(value) ? value : '';
  }

  /** <svg> do QR (precisa de vendor/qrcode-generator.js). */
  function svg(text, size, label, caption) {
    const make = root.qrcode;
    if (typeof make !== 'function') return '';
    const qr = make(0, 'M'); qr.addData(String(text)); qr.make();
    const count = qr.getModuleCount(), quiet = 4, total = count + quiet * 2;
    let path = '';
    for (let r = 0; r < count; r++) for (let c = 0; c < count; c++)
      if (qr.isDark(r, c)) path += 'M' + (c + quiet) + ' ' + (r + quiet) + 'h1v1h-1z';
    const cap = caption ? String(caption).replace(/[^A-Z0-9 ]/gi, '') : '';
    const height = cap ? total + 6 : total;
    const px = size ? ' width="' + size + '" height="' + Math.round(size * height / total) + '"' : '';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + ' ' + height + '"' + px +
      ' shape-rendering="crispEdges" role="img" aria-label="' + String(label || 'QR Code').replace(/"/g, '') + '">' +
      '<rect width="100%" height="100%" fill="#fff"/><path d="' + path + '" fill="#000"/>' +
      (cap ? '<text x="' + (total / 2) + '" y="' + (total + 3.2) + '" text-anchor="middle" font-family="Consolas,monospace" font-weight="700" font-size="4.6" letter-spacing=".6" fill="#000">' + cap + '</text>' : '') + '</svg>';
  }
  function dataUrl(text, label, caption) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(text, 0, label, caption));
  }

  // ---------- Leitor ----------
  let active = null;

  function nativeScanner() {
    try { return root.AirsoftScanner && root.AirsoftScanner.available() ? root.AirsoftScanner : null; } catch (e) { return null; }
  }
  function canScan() { return Boolean(nativeScanner() || ('BarcodeDetector' in root && root.navigator && root.navigator.mediaDevices)); }

  /**
   * Abre o leitor. accept(texto) devolve o valor aceito (string) ou { error } para continuar lendo.
   * Resolve com o valor aceito, ou null se a pessoa fechar.
   */
  function scan(options) {
    const opts = options || {};
    const accept = typeof opts.accept === 'function' ? opts.accept : (text => String(text || '').trim());
    if (active) active.close(null);
    const doc = root.document;
    return new Promise(resolve => {
      let stream = null, timer = null, closed = false;
      const overlay = doc.createElement('section');
      overlay.className = 'airsoftQrScanner';
      overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true');
      overlay.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(8,7,5,.96);color:#f5e9ce;display:grid;place-items:center;padding:18px;overflow:auto;font-family:inherit';
      overlay.innerHTML = '<div style="width:min(420px,100%);display:grid;gap:12px">' +
        '<h2 data-qr-title style="margin:0;font-size:1.25rem"></h2><p data-qr-hint style="margin:0;opacity:.85"></p>' +
        '<div data-qr-camera hidden style="position:relative;border-radius:12px;overflow:hidden;background:#000;aspect-ratio:1/1">' +
        '<video playsinline muted style="width:100%;height:100%;object-fit:cover"></video>' +
        '<div style="position:absolute;inset:18%;border:3px solid #d76b2a;border-radius:12px;box-shadow:0 0 0 999px rgba(0,0,0,.35)"></div></div>' +
        '<button type="button" data-qr-native hidden style="padding:14px;border-radius:10px;border:0;background:#d76b2a;color:#100e0a;font:inherit;font-weight:700">Abrir leitor de QR</button>' +
        '<label style="display:grid;gap:6px">Ou digite o código que aparece embaixo do QR' +
        '<span style="display:flex;gap:8px"><input data-qr-input maxlength="40" autocomplete="off" autocapitalize="characters" spellcheck="false" style="flex:1;min-width:0;padding:12px;border-radius:10px;border:1px solid #6b5a3e;background:#1a1610;color:#f5e9ce;font:inherit;letter-spacing:.15em;text-transform:uppercase">' +
        '<button type="button" data-qr-ok style="padding:0 16px;border-radius:10px;border:0;background:#d76b2a;color:#100e0a;font:inherit;font-weight:700">OK</button></span></label>' +
        '<p data-qr-status role="status" style="margin:0;min-height:1.4em;color:#e0a46b"></p>' +
        '<button type="button" data-qr-close style="padding:12px;border-radius:10px;border:1px solid #6b5a3e;background:transparent;color:#f5e9ce;font:inherit">Cancelar</button></div>';
      overlay.querySelector('[data-qr-title]').textContent = opts.title || 'Ler QR Code';
      overlay.querySelector('[data-qr-hint]').textContent = opts.hint || 'Aponte a câmera para o QR.';
      const status = overlay.querySelector('[data-qr-status]');
      const input = overlay.querySelector('[data-qr-input]');
      const say = text => { status.textContent = text || ''; };

      function close(value) {
        if (closed) return; closed = true;
        clearTimeout(timer);
        if (stream) stream.getTracks().forEach(track => track.stop());
        if (root.AirsoftScannerResult === onNative) root.AirsoftScannerResult = null;
        overlay.remove(); active = null; resolve(value);
      }
      function offer(text, fromCamera) {
        const result = accept(text);
        if (typeof result === 'string' && result) { close(result); return true; }
        const message = result && result.error ? result.error : 'QR não reconhecido.';
        say(message);
        if (!fromCamera && root.navigator && root.navigator.vibrate) root.navigator.vibrate(120);
        return false;
      }
      function onNative(raw) {
        let event = null; try { event = JSON.parse(raw); } catch (e) { return; }
        if (event.type === 'code') offer(event.value, false);
        else if (event.type === 'canceled') say('Leitura cancelada.');
        else say(event.message || 'Não foi possível abrir o leitor. Digite o código.');
      }

      overlay.querySelector('[data-qr-close]').onclick = () => close(null);
      overlay.querySelector('[data-qr-ok]').onclick = () => offer(input.value, false);
      input.onkeydown = event => { if (event.key === 'Enter') offer(input.value, false); };
      doc.body.appendChild(overlay);
      active = { close };

      const native = nativeScanner();
      if (native) {
        const button = overlay.querySelector('[data-qr-native]');
        button.hidden = false;
        root.AirsoftScannerResult = onNative;
        button.onclick = () => { say('Abrindo o leitor…'); native.scan(); };
        say('Abrindo o leitor…'); native.scan();
        return;
      }
      if (!('BarcodeDetector' in root) || !root.navigator.mediaDevices) {
        say('Leitor de QR indisponível neste aparelho. Digite o código.');
        input.focus();
        return;
      }
      (async () => {
        try {
          const camera = overlay.querySelector('[data-qr-camera]');
          const video = overlay.querySelector('video');
          camera.hidden = false;
          stream = await root.navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
          if (closed) { stream.getTracks().forEach(track => track.stop()); return; }
          video.srcObject = stream; await video.play();
          const detector = new root.BarcodeDetector({ formats: ['qr_code'] });
          let last = '';
          const tick = async () => {
            if (closed) return;
            try {
              const codes = await detector.detect(video);
              const text = codes.length ? codes[0].rawValue : '';
              if (text && text !== last) { last = text; if (offer(text, true)) return; }
            } catch (e) { /* quadro ainda sem imagem */ }
            timer = setTimeout(tick, 150);
          };
          tick();
        } catch (e) {
          overlay.querySelector('[data-qr-camera]').hidden = true;
          say('Não foi possível abrir a câmera. Digite o código.');
        }
      })();
    });
  }

  const api = { ALPHABET, PREFIX, stageCode, stagePayload, parseStage, svg, dataUrl, scan, canScan };
  root.AirsoftQR = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
