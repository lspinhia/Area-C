// Testes das regras: node --test ferramentas/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { feriados, gerarAno, moverExterna, registarRemovida, pascoa, iso, urlSegura, validarDados, fundirDados } from '../actividades/js/regras.js';

const dados = JSON.parse(readFileSync(new URL('../actividades/data/actividades.json', import.meta.url), 'utf8'));

test('Páscoa e feriados móveis de 2027', () => {
  assert.equal(iso(pascoa(2027)), '2027-03-28');
  const f = feriados(2027);
  const datas = f.map((x) => x.data);
  for (const d of ['2027-03-26', '2027-03-28', '2027-05-27', '2027-06-10', '2027-12-25']) assert.ok(datas.includes(d), d);
});

test('gerar 2027 em vazio: terças clínicas, 2.ª terça externa, última sexta mensal', () => {
  const { novas } = gerarAno(2027, { ...dados.configuracao, datasRemovidas: [] }, []);
  const por = (t) => novas.filter((e) => e.tipo === t);
  assert.ok(por('externa').every((e) => new Date(`${e.data}T12:00`).getDay() === 2));
  assert.ok(por('clinica').every((e) => new Date(`${e.data}T12:00`).getDay() === 2));
  assert.ok(por('mensal').every((e) => new Date(`${e.data}T12:00`).getDay() === 5));
  assert.equal(por('externa').length, 12);
  assert.ok(!novas.some((e) => e.data === '2027-06-13'), 'sem sessões a 13 de Junho');
});

test('regerar 2027 com os dados reais não repõe sessões apagadas', () => {
  assert.equal(gerarAno(2027, dados.configuracao, dados.eventos).novas.length, 0);
});

test('registarRemovida impede a reposição', () => {
  const cfg = { ...dados.configuracao, datasRemovidas: [] };
  const base = gerarAno(2028, cfg, []).novas;
  const alvo = base.find((e) => e.tipo === 'clinica');
  registarRemovida(cfg, alvo);
  const de_novo = gerarAno(2028, cfg, []).novas;
  assert.ok(!de_novo.some((e) => e.data === alvo.data && e.tipo === 'clinica'));
  assert.equal(de_novo.length, base.length - 1);
});

test('moverExterna troca as sessões e mantém o sector da clínica deslocada', () => {
  const ext = dados.eventos.find((e) => e.tipo === 'externa');
  const ant = ext.data;
  const alvo = dados.eventos.find((e) => e.tipo === 'clinica' && e.data > ant && e.setorResponsavel);
  const res = moverExterna(dados.eventos, ext.id, alvo.data, dados.configuracao);
  assert.equal(res.length, dados.eventos.length, 'nenhuma sessão é apagada');
  const movida = res.find((e) => e.tipo === 'clinica' && e.data === ant);
  assert.equal(movida?.setorResponsavel, alvo.setorResponsavel);
  assert.ok(res.some((e) => e.tipo === 'externa' && e.data === alvo.data));
  assert.ok(!res.some((e) => e.tipo === 'clinica' && e.data === alvo.data && e.estado !== 'cancelada'));
});

test('urlSegura só aceita http, https e mailto', () => {
  for (const u of ['https://a.pt/x', 'http://a.pt', 'mailto:a@b.pt']) assert.ok(urlSegura(u), u);
  for (const u of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'abc', '']) assert.ok(!urlSegura(u), u);
});

test('validarDados recusa tipo desconhecido, ligação perigosa e estrutura inválida', () => {
  assert.deepEqual(validarDados(dados), []);
  assert.ok(validarDados({}).length);
  assert.ok(validarDados([]).length);
  const mau = structuredClone(dados);
  mau.eventos[0].tipo = 'inventado';
  assert.ok(validarDados(mau).some((e) => e.includes('tipo desconhecido')));
  const link = structuredClone(dados);
  link.eventos[0].ligacao = 'javascript:alert(1)';
  link.eventos[1].anexos = [{ nome: 'x', url: 'javascript:alert(1)' }];
  assert.equal(validarDados(link).length, 2);
  const dup = structuredClone(dados);
  dup.eventos.push(dup.eventos[0]);
  assert.ok(validarDados(dup).some((e) => e.startsWith('Id repetido')));
});

test('fundirDados junta alterações em actividades diferentes e assinala conflitos', () => {
  const base = structuredClone(dados);
  const [a, b, c] = base.eventos;
  const meu = structuredClone(base);
  meu.eventos.find((e) => e.id === a.id).titulo = 'MEU';
  meu.eventos = meu.eventos.filter((e) => e.id !== c.id); // apaguei c
  const deles = structuredClone(base);
  deles.eventos.find((e) => e.id === b.id).titulo = 'DELES';
  const r1 = fundirDados(base, meu, deles);
  assert.deepEqual(r1.conflitos, []);
  assert.equal(r1.dados.eventos.find((e) => e.id === a.id).titulo, 'MEU');
  assert.equal(r1.dados.eventos.find((e) => e.id === b.id).titulo, 'DELES');
  assert.ok(!r1.dados.eventos.some((e) => e.id === c.id));
  // a mesma actividade alterada dos dois lados: prevalece a minha, com conflito
  deles.eventos.find((e) => e.id === a.id).titulo = 'OUTRO';
  const r2 = fundirDados(base, meu, deles);
  assert.deepEqual(r2.conflitos, [a.id]);
  assert.equal(r2.dados.eventos.find((e) => e.id === a.id).titulo, 'MEU');
  // actividade nova de cada lado
  const novoMeu = { ...a, id: 'visita-x', titulo: 'novo meu' };
  const novoDeles = { ...a, id: 'visita-y', titulo: 'novo deles' };
  meu.eventos.push(novoMeu);
  deles.eventos.push(novoDeles);
  const r3 = fundirDados(base, meu, deles);
  assert.ok(r3.dados.eventos.some((e) => e.id === 'visita-x') && r3.dados.eventos.some((e) => e.id === 'visita-y'));
});
