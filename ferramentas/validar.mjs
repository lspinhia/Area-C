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
if (!/^1\.\d+\.\d+$/.test(versaoApp || '')) erros.push(`Versão fora do formato 1.x.y: ${versaoApp}`);
// A data da versão (de onde sai o ano do rodapé) tem de ser uma data válida que não esteja no futuro
const dataVersao = readFileSync(new URL('../actividades/js/app.js', import.meta.url), 'utf8').match(/const DATA_VERSAO = '([^']+)'/)?.[1];
if (!/^\d{4}-\d{2}-\d{2}$/.test(dataVersao || '') || Number.isNaN(Date.parse(dataVersao)) || dataVersao > new Date().toISOString().slice(0, 10)) {
  erros.push(`DATA_VERSAO inválida ou no futuro: ${dataVersao}`);
}
if (!versaoApp || versaoApp !== versaoSw) erros.push(`Versões diferentes: app.js=${versaoApp}, sw.js=${versaoSw}`);
// As versões dos manifestos da aplicação nativa (Tauri) devem coincidir com VERSAO_APP
const pkgApp = JSON.parse(readFileSync(new URL('../aplicacao/package.json', import.meta.url), 'utf8'));
const tauriConf = JSON.parse(readFileSync(new URL('../aplicacao/src-tauri/tauri.conf.json', import.meta.url), 'utf8'));
const cargoToml = readFileSync(new URL('../aplicacao/src-tauri/Cargo.toml', import.meta.url), 'utf8');
const cargoVersao = cargoToml.match(/^version = "([^"]+)"/m)?.[1];
if (pkgApp.version !== versaoApp) erros.push(`Versões diferentes: app.js=${versaoApp}, aplicacao/package.json=${pkgApp.version}`);
if (tauriConf.version !== versaoApp) erros.push(`Versões diferentes: app.js=${versaoApp}, tauri.conf.json=${tauriConf.version}`);
if (cargoVersao !== versaoApp) erros.push(`Versões diferentes: app.js=${versaoApp}, Cargo.toml=${cargoVersao}`);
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
