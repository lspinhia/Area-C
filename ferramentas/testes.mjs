// Testes das regras: node --test ferramentas/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  feriados, gerarAno, moverExterna, conflitoMesmoDia, duplicadas, idLivre, registarRemovida,
  pascoa, iso, urlSegura, validarDados, fundirDados, resumoAlteracoes, sessoesDoParticipante,
  prontidaoEvento, distribuirRotacao, normalizarNome, detetarNomesSemelhantes,
  unificarNomeParticipante, filtrarEventosSector, diferencasEvento,
  formatarResumoSemana, formatarPedidoTema, slugSector, correspondePesquisa, dataIsoValida, horaValida,
  migrarParaV2, particionarDadosV2, reunirDadosV2, verificarDadosDoentes, coberturaCurricular,
  normalizarCoi, formatarUrlReferencia, equidadeEquipa, gerarDatasSerie,
  urlPedidoTemaMailto, formatarProgramaMarkdown,
} from '../actividades/js/regras.js';
import { carregarDadosV2, gravarDadosV2 } from './ler-dados.mjs';
import { gerarIcs, urlGoogleCalendar, urlOutlookCalendar } from '../actividades/js/ics.js';
import { qrMatriz, qrSvg } from '../actividades/js/qr.js';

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

test('moverExterna mantém os ids (calendários e junções continuam a reconhecer a sessão)', () => {
  const ext = dados.eventos.find((e) => e.tipo === 'externa');
  const alvo = dados.eventos.find((e) => e.tipo === 'clinica' && e.data > ext.data);
  const antes = dados.eventos.map((e) => e.id).sort();
  const res = moverExterna(dados.eventos, ext.id, alvo.data, dados.configuracao);
  assert.deepEqual(res.map((e) => e.id).sort(), antes, 'os ids são os mesmos');
  assert.equal(res.find((e) => e.id === ext.id).data, alvo.data);
  assert.deepEqual(validarDados({ ...dados, eventos: res }), []);
  assert.deepEqual(duplicadas(res), []);
  // Mover e voltar atrás repõe as datas originais
  const volta = moverExterna(res, ext.id, ext.data, dados.configuracao);
  const porId = (l) => Object.fromEntries(l.map((e) => [e.id, e.data]));
  assert.deepEqual(porId(volta), porId(dados.eventos));
  // Regerar o ano não repõe sessões depois de uma troca
  assert.equal(gerarAno(2027, dados.configuracao, res).novas.length, 0);
});

test('moverExterna não cria ids repetidos nem aceita duas externas no mesmo dia', () => {
  const exts = dados.eventos.filter((e) => e.tipo === 'externa');
  assert.throws(() => moverExterna(dados.eventos, exts[0].id, exts[1].data, dados.configuracao), /externa nesse dia/);
  assert.equal(idLivre([{ id: 'a' }, { id: 'a-2' }], 'a'), 'a-3');
  assert.equal(idLivre([{ id: 'a' }], 'b'), 'b');
});

test('sessões do mesmo tipo no mesmo dia: detecção e excepções', () => {
  assert.deepEqual(duplicadas(dados.eventos), [], 'os dados reais não têm repetidas');
  const clin = dados.eventos.find((e) => e.tipo === 'clinica');
  const nova = { ...clin, id: 'x1' };
  assert.equal(conflitoMesmoDia(dados.eventos, nova)?.id, clin.id);
  assert.equal(conflitoMesmoDia(dados.eventos, clin, clin.id), undefined, 'ignora-se a si própria');
  assert.equal(conflitoMesmoDia(dados.eventos, { ...nova, estado: 'cancelada' }), undefined, 'cancelada não conta');
  const canc = dados.eventos.map((e) => (e.id === clin.id ? { ...e, estado: 'cancelada' } : e));
  assert.equal(conflitoMesmoDia(canc, nova), undefined, 'a outra cancelada não conta');
  assert.equal(duplicadas([...dados.eventos, nova]).length, 1);
  // Visitas: por enfermaria
  const v = { id: 'v1', tipo: 'visita', data: '2027-02-02', estado: 'planeada', enfermaria: '1-D' };
  assert.equal(conflitoMesmoDia([v], { ...v, id: 'v2', enfermaria: '2-A' }), undefined);
  assert.equal(conflitoMesmoDia([v], { ...v, id: 'v3' })?.id, 'v1');
  // A externa e a clínica nunca coincidem (quando ocorre uma, não ocorre a outra)
  assert.equal(conflitoMesmoDia(dados.eventos, { ...clin, id: 'x3', tipo: 'externa' })?.id, clin.id);
  assert.equal(conflitoMesmoDia(dados.eventos, { ...clin, id: 'x4', tipo: 'externa', estado: 'cancelada' }), undefined);
  // Tipos diferentes no mesmo dia são permitidos
  assert.equal(conflitoMesmoDia(dados.eventos, { ...clin, id: 'x2', tipo: 'caml' }), undefined);
});

