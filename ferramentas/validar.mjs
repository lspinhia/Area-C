// Valida o ficheiro de dados (estrutura, ids únicos, datas, horas e tipos).
import { readFileSync } from 'node:fs';
import { TIPOS, ESTADOS, ENFERMARIAS, AREAS, SETORES } from '../actividades/js/regras.js';

const dados = JSON.parse(readFileSync(new URL('../actividades/data/actividades.json', import.meta.url), 'utf8'));
const erros = [];
const ids = new Set();
for (const e of dados.eventos) {
  const ref = e.id || JSON.stringify(e).slice(0, 60);
  if (!e.id) erros.push(`Evento sem id: ${ref}`);
  if (ids.has(e.id)) erros.push(`Id repetido: ${e.id}`);
  ids.add(e.id);
  if (!TIPOS[e.tipo]) erros.push(`${ref}: tipo desconhecido "${e.tipo}"`);
  if (!ESTADOS[e.estado]) erros.push(`${ref}: estado desconhecido "${e.estado}"`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.data || '')) erros.push(`${ref}: data inválida`);
  if (!/^\d{2}:\d{2}$/.test(e.inicio || '') || !/^\d{2}:\d{2}$/.test(e.fim || '')) erros.push(`${ref}: hora inválida`);
  else if (e.fim <= e.inicio) erros.push(`${ref}: a hora de fim deve ser posterior à de início`);
  if (e.areaResponsavel && !AREAS.includes(e.areaResponsavel)) erros.push(`${ref}: área responsável inválida "${e.areaResponsavel}"`);
  if (e.setorResponsavel && !SETORES.includes(e.setorResponsavel)) erros.push(`${ref}: sector responsável inválido "${e.setorResponsavel}"`);
  if (e.tipo === 'visita' && !ENFERMARIAS.includes(e.enfermaria)) erros.push(`${ref}: enfermaria em falta ou inválida`);
}
// Datas removidas de propósito (não voltam a ser geradas)
for (const c of dados.configuracao?.datasRemovidas || []) {
  if (!/^(clinica|externa|mensal)\|\d{4}-\d{2}-\d{2}$/.test(c)) erros.push(`datasRemovidas: entrada inválida "${c}"`);
}
// A versão da aplicação (app.js) e a da cache do service worker têm de coincidir
const versaoApp = readFileSync(new URL('../actividades/js/app.js', import.meta.url), 'utf8').match(/const VERSAO_APP = '([^']+)'/)?.[1];
const versaoSw = readFileSync(new URL('../actividades/sw.js', import.meta.url), 'utf8').match(/const VERSAO = '([^']+)'/)?.[1];
if (!versaoApp || versaoApp !== versaoSw) erros.push(`Versões diferentes: app.js=${versaoApp}, sw.js=${versaoSw}`);
if (erros.length) {
  console.error(erros.join('\n'));
  process.exit(1);
}
console.log(`Ficheiro válido: ${dados.eventos.length} eventos.`);
