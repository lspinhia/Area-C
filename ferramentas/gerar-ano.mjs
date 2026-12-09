// Gera as sessões periódicas de um ano e acrescenta-as ao ficheiro de dados.
// Uso: node ferramentas/gerar-ano.mjs 2028
import { readFileSync, writeFileSync } from 'node:fs';
import { gerarAno, ordenar } from '../actividades/js/regras.js';

const ficheiro = new URL('../actividades/data/actividades.json', import.meta.url);
const ano = Number(process.argv[2]);
if (!ano) {
  console.error('Indique o ano, por exemplo: node ferramentas/gerar-ano.mjs 2028');
  process.exit(1);
}
const dados = JSON.parse(readFileSync(ficheiro, 'utf8'));
const { novas, avisos } = gerarAno(ano, dados.configuracao, dados.eventos);
dados.eventos = [...dados.eventos, ...novas].sort(ordenar);
dados.actualizado = new Date().toISOString();
writeFileSync(ficheiro, JSON.stringify(dados, null, 2) + '\n');
console.log(`${novas.length} sessões geradas para ${ano}.`);
for (const a of avisos) console.log('  · ' + a);