test('resumoAlteracoes detecta novas, alteradas, eliminadas e configuração', () => {
  const base = structuredClone(dados);
  const actual = structuredClone(dados);
  actual.eventos[0].titulo = 'Tema actualizado';
  const removida = actual.eventos.pop();
  const nova = { ...base.eventos[0], id: 'visita-nova-teste', tipo: 'visita', enfermaria: 'Medicina 1-D' };
  actual.eventos.push(nova);
  actual.configuracao.pausas = [{ inicio: '2027-08-01', fim: '2027-08-15', nome: 'Verão' }];
  const r = resumoAlteracoes(base, actual);
  assert.deepEqual(r.adicionadas.map((e) => e.id), ['visita-nova-teste']);
  assert.deepEqual(r.alteradas.map((e) => e.id), [base.eventos[0].id]);
  assert.deepEqual(r.eliminadas.map((e) => e.id), [removida.id]);
  assert.equal(r.configAlterada, true);
  assert.equal(resumoAlteracoes(base, base).configAlterada, false);
});

test('gerarIcs inclui lembrete VALARM apenas em sessões activas', () => {
  const activa = { ...dados.eventos[0], id: 'teste-activa', estado: 'planeada', titulo: 'Insuficiência cardíaca' };
  const cancelada = { ...dados.eventos[0], id: 'teste-cancelada', estado: 'cancelada', titulo: 'Cancelada' };
  const ics = gerarIcs([activa, cancelada]);
  assert.equal((ics.match(/BEGIN:VALARM/g) || []).length, 1);
  assert.ok(ics.includes('TRIGGER:-PT30M'));
  assert.ok(ics.includes('END:VALARM'));
});

test('qrMatriz e qrSvg geram QR ISO válido para URLs da aplicação', () => {
  const m1 = qrMatriz('https://lspinhia.github.io/Area-C/'); // 34 bytes → versão 3
  assert.equal(m1.versao, 3);
  assert.equal(m1.tamanho, 29);
  assert.equal(m1.modulos.length, 29);
  // Módulo escuro obrigatório: (4 * versao + 9, 8)
  assert.equal(m1.modulos[4 * m1.versao + 9][8], 1);
  // Cantos dos 3 padrões finder
  for (const [r, c] of [[0, 0], [0, m1.tamanho - 7], [m1.tamanho - 7, 0]]) {
    assert.equal(m1.modulos[r][c], 1);
    assert.equal(m1.modulos[r + 3][c + 3], 1);
    assert.equal(m1.modulos[r + 1][c + 1], 0);
  }
  const m2 = qrMatriz('https://lspinhia.github.io/Area-C/#ev/externa-2027-01-12'); // 56 bytes → versão 4
  assert.equal(m2.versao, 4);
  assert.equal(m2.tamanho, 33);
  assert.equal(m2.modulos[4 * m2.versao + 9][8], 1);
  const svg = qrSvg('https://lspinhia.github.io/Area-C/', { tamanhoPx: 120, rotulo: 'Teste QR' });
  assert.ok(svg.startsWith('<svg class="qr-svg"'));
  assert.ok(svg.includes('viewBox="0 0 37 37"'));
  assert.ok(svg.includes('aria-label="Teste QR"'));
  assert.throws(() => qrMatriz('x'.repeat(280)), /demasiado longo/);
});

