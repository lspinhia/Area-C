// Gera uma versão autónoma (um único ficheiro HTML, sem ligação à Internet) e,
// opcionalmente, um pacote ZIP para distribuir.
// Uso: node ferramentas/gerar-autonomo.mjs [pasta-de-saída]   (por defeito: dist)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', 'actividades');
const saida = process.argv[2] || 'dist';
const ler = (f) => readFileSync(join(raiz, f), 'utf8');
const uri = (f, mime) => `data:${mime};base64,${readFileSync(join(raiz, f)).toString('base64')}`;

// 1. JavaScript: juntar os módulos num só, sem import/export
const semModulos = (src) =>
  src
    .replace(/^import\s[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^export\s+(?=(const|let|function|async|class)\b)/gm, '');
let js = ['regras.js', 'ics.js', 'qr.js', 'icons.js', 'state.js', 'pdf.js', 'github.js', 'views.js', 'app.js'].map((f) => `// --- ${f}\n${semModulos(ler(`js/${f}`))}`).join('\n');
if (/^\s*(import|export)\s/m.test(js)) throw new Error('Sobrou import/export no pacote.');

// 2. Imagens para data URIs
const imagens = {
  'img/area-cool-1x1.webp': uri('img/area-cool-1x1.webp', 'image/webp'),
  'img/area-cool-banner.webp': uri('img/area-cool-banner.webp', 'image/webp'),
};
const icone = uri('icons/icone-192.png', 'image/png'); // incluído uma só vez (no cabeçalho)
const trocarImagens = (txt) => Object.entries(imagens).reduce((t, [k, v]) => t.split(k).join(v), txt);
js = trocarImagens(js);
js = `document.head.insertAdjacentHTML('beforeend', '<link rel="icon" href="' + document.querySelector('.topo img').src + '">');\n${js}`;
// Validação sintáctica e detecção de identificadores de topo duplicados no bundle único.
new vm.Script(js, { filename: 'actividades-bundle.js' });
const css = trocarImagens(ler('css/estilos.css'));

// 3. Dados embutidos (esquema v2) e HTML
import { migrarParaV2 } from '../actividades/js/regras.js';
const dados = migrarParaV2(JSON.parse(ler('data/actividades.json')));
const json = JSON.stringify(dados).replace(/</g, '\\u003c');
let html = ler('index.html');
html = html
  .replace(/\s*<link rel="manifest"[^>]*>/, '')
  .replace(/\s*<link rel="apple-touch-icon"[^>]*>/, '')
  .replace(/\s*<link rel="icon" href="icons\/favicon\.ico"[^>]*>/, '')
  .replace(/\s*<link rel="icon" href="icons\/icone-192\.png"[^>]*>/, '')
  .replace(/\s*<meta property="og:image"[^>]*>/, '')
  .replace(/<img src="icons\/icone-192\.png"/, () => `<img src="${icone}"`)
  .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src https://api.github.com https://lspinhia.github.io; base-uri 'none'; form-action 'none'">`)
  .replace(/<link rel="stylesheet" href="css\/estilos\.css">/, () => `<style>\n${css}\n</style>`)
  .replace(/<script type="module" src="js\/app\.js"><\/script>/, () =>
    `<script>window.__DADOS_EMBUTIDOS__=${json};</script>\n  <script type="module">\n${js}\n</script>`);
html = trocarImagens(html);
if (/(href|src)="(css|js|icons|img)\//.test(html)) throw new Error('Ficou uma ligação a ficheiro externo.');

mkdirSync(saida, { recursive: true });
const destino = join(saida, 'Actividades-Formativas-e-Cientificas.html');
writeFileSync(destino, html);
console.log(`Gerado ${destino} (${(html.length / 1024).toFixed(0)} KB, ${dados.eventos.length} eventos).`);
