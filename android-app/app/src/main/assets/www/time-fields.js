// Campos de tempo do Controle: botões − e +, atalhos de tempo e o total escrito por extenso.
// Não muda como o tempo é salvo: continua nos mesmos <input> (ex.: #gameHours/#gameMinutes),
// e cada mudança dispara os eventos input/change que o Controle já escuta.
(() => {
  'use strict';
  // Atalhos (em segundos) por campo. O prefixo é o id do primeiro input sem "Hours"/"Minutes".
  const PRESETS = {
    game: [900, 1200, 1800, 2700, 3600, 5400],
    action: [5, 10, 15, 30, 60],
    result: [300, 600, 900, 1200, 1800],
    penalty: [0, 5, 10, 30, 60],
    dataAccess: [5, 10, 15, 30, 60],
    dataDownload: [5, 10, 15, 30, 60],
    dataDecrypt: [5, 10, 15, 30, 60],
    dataSend: [5, 10, 15, 30, 60],
    terminalWin: [120, 300, 600, 900],
    terminalCapture: [5, 10, 15, 30],
    terminalValidationInterval: [30, 60, 120, 300],
    terminalValidationWindow: [10, 15, 30, 60]
  };

  function spoken(total, hm) {
    total = Math.max(0, Math.round(total));
    if (hm) {
      const h = Math.floor(total / 3600), m = Math.round((total % 3600) / 60);
      if (!h && !m) return '0 min';
      return [h ? h + ' h' : '', m ? m + ' min' : ''].filter(Boolean).join(' ');
    }
    const m = Math.floor(total / 60), s = total % 60;
    if (!m && !s) return '0 s';
    return [m ? m + ' min' : '', s ? s + ' s' : ''].filter(Boolean).join(' ');
  }
  // Rótulo curto dos atalhos: 15min, 1h, 1h30, 30s, 1min, 1min30.
  function short(total, hm) {
    if (hm) {
      const h = Math.floor(total / 3600), m = Math.round((total % 3600) / 60);
      return h ? h + 'h' + (m ? String(m).padStart(2, '0') : '') : m + 'min';
    }
    const m = Math.floor(total / 60), s = total % 60;
    return m ? m + 'min' + (s ? String(s).padStart(2, '0') : '') : s + 's';
  }

  function fire(input) {
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const num = (input) => Math.max(0, Math.floor(Number(input.value) || 0));

  function enhanceGroup(group) {
    if (group.dataset.timeReady) return;
    const inputs = [...group.querySelectorAll(':scope > input[type="number"]')];
    const units = [...group.querySelectorAll(':scope > span')].map(s => s.textContent.trim().toLowerCase());
    if (inputs.length !== 2 || units.length !== 2) return; // ex.: "metros" fica como está
    const hm = units[0].startsWith('hora');
    const [big, small] = inputs;
    const bigFactor = hm ? 3600 : 60, smallFactor = hm ? 60 : 1;
    const bigMax = Number(big.max) || (hm ? 12 : 59);
    const maxTotal = bigMax * bigFactor + 59 * smallFactor;
    const read = () => num(big) * bigFactor + num(small) * smallFactor;
    const write = (total) => {
      total = Math.min(maxTotal, Math.max(0, Math.round(total / smallFactor) * smallFactor));
      big.value = String(Math.floor(total / bigFactor));
      small.value = String(Math.floor((total % bigFactor) / smallFactor));
      fire(big); fire(small); refresh();
    };
    group.dataset.timeReady = '1';
    group.classList.add('timeField');

    const label = group.closest('label');
    const readout = document.createElement('output');
    readout.className = 'timeReadout';
    readout.setAttribute('aria-live', 'polite');
    if (label) {
      // O texto do rótulo pode ser um nó solto ("Tempo de jogo") ou um <span> com id.
      const head = document.createElement('span');
      head.className = 'timeHead';
      const textNode = [...label.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
      const spanTitle = label.querySelector(':scope > span[id]');
      const title = document.createElement('span');
      title.className = 'timeTitle';
      if (spanTitle) title.append(spanTitle); else if (textNode) { title.textContent = textNode.textContent.trim(); textNode.remove(); }
      head.append(title, readout);
      label.prepend(head);
    }

    const unitBox = (input, unitText, step) => {
      const box = document.createElement('div');
      box.className = 'timeUnit';
      const minus = document.createElement('button'), plus = document.createElement('button'), unit = document.createElement('span');
      minus.type = plus.type = 'button';
      minus.className = 'timeStep'; plus.className = 'timeStep';
      minus.textContent = '−'; plus.textContent = '+';
      minus.setAttribute('aria-label', 'Menos ' + step.label);
      plus.setAttribute('aria-label', 'Mais ' + step.label);
      unit.className = 'timeUnitName'; unit.textContent = unitText;
      minus.addEventListener('click', () => write(read() - step.seconds));
      plus.addEventListener('click', () => write(read() + step.seconds));
      input.setAttribute('aria-label', unitText);
      box.append(minus, input, plus, unit);
      return box;
    };
    const bigStep = hm ? { seconds: 3600, label: '1 hora' } : { seconds: 60, label: '1 minuto' };
    const smallStep = hm ? { seconds: 300, label: '5 minutos' } : { seconds: 5, label: '5 segundos' };
    const spans = [...group.querySelectorAll(':scope > span')];
    const row = document.createElement('div');
    row.className = 'timeRow';
    row.append(unitBox(big, hm ? 'horas' : 'min', bigStep), unitBox(small, hm ? 'min' : 's', smallStep));
    spans.forEach(s => s.remove());
    group.append(row);

    const prefix = big.id.replace(/(Hours|Minutes)$/, '');
    const presets = PRESETS[prefix];
    let chips = null;
    if (presets) {
      chips = document.createElement('div');
      chips.className = 'timeChips';
      for (const seconds of presets) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'timeChip';
        chip.dataset.seconds = String(seconds);
        chip.textContent = seconds === 0 ? 'Sem' : short(seconds, hm);
        chip.setAttribute('aria-label', seconds === 0 ? 'Sem penalidade' : spoken(seconds, hm));
        chip.addEventListener('click', () => write(seconds));
        chips.append(chip);
      }
      group.append(chips);
    }

    // Digitou 90 segundos? Vira 1 min 30 s. Digitou 75 minutos? Vira 1 h 15 min.
    const normalize = () => {
      const overflow = num(small) * smallFactor >= bigFactor;
      if (overflow) write(num(big) * bigFactor + num(small) * smallFactor); else refresh();
    };
    small.addEventListener('change', normalize);
    big.addEventListener('change', refresh);
    for (const input of inputs) {
      input.addEventListener('input', refresh);
      input.addEventListener('focus', () => { try { input.select(); } catch (_) {} });
      input.removeAttribute('max');
      if (input === big) input.max = String(bigMax);
    }

    function refresh() {
      const total = read();
      const text = spoken(total, hm);
      if (readout.textContent !== text) readout.textContent = text;
      if (chips) for (const chip of chips.children) chip.classList.toggle('active', Number(chip.dataset.seconds) === total);
    }
    group._timeRefresh = refresh;
    refresh();
  }

  // Cartão de cada bomba ("Explosão em minutos"): − e + em volta do número.
  function enhanceBombMinutes(root) {
    for (const input of root.querySelectorAll('input[data-bomb-field="resultMinutes"]')) {
      if (input.parentElement.classList.contains('timeUnit')) continue;
      const box = document.createElement('div');
      box.className = 'timeUnit timeUnitSolo';
      const minus = document.createElement('button'), plus = document.createElement('button'), unit = document.createElement('span');
      minus.type = plus.type = 'button';
      minus.className = plus.className = 'timeStep';
      minus.textContent = '−'; plus.textContent = '+';
      minus.setAttribute('aria-label', 'Menos 1 minuto'); plus.setAttribute('aria-label', 'Mais 1 minuto');
      unit.className = 'timeUnitName'; unit.textContent = 'min';
      const step = (d) => {
        const min = Number(input.min) || 1, max = Number(input.max) || 120;
        input.value = String(Math.min(max, Math.max(min, (Number(input.value) || min) + d)));
        fire(input);
      };
      minus.addEventListener('click', () => step(-1));
      plus.addEventListener('click', () => step(1));
      input.addEventListener('focus', () => { try { input.select(); } catch (_) {} });
      input.before(box);
      box.append(minus, input, plus, unit);
    }
  }

  function start() {
    document.querySelectorAll('.timeGroup').forEach(enhanceGroup);
    const list = document.getElementById('bombSequenceList');
    if (list) {
      enhanceBombMinutes(list);
      new MutationObserver(() => enhanceBombMinutes(list)).observe(list, { childList: true, subtree: true });
    }
    // O Controle reescreve os valores ao sincronizar com a nuvem (sem disparar eventos):
    // atualiza o total escrito enquanto a tela estiver aberta.
    setInterval(() => {
      if (document.hidden) return;
      document.querySelectorAll('.timeField').forEach(g => g._timeRefresh && g._timeRefresh());
    }, 800);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