test('sessoesDoParticipante agrupa orador e moderador, filtra por ano e exclui canceladas', () => {
  const base = dados.eventos[0];
  const evs = [
    { ...base, id: 'p1', data: '2027-02-01', estado: 'realizada', oradores: [{ nome: 'Ana Silva', grau: 'Especialista' }], moderador: '' },
    { ...base, id: 'p2', data: '2027-03-01', estado: 'planeada', oradores: [], moderador: 'ana silva' },
    { ...base, id: 'p3', data: '2027-04-01', estado: 'realizada', oradores: [{ nome: 'Ana Silva', grau: 'Especialista' }], moderador: 'Ana Silva' },
    { ...base, id: 'p4', data: '2027-05-01', estado: 'cancelada', oradores: [{ nome: 'Ana Silva', grau: 'Especialista' }], moderador: '' },
    { ...base, id: 'p5', data: '2028-01-10', estado: 'planeada', oradores: [{ nome: 'Ana Silva', grau: 'Especialista' }], moderador: '' },
  ];
  const r2027 = sessoesDoParticipante(evs, 'Ana Silva', 2027);
  assert.equal(r2027.todas.length, 3);
  assert.equal(r2027.apresentacoes, 2);
  assert.equal(r2027.moderacoes, 2);
  assert.equal(r2027.grau, 'Especialista');
  assert.deepEqual(r2027.todas[2].papeis, ['Orador', 'Moderador']);
  const rTodos = sessoesDoParticipante(evs, 'Ana Silva', null);
  assert.equal(rTodos.todas.length, 4);
});

test('validarDados aceita tags, resumo e equipa válidos e recusa inválidos', () => {
  const ok = structuredClone(dados);
  ok.eventos[0].tags = ['Cardiologia', 'Guidelines'];
  ok.eventos[0].resumo = 'Pontos-chave educativos.';
  ok.equipa = [{ nome: 'João Silva', grau: 'Especialista', setor: '1-D' }];
  assert.deepEqual(validarDados(ok), []);

  const mau = structuredClone(ok);
  mau.eventos[0].tags = [123];
  mau.eventos[0].resumo = 42;
  mau.equipa = [{ nome: '' }];
  const erros = validarDados(mau);
  assert.equal(erros.length, 3);
});

test('prontidaoEvento calcula progresso e campos em falta', () => {
  const incompleta = { id: 'c1', tipo: 'clinica', estado: 'planeada', titulo: '', oradores: [], setorResponsavel: '', local: '', ligacao: '' };
  const p1 = prontidaoEvento(incompleta);
  assert.equal(p1.feitos, 0);
  assert.equal(p1.total, 4);
  assert.equal(p1.pct, 0);

  const completaExt = { id: 'e1', tipo: 'externa', estado: 'planeada', titulo: 'Tema', oradores: [{ nome: 'Ana' }], local: 'Sala A', patrocinador: 'X', declaracaoConflitos: true };
  const p2 = prontidaoEvento(completaExt);
  assert.equal(p2.feitos, 5);
  assert.equal(p2.total, 5);
  assert.equal(p2.pct, 100);
  assert.deepEqual(p2.emFalta, []);
});

test('distribuirRotacao atribui sectores equilibradamente sem mexer nos já atribuídos', () => {
  const evs = [
    { id: 'c1', tipo: 'clinica', data: '2028-01-04', inicio: '12:00', fim: '13:00', estado: 'planeada', setorResponsavel: '1-D' },
    { id: 'c2', tipo: 'clinica', data: '2028-01-11', inicio: '12:00', fim: '13:00', estado: 'planeada', setorResponsavel: '' },
    { id: 'c3', tipo: 'clinica', data: '2028-01-18', inicio: '12:00', fim: '13:00', estado: 'planeada', setorResponsavel: '' },
    { id: 'c4', tipo: 'clinica', data: '2028-01-25', inicio: '12:00', fim: '13:00', estado: 'planeada', setorResponsavel: '' },
    { id: 'c5', tipo: 'clinica', data: '2028-02-01', inicio: '12:00', fim: '13:00', estado: 'cancelada', setorResponsavel: '' },
  ];
  const { eventos, atribuicoes } = distribuirRotacao(evs, 2028, ['1-D', '2-A', '2-C', 'UCIMI']);
  assert.equal(atribuicoes.length, 3);
  assert.deepEqual(atribuicoes.map((a) => a.setor), ['2-A', '2-C', 'UCIMI']);
  assert.equal(eventos.find((e) => e.id === 'c1').setorResponsavel, '1-D');
  assert.equal(eventos.find((e) => e.id === 'c5').setorResponsavel, '');
});

