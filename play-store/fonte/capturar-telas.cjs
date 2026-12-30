// Captura as telas do app (dados fictícios, sem nuvem) para as artes de divulgação.
//   PLAYWRIGHT_PATH=... node play-store/fonte/capturar-telas.cjs
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const root = path.resolve(__dirname, '../../outputs'), out = path.join(__dirname, 'telas');
fs.mkdirSync(out, { recursive: true });
const types = { '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.html': 'text/html' };
const server = http.createServer((req, res) => {
  const file = path.resolve(root, '.' + new URL(req.url, 'http://x').pathname);
  if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
  fs.readFile(file, (e, d) => { if (e) return res.writeHead(404).end(); res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream'); res.end(d); });
});
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 2.5 });
    const page = await ctx.newPage(); page.setDefaultTimeout(20000);
    await page.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
    await page.goto(base + '/teste-integrado.html');
    const pronto = () => page.waitForFunction(() => document.getElementById('testStatus').textContent.includes('Pronto'));
    await pronto();
    const frame = id => page.locator('#' + id + 'Frame').contentFrame();
    const wait = ms => page.waitForTimeout(ms);
    // Mostra um quadro sozinho, no tamanho pedido.
    async function solo(id, w, h) {
      await page.evaluate(([id, w, h]) => {
        for (const f of document.querySelectorAll('iframe')) f.style.cssText = f.id === id + 'Frame'
          ? `position:fixed!important;left:0!important;top:0!important;width:${w}px!important;height:${h}px!important;min-height:0!important;max-width:none!important;max-height:none!important;border:0!important;z-index:99999!important;transform:none!important;border-radius:0!important` : '';
      }, [id, w, h]);
      await wait(500);
    }
    async function shot(name, id, w, h) {
      await solo(id, w, h);
      await frame(id).locator('body').evaluate(() => { const s = document.createElement('style'); s.textContent = '::-webkit-scrollbar{display:none!important}'; document.head.append(s); });
      const pop = frame(id).locator('#popupClose'); if (await pop.isVisible()) await pop.click();
      await wait(500);
      await page.screenshot({ path: path.join(out, name + '.png'), clip: { x: 0, y: 0, width: w, height: h } });
      console.log('ok', name);
    }
    async function cena(mode, team, patch) {
      await page.evaluate(() => { for (const f of document.querySelectorAll('iframe')) f.style.cssText = ''; });
      await page.selectOption('#testMode', mode); await page.selectOption('#testTeam', team);
      await page.locator('#testPrepare').click(); await wait(800); await pronto();
      await page.locator('#testStart').click(); await page.waitForFunction(() => AirsoftBus.read().running); await wait(700);
      await page.evaluate(p => AirsoftBus.update(s => Object.assign(s, p)), patch); await wait(700);
    }
    const tab = (id, sel) => frame(id).locator(sel).evaluate(e => e.click());
    const F = [412, 892];

    await cena('Bomba clássica', 'terrorist', { operationName: 'Operação Montanha' });
    await shot('jogador-acao', 'player', ...F);
    await tab('player', '[data-tab="objectives"]'); await shot('jogador-missao', 'player', ...F);
    await tab('controller', '[data-control-tab="config"]'); await shot('controle-modos', 'controller', ...F);
    await tab('controller', '[data-control-tab="teams"]'); await shot('controle-times', 'controller', ...F);
    await page.evaluate(() => AirsoftBus.update(s => Object.assign(s, { bombSeconds: 90, bombState: 'Armada', phase: 'Bomba armada', notice: null })));
    await tab('controller', '[data-control-tab="operation"]'); await shot('controle-partida', 'controller', ...F);
    await shot('bomba-armada', 'artifact', 1200, 800);

    await cena('Roubo de dados', 'terrorist', { dataStage: 'folderPick', bombState: 'Escolha a pasta' });
    await shot('notebook', 'artifact', 1200, 800);
    await cena('Roubo de dados', 'terrorist', {}); await shot('notebook-login', 'artifact', 1200, 800);
    await shot('jogador-dados', 'player', ...F);

    await cena('Dominação de terminal', 'ct', { terminalOwner: 'ct', terminalTeam1Seconds: 74, terminalTeam2Seconds: 38, bombState: 'Equipe Alpha dominando', phase: 'Domínio ativo' });
    await shot('terminal', 'artifact', 1200, 800); await shot('jogador-terminal', 'player', ...F);

    await cena('Bomba clássica', 'ct', { mode: 'Localização de artefato', locatorEnabled: true, locatorArtifactName: 'Artefato AX-07', locatorArtifactLat: -15.6014, locatorArtifactLng: -56.0979, locatorLastArtifactFix: '10:42:18', locatorArtifactAccuracy: 5, locatorUpdateMode: 'realtime', bombState: 'Localizador ativo' });
    await tab('player', '[data-tab="locator"]');
    await frame('player').locator('body').evaluate(() => { startLocatorWatch = () => {}; stopLocatorWatch = () => {}; locatorError = null; locatorPosition = { coords: { latitude: -15.60178, longitude: -56.09835, accuracy: 4 } }; render(AirsoftBus.read()); });
    await shot('jogador-localizar', 'player', ...F);

    await page.evaluate(() => AirsoftBus.update(s => Object.assign(s, { mode: 'Bomba clássica', finished: true, running: false, winner: 'Equipe Alpha venceu', bombState: 'Desarmada', phase: 'Fim de jogo' })));
    await tab('player', '[data-tab="terminal"]'); await shot('jogador-vitoria', 'player', ...F);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
