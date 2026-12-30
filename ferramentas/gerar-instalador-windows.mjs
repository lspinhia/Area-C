// Prepara a pasta do instalador para Windows (Instalar.bat + Instalar.ps1 + aplicação + ícone + leia-me).
// Uso: node ferramentas/gerar-instalador-windows.mjs <pasta-de-saída>
// Depois basta comprimir a pasta: (cd <pasta> && zip -r Instalador-Windows.zip .)
// Os ficheiros de texto saem com fins de linha do Windows (CRLF); o .ps1 com BOM UTF-8, que o Windows PowerShell 5.1 exige
// para ler correctamente as letras acentuadas.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const aqui = dirname(fileURLToPath(import.meta.url));
const saida = resolve(process.argv[2] || 'dist/instalador-windows');
rmSync(saida, { recursive: true, force: true });
mkdirSync(saida, { recursive: true });

const crlf = (t) => t.replace(/\r?\n/g, '\r\n');
const origem = join(aqui, 'instalador-windows');

writeFileSync(join(saida, 'Instalar.bat'), crlf(readFileSync(join(origem, 'Instalar.bat'), 'latin1')), 'latin1');
writeFileSync(join(saida, 'Instalar.ps1'), '\uFEFF' + crlf(readFileSync(join(origem, 'Instalar.ps1'), 'utf8')), 'utf8');
writeFileSync(join(saida, 'LEIA-ME.txt'), '\uFEFF' + crlf(readFileSync(join(origem, 'LEIA-ME.txt'), 'utf8')), 'utf8');
copyFileSync(join(aqui, '..', 'aplicacao', 'src-tauri', 'icons', 'icon.ico'), join(saida, 'icone.ico'));
execFileSync(process.execPath, [join(aqui, 'gerar-autonomo.mjs'), saida], { stdio: 'inherit' });
console.log(`Instalador para Windows preparado em ${saida}`);