test('normalizarNome, detetarNomesSemelhantes e unificarNomeParticipante', () => {
  assert.equal(normalizarNome('Dra. Ana   Ferreira'), 'ana ferreira');
  assert.equal(normalizarNome('Prof. João Luís Silva'), 'joao luis silva');
  const evs = [
    { id: '1', tipo: 'clinica', data: '2027-01-01', inicio: '12:00', fim: '13:00', estado: 'realizada', oradores: [{ nome: 'Dr. João Silva', grau: '' }], moderador: '' },
    { id: '2', tipo: 'clinica', data: '2027-01-08', inicio: '12:00', fim: '13:00', estado: 'realizada', oradores: [{ nome: 'Joao Silva', grau: 'Especialista' }], moderador: 'Dr. João Silva' },
  ];
  const grupos = detetarNomesSemelhantes(evs);
  assert.equal(grupos.length, 1);
  assert.equal(grupos[0].variantes.length, 2);
  const unif = unificarNomeParticipante(evs, ['Dr. João Silva', 'Joao Silva'], 'João Silva', 'Especialista');
  assert.equal(unif[0].oradores[0].nome, 'João Silva');
  assert.equal(unif[0].oradores[0].grau, 'Especialista');
  assert.equal(unif[1].moderador, 'João Silva');
});

test('filtrarEventosSector e slugSector', () => {
  assert.equal(slugSector('Coordenação'), 'Coordenacao');
  assert.equal(slugSector('1-D'), '1-D');
  const apenas1D = filtrarEventosSector(dados.eventos, '1-D', false);
  assert.ok(apenas1D.length > 0);
  assert.ok(apenas1D.every((e) => e.setorResponsavel === '1-D' || e.enfermaria === 'Medicina 1-D'));
  const comGerais = filtrarEventosSector(dados.eventos, '1-D', true);
  assert.ok(comGerais.some((e) => e.tipo === 'externa'));
  assert.ok(comGerais.some((e) => e.tipo === 'mensal'));
  assert.ok(comGerais.every((e) => e.tipo !== 'clinica' || e.setorResponsavel === '1-D'));
});

test('diferencasEvento detecta alterações campo-a-campo', () => {
  const a = { titulo: 'Antigo', estado: 'planeada', tags: ['Cardiologia'] };
  const b = { titulo: 'Novo', estado: 'realizada', tags: ['Cardiologia', 'Guidelines'] };
  const d = diferencasEvento(a, b);
  assert.deepEqual(d.map((x) => x.chave), ['titulo', 'estado', 'tags']);
  assert.equal(d[1].antes, 'Planeada');
  assert.equal(d[1].depois, 'Realizada');
});

test('formatarResumoSemana e formatarPedidoTema geram texto pronto a partilhar', () => {
  const evs = [
    { id: 'c1', tipo: 'clinica', data: '2027-01-19', inicio: '12:00', fim: '13:00', estado: 'planeada', titulo: '', setorResponsavel: '1-D', oradores: [] },
  ];
  const resumo = formatarResumoSemana(evs, '2027-01-18', '2027-01-24');
  assert.ok(resumo.includes('Agenda Formativa'));
  assert.ok(resumo.includes('Sessão Clínica (1-D)'));
  const pedido = formatarPedidoTema(evs[0]);
  assert.ok(pedido.includes('tema e orador(es)'));
  assert.ok(pedido.includes('#ev/c1'));
});

