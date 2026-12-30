// Gera o resumo semanal em Markdown e a lista de alertas de preparação (T-14 dias).
// Uso: node ferramentas/gerar-resumo-semanal.mjs [caminho-saida.md]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  TIPOS, responsavel, iso, somarDias, ordenar, prontidaoEvento, formatarResumoSemana, reunirDadosV2, migrarParaV2,
} from '../actividades/js/regras.js';

const dirData = join(dirname(fileURLToPath(import.meta.url)), '..', 'actividades', 'data');
let dados;
if (existsSync(join(dirData, 'index.json'))) {
  const index = JSON.parse(readFileSync(join(dirData, 'index.json'), 'utf8'));
  const config = JSON.parse(readFileSync(join(dirData, index.ficheiros.config), 'utf8'));
  const equipa = JSON.parse(readFileSync(join(dirData, index.ficheiros.equipa), 'utf8'));
  const anosLista = Object.values(index.ficheiros.anos || {}).map((p) => JSON.parse(readFileSync(join(dirData, p), 'utf8')));
  dados = reunirDadosV2({ index, config, equipa, anosLista });
} else {
  dados = migrarParaV2(JSON.parse(readFileSync(join(dirData, 'actividades.json'), 'utf8')));
}

const hoje = new Date();
hoje.setHours(12, 0, 0, 0);
const inicio = iso(hoje);
const fim = iso(somarDias(hoje, 6));
const fim14 = iso(somarDias(hoje, 14));

const resumo = formatarResumoSemana(dados.eventos, inicio, fim);
const porPreparar = dados.eventos
  .filter((e) => e.estado !== 'cancelada' && e.data >= inicio && e.data <= fim14 && e.tipo !== 'visita')
  .map((e) => ({ e, p: prontidaoEvento(e) }))
  .filter(({ p }) => p.emFalta.length > 0)
  .sort((a, b) => ordenar(a.e, b.e));

const linhas = [
  `## Agenda Semanal — Área C (${inicio} a ${fim})`,
  '',
  resumo,
  '',
  `### Alertas de preparação (próximos 14 dias: ${porPreparar.length})`,
  '',
];
if (porPreparar.length) {
  for (const { e, p } of porPreparar) {
    const r = responsavel(e)?.valor ? ` (${responsavel(e).valor})` : '';
    linhas.push(`- **${e.data} ${e.inicio}** — ${TIPOS[e.tipo]?.curto || e.tipo}${r}: em falta *${p.emFalta.join(', ')}* ([abrir](https://lspinhia.github.io/Area-C/#ev/${encodeURIComponent(e.id)}))`);
  }
} else {
  linhas.push('Todas as sessões dos próximos 14 dias estão completas.');
}
const md = linhas.join('\n') + '\n';
const out = process.argv[2];
if (out) {
  writeFileSync(out, md, 'utf8');
  console.log(`Resumo semanal escrito em ${out}`);
} else {
  console.log(md);
}
