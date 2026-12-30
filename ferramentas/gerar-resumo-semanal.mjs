// Gera o resumo semanal em Markdown e a lista de alertas de preparação (T-14 dias).
// Uso: node ferramentas/gerar-resumo-semanal.mjs [caminho-saida.md]
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  TIPOS, responsavel, iso, somarDias, ordenar, prontidaoEvento, formatarResumoSemana,
} from '../actividades/js/regras.js';
import { carregarDadosV2 } from './ler-dados.mjs';

const dirData = join(dirname(fileURLToPath(import.meta.url)), '..', 'actividades', 'data');
const dados = carregarDadosV2(dirData);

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