test('gerarAno não falha quando ajuste por feriado cai em período de pausa', () => {
  // Em Março de 2027, a última sexta é 2027-03-26 (Sexta-feira Santa) e recua para 2027-03-19.
  const cfg = {
    ...dados.configuracao,
    datasRemovidas: [],
    pausas: [{ inicio: '2027-03-18', fim: '2027-03-20', nome: 'Pausa teste' }],
  };
  const { novas, avisos } = gerarAno(2027, cfg, []);
  assert.ok(!novas.some((e) => e.tipo === 'mensal' && e.data.startsWith('2027-03-')));
  assert.ok(avisos.some((a) => a.includes('2027-03') && a.includes('pausa')));
});

test('validarDados recusa datas/horas impossíveis, oradores inválidos e pausas inválidas', () => {
  assert.equal(dataIsoValida('2027-02-28'), true);
  assert.equal(dataIsoValida('2027-02-31'), false);
  assert.equal(horaValida('12:30'), true);
  assert.equal(horaValida('25:99'), false);
  const mau = structuredClone(dados);
  mau.eventos[0].data = '2027-02-31';
  mau.eventos[0].inicio = '25:99';
  mau.eventos[1].oradores = ['texto-em-vez-de-objecto'];
  mau.configuracao.pausas = [{ inicio: '2027-08-20', fim: '2027-08-10', nome: 'Invertida' }];
  mau.configuracao.feriadosAdicionais = [{ data: '2027-13-01', nome: 'Inválido' }];
  const erros = validarDados(mau);
  assert.ok(erros.some((e) => e.includes('data inválida')));
  assert.ok(erros.some((e) => e.includes('hora inválida')));
  assert.ok(erros.some((e) => e.includes('orador inválida')));
  assert.ok(erros.some((e) => e.includes('fim anterior ao início')));
  assert.ok(erros.some((e) => e.includes('feriado adicional inválido')));
});

test('resumoAlteracoes detecta alterações apenas no directório de equipa', () => {
  const base = structuredClone(dados);
  const actual = structuredClone(dados);
  actual.equipa = [{ nome: 'Dra. Maria Costa', grau: 'Especialista', setor: '1-D' }];
  const r = resumoAlteracoes(base, actual);
  assert.equal(r.equipaAlterada, true);
  assert.equal(r.configAlterada, false);
  assert.equal(r.adicionadas.length + r.alteradas.length + r.eliminadas.length, 0);
});

test('moverExterna ignora clínica cancelada na data alvo e não duplica', () => {
  const ext = dados.eventos.find((e) => e.tipo === 'externa');
  const alvo = dados.eventos.find((e) => e.tipo === 'clinica' && e.data > ext.data);
  const comCanc = [
    ...dados.eventos,
    { ...alvo, id: 'clinica-canc-extra', estado: 'cancelada', setorResponsavel: 'UCIMI' },
  ];
  const res = moverExterna(comCanc, ext.id, alvo.data, dados.configuracao);
  assert.deepEqual(duplicadas(res), []);
  const naAntiga = res.find((e) => e.tipo === 'clinica' && e.data === ext.data && e.estado !== 'cancelada');
  assert.equal(naAntiga?.setorResponsavel, alvo.setorResponsavel);
});

test('correspondePesquisa é insensível a acentos e ignora nomes de chaves JSON', () => {
  const ev = {
    id: 'clinica-2027-03-16',
    tipo: 'clinica',
    data: '2027-03-16',
    inicio: '12:00',
    fim: '13:00',
    estado: 'planeada',
    titulo: 'Insuficiência Cardíaca',
    oradores: [{ nome: 'João Silva', grau: 'Especialista' }],
    setorResponsavel: 'Coordenação',
  };
  assert.equal(correspondePesquisa(ev, 'insuficiencia cardiaca'), true);
  assert.equal(correspondePesquisa(ev, 'joao coordenacao'), true);
  assert.equal(correspondePesquisa(ev, 'sessao clinica'), true);
  assert.equal(correspondePesquisa(ev, 'oradores'), false);
  assert.equal(correspondePesquisa(ev, 'setorResponsavel'), false);
});

