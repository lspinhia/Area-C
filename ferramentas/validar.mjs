// Valida o ficheiro de dados (estrutura, ids únicos, datas, horas e tipos).
import { readFileSync } from 'node:fs';
import { validarDados } from '../actividades/js/regras.js';

const dados = JSON.parse(readFileSync(new URL('../actividades/data/actividades.json', import.meta.url), 'utf8'));
const erros = validarDados(dados);
// A versão da aplicação (app.js) e a da cache do service worker têm de coincidir
const versaoApp = readFileSync(new URL('../actividades/js/app.js', import.meta.url), 'utf8').match(/const VERSAO_APP = '([^']+)'/)?.[1];
const versaoSw = readFileSync(new URL('../actividades/sw.js', import.meta.url), 'utf8').match(/const VERSAO = '([^']+)'/)?.[1];
if (!versaoApp || versaoApp !== versaoSw) erros.push(`Versões diferentes: app.js=${versaoApp}, sw.js=${versaoSw}`);
if (erros.length) {
  console.error(erros.join('\n'));
  process.exit(1);
}
console.log(`Ficheiro válido: ${dados.eventos.length} eventos.`);
