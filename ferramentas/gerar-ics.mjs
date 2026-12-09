// Gera o calendário .ics (subscrevível) a partir do ficheiro de dados.
// Uso: node ferramentas/gerar-ics.mjs [pasta-de-saída]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { gerarIcs } from '../actividades/js/ics.js';
import { TIPOS } from '../actividades/js/regras.js';

const saida = process.argv[2] || new URL('../actividades/', import.meta.url).pathname;
const dados = JSON.parse(readFileSync(new URL('../actividades/data/actividades.json', import.meta.url), 'utf8'));
mkdirSync(join(saida, 'ics'), { recursive: true });
writeFileSync(join(saida, 'ics', 'todas.ics'), gerarIcs(dados.eventos));
for (const [tipo, t] of Object.entries(TIPOS)) {
  const ev = dados.eventos.filter((e) => e.tipo === tipo);
  writeFileSync(join(saida, 'ics', `${tipo}.ics`), gerarIcs(ev, `${t.nome} — Medicina Interna, Área C`));
}
console.log(`Calendários .ics gerados em ${join(saida, 'ics')}`);