test('qrMatriz suporta versões 6 a 10 (até 271 bytes) com BCH de versão', () => {
  const casos = [
    [120, 6, 41],
    [145, 7, 45],
    [180, 8, 49],
    [220, 9, 53],
    [271, 10, 57],
  ];
  for (const [len, vEsp, tamEsp] of casos) {
    const m = qrMatriz('a'.repeat(len));
    assert.equal(m.versao, vEsp, `len=${len}`);
    assert.equal(m.tamanho, tamEsp, `len=${len}`);
    assert.equal(m.modulos[4 * m.versao + 9][8], 1, `dark module v${vEsp}`);
    for (const [r, c] of [[0, 0], [0, tamEsp - 7], [tamEsp - 7, 0]]) {
      assert.equal(m.modulos[r][c], 1);
      assert.equal(m.modulos[r + 3][c + 3], 1);
      assert.equal(m.modulos[r + 1][c + 1], 0);
    }
  }
  // Verificar bits de versão v7 (0x07c94) e v10 (0x0a4d3)
  const m7 = qrMatriz('a'.repeat(145));
  for (let k = 0; k < 18; k++) {
    const bit = (0x07c94 >>> k) & 1;
    assert.equal(m7.modulos[m7.tamanho - 11 + (k % 3)][Math.floor(k / 3)], bit);
    assert.equal(m7.modulos[Math.floor(k / 3)][m7.tamanho - 11 + (k % 3)], bit);
  }
  const m10 = qrMatriz('a'.repeat(271));
  for (let k = 0; k < 18; k++) {
    const bit = (0x0a4d3 >>> k) & 1;
    assert.equal(m10.modulos[m10.tamanho - 11 + (k % 3)][Math.floor(k / 3)], bit);
    assert.equal(m10.modulos[Math.floor(k / 3)][m10.tamanho - 11 + (k % 3)], bit);
  }
});

test('migrarParaV2, particionarDadosV2 e reunirDadosV2 preservam dados e ligam IDs estáveis', () => {
  const v2 = migrarParaV2(dados);
  assert.equal(v2.versao, 2);
  assert.equal(v2.eventos.length, dados.eventos.length);
  assert.equal(v2.equipa.length, dados.equipa.length);
  assert.ok(v2.equipa.every((m) => typeof m.id === 'string' && m.id.startsWith('m-')));
  const part = particionarDadosV2(v2);
  assert.deepEqual(part.index.anos, [2027]);
  const reunido = reunirDadosV2({
    index: part.index,
    config: part.config,
    equipa: part.equipa,
    anosLista: [...part.anos.values()],
  });
  assert.deepEqual(validarDados(reunido), []);
  assert.equal(reunido.eventos.length, dados.eventos.length);
  assert.equal(reunido.equipa.length, dados.equipa.length);
});

test('verificarDadosDoentes detecta PII mas não bloqueia conteúdo clínico normal', () => {
  assert.equal(verificarDadosDoentes('Insuficiência cardíaca NYHA III: guidelines ESC 2026').length, 0);
  assert.ok(verificarDadosDoentes('Doente com SNS: 123456789').some((a) => a.motivo.includes('SNS')));
  assert.ok(verificarDadosDoentes('Processo 987654 analisado').some((a) => a.motivo.includes('processo')));
  assert.ok(verificarDadosDoentes('DN: 12/03/1954').some((a) => a.motivo.includes('nascimento')));
  assert.ok(verificarDadosDoentes('Contacto 912345678').some((a) => a.motivo.includes('telefónico')));
  assert.ok(verificarDadosDoentes('Caso da doente A. B.').some((a) => a.motivo.includes('Iniciais')));
});

