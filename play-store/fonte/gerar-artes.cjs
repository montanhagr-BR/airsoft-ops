// Gera as artes da loja e das redes a partir das telas reais (capturar-telas.cjs) e de arte.html.
//   PLAYWRIGHT_PATH=... node play-store/fonte/gerar-artes.cjs [filtro]
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const raiz = path.resolve(__dirname, '../..');
const T = n => `/play-store/fonte/telas/${n}.png`, LOGO = '/outputs/assets/montanha-app-icon.png';
const logo = (x, y, w) => `<div class="sombra" style="left:${x - w * .22}px;top:${y - w * .12}px;width:${w * 1.44}px;height:${w * 1.42}px"></div><img class="logo" src="${LOGO}" style="left:${x}px;top:${y}px;width:${w}px">`;
const txt = (x, y, w, tam, h, sub, ts, al = 'left') => `<div class="txt" style="left:${x}px;top:${y}px;width:${w}px;text-align:${al}"><h1 style="font-size:${tam}px">${h}</h1>${sub ? `<p class="sub" style="font-size:${ts}px;margin-top:${Math.round(ts * .75)}px">${sub}</p>` : ''}</div>`;
const fone = (n, x, y, w, rot = 0) => `<div class="fone" style="--w:${w}px;left:${x}px;top:${y}px;transform:rotate(${rot}deg)"><img src="${T(n)}"></div>`;
const tablet = (n, x, y, w, rot = 0, extra = '') => `<div class="tablet" style="--w:${w}px;left:${x}px;top:${y}px;transform:rotate(${rot}deg);${extra}"><div><img src="${T(n)}"></div></div>`;
const passos = (x, y, w, ts, l) => `<ul class="txt passos" style="left:${x}px;top:${y}px;width:${w}px;font-size:${ts}px">${l.map(i => `<li>${i}</li>`).join('')}</ul>`;
const selo = (x, y, ts, t, rot = 0) => `<div class="selo" style="left:${x}px;top:${y}px;font-size:${ts}px;padding:.4em .6em;transform:rotate(${rot}deg)">${t}</div>`;

const modos = {
  bomba: { h: 'Arme.<br>Defenda.<br><em>Desarme.</em>', s: 'Senha errada tira segundos da bomba.', tb: 'bomba-armada', f: 'jogador-acao', p: ['Leia o QR da bomba', 'Digite a senha', 'Segure até o fim'] },
  dados: { h: 'Invada o<br><em>notebook</em>', s: 'Baixe, descriptografe e envie os arquivos antes do tempo acabar.', tb: 'notebook', f: 'jogador-dados', p: ['Quebre a senha', 'Ache a pasta certa', 'Envie os dados'] },
  terminal: { h: 'Tome o<br>terminal.<br><em>Segure.</em>', s: 'Vence o time que completar o tempo de domínio.', tb: 'terminal', f: 'jogador-terminal', p: ['Capture com QR e senha', 'Revalide no prazo', 'Retome do inimigo'] },
};
const LOJA = { w: 1080, h: 1920, hz: .47, zoom: 1080 }, FEED = { w: 1080, h: 1350, hz: .5, zoom: 1080 };
const lojaModo = (u, m) => ({ ...LOJA, u, html: txt(70, 100, 960, 178, m.h, m.s, 46) + tablet(m.tb, 40, 830, 1000) + fone(m.f, 590, 1440, 430, 3) + passos(70, 1560, 460, 44, m.p) });
const feedModo = (u, m) => ({ ...FEED, u, html: txt(64, 64, 960, 138, m.h, m.s, 38) + tablet(m.tb, 50, 620, 880, -2) + fone(m.f, 715, 790, 330, 4) });

