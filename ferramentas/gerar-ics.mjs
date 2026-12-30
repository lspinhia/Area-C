// Gera os calendários .ics (geral, por tipo, por sector e por área temática) a partir do esquema v2.
// Uso: node ferramentas/gerar-ics.mjs [pasta-de-saída]
import { writeFileSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gerarIcs } from '../actividades/js/ics.js';
import { TIPOS, SETORES, filtrarEventosSector, slugSector } from '../actividades/js/regras.js';
import { carregarDadosV2 } from './ler-dados.mjs';

const saida = process.argv[2] || fileURLToPath(new URL('../actividades/', import.meta.url));
const dirData = fileURLToPath(new URL('../actividades/data/', import.meta.url));
const dados = carregarDadosV2(dirData);
const dirIcs = join(saida, 'ics');
mkdirSync(dirIcs, { recursive: true });
writeFileSync(join(dirIcs, 'todas.ics'), gerarIcs(dados.eventos));
for (const [tipo, t] of Object.entries(TIPOS)) {
  const ev = dados.eventos.filter((e) => e.tipo === tipo);
  writeFileSync(join(dirIcs, `${tipo}.ics`), gerarIcs(ev, `${t.nome} — Medicina Interna, Área C`));
}
for (const setor of SETORES.filter((s) => s !== 'Outro')) {
  const ev = filtrarEventosSector(dados.eventos, setor, true);
  const slug = slugSector(setor);
  writeFileSync(join(dirIcs, `sector-${slug}.ics`), gerarIcs(ev, `Área C · ${setor} (+ sessões gerais) — Medicina Interna`));
}
const tagsUsadas = [...new Set(dados.eventos.filter((e) => e.estado !== 'cancelada').flatMap((e) => e.tags || []))].sort((a, b) => a.localeCompare(b, 'pt-PT'));
const temasActuais = new Set();
for (const tg of tagsUsadas) {
  const ev = dados.eventos.filter((e) => (e.tags || []).includes(tg));
  const slug = slugSector(tg).toLowerCase();
  const nome = `tema-${slug}.ics`;
  temasActuais.add(nome);
  writeFileSync(join(dirIcs, nome), gerarIcs(ev, `Área C · ${tg} — Medicina Interna`));
}
for (const f of readdirSync(dirIcs)) {
  if (/^tema-.*\.ics$/.test(f) && !temasActuais.has(f)) {
    unlinkSync(join(dirIcs, f));
  }
}
console.log(`Calendários .ics gerados em ${dirIcs} (${tagsUsadas.length} tema(s))`);