test('distribuirRotacao v2 suporta pesos, bloqueios e Sessão Mensal', () => {
  const evs = [
    { id: 'c1', tipo: 'clinica', data: '2028-01-04', inicio: '12:00', fim: '13:00', estado: 'planeada', setorResponsavel: '' },
    { id: 'c2', tipo: 'clinica', data: '2028-01-11', inicio: '12:00', fim: '13:00', estado: 'planeada', setorResponsavel: '' },
    { id: 'c3', tipo: 'clinica', data: '2028-01-18', inicio: '12:00', fim: '13:00', estado: 'planeada', setorResponsavel: '' },
    { id: 'm1', tipo: 'mensal', data: '2028-01-28', inicio: '12:00', fim: '13:00', estado: 'planeada', areaResponsavel: '' },
  ];
  const rClin = distribuirRotacao(evs, 2028, ['1-D', '2-A'], '', {
    tipo: 'clinica',
    pesos: { '1-D': 2, '2-A': 1 },
    bloqueios: [{ inicio: '2028-01-01', fim: '2028-01-06', nome: 'Bloqueio 1-D', ambito: 'sector', alvo: '1-D' }],
  });
  assert.equal(rClin.atribuicoes[0].setor, '2-A', 'salta 1-D bloqueado no dia 4');
  assert.equal(rClin.atribuicoes[1].setor, '1-D');
  assert.equal(rClin.atribuicoes[2].setor, '1-D', 'peso 2 dá segunda sessão a 1-D antes de repetir 2-A');
  const rMens = distribuirRotacao(evs, 2028, ['Área A', 'Área B'], '', { tipo: 'mensal' });
  assert.equal(rMens.atribuicoes.length, 1);
  assert.equal(rMens.atribuicoes[0].setor, 'Área A');
});

test('COI checklist, referências DOI/PMID, cobertura curricular e deep links de calendário', () => {
  assert.equal(formatarUrlReferencia({ doi: '10.1056/NEJMoa2400001' }), 'https://doi.org/10.1056/NEJMoa2400001');
  assert.equal(formatarUrlReferencia({ doi: 'PMID: 38123456' }), 'https://pubmed.ncbi.nlm.nih.gov/38123456/');
  const ext = {
    id: 'ext1', tipo: 'externa', estado: 'planeada', titulo: 'Tema', oradores: [{ nome: 'Ana' }],
    local: 'Sala 1', patrocinador: 'Lab', coiChecklist: { declaracaoRecebida: true, diapositivosRevistos: false, neutralidadeVerificada: true },
  };
  assert.equal(normalizarCoi(ext).declaracaoRecebida, true);
  const p = prontidaoEvento(ext);
  assert.ok(p.emFalta.includes('Diapositivos revistos'));
  const cob = coberturaCurricular([{ id: 't1', tipo: 'clinica', data: '2027-02-02', estado: 'realizada', tags: ['Cardiologia', 'Pneumologia'] }], 2027);
  assert.equal(cob.cobertos.length, 2);
  assert.ok(cob.lacunas.includes('Oncologia'));
  const gUrl = urlGoogleCalendar({ id: 'g1', tipo: 'clinica', data: '2027-02-02', inicio: '12:00', fim: '13:00', titulo: 'Teste', local: 'Anfiteatro', estado: 'planeada' });
  const oUrl = urlOutlookCalendar({ id: 'g1', tipo: 'clinica', data: '2027-02-02', inicio: '12:00', fim: '13:00', titulo: 'Teste', local: 'Anfiteatro', estado: 'planeada' });
  assert.ok(gUrl.startsWith('https://calendar.google.com/calendar/render?') && gUrl.includes('20270202T120000'));
  assert.ok(oUrl.startsWith('https://outlook.live.com/calendar/0/action/compose?') && oUrl.includes('2027-02-02T12%3A00%3A00'));
});

test('verificarDadosDoentes v2.2 detecta URLs com processo, telefone fixo, email e iniciais minúsculas', () => {
  assert.ok(verificarDadosDoentes({ ligacao: 'https://exemplo.pt/caso?processo=123456' }).some((a) => a.motivo.includes('processo')));
  assert.ok(verificarDadosDoentes('Ligar para 217805000').some((a) => a.motivo.includes('fixo')));
  assert.ok(verificarDadosDoentes('Enviar para ana.silva@exemplo.pt').some((a) => a.motivo.includes('email')));
  assert.ok(verificarDadosDoentes('Caso da doente a. b.').some((a) => a.motivo.includes('Iniciais')));
  assert.equal(verificarDadosDoentes({ ligacao: 'mailto:coord@exemplo.pt' }).length, 0);
});

