// Copies the web app from outputs/ into the Android assets so the APK ships the same tested UI.
// Usage: node scripts/sync-android-assets.cjs [--check]
// --check only reports differences (exit code 1 when out of date); used by tests and before builds.
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const source = path.join(root, 'outputs');
const target = path.join(root, 'android-app/app/src/main/assets/www');
const pages = ['index.html', 'controle.html', 'bomba.html', 'jogador.html', 'admin.html', 'painel.html', 'privacidade.html', 'excluir-conta.html'];
// Environment-specific files are kept per platform and never overwritten.
const keepTarget = new Set(['maps-config.js', 'supabase-config.js']);

function referencedFiles() {
  const files = new Set(pages);
  for (const page of pages) {
    const html = fs.readFileSync(path.join(source, page), 'utf8');
    for (const match of html.matchAll(/(?:src|href)="([^"#:?]+\.(?:js|css|json|png|jpg|svg|mp3|wav))(?:\?[^"]*)?"/g)) files.add(match[1]);
  }
  // Assets loaded from scripts and styles at runtime.
  for (const file of [...files].filter(name => /\.(js|css)$/.test(name))) {
    const full = path.join(source, file);
    if (!fs.existsSync(full)) continue;
    for (const match of fs.readFileSync(full, 'utf8').matchAll(/assets\/[A-Za-z0-9_./-]+\.(?:png|jpg|svg|mp3|wav)/g)) files.add(match[0]);
  }
  return [...files].filter(name => !keepTarget.has(name) && !name.includes('..')).sort();
}

const check = process.argv.includes('--check');
const outdated = [];
for (const file of referencedFiles()) {
  const from = path.join(source, file);
  if (!fs.existsSync(from)) { outdated.push(file + ' (ausente em outputs)'); continue; }
  const to = path.join(target, file);
  const same = fs.existsSync(to) && Buffer.compare(fs.readFileSync(from), fs.readFileSync(to)) === 0;
  if (same) continue;
  outdated.push(file);
  if (!check) { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); }
}
if (check) {
  if (outdated.length) { console.error('Android desatualizado em relação a outputs/: ' + outdated.join(', ')); process.exitCode = 1; }
  else console.log('PASS: assets Android iguais a outputs/.');
} else console.log(outdated.length ? 'Atualizados: ' + outdated.join(', ') : 'Nada a atualizar.');
