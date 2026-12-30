// Leitura e escrita partilhada dos dados em Esquema v2 particionado por ano.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { migrarParaV2, particionarDadosV2, reunirDadosV2, validarDados } from '../actividades/js/regras.js';

export function carregarDadosV2(dirData) {
  const indexPath = join(dirData, 'index.json');
  if (existsSync(indexPath)) {
    const index = JSON.parse(readFileSync(indexPath, 'utf8'));
    if (index?.versao === 2 && index?.ficheiros) {
      const config = JSON.parse(readFileSync(join(dirData, index.ficheiros.config), 'utf8'));
      const equipa = JSON.parse(readFileSync(join(dirData, index.ficheiros.equipa), 'utf8'));
      const anosLista = Object.values(index.ficheiros.anos || {}).map((p) =>
        JSON.parse(readFileSync(join(dirData, p), 'utf8')),
      );
      return reunirDadosV2({ index, config, equipa, anosLista });
    }
  }
  const fallback = JSON.parse(readFileSync(join(dirData, 'actividades.json'), 'utf8'));
  return migrarParaV2(fallback);
}

export function gravarDadosV2(dirData, dados) {
  const v2 = migrarParaV2(dados);
  const erros = validarDados(v2);
  if (erros.length) {
    throw new Error(`Dados inválidos ao gravar Esquema v2:\n${erros.join('\n')}`);
  }
  const part = particionarDadosV2(v2);
  const dirAnos = join(dirData, 'anos');
  mkdirSync(dirAnos, { recursive: true });
  writeFileSync(join(dirData, 'index.json'), JSON.stringify(part.index, null, 2) + '\n');
  writeFileSync(join(dirData, 'config.json'), JSON.stringify(part.config, null, 2) + '\n');
  writeFileSync(join(dirData, 'equipa.json'), JSON.stringify(part.equipa, null, 2) + '\n');
  const anosValidos = new Set();
  for (const [ano, obj] of part.anos) {
    const nome = `${ano}.json`;
    anosValidos.add(nome);
    writeFileSync(join(dirAnos, nome), JSON.stringify(obj, null, 2) + '\n');
  }
  for (const f of readdirSync(dirAnos)) {
    if (/^\d{4}\.json$/.test(f) && !anosValidos.has(f)) {
      unlinkSync(join(dirAnos, f));
    }
  }
  writeFileSync(join(dirData, 'actividades.json'), JSON.stringify(part.combinado, null, 2) + '\n');
  return part;
}
