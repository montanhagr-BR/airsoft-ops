// Escreve "AIRSOFT FIELD OPS" no logotipo e gera os ícones do app.
// Uso: PLAYWRIGHT_PATH=... node play-store/fonte/gerar-marca.cjs [pasta-de-previa]
// Pode rodar de novo: a área do nome é coberta antes de escrever.
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const raiz = path.resolve(__dirname, '../..'), previa = process.argv[2];
const RES = 'android-app/app/src/main/res/drawable-nodpi/';

// Letras em bloco com cantos chanfrados, em caixa de 108 de altura.
const L = {
  A: [64, 'M11 108V23L23 11H41L53 23V108M11 68H53'], I: [22, 'M11 0V108'],
  R: [64, 'M11 108V11H41L53 23V46L41 58H11M34 58L52 108'], S: [64, 'M53 36V23L41 11H23L11 23V42L23 54H41L53 66V85L41 97H23L11 85V72'],
  O: [64, 'M23 11H41L53 23V85L41 97H23L11 85V23Z'], F: [60, 'M60 11H11V108M11 56H50'], T: [62, 'M0 11H62M31 11V108'],
  E: [60, 'M60 11H11V97H60M11 54H51'], L: [58, 'M11 0V97H58'], D: [64, 'M11 11H41L53 23V85L41 97H11Z'],
  P: [64, 'M11 108V11H41L53 23V54L41 66H11'],
};
// Cortes de estêncil por letra (posição em x), como no logotipo original.
const CORTE = { A: 14, R: 6, O: 16, S: 22, D: 20, P: 4, E: 2 };
function nome(x, y, largura, altura) {
  let cx = 0, letras = '', cortes = '';
  for (const c of 'AIRSOFT FIELD OPS') {
    if (c === ' ') { cx += 26; continue; }
    const [w, d] = L[c];
    letras += `<path transform="translate(${cx})" d="${d}"/>`;
    if (c in CORTE) cortes += `<path d="M${cx + CORTE[c]} -4l34 116"/>`;
    cx += w + 9;
  }
  const total = cx - 9;
  return `<defs><filter id="ruido" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".07 .09" numOctaves="4" seed="8"/>
    <feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 -16 11.9"/></filter>
    <mask id="m" maskUnits="userSpaceOnUse" x="-10" y="-10" width="${total + 20}" height="130"><rect x="-10" y="-10" width="${total + 20}" height="130" filter="url(#ruido)"/>
    <g stroke="#000" stroke-width="4">${cortes}</g></mask></defs>
    <g transform="translate(${x} ${y}) scale(${largura / total} ${altura / 108})"><g mask="url(#m)" fill="none" stroke="#ff5a00" stroke-width="22" stroke-miterlimit="8">${letras}</g></g>`;
}
const PECAS = [
  { base: 'outputs/assets/montanha-app-icon.png', w: 1254, h: 1254, copia: RES + 'montanha_app_icon.png',
    capa: '<rect x="60" y="992" width="1134" height="150" fill="#000"/>', nome: [106, 1003, 1050, 110] },
  { base: 'outputs/assets/airsoft-ops-identity.png', w: 941, h: 1672, copia: RES + 'airsoft_ops_identity.png',
    capa: '<filter id="b" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="4"/></filter><rect x="104" y="1016" width="742" height="118" fill="#0b0705" filter="url(#b)"/>', nome: [104, 1024, 748, 92] },
];
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const gravar = (rel, buf) => { const f = previa ? path.join(previa, path.basename(rel)) : path.join(raiz, rel); fs.writeFileSync(f, buf); console.log('ok', rel); };
  try {
    for (const p of PECAS) {
      const page = await browser.newPage({ viewport: { width: p.w, height: p.h } });
      const src = 'data:image/png;base64,' + fs.readFileSync(path.join(raiz, p.base)).toString('base64');
      await page.setContent(`<body style="margin:0"><svg width="${p.w}" height="${p.h}" style="display:block"><image href="${src}" width="${p.w}" height="${p.h}"/>${p.capa}${nome(...p.nome)}</svg>`);
      await page.waitForTimeout(400);
      const img = await page.screenshot();
      gravar(p.base, img); if (!previa) gravar(p.copia, img);
      if (p.w === p.h) { // ícone da loja
        await page.setViewportSize({ width: 512, height: 512 });
        await page.setContent(`<body style="margin:0"><img style="display:block;width:512px" src="data:image/png;base64,${img.toString('base64')}">`);
        await page.waitForTimeout(200);
        gravar('play-store/imagens/icone-512.png', await page.screenshot());
      }
      await page.close();
    }
  } finally { await browser.close(); }
})();
