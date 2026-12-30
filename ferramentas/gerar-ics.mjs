// Gera o calendário .ics (subscrevível) a partir do ficheiro de dados.
// Uso: node ferramentas/gerar-ics.mjs [pasta-de-saída]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gerarIcs } from '../actividades/js/ics.js';
import { TIPOS, SETORES, filtrarEventosSector, slugSector } from '../actividades/js/regras.js';

const saida = process.argv[2] || fileURLToPath(new URL('../actividades/', import.meta.url));
const dados = JSON.parse(readFileSync(new URL('../actividades/data/actividades.json', import.meta.url), 'utf8'));
mkdirSync(join(saida, 'ics'), { recursive: true });
writeFileSync(join(saida, 'ics', 'todas.ics'), gerarIcs(dados.eventos));
for (const [tipo, t] of Object.entries(TIPOS)) {
  const ev = dados.eventos.filter((e) => e.tipo === tipo);
  writeFileSync(join(saida, 'ics', `${tipo}.ics`), gerarIcs(ev, `${t.nome} — Medicina Interna, Área C`));
}
for (const setor of SETORES.filter((s) => s !== 'Outro')) {
  const ev = filtrarEventosSector(dados.eventos, setor, true);
  const slug = slugSector(setor);
  writeFileSync(join(saida, 'ics', `sector-${slug}.ics`), gerarIcs(ev, `Área C · ${setor} (+ sessões gerais) — Medicina Interna`));
}
console.log(`Calendários .ics gerados em ${join(saida, 'ics')}`);
