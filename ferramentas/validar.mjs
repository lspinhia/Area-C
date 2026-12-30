// Valida os ficheiros de dados (Esquema v2 particionado + actividades.json), ids únicos, datas, horas e versões.
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { validarDados, duplicadas, reunirDadosV2 } from '../actividades/js/regras.js';

const dirData = new URL('../actividades/data/', import.meta.url);
const dados = JSON.parse(readFileSync(new URL('actividades.json', dirData), 'utf8'));
const erros = validarDados(dados);
for (const d of duplicadas(dados.eventos || [])) erros.push(`Sessões repetidas no mesmo dia: ${d.chave} (${d.ids.join(', ')})`);

// Se existir Esquema v2 particionado (index.json), valida todas as partições e a consistência com actividades.json
const indexUrl = new URL('index.json', dirData);
if (existsSync(indexUrl)) {
  const index = JSON.parse(readFileSync(indexUrl, 'utf8'));
  const config = JSON.parse(readFileSync(new URL(index.ficheiros.config, dirData), 'utf8'));
  const equipa = JSON.parse(readFileSync(new URL(index.ficheiros.equipa, dirData), 'utf8'));
  const anosLista = Object.values(index.ficheiros.anos || {}).map((p) => JSON.parse(readFileSync(new URL(p, dirData), 'utf8')));
  const reunido = reunirDadosV2({ index, config, equipa, anosLista });
  for (const er of validarDados(reunido)) erros.push(`Partições v2: ${er}`);
  if (reunido.eventos.length !== dados.eventos.length) {
    erros.push(`Inconsistência v2: partições têm ${reunido.eventos.length} eventos mas actividades.json tem ${dados.eventos.length}`);
  }
  const idsA = new Set(dados.eventos.map((e) => e.id));
  const idsB = new Set(reunido.eventos.map((e) => e.id));
  for (const id of idsA) if (!idsB.has(id)) erros.push(`Partições v2: evento em falta "${id}"`);
  for (const id of idsB) if (!idsA.has(id)) erros.push(`Partições v2: evento extra "${id}"`);
}

// A versão da aplicação (app.js) e a da cache do service worker têm de coincidir
const versaoApp = readFileSync(new URL('../actividades/js/app.js', import.meta.url), 'utf8').match(/const VERSAO_APP = '([^']+)'/)?.[1];
const versaoSw = readFileSync(new URL('../actividades/sw.js', import.meta.url), 'utf8').match(/const VERSAO = '([^']+)'/)?.[1];
if (!/^\d+\.\d+\.\d+$/.test(versaoApp || '')) erros.push(`Versão fora do formato SemVer x.y.z: ${versaoApp}`);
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
