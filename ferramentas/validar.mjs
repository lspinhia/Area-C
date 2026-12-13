// Valida o ficheiro de dados (estrutura, ids únicos, datas, horas e tipos).
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { validarDados, duplicadas } from '../actividades/js/regras.js';

const dados = JSON.parse(readFileSync(new URL('../actividades/data/actividades.json', import.meta.url), 'utf8'));
const erros = validarDados(dados);
for (const d of duplicadas(dados.eventos || [])) erros.push(`Sessões repetidas no mesmo dia: ${d.chave} (${d.ids.join(', ')})`);
// A versão da aplicação (app.js) e a da cache do service worker têm de coincidir
const versaoApp = readFileSync(new URL('../actividades/js/app.js', import.meta.url), 'utf8').match(/const VERSAO_APP = '([^']+)'/)?.[1];
const versaoSw = readFileSync(new URL('../actividades/sw.js', import.meta.url), 'utf8').match(/const VERSAO = '([^']+)'/)?.[1];
if (!versaoApp || versaoApp !== versaoSw) erros.push(`Versões diferentes: app.js=${versaoApp}, sw.js=${versaoSw}`);
// A política de segurança (CSP) autoriza o script inline do index.html por hash: tem de coincidir
const html = readFileSync(new URL('../actividades/index.html', import.meta.url), 'utf8');
const inline = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
const hashCsp = html.match(/script-src[^"]*'sha256-([^']+)'/)?.[1];
const hashReal = inline && createHash('sha256').update(inline).digest('base64');
if (!hashCsp || hashCsp !== hashReal) erros.push(`CSP: o hash do script inline mudou (actualizar para sha256-${hashReal})`);
if (erros.length) {
  console.error(erros.join('\n'));
  process.exit(1);
}
console.log(`Ficheiro válido: ${dados.eventos.length} eventos.`);