const PECAS = {
  // ---- Google Play: capturas 1080x1920 (panorama contínuo) e destaque 1024x500
  'loja/01-abertura': { ...LOJA, u: 0, html: logo(110, 20, 860) + tablet('bomba-armada', -40, 890, 1160, -4) + txt(40, 1755, 1000, 100, 'A bomba está <em>armada</em>', '', 0, 'center') },
  'loja/02-quatro-modos': { ...LOJA, u: 1, html: txt(70, 100, 960, 200, '4 modos.<br><em>1 missão.</em>', 'Escolha o cenário e monte a partida em minutos.', 46) + fone('controle-modos', 190, 660, 700) },
  'loja/03-bomba': lojaModo(2, modos.bomba),
  'loja/04-roubo-de-dados': lojaModo(3, modos.dados),
  'loja/05-dominacao': lojaModo(4, modos.terminal),
  'loja/06-localizacao': { ...LOJA, u: 5, html: txt(70, 100, 960, 200, 'Siga o<br><em>sinal</em>', 'O GPS aponta a direção e a distância do artefato escondido no campo.', 46) + fone('jogador-localizar', 190, 700, 700) },
  'loja/07-comando': { ...LOJA, u: 6, html: txt(70, 100, 960, 200, 'Você no<br><em>comando</em>', 'Inicie, acompanhe e encerre a partida pelo celular.', 46) + fone('controle-times', 500, 860, 520, 5) + fone('controle-partida', 70, 700, 600, -3) },
  'loja/08-vitoria': { ...LOJA, u: 7, html: txt(70, 100, 960, 200, 'Quem leva<br><em>essa?</em>', 'O resultado chega na hora para todo mundo.', 46) + fone('jogador-vitoria', 110, 640, 860) },
  'loja/destaque-1024x500': { w: 1024, h: 500, u: 0, hz: .62, zoom: 1024, html: tablet('bomba-armada', 470, 66, 640, -5) + logo(8, 4, 492) },
  // ---- Instagram/Facebook: carrossel 1080x1350
  'redes/carrossel-1': { ...FEED, u: 0, html: logo(270, 4, 540) + tablet('bomba-armada', 40, 510, 1000, -3) + selo(204, 1238, 50, 'Arraste e conheça os 4 modos', -2) },
  'redes/carrossel-2-bomba': feedModo(1.6, modos.bomba),
  'redes/carrossel-3-dados': feedModo(3, modos.dados),
  'redes/carrossel-4-dominacao': feedModo(4, modos.terminal),
  'redes/carrossel-5-localizacao': { ...FEED, u: 5, html: txt(64, 64, 960, 170, 'Siga o<br><em>sinal</em>', 'O GPS aponta a direção e a distância do artefato escondido.', 38) + fone('jogador-localizar', 260, 520, 560, -3) },
  'redes/carrossel-6-em-breve': { ...FEED, u: 7.75, html: logo(260, 10, 560) + txt(60, 640, 960, 160, 'Em breve<br><em>no seu campo</em>', 'Teste grátis por 7 dias. Marque seu time nos comentários.', 46, 'center') },
  'redes/post-testadores': { ...FEED, u: 3.6, html: txt(64, 70, 960, 154, 'Procuram-se<br><em>12 operadores</em>', 'Teste o app por 14 dias, antes de todo mundo.', 46) + fone('jogador-missao', 510, 520, 490, 5) + passos(64, 700, 380, 48, ['Celular Android', 'Conta Google', 'Vontade de jogar', 'Comente EU VOU']) },
  // ---- Stories 1080x1920 (área segura: 250 px no topo e na base)
  'redes/story-1-em-breve': { ...LOJA, u: 0, html: logo(190, 220, 700) + tablet('bomba-armada', 0, 890, 1080, -4) + selo(208, 1640, 78, 'Em breve no Android', -3) },
  'redes/story-2-testadores': { ...LOJA, u: 3.6, html: txt(70, 280, 940, 150, 'Procuram-se<br><em>12 operadores</em>', 'Precisamos de 12 jogadores com Android para testar o app por 14 dias, antes de todo mundo.', 52) + fone('jogador-missao', 510, 900, 500, 5) + passos(70, 1060, 380, 50, ['Celular Android', 'Conta Google', 'Vontade de jogar']) },
  'redes/story-3-enquete': { ...LOJA, u: 6.6, html: txt(70, 290, 940, 176, 'Qual é a sua<br><em>missão?</em>', 'Vote no modo que você quer jogar primeiro.', 52) + passos(70, 830, 940, 88, ['Bomba clássica', 'Roubo de dados', 'Dominação de terminal', 'Localização de artefato']) },
  // ---- Link no WhatsApp/Facebook e capa
  'redes/link-1200x630': { w: 1200, h: 630, u: 0, hz: .62, zoom: 1200, html: tablet('bomba-armada', 570, 110, 720, -5) + logo(10, 10, 600) },
  'redes/capa-1640x624': { w: 1640, h: 624, u: 0, hz: .62, zoom: 1300, html: logo(200, 6, 610) + tablet('bomba-armada', 860, 90, 700, -4) },
};
const tipos = { '.html': 'text/html', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer((q, r) => { const f = path.resolve(raiz, '.' + new URL(q.url, 'http://x').pathname); if (!f.startsWith(raiz + path.sep)) return r.writeHead(403).end(); fs.readFile(f, (e, d) => { if (e) return r.writeHead(404).end(); r.setHeader('Content-Type', tipos[path.extname(f)] || 'application/octet-stream'); r.end(d); }); });
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const fila = Object.entries(PECAS).filter(([n]) => !process.argv[2] || n.includes(process.argv[2]));
    await Promise.all([0, 1, 2, 3].map(async () => {
      const page = await browser.newPage(); page.on('pageerror', e => console.error(e.message));
      await page.goto('http://127.0.0.1:' + server.address().port + '/play-store/fonte/arte.html');
      for (let item; (item = fila.shift());) {
        const [nome, p] = item, dest = path.join(raiz, 'play-store/imagens', nome + (nome.includes('destaque') ? '.png' : '.jpg'));
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        await page.setViewportSize({ width: p.w, height: p.h });
        await page.evaluate(x => montar(x), p);
        await page.screenshot({ path: dest, clip: { x: 0, y: 0, width: p.w, height: p.h }, ...(dest.endsWith('.jpg') ? { type: 'jpeg', quality: 92 } : {}) });
        console.log('ok', nome);
      }
    }));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
