// Gera as sessões periódicas de um ano e actualiza todas as partições do Esquema v2.
// Uso: node ferramentas/gerar-ano.mjs 2028
import { fileURLToPath } from 'node:url';
import { gerarAno, ordenar } from '../actividades/js/regras.js';
import { carregarDadosV2, gravarDadosV2 } from './ler-dados.mjs';

const dirData = fileURLToPath(new URL('../actividades/data/', import.meta.url));
const ano = Number(process.argv[2]);
if (!ano) {
  console.error('Indique o ano, por exemplo: node ferramentas/gerar-ano.mjs 2028');
  process.exit(1);
}
const dados = carregarDadosV2(dirData);
const { novas, avisos } = gerarAno(ano, dados.configuracao, dados.eventos);
dados.eventos = [...dados.eventos, ...novas].sort(ordenar);
dados.actualizado = new Date().toISOString();
const part = gravarDadosV2(dirData, dados);
console.log(`${novas.length} sessões geradas para ${ano}. Anos no índice v2: ${part.index.anos.join(', ')}.`);
for (const a of avisos) console.log('  · ' + a);
