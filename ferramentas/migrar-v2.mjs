// Migra actividades/data/actividades.json para o Esquema v2 particionado por ano.
// Cria index.json, config.json, equipa.json e anos/<YYYY>.json, mantendo actividades.json sincronizado.
// Uso: node ferramentas/migrar-v2.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gravarDadosV2 } from './ler-dados.mjs';

const dirData = join(dirname(fileURLToPath(import.meta.url)), '..', 'actividades', 'data');
const ficheiro = join(dirData, 'actividades.json');
const original = JSON.parse(readFileSync(ficheiro, 'utf8'));
const part = gravarDadosV2(dirData, original);
console.log(`Migrado para Esquema v2: ${part.combinado.eventos.length} eventos, ${part.combinado.equipa.length} membros, anos: ${part.index.anos.join(', ')}.`);
