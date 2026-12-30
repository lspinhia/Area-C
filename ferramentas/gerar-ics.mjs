// Gera os calendários .ics (geral, por tipo, por sector e por área temática) a partir do esquema v2.
// Uso: node ferramentas/gerar-ics.mjs [pasta-de-saída]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gerarIcs } from '../actividades/js/ics.js';
import { TIPOS, SETORES, filtrarEventosSector, slugSector, reunirDadosV2 } from '../actividades/js/regras.js';

const saida = process.argv[2] || fileURLToPath(new URL('../actividades/', import.meta.url));
const dirData = fileURLToPath(new URL('../actividades/data/', import.meta.url));
let dados;
if (existsSync(join(dirData, 'index.json'))) {
  const index = JSON.parse(readFileSync(join(dirData, 'index.json'), 'utf8'));
  const config = JSON.parse(readFileSync(join(dirData, index.ficheiros.config), 'utf8'));
  const equipa = JSON.parse(readFileSync(join(dirData, index.ficheiros.equipa), 'utf8'));
  const anosLista = Object.values(index.ficheiros.anos || {}).map((p) => JSON.parse(readFileSync(join(dirData, p), 'utf8')));
  dados = reunirDadosV2({ index, config, equipa, anosLista });
} else {
  dados = JSON.parse(readFileSync(join(dirData, 'actividades.json'), 'utf8'));
}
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
const tagsUsadas = [...new Set(dados.eventos.filter((e) => e.estado !== 'cancelada').flatMap((e) => e.tags || []))].sort((a, b) => a.localeCompare(b, 'pt-PT'));
for (const tg of tagsUsadas) {
  const ev = dados.eventos.filter((e) => (e.tags || []).includes(tg));
  const slug = slugSector(tg).toLowerCase();
  writeFileSync(join(saida, 'ics', `tema-${slug}.ics`), gerarIcs(ev, `Área C · ${tg} — Medicina Interna`));
}
console.log(`Calendários .ics gerados em ${join(saida, 'ics')} (${tagsUsadas.length} tema(s))`);
