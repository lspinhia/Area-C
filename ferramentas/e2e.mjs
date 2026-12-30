// Testes E2E de fumo e layout (Playwright) para desktop e telemóvel.
// Requer Playwright instalado (executado automaticamente em .github/workflows/e2e.yml).
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { extname, join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'actividades');
const outDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'e2e-shots');
mkdirSync(outDir, { recursive: true });
const appJsSrc = readFileSync(join(raiz, 'js', 'app.js'), 'utf8');
const versaoEsperada = appJsSrc.match(/const VERSAO_APP = '([^']+)'/)?.[1];
assert.ok(versaoEsperada, 'VERSAO_APP deve existir em app.js');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
};

const srv = createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let alvo = join(raiz, urlPath === '/' ? 'index.html' : urlPath);
  if (!alvo.startsWith(raiz) || !existsSync(alvo)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': MIME[extname(alvo)] || 'application/octet-stream' });
  res.end(readFileSync(alvo));
});

await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;
const baseUrl = `http://127.0.0.1:${port}/`;

const browser = await chromium.launch();
try {
  // --- Desktop ---
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const page = await ctx.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') erros.push(`console: ${m.text()}`); });

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  const versaoTxt = await page.locator('#rodape-versao').textContent();
  assert.ok((versaoTxt || '').includes(versaoEsperada), `Versão esperada ${versaoEsperada}, obtida: ${versaoTxt}`);
  const copyTxt = await page.locator('#rodape-copyright').textContent();
  assert.ok((copyTxt || '').includes('Desenvolvido com o Claude Code e Google Antigravity'), 'Rodapé deve conter créditos de desenvolvimento');
  const h1Txt = await page.locator('.marca h1').textContent();
  assert.ok((h1Txt || '').startsWith('Área C'), `Título deve começar por Área C, obtido: ${h1Txt}`);
  await page.screenshot({ path: join(outDir, 'desktop-inicio.png') });

  // Selector de tema na barra superior (incl. Intermédio)
  await page.locator('#btn-tema').click(); // auto -> claro
  await page.locator('#btn-tema').click(); // claro -> intermedio
  const modoIntermedio = await page.evaluate(() => document.documentElement.dataset.modo);
  assert.equal(modoIntermedio, 'intermedio', 'Deve activar o tema intermédio');
  await page.screenshot({ path: join(outDir, 'desktop-inicio-intermedio.png') });
  await page.locator('#btn-tema').click(); // intermedio -> escuro
  await page.locator('#btn-tema').click(); // escuro -> auto

  // Definições em abas (sem Geral) + esquema de cores no tema Intermédio
  await page.goto(`${baseUrl}#definicoes`, { waitUntil: 'networkidle' });
  const subAbas = await page.locator('.subsep a').allTextContents();
  assert.deepEqual(subAbas.map((t) => t.trim()), ['Aparência', 'O meu perfil e sector', 'Calendários (.ics)', 'Dados e ferramentas']);
  assert.ok(!subAbas.some((t) => /geral/i.test(t)), 'Não deve existir aba Geral');
  await page.locator('label.opcao:has(input[name="def-tema"][value="intermedio"])').click();
  await page.locator('label.opcao:has(input[name="def-esquema"][value="petroleo"])').click();
  const coresIntermedio = await page.evaluate(() => ({
    topoVar: getComputedStyle(document.documentElement).getPropertyValue('--topo').trim(),
    topoBg: getComputedStyle(document.querySelector('.topo')).backgroundColor,
  }));
  assert.equal(coresIntermedio.topoVar, '#0b5560', 'Variável --topo no tema Intermédio deve seguir o esquema Petróleo');
  assert.equal(coresIntermedio.topoBg, 'rgb(11, 85, 96)', 'Banner superior no tema Intermédio deve seguir o esquema Petróleo');
  await page.locator('label.opcao:has(input[name="def-esquema"][value="azul"])').click();
  await page.locator('label.opcao:has(input[name="def-tema"][value="escuro"])').click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.modo), 'escuro', 'Deve activar o tema escuro');
  await page.locator('label.opcao:has(input[name="def-tema"][value="auto"])').click();
  await page.screenshot({ path: join(outDir, 'desktop-definicoes.png') });

  // Acerca em 3 abas: Acerca, Manual e Evolução das versões
  await page.locator('.separadores a.sep-acerca').click();
  await page.waitForSelector('dl.tecnico');
  const acercaAbas = await page.locator('.subsep a').allTextContents();
  assert.deepEqual(acercaAbas.map((t) => t.trim()), ['Acerca', 'Manual', 'Evolução das versões']);
  const acercaTxt = await page.locator('#conteudo').textContent();
  assert.ok((acercaTxt || '').includes('Manual do Utilizador (PDF)'), 'Acerca deve disponibilizar o Manual em PDF');
  assert.ok((acercaTxt || '').includes('Desenvolvido com o Claude Code e Google Antigravity'), 'Acerca deve conter créditos de desenvolvimento');
  await page.screenshot({ path: join(outDir, 'desktop-acerca.png') });
  await page.goto(`${baseUrl}#acerca/manual`, { waitUntil: 'networkidle' });
  assert.ok(((await page.locator('#conteudo').textContent()) || '').includes('Manual do Utilizador (PDF)'), 'Aba Manual deve apresentar o PDF');
  await page.goto(`${baseUrl}#acerca/versoes`, { waitUntil: 'networkidle' });
  const versoesTxt = (await page.locator('#conteudo').textContent()) || '';
  assert.ok(versoesTxt.includes(`v${versaoEsperada}`) && versoesTxt.includes('v2.0.0') && versoesTxt.includes('v1.0.0'), 'Aba Evolução das versões deve listar histórico completo');
  await page.screenshot({ path: join(outDir, 'desktop-acerca-versoes.png') });

  // Calendário (Mês, Semana e Ano)
  await page.goto(`${baseUrl}#calendario`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.mes');
  await page.screenshot({ path: join(outDir, 'desktop-calendario.png') });
  await page.locator('button[data-modo="semana"]').click();
  await page.waitForSelector('.semana');
  await page.locator('button[data-modo="ano"]').click();
  await page.waitForSelector('.cal-ano-grelha');
  await page.screenshot({ path: join(outDir, 'desktop-calendario-ano.png') });

  // Separador de tipo: ordenação clicável e filtro Por preparar
  await page.goto(`${baseUrl}#clinica`, { waitUntil: 'networkidle' });
  await page.locator('button[data-ordenar="titulo"]').click();
  await page.locator('button[data-toggle-por-preparar]').click();
  await page.locator('button[data-toggle-por-preparar]').click();

  // Diálogo Detalhe: abertura e fecho no backdrop
  await page.locator('tbody tr.clicavel').first().click();
  await page.waitForSelector('#dialogo[open]');
  await page.mouse.click(10, 10);
  await page.waitForSelector('#dialogo:not([open])', { state: 'attached' });

  // Pesquisa global insensível a acentos
  await page.keyboard.press('/');
  await page.fill('#paleta-q', 'sessao');
  await page.waitForSelector('.paleta-item');
  await page.locator('#dialogo .fechar').click();
  await page.waitForSelector('#dialogo:not([open])', { state: 'attached' });

  // Modo de edição: activar, edição rápida, desfazer e sair
  await page.goto(`${baseUrl}#definicoes/ferramentas`, { waitUntil: 'networkidle' });
  await page.locator('#btn-modo-edicao').click();
  await page.waitForSelector('body.edicao');
  await page.goto(`${baseUrl}#clinica`, { waitUntil: 'networkidle' });
  await page.locator('[data-edicao-rapida]').first().click();
  await page.waitForSelector('[data-form-rapido]');
  await page.fill('[data-form-rapido] input[name="titulo"]', 'Teste E2E');
  await page.locator('[data-form-rapido] button.btn-primario').click();
  await page.waitForSelector('#faixa-rascunho:not([hidden])');
  await page.locator('[data-desfazer]').first().click();
  await page.goto(`${baseUrl}#definicoes/ferramentas`, { waitUntil: 'networkidle' });
  await page.locator('#btn-modo-edicao').click();
  await page.waitForSelector('body:not(.edicao)');

  // Verifica contraste de texto no tema Intermédio (chips em fundo branco e rótulo Ano em fundo escuro)
  await page.goto(`${baseUrl}#definicoes`, { waitUntil: 'networkidle' });
  await page.locator('label.opcao:has(input[name="def-tema"][value="intermedio"])').click();
  await page.goto(`${baseUrl}#calendario`, { waitUntil: 'networkidle' });
  await page.locator('button[data-modo="mes"]').click();
  await page.waitForSelector('.mes');
  const corChip = await page.evaluate(() => getComputedStyle(document.querySelector('main > .barra label.chip')).color);
  assert.equal(corChip, 'rgb(27, 36, 48)', 'Chips de filtro no tema Intermédio devem ter texto escuro sobre fundo branco');
  await page.goto(`${baseUrl}#estatisticas`, { waitUntil: 'networkidle' });
  const corLabelAno = await page.evaluate(() => getComputedStyle(document.querySelector('main > .cabecalho-sep .barra label')).color);
  assert.equal(corLabelAno, 'rgb(211, 220, 231)', 'Rótulo Ano em Estatísticas no tema Intermédio deve ter texto claro sobre fundo escuro');
  await page.goto(`${baseUrl}#definicoes`, { waitUntil: 'networkidle' });
  await page.locator('label.opcao:has(input[name="def-tema"][value="auto"])').click();

  // Arquivo, Estatísticas, Kiosk
  await page.goto(`${baseUrl}#arquivo`, { waitUntil: 'networkidle' });
  await page.goto(`${baseUrl}#estatisticas`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: join(outDir, 'desktop-estatisticas.png') });
  await page.goto(`${baseUrl}#kiosk`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.kiosk-ecra');
  await page.screenshot({ path: join(outDir, 'desktop-kiosk.png') });

  assert.deepEqual(erros, [], `Erros no desktop: ${erros.join('; ')}`);
  await ctx.close();

  // --- Mobile ---
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mpage = await mctx.newPage();
  const merros = [];
  mpage.on('pageerror', (e) => merros.push(`pageerror: ${e.message}`));
  await mpage.goto(baseUrl, { waitUntil: 'networkidle' });
  const overflow = await mpage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  assert.equal(overflow, false, 'Não deve haver overflow horizontal no telemóvel (Início)');
  await mpage.screenshot({ path: join(outDir, 'mobile-inicio.png') });
  assert.deepEqual(merros, [], `Erros no mobile: ${merros.join('; ')}`);
  await mctx.close();

  console.log('E2E Playwright passou sem erros (desktop + mobile).');
} finally {
  await browser.close();
  srv.close();
}