test('sessoesDoParticipante separa domínios MI de formatos e calcula horas formativas', () => {
  const eq = [{ id: 'm-ana', nome: 'Ana Teste', grau: 'Especialista', setor: '1-D', activo: true }];
  const evs = [
    { id: 's1', tipo: 'clinica', data: '2027-01-19', inicio: '12:00', fim: '13:30', estado: 'realizada', oradores: [{ nome: 'Ana Teste', membroId: 'm-ana' }], tags: ['Cardiologia', 'Journal Club'] },
    { id: 's2', tipo: 'clinica', data: '2027-01-26', inicio: '12:00', fim: '13:00', estado: 'planeada', moderador: 'Ana Teste', moderadorId: 'm-ana', tags: ['Guidelines'] },
  ];
  const r = sessoesDoParticipante(evs, 'm-ana', 2027, eq);
  assert.equal(r.dominios.length, 1);
  assert.equal(r.dominios[0].tag, 'Cardiologia');
  assert.equal(r.etiquetasFormato.length, 2);
  assert.equal(r.horasRealizadas, 1.5);
  assert.equal(r.horasTotal, 2.5);
});

test('equidadeEquipa, gerarDatasSerie, mailto e exportação Markdown', () => {
  const eq = [
    { id: 'm-1', nome: 'Ana', activo: true },
    { id: 'm-2', nome: 'Bruno', activo: true },
    { id: 'm-3', nome: 'Carlos', activo: false },
  ];
  const evs = [
    { id: 'e1', tipo: 'clinica', data: '2027-01-19', inicio: '12:00', fim: '13:00', estado: 'realizada', oradores: [{ nome: 'Ana', membroId: 'm-1' }] },
  ];
  const resEq = equidadeEquipa(evs, eq, 2027);
  assert.equal(resEq.lista.length, 2, 'exclui membro inactivo');
  assert.equal(resEq.lista[0].nome, 'Bruno', 'menor carga primeiro');
  assert.equal(resEq.semParticipacao, 1);

  const serie = gerarDatasSerie('2027-04-23', 3, 7, { pausas: [{ inicio: '2027-04-29', fim: '2027-05-02', nome: 'Pausa' }] });
  assert.equal(serie.datas.length, 3);
  assert.ok(!serie.datas.includes('2027-04-30'), 'salta data em pausa');

  const mailto = urlPedidoTemaMailto(evs[0]);
  assert.ok(mailto.startsWith('mailto:?subject=') && mailto.includes('body='));

  const md = formatarProgramaMarkdown(evs, 'Teste MD');
  assert.ok(md.includes('# Teste MD') && md.includes('| 2027-01-19 |'));
});

test('carregarDadosV2 e gravarDadosV2 particionam e removem anos obsoletos', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'areac-v2-'));
  try {
    const d1 = {
      versao: 2,
      eventos: [
        { id: 'c-2027', tipo: 'clinica', data: '2027-01-19', inicio: '12:00', fim: '13:00', estado: 'planeada', oradores: [], anexos: [] },
        { id: 'c-2028', tipo: 'clinica', data: '2028-01-18', inicio: '12:00', fim: '13:00', estado: 'planeada', oradores: [], anexos: [] },
      ],
      configuracao: {},
      equipa: [],
    };
    gravarDadosV2(tmp, d1);
    assert.ok(existsSync(join(tmp, 'anos', '2027.json')));
    assert.ok(existsSync(join(tmp, 'anos', '2028.json')));
    const lido1 = carregarDadosV2(tmp);
    assert.equal(lido1.eventos.length, 2);
    gravarDadosV2(tmp, { ...lido1, eventos: lido1.eventos.filter((e) => e.id !== 'c-2028') });
    assert.ok(existsSync(join(tmp, 'anos', '2027.json')));
    assert.equal(existsSync(join(tmp, 'anos', '2028.json')), false, 'remove ficheiro de ano obsoleto');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
