// Migra actividades/data/actividades.json para o Esquema v2 particionado por ano.
// Cria index.json, config.json, equipa.json e anos/<YYYY>.json, mantendo actividades.json sincronizado.
// Uso: node ferramentas/migrar-v2.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrarParaV2, particionarDadosV2, validarDados } from '../actividades/js/regras.js';

const dirData = join(dirname(fileURLToPath(import.meta.url)), '..', 'actividades', 'data');
const ficheiro = join(dirData, 'actividades.json');
const original = JSON.parse(readFileSync(ficheiro, 'utf8'));
const v2 = migrarParaV2(original);
const erros = validarDados(v2);
if (erros.length) {
  console.error('Erros após migração:\n' + erros.join('\n'));
  process.exit(1);
}
const part = particionarDadosV2(v2);
mkdirSync(join(dirData, 'anos'), { recursive: true });
writeFileSync(join(dirData, 'index.json'), JSON.stringify(part.index, null, 2) + '\n');
writeFileSync(join(dirData, 'config.json'), JSON.stringify(part.config, null, 2) + '\n');
writeFileSync(join(dirData, 'equipa.json'), JSON.stringify(part.equipa, null, 2) + '\n');
for (const [ano, obj] of part.anos) {
  writeFileSync(join(dirData, 'anos', `${ano}.json`), JSON.stringify(obj, null, 2) + '\n');
}
writeFileSync(ficheiro, JSON.stringify(part.combinado, null, 2) + '\n');
console.log(`Migrado para Esquema v2: ${part.combinado.eventos.length} eventos, ${part.combinado.equipa.length} membros, anos: ${part.index.anos.join(', ')}.`);
