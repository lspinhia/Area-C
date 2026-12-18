import {
  TIPOS, ENFERMARIAS, AREAS, SETORES, responsavel, ESTADOS, GRAUS, iso, deIso, somarDias, pad, mapaFeriados, gerarAno, moverExterna, conflitoMesmoDia, duplicadas, registarRemovida, ordenar, urlSegura, validarDados, fundirDados, resumoAlteracoes, sessoesDoParticipante,
} from './regras.js';
import { gerarIcs, tituloEvento } from './ics.js';
import { qrSvg } from './qr.js';

// Versão da aplicação, no formato 1.<funcionalidade>.<correcção> (tem de coincidir com VERSAO em sw.js; ferramentas/validar.mjs verifica).
// DATA_VERSAO é a data desta versão: o ano do rodapé é o dela.
const VERSAO_APP = '1.30.1';
const DATA_VERSAO = '2026-12-18';

// Ligação clicável só se for http, https ou mailto; caso contrário mostra apenas o texto.
const ligacaoSegura = (url, texto) => (urlSegura(url) ? `<a href="${esc(String(url).trim())}" target="_blank" rel="noopener noreferrer">${esc(texto)}</a>` : esc(texto));

// --- Estado ------------------------------------------------------------------
const CHAVE_RASCUNHO = 'actividades-rascunho';
const CHAVE_EDICAO = 'actividades-modo-edicao';
const CHAVE_BASE = 'actividades-rascunho-base'; // versão publicada em que o rascunho começou
const CHAVE_GITHUB = 'actividades-github';
const CHAVE_MEU_SECTOR = 'actividades-meu-sector';
const CHAVE_UPDATE_IGNORADA = 'actividades-update-ignorada';
const TIPOS_SESSAO = ['clinica', 'externa', 'mensal', 'caml', 'visita'];
const SEPARADORES = ['inicio', 'calendario', ...TIPOS_SESSAO, 'estatisticas', 'edicao', 'definicoes'];

let dados = null; // dados em uso (publicados ou rascunho local)
let publicados = null; // cópia publicada no servidor
let edicao = localStorage.getItem(CHAVE_EDICAO) === '1';
let meuSector = (() => { try { return localStorage.getItem(CHAVE_MEU_SECTOR) || ''; } catch { return ''; } })();
const pilhaDesfazer = []; // até 10 cópias para desfazer edições locais
const vista = {
  sep: 'inicio',
  calModo: window.innerWidth < 700 ? 'semana' : 'mes',
  calData: new Date(),
  calResp: '', // filtro por sector/área no calendário global
  diaSel: '', // dia seleccionado no calendário móvel
  filtros: new Set(TIPOS_SESSAO),
  resp: new Set(), // filtro por sector/área (vazio = todos)
  ano: null,
  estado: '',
  pesquisa: '',
  anoEstat: null,
  sub: '', // sub-separador das definições ('' = geral, 'acerca')
};

const $ = (s, el = document) => el.querySelector(s);
const main = $('#conteudo');
const dialogo = $('#dialogo');
const hojeIso = () => iso(new Date());

const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const fmt = (s, o) => new Intl.DateTimeFormat('pt-PT', o).format(deIso(s));
const fmtCurta = (s) => fmt(s, { weekday: 'short', day: 'numeric', month: 'short' });
const fmtLonga = (s) => fmt(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const fmtMes = (d) => new Intl.DateTimeFormat('pt-PT', { month: 'long', year: 'numeric' }).format(d);
const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const fmtDiaMes = (s) => {
  const d = deIso(s);
  return `${pad(d.getDate())}/${MESES_CURTOS[d.getMonth()]}`;
};
const DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

function avisar(texto) {
  const a = $('#aviso');
  a.textContent = texto;
  a.classList.add('visivel');
  clearTimeout(avisar.t);
  avisar.t = setTimeout(() => a.classList.remove('visivel'), 3200);
}

function anos() {
  const s = new Set(dados.eventos.map((e) => Number(e.data.slice(0, 4))));
  s.add(new Date().getFullYear());
  return [...s].sort();
}
function anoPorDefeito() {
  const a = new Date().getFullYear();
  const lista = anos();
  return dados.eventos.some((e) => e.data.startsWith(String(a))) ? a : lista.find((x) => x > a) || a;
}
let cacheFeriados = null;
function feriadosMapa() {
  if (!cacheFeriados) cacheFeriados = mapaFeriados([...anos(), Math.max(...anos()) + 1], dados.configuracao.feriadosAdicionais);
  return cacheFeriados;
}

// --- Dados -------------------------------------------------------------------
const URL_PUBLICADOS = 'https://lspinhia.github.io/Area-C/data/actividades.json';
const CHAVE_CACHE_PUBLICADOS = 'actividades-publicados-cache';
const maisRecente = (a, b) => (!a ? b : !b ? a : (b.actualizado || '') > (a.actualizado || '') ? b : a);

async function carregar() {
  try {
    if (window.__DADOS_EMBUTIDOS__) {
      // Versão autónoma/instalada: arranca logo com a melhor cópia local (embutida ou a última
      // descarregada) e actualiza em segundo plano com os dados publicados (ver actualizarOnline).
      let cache = null;
      try { cache = JSON.parse(localStorage.getItem(CHAVE_CACHE_PUBLICADOS) || 'null'); } catch { /* ignora cache inválida */ }
      publicados = structuredClone(maisRecente(window.__DADOS_EMBUTIDOS__, cache));
    } else {
      const r = await fetch('data/actividades.json', { cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      publicados = await r.json();
    }
  } catch (err) {
    main.innerHTML = `<div class="cartao"><h2>Não foi possível carregar os dados</h2><p>${esc(err.message)}</p></div>`;
    throw err;
  }
  let rascunho = edicao && localStorage.getItem(CHAVE_RASCUNHO);
  if (rascunho) {
    // Um rascunho inválido (ficheiro importado com erros, versão antiga…) não pode deixar a aplicação inutilizável.
    let ok = false;
    try { ok = validarDados(JSON.parse(rascunho)).length === 0; } catch { ok = false; }
    if (!ok) {
      localStorage.setItem(CHAVE_RASCUNHO + '-invalido', rascunho);
      localStorage.removeItem(CHAVE_RASCUNHO);
      localStorage.removeItem(CHAVE_BASE);
      rascunho = null;
      setTimeout(() => avisar('O rascunho local estava inválido e foi posto de parte; está a ver os dados publicados.'), 500);
    }
  }
  dados = rascunho ? JSON.parse(rascunho) : structuredClone(publicados);
  dados.eventos.sort(ordenar);
  vista.ano = vista.anoEstat = anoPorDefeito();
  const primeiro = dados.eventos[0]?.data;
  if (primeiro && hojeIso() < primeiro) vista.calData = deIso(primeiro);
}

function haRascunho() {
  return !!localStorage.getItem(CHAVE_RASCUNHO);
}

function guardar(novosEventos, mensagem, registarUndo = true) {
  if (registarUndo && dados) {
    pilhaDesfazer.push(structuredClone(dados));
    if (pilhaDesfazer.length > 10) pilhaDesfazer.shift();
  }
  if (novosEventos) dados.eventos = novosEventos.sort(ordenar);
  dados.actualizado = new Date().toISOString();
  cacheFeriados = null;
  try {
    if (!localStorage.getItem(CHAVE_BASE)) localStorage.setItem(CHAVE_BASE, JSON.stringify(publicados));
    localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify(dados));
  } catch {
    avisar('Atenção: não foi possível guardar o rascunho neste dispositivo (armazenamento cheio). Exporte o JSON para não perder as alterações.');
  }
  actualizarFaixa();
  render();
  if (mensagem) avisar(mensagem);
}

function desfazerUltima() {
  if (!pilhaDesfazer.length) return;
  dados = pilhaDesfazer.pop();
  cacheFeriados = null;
  try {
    localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify(dados));
  } catch { /* ignora */ }
  actualizarFaixa();
  render();
  avisar('Última alteração anulada.');
}

function actualizarFaixa() {
  const f = $('#faixa-rascunho');
  f.hidden = !(edicao && haRascunho());
  const btnUndo = pilhaDesfazer.length ? ' <button type="button" class="btn" data-desfazer>↶ Anular última</button>' : '';
  f.innerHTML = `Modo de edição: há alterações guardadas neste dispositivo que ainda não foram publicadas. <a href="#edicao">Publicar ou exportar</a>${btnUndo}`;
}

// --- Utilitários de apresentação -------------------------------------------------
const oradoresTexto = (e) => (e.oradores || []).map((o) => o.nome).filter(Boolean).join(', ');
const respTexto = (e) => responsavel(e)?.valor || '';
// Etiqueta curta para títulos do calendário: tipo + responsável.
const nomeCurto = (e) => TIPOS[e.tipo].curto;
const nomeCal = (e) => nomeCurto(e) + (respTexto(e) ? ' · ' + respTexto(e) : '');
const estiloResp = (e) => (responsavel(e)?.cor ? `--rc:${responsavel(e).cor}` : '');
const linhaResp = (e) => (respTexto(e) ? `<span class="resp" style="${estiloResp(e)}">${esc(respTexto(e))}</span>` : '');
const cor = (e) => TIPOS[e.tipo]?.cor || '#666';
const etiquetaEstado = (e) => `<span class="etiqueta ${e.estado}">${esc(ESTADOS[e.estado] || e.estado)}</span>`;
const eDoMeuSector = (e) => {
  if (!meuSector) return false;
  const r = responsavel(e);
  return r?.valor === meuSector || r?.bruto === meuSector;
};
const textoContagemDias = (dataIso) => {
  const diff = Math.round((deIso(dataIso) - deIso(hojeIso())) / 86400000);
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Amanhã';
  if (diff > 1) return `Em ${diff} dias`;
  return `Há ${Math.abs(diff)} dia(s)`;
};
function formatarAnuncio(e) {
  const linhas = [
    `*${TIPOS[e.tipo]?.nome || e.tipo}*`,
    e.titulo ? `Tema: ${e.titulo}` : null,
    `Data: ${fmtLonga(e.data)}, ${e.inicio}–${e.fim}`,
    responsavel(e)?.valor ? `${responsavel(e).rotulo}: ${responsavel(e).valor}` : null,
    oradoresTexto(e) ? `Orador(es): ${oradoresTexto(e)}` : null,
    e.moderador ? `Moderação: ${e.moderador}` : null,
    e.patrocinador ? `Patrocínio: ${e.patrocinador}` : null,
    e.local ? `Local: ${e.local}` : null,
    e.ligacao && urlSegura(e.ligacao) ? `Ligação: ${e.ligacao}` : null,
    `Mais informação: ${BASE_PUBLICA}#ev/${e.id}`,
  ];
  return linhas.filter(Boolean).join('\n');
}
const linkEvento = (id) => {
  const base = window.__DADOS_EMBUTIDOS__ || !/^https?:$/.test(location.protocol) ? BASE_PUBLICA : `${location.origin}${location.pathname}`;
  return `${base}#ev/${encodeURIComponent(id)}`;
};

function itemLista(e, mostrarData = true) {
  const sub =
    e.tipo === 'visita'
      ? [e.enfermaria, e.responsavel].filter(Boolean).join(' · ')
      : [responsavel(e)?.valor && `${responsavel(e).rotulo}: ${responsavel(e).valor}`, oradoresTexto(e), e.patrocinador].filter(Boolean).join(' · ');
  return `<li><button class="item ${e.estado === 'cancelada' ? 'cancelado' : ''}" data-ev="${esc(e.id)}" style="--c:${cor(e)}">
    <span class="faixa-cor"></span>
    <span class="quando">${mostrarData ? esc(fmtCurta(e.data)) : ''}<small>${esc(e.inicio)}–${esc(e.fim)}</small></span>
    <span class="oque"><b>${esc(TIPOS[e.tipo].curto)}${e.titulo ? ': ' + esc(e.titulo) : ''}</b><small>${esc(sub) || '<i>Sem orador atribuído</i>'}</small></span>
    ${etiquetaEstado(e)}
  </button></li>`;
}

// Na aplicação Tauri (janela nativa) usa-se o diálogo «Guardar como» do sistema; no navegador, um descarregamento normal.
async function descarregar(nome, conteudo, tipo) {
  const T = window.__TAURI__;
  if (T?.dialog?.save && T?.fs?.writeTextFile) {
    try {
      const caminho = await T.dialog.save({ defaultPath: nome });
      if (!caminho) return;
      await T.fs.writeTextFile(caminho, conteudo);
      return avisar('Ficheiro guardado.');
    } catch (err) {
      return avisar(`Não foi possível guardar o ficheiro: ${err?.message || err}`);
    }
  }
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = Object.assign(document.createElement('a'), { href: url, download: nome });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const exportarIcs = (eventos, nome) => descarregar(nome, gerarIcs(eventos), 'text/calendar;charset=utf-8');
const BASE_PUBLICA = 'https://lspinhia.github.io/Area-C/';
// Na versão autónoma/instalada (file://) o endereço tem de ser o do sítio público.
const urlIcs = (tipo = 'todas') => new URL(`ics/${tipo}.ics`, window.__DADOS_EMBUTIDOS__ || !/^https?:$/.test(location.protocol) ? BASE_PUBLICA : location.href).href;
const urlManual = () => (window.__DADOS_EMBUTIDOS__ || !/^https?:$/.test(location.protocol) ? `${BASE_PUBLICA}Manual-Utilizador-Area-C.pdf` : 'Manual-Utilizador-Area-C.pdf');

// --- Alertas -------------------------------------------------------------------
function alertas() {
  const hoje = hojeIso();
  const limite = iso(somarDias(new Date(), 30));
  const fer = feriadosMapa();
  const lista = [];
  const activos = dados.eventos.filter((e) => e.estado !== 'cancelada');
  for (const e of activos) {
    const quando = `${fmtCurta(e.data)}, ${e.inicio}`;
    if (e.data >= hoje && e.data <= limite && e.tipo !== 'visita') {
      if (!e.titulo || !(e.oradores || []).length) lista.push({ e, t: `${TIPOS[e.tipo].curto} de ${quando}: sem tema ou orador atribuído.` });
      if (responsavel(e) && !responsavel(e).bruto) lista.push({ e, t: `${TIPOS[e.tipo].curto} de ${quando}: ${responsavel(e).rotulo.toLowerCase()} por indicar.` });
      if (e.tipo === 'externa' && !e.patrocinador) lista.push({ e, t: `Sessão externa de ${quando}: patrocinador por indicar.` });
      if (e.tipo === 'externa' && e.patrocinador && !e.declaracaoConflitos)
        lista.push({ e, t: `Sessão externa de ${quando}: declaração de conflitos de interesse por registar.` });
    }
    if (e.data >= hoje && fer.has(e.data)) lista.push({ e, t: `${TIPOS[e.tipo].curto} de ${quando} coincide com ${fer.get(e.data).nome}.` });
  }
  // Sobreposições
  const porDia = new Map();
  for (const e of activos) if (e.data >= hoje) porDia.set(e.data, [...(porDia.get(e.data) || []), e]);
  for (const [, evs] of porDia)
    for (let i = 0; i < evs.length; i++)
      for (let j = i + 1; j < evs.length; j++)
        if (evs[i].inicio < evs[j].fim && evs[j].inicio < evs[i].fim)
          lista.push({ e: evs[i], t: `Sobreposição em ${fmtCurta(evs[i].data)}: ${tituloEvento(evs[i])} e ${tituloEvento(evs[j])}.` });
  const porActualizar = activos.filter((e) => e.data < hoje && e.estado === 'planeada');
  if (porActualizar.length)
    lista.push({ e: porActualizar[porActualizar.length - 1], t: `${porActualizar.length} actividade(s) passada(s) ainda com o estado «Planeada».` });
  return [...proximasAreaC(), ...lista];
}

// Próximas sessões do Serviço e do CAML atribuídas à Área C (informativo, no topo dos alertas).
function proximasAreaC() {
  const hoje = hojeIso();
  return [
    ['mensal', 'Sessão do Serviço'],
    ['caml', 'Sessão do CAML'],
  ].map(([tipo, nome]) => {
    const e = dados.eventos.find((x) => x.tipo === tipo && x.areaResponsavel === 'Área C' && x.data >= hoje && x.estado !== 'cancelada');
    return e
      ? { e, info: true, t: `Próxima ${nome} atribuída à Área C: ${fmtLonga(e.data)}, ${e.inicio}${e.titulo ? ' — ' + e.titulo : ''}.` }
      : { info: true, t: `Próxima ${nome} atribuída à Área C: ainda não definida.` };
  });
}

// --- Separador: Início -----------------------------------------------------------
function contagem(evs) {
  const c = { total: evs.length, planeada: 0, realizada: 0, adiada: 0, cancelada: 0 };
  for (const e of evs) c[e.estado]++;
  const fechadas = c.realizada + c.adiada + c.cancelada;
  c.taxa = fechadas ? Math.round((100 * c.realizada) / fechadas) : null;
  return c;
}

function renderInicio() {
  const hoje = hojeIso();
  const fim = iso(somarDias(new Date(), 7));
  const fim60 = iso(somarDias(new Date(), 60));
  const proximaSessao = dados.eventos.find((e) => e.data >= hoje && e.estado !== 'cancelada');
  const proximaMeuSector = meuSector
    ? dados.eventos.find((e) => e.data >= hoje && e.estado !== 'cancelada' && eDoMeuSector(e))
    : null;
  let proximas = dados.eventos.filter((e) => e.data >= hoje && e.data <= fim);
  let tituloProx = 'Próximos 7 dias';
  if (!proximas.length) {
    proximas = dados.eventos.filter((e) => e.data >= hoje && e.estado !== 'cancelada').slice(0, 6);
    tituloProx = 'Próximas actividades';
  }
  const ano = anoPorDefeito();
  const doAno = dados.eventos.filter((e) => e.data.startsWith(String(ano)));
  const c = contagem(doAno);
  const prox60 = dados.eventos.filter((e) => e.data >= hoje && e.data <= fim60 && e.estado !== 'cancelada' && e.tipo !== 'visita');
  const prontas60 = prox60.filter((e) => e.titulo && (e.oradores || []).length).length;
  const pctProntas = prox60.length ? Math.round((100 * prontas60) / prox60.length) : null;
  const al = alertas();
  const destaqueHtml = proximaSessao
    ? `<section class="destaque-prox" style="--c:${cor(proximaSessao)}">
        <div class="destaque-data" aria-label="${esc(fmtLonga(proximaSessao.data))}, ${esc(proximaSessao.inicio)}">
          <b>${esc(fmtDiaMes(proximaSessao.data))}</b>
          <small>${esc(fmt(proximaSessao.data, { weekday: 'short' }).replace('.', ''))} · ${esc(proximaSessao.inicio)}</small>
        </div>
        <div class="destaque-corpo">
          <div class="destaque-prox-topo">
            <span class="contagem">${esc(textoContagemDias(proximaSessao.data))}</span>
            <span class="detalhe-tipo" style="--c:${cor(proximaSessao)}"><i class="ponto" style="--c:${cor(proximaSessao)}"></i>${esc(TIPOS[proximaSessao.tipo].nome)}</span>
            ${responsavel(proximaSessao)?.valor ? `<span class="etiqueta area" style="${estiloResp(proximaSessao)}">${esc(responsavel(proximaSessao).valor)}</span>` : ''}
          </div>
          <h2>${esc(proximaSessao.titulo || (proximaSessao.tipo === 'visita' ? 'Visita clínica' : 'Tema por definir'))}</h2>
          <p class="meta cap">${esc(fmtLonga(proximaSessao.data))}, ${esc(proximaSessao.inicio)}–${esc(proximaSessao.fim)}${oradoresTexto(proximaSessao) ? ' · ' + esc(oradoresTexto(proximaSessao)) : ''}${proximaSessao.local ? ' · ' + esc(proximaSessao.local) : ''}</p>
          <div class="barra">
            ${proximaSessao.ligacao && urlSegura(proximaSessao.ligacao) ? `<a class="btn btn-primario" href="${esc(proximaSessao.ligacao)}" target="_blank" rel="noopener noreferrer">Entrar na videoconferência</a>` : `<button class="btn btn-primario" data-ev="${esc(proximaSessao.id)}">Ver detalhes</button>`}
            <button class="btn" data-anuncio="${esc(proximaSessao.id)}">Copiar anúncio</button>
            <button class="btn" data-ics-um="${esc(proximaSessao.id)}">Adicionar ao calendário</button>
            ${proximaSessao.ligacao && urlSegura(proximaSessao.ligacao) ? `<button class="btn" data-ev="${esc(proximaSessao.id)}">Detalhes</button>` : ''}
          </div>
        </div>
      </section>`
    : '';
  const meuSectorHtml = meuSector
    ? `<div class="meu-sector-faixa">
        <span><b>O meu sector (${esc(meuSector)}):</b> ${proximaMeuSector ? `próxima sessão em <span class="cap">${esc(fmtLonga(proximaMeuSector.data))}</span> (${esc(TIPOS[proximaMeuSector.tipo].curto)}${proximaMeuSector.titulo ? ' — ' + esc(proximaMeuSector.titulo) : ''}).` : 'sem próximas sessões agendadas.'}</span>
        ${proximaMeuSector ? `<button class="btn" data-ev="${esc(proximaMeuSector.id)}">Ver sessão</button>` : '<a class="btn" href="#definicoes">Alterar</a>'}
      </div>`
    : '';
  main.innerHTML = `
    <picture class="hero">
      <source media="(max-width: 700px)" srcset="img/area-cool-1x1.webp">
      <img src="img/area-cool-banner.webp" alt="Área Cool — Serviço de Medicina Interna, Área C" width="1800" height="641" fetchpriority="high">
    </picture>
    ${destaqueHtml}
    ${meuSectorHtml}
    <div class="indicadores">
      <div class="indicador"><b>${c.total - c.cancelada}</b><span>Actividades previstas em ${ano}</span></div>
      <div class="indicador"><b>${c.realizada}</b><span>Realizadas</span></div>
      <div class="indicador"><b>${c.cancelada + c.adiada}</b><span>Canceladas ou adiadas</span></div>
      <div class="indicador"><b>${c.taxa === null ? '—' : c.taxa + '%'}</b><span>Taxa de realização</span>${c.taxa !== null ? `<div class="progresso" aria-hidden="true"><div class="progresso-barra" style="width:${c.taxa}%"></div></div>` : ''}</div>
      <div class="indicador"><b>${prox60.length ? `${prontas60}/${prox60.length}` : '—'}</b><span>Preparadas (próx. 60 dias)</span>${pctProntas !== null ? `<div class="progresso" aria-hidden="true"><div class="progresso-barra" style="width:${pctProntas}%"></div></div>` : ''}</div>
    </div>
    <div class="grelha">
      <section class="cartao"><h3>${tituloProx}</h3>
        ${proximas.length ? `<ul class="lista">${proximas.map((e) => itemLista(e)).join('')}</ul>` : '<p class="vazio">Sem actividades agendadas.</p>'}
      </section>
      <section class="cartao"><h3>Alertas (${al.length})</h3>
        ${al.length ? `<ul class="lista alertas">${al.slice(0, 14).map((a) => `<li class="${a.info ? 'info' : ''} ${a.e ? 'clicavel' : ''}" ${a.e ? `data-ev="${esc(a.e.id)}" tabindex="0" role="button"` : ''}>${esc(a.t)}</li>`).join('')}</ul>${al.length > 14 ? `<p class="vazio">E mais ${al.length - 14}.</p>` : ''}` : '<p class="vazio">Sem alertas.</p>'}
      </section>
      <section class="cartao"><h3>Por tipo de actividade em ${ano}</h3>
        <table><thead><tr><th>Tipo</th><th class="num">Previstas</th><th class="num">Realizadas</th></tr></thead><tbody>
        ${TIPOS_SESSAO.map((t) => {
          const ct = contagem(doAno.filter((e) => e.tipo === t));
          return `<tr class="clicavel" data-ir="${t}"><td><i class="ponto" style="--c:${TIPOS[t].cor}"></i>${esc(TIPOS[t].curto)}</td><td class="num">${ct.total - ct.cancelada}</td><td class="num">${ct.realizada}</td></tr>`;
        }).join('')}
        </tbody></table>
      </section>
      <section class="cartao"><h3>Subscrever o calendário</h3>
        <div class="qr-caixa">
          ${qrSvg(BASE_PUBLICA, { tamanhoPx: 108, rotulo: 'Código QR para abrir a aplicação no telemóvel' })}
          <div class="qr-caixa-info">
            <p>Acrescente as actividades ao Outlook, ao Google Calendar ou ao telemóvel (lembrete automático de 30 min). Leia o código QR para abrir no telemóvel.</p>
            <input readonly value="${esc(urlIcs())}" style="width:100%" aria-label="Endereço do calendário">
          </div>
        </div>
        <div class="barra" style="margin:0">
          <button class="btn" data-copiar="${esc(urlIcs())}">Copiar endereço</button>
          <a class="btn" href="${esc(urlIcs().replace(/^https?:/, 'webcal:'))}">Subscrever</a>
          <button class="btn" data-ics-todas>Descarregar .ics</button>
        </div>
      </section>
    </div>`;
}

// --- Separador: Calendário ----------------------------------------------------------
function inicioSemana(d) {
  const r = new Date(d);
  r.setHours(12, 0, 0, 0);
  r.setDate(r.getDate() - ((r.getDay() + 6) % 7));
  return r;
}

function eventosFiltrados() {
  return dados.eventos.filter((e) => {
    if (!vista.filtros.has(e.tipo)) return false;
    if (!vista.calResp) return true;
    const r = responsavel(e);
    return r?.valor === vista.calResp || r?.bruto === vista.calResp;
  });
}

function renderCalendario() {
  const movel = window.innerWidth < 700;
  const mesValor = `${vista.calData.getFullYear()}-${pad(vista.calData.getMonth() + 1)}`;
  const titulo =
    vista.calModo === 'mes'
      ? fmtMes(vista.calData)
      : (() => {
          const i = inicioSemana(vista.calData);
          const f = somarDias(i, 6);
          return `${fmt(iso(i), { day: 'numeric', month: 'short' })} – ${fmt(iso(f), { day: 'numeric', month: 'short', year: 'numeric' })}`;
        })();
  const chips = TIPOS_SESSAO.map(
    (t) => `<label class="chip"><input type="checkbox" data-filtro="${t}" ${vista.filtros.has(t) ? 'checked' : ''}><i class="ponto" style="--c:${TIPOS[t].cor}"></i>${esc(TIPOS[t].curto)}</label>`,
  ).join('');
  const opcoesResp = ['', '1-D', '2-A', '2-C', 'UCIMI', 'Coordenação', 'Área C'];
  main.innerHTML = `
    <div class="barra">
      <button class="btn" data-nav="-1" aria-label="Anterior">◀</button>
      <button class="btn" data-nav="0">Hoje</button>
      <button class="btn" data-nav="1" aria-label="Seguinte">▶</button>
      <h2 class="cap" style="margin:0 8px">${esc(titulo)}</h2>
      <input type="month" value="${mesValor}" data-mes-salto aria-label="Ir para o mês" title="Ir para o mês">
      <span class="espaco"></span>
      <button class="btn" data-modo="semana" aria-pressed="${vista.calModo === 'semana'}">Semana</button>
      <button class="btn" data-modo="mes" aria-pressed="${vista.calModo === 'mes'}">Mês</button>
      <button class="btn" data-ics-filtro>Exportar .ics</button>
      <button class="btn" data-pdf>Exportar PDF</button>
      ${edicao ? '<button class="btn btn-primario" data-novo>+ Nova</button>' : ''}
    </div>
    <div class="barra">
      ${chips}
      <span class="espaco"></span>
      ${meuSector ? `<button class="btn" data-cal-meu-sector aria-pressed="${vista.calResp === meuSector}">Só ${esc(meuSector)}</button>` : ''}
      <label class="ocultar-movel">Sector/Área <select data-campo-vista="calResp">${opcoesResp.map((v) => `<option value="${v}" ${vista.calResp === v ? 'selected' : ''}>${v || 'Todos'}</option>`).join('')}</select></label>
    </div>
    ${vista.calModo === 'mes' ? vistaMes(movel) : movel ? vistaAgenda() : vistaSemana()}
  `;
}

function vistaMes(movel) {
  const d = vista.calData;
  const primeiro = new Date(d.getFullYear(), d.getMonth(), 1, 12);
  let dia = inicioSemana(primeiro);
  const fer = feriadosMapa();
  const evs = eventosFiltrados();
  const porDia = new Map();
  for (const e of evs) porDia.set(e.data, [...(porDia.get(e.data) || []), e]);
  const hoje = hojeIso();
  let html = '<div class="mes">' + DIAS.map((n) => `<div class="dsem">${n}</div>`).join('');
  for (let i = 0; i < 42; i++) {
    const s = iso(dia);
    const fora = dia.getMonth() !== d.getMonth();
    if (i === 35 && fora) break;
    const f = fer.get(s);
    const sel = movel && vista.diaSel === s ? 'seleccionado' : '';
    const btnAdd = !movel && edicao ? `<button type="button" class="btn-dia-novo" data-novo data-data="${s}" aria-label="Nova actividade em ${esc(fmtLonga(s))}" title="Nova actividade neste dia">+</button>` : '';
    html += `<div class="dia ${fora ? 'fora' : ''} ${f && !f.facultativo ? 'feriado' : ''} ${s === hoje ? 'hoje' : ''} ${sel}" ${movel ? `data-dia="${s}" tabindex="0" role="button" aria-label="${esc(fmtLonga(s))}"` : ''}>
      <div class="dia-topo"><span class="num-dia">${dia.getDate()}</span>${btnAdd}</div>
      ${f ? `<span class="nome-feriado">${esc(f.nome.replace(/ \(.*\)/, ''))}</span>` : ''}
      ${(porDia.get(s) || []).map((e) => `<button class="evento-chip ${e.estado === 'cancelada' ? 'cancelado' : ''} ${eDoMeuSector(e) ? 'meu-sector-destaque' : ''}" style="--c:${cor(e)}" data-ev="${esc(e.id)}" title="${esc(tituloEvento(e))}">${esc(e.inicio)} ${esc(nomeCurto(e))}${linhaResp(e)}</button>`).join('')}
    </div>`;
    dia = somarDias(dia, 1);
  }
  html += '</div>';
  if (movel) html += '<div id="dia-seleccionado" style="margin-top:12px"></div><p class="vazio">Toque num dia para ver as actividades.</p>';
  return html + legenda();
}

function legendaResp(tipo, eventosAno = []) {
  const r = responsavel({ tipo });
  if (!r) return '';
  const activo = vista.resp.size > 0;
  return `<div class="legenda-resp" role="group" aria-label="Filtrar por ${esc(r.rotulo.toLowerCase())}">${r.lista
    .map((n) => {
      const sel = vista.resp.has(n);
      const total = eventosAno.filter((e) => responsavel(e)?.bruto === n && e.estado !== 'cancelada').length;
      return `<button type="button" class="${sel ? 'sel' : activo ? 'esbatido' : ''}" style="--rc:${r.paleta[n]}" data-filtro-resp="${esc(n)}" aria-pressed="${sel}"><i></i>${esc(r.nome ? r.nome(n) : n)}<small>${total}</small></button>`;
    })
    .join('')}${activo ? '<button type="button" class="limpar" data-limpar-resp>Limpar filtro</button>' : ''}</div>`;
}

function legenda() {
  return `<div class="legenda">${TIPOS_SESSAO.map((t) => `<span><i class="ponto" style="--c:${TIPOS[t].cor}"></i>${esc(TIPOS[t].nome)}</span>`).join('')}<span>▨ Feriado</span></div>`;
}

const minutos = (h) => {
  const [a, b] = h.split(':').map(Number);
  return a * 60 + b;
};

function vistaSemana() {
  const ini = inicioSemana(vista.calData);
  const evs = eventosFiltrados();
  const dias = [...Array(7)].map((_, i) => iso(somarDias(ini, i)));
  const comFimDeSemana = evs.some((e) => e.data === dias[5] || e.data === dias[6]);
  const mostrar = comFimDeSemana ? dias : dias.slice(0, 5);
  const naSemana = evs.filter((e) => mostrar.includes(e.data));
  let hIni = 8, hFim = 19;
  for (const e of naSemana) {
    hIni = Math.min(hIni, Math.floor(minutos(e.inicio) / 60));
    hFim = Math.max(hFim, Math.ceil(minutos(e.fim) / 60));
  }
  const ALT = 48; // píxeis por hora
  const fer = feriadosMapa();
  const hoje = hojeIso();
  let html = `<div class="semana" style="--ndias:${mostrar.length}"><div class="cab"></div>`;
  html += mostrar
    .map((s, i) => {
      const f = fer.get(s);
      return `<div class="cab ${s === hoje ? 'hoje' : ''}">${DIAS[i]}<b>${deIso(s).getDate()}</b>${f ? `<span class="nome-feriado">${esc(f.nome.replace(/ \(.*\)/, ''))}</span>` : ''}</div>`;
    })
    .join('');
  html += `<div class="horas">${[...Array(hFim - hIni)].map((_, i) => `<div class="hora">${pad(hIni + i)}:00</div>`).join('')}</div>`;
  for (const s of mostrar) {
    const f = fer.get(s);
    const doDia = naSemana.filter((e) => e.data === s).sort(ordenar);
    // distribuição em colunas para eventos sobrepostos
    const colunas = [];
    const pos = new Map();
    for (const e of doDia) {
      let c = colunas.findIndex((fimCol) => fimCol <= e.inicio);
      if (c === -1) c = colunas.push('') - 1;
      colunas[c] = e.fim;
      pos.set(e.id, c);
    }
    const n = Math.max(1, colunas.length);
    html += `<div class="coluna ${f && !f.facultativo ? 'feriado' : ''}" style="height:${(hFim - hIni) * ALT}px">`;
    if (s === hoje) {
      const agora = new Date();
      const minAgora = agora.getHours() * 60 + agora.getMinutes();
      if (minAgora >= hIni * 60 && minAgora <= hFim * 60) {
        const topAgora = ((minAgora - hIni * 60) / 60) * ALT;
        html += `<div class="agora-linha" style="top:${topAgora}px" aria-hidden="true"></div>`;
      }
    }
    for (const e of doDia) {
      const top = ((minutos(e.inicio) - hIni * 60) / 60) * ALT;
      const alt = Math.max(22, ((minutos(e.fim) - minutos(e.inicio)) / 60) * ALT - 2);
      const c = pos.get(e.id);
      html += `<button class="bloco ${e.estado === 'cancelada' ? 'cancelado' : ''} ${eDoMeuSector(e) ? 'meu-sector-destaque' : ''}" data-ev="${esc(e.id)}" style="--c:${cor(e)};top:${top}px;height:${alt}px;left:calc(${(100 / n) * c}% + 2px);right:auto;width:calc(${100 / n}% - 4px)">
        <b>${esc(e.inicio)} ${esc(nomeCurto(e))}</b>${linhaResp(e)}${esc(e.titulo || oradoresTexto(e))}</button>`;
    }
    html += '</div>';
  }
  return html + '</div>' + legenda();
}

function vistaAgenda() {
  const ini = inicioSemana(vista.calData);
  const evs = eventosFiltrados();
  const fer = feriadosMapa();
  let html = '<div class="agenda cartao">';
  for (let i = 0; i < 7; i++) {
    const s = iso(somarDias(ini, i));
    const doDia = evs.filter((e) => e.data === s);
    const f = fer.get(s);
    if (!doDia.length && (i > 4 || !f)) {
      if (i > 4) continue;
    }
    html += `<div class="dia-agenda"><h3 class="cap">${esc(fmt(s, { weekday: 'long', day: 'numeric', month: 'long' }))}${f ? ` <span class="etiqueta">${esc(f.nome)}</span>` : ''}</h3>
      ${doDia.length ? `<ul class="lista">${doDia.map((e) => itemLista(e, false)).join('')}</ul>` : '<p class="vazio" style="margin:0">Sem actividades.</p>'}</div>`;
  }
  return html + '</div>' + legenda();
}

// --- Separadores por tipo ------------------------------------------------------------
function renderTipo(tipo) {
  const t = TIPOS[tipo];
  const doAnoTodos = dados.eventos.filter((e) => e.tipo === tipo && e.data.startsWith(String(vista.ano)));
  const doAno = vista.resp.size ? doAnoTodos.filter((e) => vista.resp.has(responsavel(e)?.bruto)) : doAnoTodos;
  const c = contagem(doAno);
  const q = vista.pesquisa.toLowerCase();
  const lista = doAno.filter(
    (e) =>
      (!vista.estado || e.estado === vista.estado) &&
      (!q || JSON.stringify([e.titulo, e.oradores, e.moderador, e.patrocinador, e.responsavel, respTexto(e), e.notas]).toLowerCase().includes(q)),
  );
  const colExtra =
    tipo === 'externa'
      ? ['Patrocinador', 'Conflitos de interesse']
      : tipo === 'visita'
        ? ['Sector', 'Médico responsável']
        : responsavel({ tipo })
          ? [responsavel({ tipo }).rotulo, 'Moderador']
          : ['Moderador'];
  const celExtra = (e) =>
    tipo === 'externa'
      ? `<td>${esc(e.patrocinador || '—')}</td><td>${e.declaracaoConflitos ? 'Declarados' : '<span class="vazio">Por registar</span>'}</td>`
      : tipo === 'visita'
        ? `<td>${respTexto(e) ? `<span class="etiqueta area" style="${estiloResp(e)}">${esc(respTexto(e))}</span>` : '—'}</td><td>${esc(e.responsavel || '—')}</td>`
        : responsavel(e)
          ? `<td>${respTexto(e) ? `<span class="etiqueta area" style="${estiloResp(e)}">${esc(respTexto(e))}</span>` : '<span class="vazio">Por indicar</span>'}</td><td class="ocultar-movel">${esc(e.moderador || '—')}</td>`
          : `<td class="ocultar-movel">${esc(e.moderador || '—')}</td>`;
  const porEnf =
    tipo === 'visita'
      ? `<div class="indicadores">${ENFERMARIAS.map((en) => {
          const ce = contagem(doAno.filter((e) => e.enfermaria === en));
          return `<div class="indicador"><b>${ce.realizada}<small style="font-size:.9rem;color:var(--suave)"> / ${ce.total - ce.cancelada}</small></b><span>${esc(en)}: realizadas / previstas</span></div>`;
        }).join('')}</div>`
      : '';
  main.innerHTML = `
    <div class="cabecalho-sep">
      <div><h2><i class="ponto" style="--c:${t.cor}"></i>${esc(t.nome)}</h2><p>${esc(t.descricao)}</p></div>
      <div class="barra" style="margin:0">
        ${edicao ? `<button class="btn btn-primario" data-novo="${tipo}">+ Nova</button>` : ''}
        <button class="btn" data-ics-tipo="${tipo}">Exportar .ics</button>
        <button class="btn" data-pdf="${tipo}">Exportar PDF</button>
        <button class="btn" data-copiar="${esc(urlIcs(tipo))}" title="Endereço para subscrever apenas este tipo">Copiar subscrição</button>
      </div>
    </div>
    ${legendaResp(tipo, doAnoTodos)}
    <div class="indicadores">
      <div class="indicador"><b>${c.total - c.cancelada}</b><span>Previstas em ${vista.ano}</span></div>
      <div class="indicador"><b>${c.realizada}</b><span>Realizadas</span></div>
      <div class="indicador"><b>${c.planeada}</b><span>Planeadas</span></div>
      <div class="indicador"><b>${c.cancelada + c.adiada}</b><span>Canceladas ou adiadas</span></div>
    </div>
    ${porEnf}
    <div class="barra">
      <label>Ano <select data-campo-vista="ano">${anos().map((a) => `<option ${a === vista.ano ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
      <label>Estado <select data-campo-vista="estado"><option value="">Todos</option>${Object.entries(ESTADOS).map(([k, v]) => `<option value="${k}" ${k === vista.estado ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <input type="search" placeholder="Pesquisar tema, orador…" value="${esc(vista.pesquisa)}" data-campo-vista="pesquisa" aria-label="Pesquisar">
    </div>
    <div class="cartao tabela-envolvente">
      ${lista.length ? `<table><thead><tr><th>Data</th><th>Hora</th><th>Tema</th><th>Orador(es)</th>${colExtra.map((h, i) => `<th class="${tipo !== 'externa' && tipo !== 'visita' && !responsavel({ tipo }) && i === 0 ? 'ocultar-movel' : responsavel({ tipo }) && i === 1 ? 'ocultar-movel' : ''}">${h}</th>`).join('')}<th>Estado</th></tr></thead><tbody>
        ${lista.map((e) => `<tr class="clicavel" data-ev="${esc(e.id)}" style="${estiloResp(e)}"><td style="white-space:nowrap">${esc(fmtCurta(e.data))}</td><td>${esc(e.inicio)}</td><td>${esc(e.titulo) || '<span class="vazio">—</span>'}</td><td>${esc(oradoresTexto(e)) || '<span class="vazio">—</span>'}</td>${celExtra(e)}<td>${etiquetaEstado(e)}</td></tr>`).join('')}
      </tbody></table>` : `<p class="vazio">${tipo === 'caml' || tipo === 'visita' ? 'Ainda não há registos. Estas actividades são introduzidas manualmente no modo de edição.' : 'Sem resultados.'}</p>`}
    </div>`;
}

// --- Estatísticas ---------------------------------------------------------------------
function renderEstatisticas() {
  const ano = vista.anoEstat;
  const doAno = dados.eventos.filter((e) => e.data.startsWith(String(ano)));
  const linhas = TIPOS_SESSAO.map((t) => [t, contagem(doAno.filter((e) => e.tipo === t))]);
  const tot = contagem(doAno);
  // Barras mensais empilhadas (actividades não canceladas)
  const W = 720, H = 240, mL = 28, mB = 22, mT = 10;
  const meses = [...Array(12)].map((_, m) => {
    const k = `${ano}-${pad(m + 1)}`;
    return TIPOS_SESSAO.map((t) => doAno.filter((e) => e.tipo === t && e.estado !== 'cancelada' && e.data.startsWith(k)).length);
  });
  const max = Math.max(4, ...meses.map((m) => m.reduce((a, b) => a + b, 0)));
  const passo = Math.ceil(max / 4);
  const escala = (H - mB - mT) / (passo * 4);
  const larg = (W - mL) / 12;
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Actividades previstas por mês e por tipo em ${ano}">`;
  for (let i = 0; i <= 4; i++) {
    const y = H - mB - i * passo * escala;
    svg += `<line x1="${mL}" x2="${W}" y1="${y}" y2="${y}" stroke="currentColor" stroke-opacity=".12"/><text x="${mL - 6}" y="${y + 4}" text-anchor="end">${i * passo}</text>`;
  }
  meses.forEach((m, i) => {
    let y = H - mB;
    m.forEach((v, j) => {
      if (!v) return;
      const h = v * escala;
      y -= h;
      svg += `<rect class="clicavel" data-estat-mes="${i}" x="${mL + i * larg + larg * 0.18}" y="${y}" width="${larg * 0.64}" height="${h - 1}" fill="${TIPOS[TIPOS_SESSAO[j]].cor}" rx="2"><title>${TIPOS[TIPOS_SESSAO[j]].curto}: ${v} (clique para ver a lista)</title></rect>`;
    });
    const nome = new Intl.DateTimeFormat('pt-PT', { month: 'short' }).format(new Date(ano, i, 1)).replace('.', '');
    svg += `<text x="${mL + i * larg + larg / 2}" y="${H - 6}" text-anchor="middle">${nome}</text>`;
  });
  svg += '</svg>';
  // Oradores
  const oradores = new Map();
  const graus = new Map();
  for (const e of doAno.filter((x) => x.estado !== 'cancelada'))
    for (const o of e.oradores || []) {
      if (!o.nome) continue;
      oradores.set(o.nome, (oradores.get(o.nome) || 0) + 1);
      graus.set(o.grau || 'Não indicado', (graus.get(o.grau || 'Não indicado') || 0) + 1);
    }
  const barrasH = (mapa, filtroTipo = '', limite = 15) => {
    const arr = [...mapa].sort((a, b) => b[1] - a[1]).slice(0, limite);
    const m = Math.max(1, ...arr.map((x) => x[1]));
    return arr.length
      ? arr.map(([n, v]) => filtroTipo
        ? `<button type="button" class="barra-h clicavel" data-estat-filtro="${filtroTipo}" data-estat-valor="${esc(n)}"><span>${esc(n)}</span><span class="trilho"><span class="enchimento" style="display:block;width:${(100 * v) / m}%"></span></span><span>${v}</span></button>`
        : `<div class="barra-h"><span>${esc(n)}</span><span class="trilho"><span class="enchimento" style="display:block;width:${(100 * v) / m}%"></span></span><span>${v}</span></div>`).join('')
      : '<p class="vazio">Sem dados.</p>';
  };
  const patrocinadores = new Map();
  for (const e of doAno.filter((x) => x.tipo === 'externa' && x.patrocinador && x.estado !== 'cancelada'))
    patrocinadores.set(e.patrocinador, (patrocinadores.get(e.patrocinador) || 0) + 1);
  const porResp = (tipo) => {
    const m = new Map();
    for (const e of doAno.filter((x) => x.tipo === tipo && x.estado !== 'cancelada')) {
      const k = respTexto(e) || 'Por indicar';
      m.set(k, (m.get(k) || 0) + 1);
    }
    return m;
  };
  const areas = porResp('mensal');
  const areasCaml = porResp('caml');
  const setores = porResp('clinica');
  const visitas = new Map(ENFERMARIAS.map((en) => [en, doAno.filter((e) => e.tipo === 'visita' && e.enfermaria === en && e.estado === 'realizada').length]));
  const setoresRotacao = ['1-D', '2-A', '2-C', 'UCIMI'].map((s) => [s, setores.get(s) || 0]);
  const minRot = Math.min(...setoresRotacao.map((x) => x[1]));
  const maxRot = Math.max(...setoresRotacao.map((x) => x[1]));
  const menosUsados = setoresRotacao.filter((x) => x[1] === minRot).map((x) => x[0]);
  const rotacaoMsg = maxRot === 0
    ? 'Sem sessões clínicas atribuídas a sectores neste ano.'
    : minRot === maxRot
      ? `Distribuição equilibrada (${minRot} sessões por sector).`
      : `Variação entre ${minRot} e ${maxRot} sessões. Próximo(s) com menor carga: ${menosUsados.join(', ')}.`;

  main.innerHTML = `
    <div class="cabecalho-sep">
      <div><h2>Estatísticas e relatório</h2><p>Clique numa barra do gráfico ou das listas para consultar as sessões correspondentes.</p></div>
      <div class="barra" style="margin:0">
        <label>Ano <select data-campo-vista="anoEstat">${anos().map((a) => `<option ${a === ano ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
        <button class="btn" data-csv>Exportar para Excel (CSV)</button>
        <button class="btn" data-pdf-orador-escolher>Resumo por orador (PDF)</button>
        <button class="btn" data-pdf>Exportar lista / calendário (PDF)</button>
        <button class="btn" data-imprimir>Imprimir / PDF</button>
      </div>
    </div>
    <div class="grelha">
      <section class="cartao" style="grid-column:1/-1"><h3>Resumo por tipo de actividade — ${ano}</h3>
        <div class="tabela-envolvente"><table><thead><tr><th>Tipo</th><th class="num">Total</th><th class="num">Planeadas</th><th class="num">Realizadas</th><th class="num">Adiadas</th><th class="num">Canceladas</th><th class="num">Taxa de realização</th></tr></thead><tbody>
        ${linhas.map(([t, c]) => `<tr><td><i class="ponto" style="--c:${TIPOS[t].cor}"></i>${esc(TIPOS[t].nome)}</td><td class="num">${c.total}</td><td class="num">${c.planeada}</td><td class="num">${c.realizada}</td><td class="num">${c.adiada}</td><td class="num">${c.cancelada}</td><td class="num">${c.taxa === null ? '—' : c.taxa + '%'}</td></tr>`).join('')}
        <tr><th>Total</th><th class="num">${tot.total}</th><th class="num">${tot.planeada}</th><th class="num">${tot.realizada}</th><th class="num">${tot.adiada}</th><th class="num">${tot.cancelada}</th><th class="num">${tot.taxa === null ? '—' : tot.taxa + '%'}</th></tr>
        </tbody></table></div>
      </section>
      <section class="cartao grafico" style="grid-column:1/-1"><h3>Actividades previstas por mês</h3>${svg}${legenda()}</section>
      <section class="cartao"><h3>Rotação por sector (Sessão Clínica)</h3><p style="margin-top:0;color:var(--suave);font-size:.9rem">${esc(rotacaoMsg)}</p>${barrasH(new Map(setoresRotacao), 'setor')}</section>
      <section class="cartao"><h3>Sessões por orador</h3>${barrasH(oradores, 'orador')}</section>
      <section class="cartao"><h3>Intervenções por grau do orador</h3>${barrasH(graus, '')}</section>
      <section class="cartao"><h3>Sessões externas por patrocinador</h3>${barrasH(patrocinadores, 'patrocinador')}</section>
      <section class="cartao"><h3>Sessões clínicas por sector responsável</h3>${barrasH(setores, 'setor')}</section>
      <section class="cartao"><h3>Sessões mensais por área responsável</h3>${barrasH(areas, 'area')}</section>
      <section class="cartao"><h3>Sessões do CAML por área responsável</h3>${barrasH(areasCaml, 'caml')}</section>
      <section class="cartao"><h3>Visitas clínicas realizadas por enfermaria</h3>${barrasH(visitas, 'visita')}</section>
    </div>`;
}

function abrirDrillDownEstat(titulo, eventos, meta = null) {
  const btnResumo = meta?.tipo === 'orador'
    ? `<button type="button" class="btn btn-primario" data-pdf-orador="${esc(meta.valor)}">Gerar resumo em PDF</button>`
    : '';
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">✕</button>
    <h2 id="dialogo-titulo">${esc(titulo)}</h2>
    <p style="color:var(--suave);margin-top:0">${eventos.length} sessão(ões) encontrada(s).</p>
    ${eventos.length ? `<ul class="lista">${eventos.sort(ordenar).map((e) => itemLista(e)).join('')}</ul>` : '<p class="vazio">Sem sessões.</p>'}
    <div class="accoes">${btnResumo}<button type="button" class="btn" data-fechar>Fechar</button></div>`);
}

function exportarCsv() {
  const ano = vista.anoEstat;
  const cab = ['Data', 'Início', 'Fim', 'Tipo', 'Tema', 'Orador(es)', 'Grau', 'Moderador', 'Área / sector responsável', 'Patrocinador', 'Conflitos declarados', 'Enfermaria', 'Responsável', 'Local', 'Estado', 'Notas'];
  // Células que começam por = + - @ seriam executadas como fórmulas no Excel: prefixa-se uma plica.
  const q = (v) => {
    let t = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
    return `"${t.replace(/"/g, '""')}"`;
  };
  const linhas = dados.eventos
    .filter((e) => e.data.startsWith(String(ano)))
    .map((e) => [
      e.data, e.inicio, e.fim, TIPOS[e.tipo].nome, e.titulo, oradoresTexto(e), (e.oradores || []).map((o) => o.grau).filter(Boolean).join(', '),
      e.moderador, respTexto(e), e.patrocinador, e.tipo === 'externa' ? (e.declaracaoConflitos ? 'Sim' : 'Não') : '', e.enfermaria, e.responsavel, e.local,
      ESTADOS[e.estado], e.notas,
    ].map(q).join(';'));
  descarregar(`actividades-${ano}.csv`, '﻿' + [cab.map(q).join(';'), ...linhas].join('\r\n'), 'text/csv;charset=utf-8');
}

// --- Exportação da lista de sessões em PDF (impressão do navegador → «Guardar como PDF») --------
const SIMB_ESTADO = { planeada: '○', realizada: '✔', adiada: '↷', cancelada: '✖' };
const nomeMes = (a, m) => new Intl.DateTimeFormat('pt-PT', { month: 'long' }).format(new Date(a, m, 1));

function abrirPdf(tipoInicial) {
  const ano = vista.sep === 'estatisticas' ? vista.anoEstat : (vista.ano || anoPorDefeito());
  const mesesCom = new Set(dados.eventos.filter((e) => e.data.startsWith(String(ano))).map((e) => Number(e.data.slice(5, 7)) - 1));
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">✕</button>
    <h2 id="dialogo-titulo">Exportar em PDF</h2>
    <p style="color:var(--suave);margin-top:0">Escolha o formato, o ano, os meses e os tipos de sessão. Na janela seguinte, escolha «Guardar como PDF» como destino.</p>
    <fieldset class="pdf-grupo"><legend>Formato</legend>
      <div class="chips">
        <label class="chip"><input type="radio" name="pdf-formato" value="lista" checked>Lista por mês</label>
        <label class="chip"><input type="radio" name="pdf-formato" value="calendario">Calendário mensal (para afixar)</label>
      </div>
    </fieldset>
    <label>Ano <select id="pdf-ano">${anos().map((a) => `<option ${a === ano ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
    <fieldset class="pdf-grupo"><legend>Meses</legend>
      <div class="chips" id="pdf-meses">${[...Array(12)].map((_, m) => `<label class="chip"><input type="checkbox" name="pdf-mes" value="${m}" checked>${esc(nomeMes(ano, m))}${mesesCom.has(m) ? '' : ' <small>(vazio)</small>'}</label>`).join('')}</div>
      <div class="barra" style="margin:6px 0 0"><button type="button" class="btn" data-pdf-todos="pdf-mes" data-valor="1">Todos</button><button type="button" class="btn" data-pdf-todos="pdf-mes" data-valor="0">Nenhum</button></div>
    </fieldset>
    <fieldset class="pdf-grupo"><legend>Tipos de sessão</legend>
      <div class="chips">${TIPOS_SESSAO.map((t) => `<label class="chip"><input type="checkbox" name="pdf-tipo" value="${t}" ${!tipoInicial || tipoInicial === 'true' || tipoInicial === '' || tipoInicial === t ? 'checked' : ''}><i class="ponto" style="--c:${TIPOS[t].cor}"></i>${esc(TIPOS[t].curto)}</label>`).join('')}</div>
      <div class="barra" style="margin:6px 0 0"><button type="button" class="btn" data-pdf-todos="pdf-tipo" data-valor="1">Todos</button><button type="button" class="btn" data-pdf-todos="pdf-tipo" data-valor="0">Nenhum</button></div>
    </fieldset>
    <label class="linha"><input type="checkbox" id="pdf-canceladas" checked> Incluir sessões canceladas e adiadas</label>
    <div class="accoes"><button type="button" class="btn" data-fechar>Cancelar</button><button type="button" class="btn btn-primario" data-pdf-gerar>Gerar PDF</button></div>`);
  $('#pdf-ano', dialogo).addEventListener('change', (ev) => {
    const a = Number(ev.target.value);
    const com = new Set(dados.eventos.filter((e) => e.data.startsWith(String(a))).map((e) => Number(e.data.slice(5, 7)) - 1));
    dialogo.querySelectorAll('input[name="pdf-mes"]').forEach((c, m) => {
      c.parentElement.innerHTML = `<input type="checkbox" name="pdf-mes" value="${m}" ${c.checked ? 'checked' : ''}>${esc(nomeMes(a, m))}${com.has(m) ? '' : ' <small>(vazio)</small>'}`;
    });
  });
}

function htmlCabImpressao(titulo, subtitulo) {
  const qr = qrSvg(BASE_PUBLICA, { tamanhoPx: 64, rotulo: 'Abrir online' });
  return `<header class="cab-imp">
    <div class="cab-imp-esq">
      <img src="icons/icone-192.png" alt="" width="54" height="54">
      <div><h1>${esc(titulo)}</h1><p>Serviço de Medicina Interna · Área C · ULS Santa Maria</p><p class="fil">${esc(subtitulo)}</p></div>
    </div>
    ${qr ? `<div class="cab-imp-qr">${qr}<span>Ver online / Subscrever</span></div>` : ''}
  </header>`;
}

function imprimirHtml(html) {
  let c = $('#impressao');
  if (!c) {
    c = document.createElement('div');
    c.id = 'impressao';
    document.body.append(c);
  }
  c.innerHTML = html;
  document.body.classList.add('a-imprimir');
  const limpar = () => {
    document.body.classList.remove('a-imprimir');
    window.removeEventListener('afterprint', limpar);
  };
  window.addEventListener('afterprint', limpar);
  setTimeout(() => window.print(), 150);
}

function construirImpressao({ ano, meses, tipos, canceladas }) {
  const evs = dados.eventos
    .filter((e) => e.data.startsWith(String(ano)) && meses.includes(Number(e.data.slice(5, 7)) - 1) && tipos.includes(e.tipo) && (canceladas || !['cancelada', 'adiada'].includes(e.estado)))
    .sort(ordenar);
  const fer = feriadosMapa();
  const diaSem = (s) => new Intl.DateTimeFormat('pt-PT', { weekday: 'short' }).format(deIso(s)).replace('.', '');
  const linhas = (lista) =>
    lista
      .map((e) => {
        const r = responsavel(e);
        const f = fer.get(e.data);
        return `<tr class="${e.estado === 'cancelada' ? 'canc' : ''}" style="--c:${cor(e)}">
          <td class="d"><b>${deIso(e.data).getDate()}</b> <span>${esc(diaSem(e.data))}</span></td>
          <td class="h">${esc(e.inicio)}–${esc(e.fim)}</td>
          <td class="t"><i class="pt" style="background:${cor(e)}"></i>${esc(TIPOS[e.tipo].curto)}</td>
          <td>${esc(e.titulo) || '<span class="v">—</span>'}${f && !f.facultativo ? ` <small class="fer">⚑ ${esc(f.nome)}</small>` : ''}</td>
          <td>${esc(oradoresTexto(e)) || '<span class="v">—</span>'}${e.moderador ? `<br><small>Moderação: ${esc(e.moderador)}</small>` : ''}${e.patrocinador ? `<br><small>Patrocínio: ${esc(e.patrocinador)}</small>` : ''}</td>
          <td>${r && r.valor ? `<span class="rp" style="--rc:${r.cor || '#6B7280'}">${esc(r.valor)}</span>` : r ? '<span class="v">—</span>' : ''}${e.tipo === 'visita' && e.responsavel ? `<br><small>${esc(e.responsavel)}</small>` : ''}</td>
          <td>${esc(e.local) || ''}</td>
          <td class="s"><span class="es ${e.estado}">${SIMB_ESTADO[e.estado] || ''}</span> ${esc(ESTADOS[e.estado])}</td></tr>`;
      })
      .join('');
  let corpo = '';
  for (const m of [...meses].sort((a, b) => a - b)) {
    const doMes = evs.filter((e) => Number(e.data.slice(5, 7)) - 1 === m);
    if (!doMes.length) continue;
    corpo += `<section class="mes-imp"><h2 class="cap">${esc(nomeMes(ano, m))} de ${ano} <small>${doMes.length} sessões</small></h2>
      <table><thead><tr><th>Dia</th><th>Hora</th><th>Tipo</th><th>Tema</th><th>Orador(es)</th><th>Sector / área</th><th>Local</th><th>Estado</th></tr></thead><tbody>${linhas(doMes)}</tbody></table></section>`;
  }
  const mesesTxt = meses.length === 12 ? 'todos os meses' : [...meses].sort((a, b) => a - b).map((m) => nomeMes(ano, m)).join(', ');
  const tiposTxt = tipos.length === TIPOS_SESSAO.length ? 'todos os tipos' : tipos.map((t) => TIPOS[t].curto).join(', ');
  const legenda = `<div class="leg-imp">${TIPOS_SESSAO.filter((t) => tipos.includes(t)).map((t) => `<span><i class="pt" style="background:${TIPOS[t].cor}"></i>${esc(TIPOS[t].nome)}</span>`).join('')}
    <span><b class="es realizada">✔</b> Realizada</span><span><b class="es planeada">○</b> Planeada</span><span><b class="es adiada">↷</b> Adiada</span><span><b class="es cancelada">✖</b> Cancelada</span><span>⚑ Feriado</span></div>`;
  const sub = `Meses: ${mesesTxt} · Tipos: ${tiposTxt} · ${evs.length} sessões · Emitido em ${new Intl.DateTimeFormat('pt-PT', { dateStyle: 'long' }).format(new Date())}`;
  return `${htmlCabImpressao(`Actividades Formativas e Científicas — ${ano}`, sub)}${legenda}${corpo || '<p class="v">Sem sessões para os critérios escolhidos.</p>'}`;
}

function construirCalendarioImpressao({ ano, meses, tipos, canceladas }) {
  const fer = feriadosMapa();
  const evs = dados.eventos
    .filter((e) => e.data.startsWith(String(ano)) && tipos.includes(e.tipo) && (canceladas || !['cancelada', 'adiada'].includes(e.estado)))
    .sort(ordenar);
  const porDia = new Map();
  for (const e of evs) porDia.set(e.data, [...(porDia.get(e.data) || []), e]);
  const legenda = `<div class="leg-imp">${TIPOS_SESSAO.filter((t) => tipos.includes(t)).map((t) => `<span><i class="pt" style="background:${TIPOS[t].cor}"></i>${esc(TIPOS[t].nome)}</span>`).join('')}<span>⚑ Feriado</span></div>`;
  const paginas = [...meses]
    .sort((a, b) => a - b)
    .map((m) => {
      const primeiro = new Date(ano, m, 1, 12);
      let dia = inicioSemana(primeiro);
      let celulas = DIAS.map((n) => `<div class="cal-imp-dsem">${n}</div>`).join('');
      for (let i = 0; i < 42; i++) {
        const s = iso(dia);
        const fora = dia.getMonth() !== m;
        if (i === 35 && fora) break;
        const f = fer.get(s);
        const doDia = porDia.get(s) || [];
        celulas += `<div class="cal-imp-dia ${fora ? 'fora' : ''} ${f && !f.facultativo ? 'feriado' : ''}">
          <span class="cal-imp-num">${dia.getDate()}</span>
          ${f ? `<span class="cal-imp-fer">⚑ ${esc(f.nome.replace(/ \(.*\)/, ''))}</span>` : ''}
          ${doDia.map((e) => `<div class="cal-imp-ev ${e.estado === 'cancelada' ? 'canc' : ''}" style="--c:${cor(e)}"><b>${esc(e.inicio)} ${esc(nomeCurto(e))}${respTexto(e) ? ' · ' + esc(respTexto(e)) : ''}</b>${e.titulo ? esc(e.titulo) : ''}${oradoresTexto(e) ? `<br><small>${esc(oradoresTexto(e))}</small>` : ''}</div>`).join('')}
        </div>`;
        dia = somarDias(dia, 1);
      }
      const tituloMes = `${nomeMes(ano, m)} de ${ano}`;
      const sub = `Calendário mensal para afixar · Emitido em ${new Intl.DateTimeFormat('pt-PT', { dateStyle: 'long' }).format(new Date())}`;
      return `<section class="cal-imp-pagina">${htmlCabImpressao(tituloMes.charAt(0).toUpperCase() + tituloMes.slice(1), sub)}<div class="cal-imp-grelha">${celulas}</div>${legenda}</section>`;
    })
    .join('');
  return paginas || '<p class="v">Sem meses seleccionados.</p>';
}

function construirResumoOrador({ nome, ano }) {
  const { todas, apresentacoes, moderacoes, grau } = sessoesDoParticipante(dados.eventos, nome, ano || null);
  const realizadas = todas.filter((x) => x.evento.estado === 'realizada').length;
  const periodo = ano ? `Ano ${ano}` : 'Todos os anos';
  const hojeTxt = new Intl.DateTimeFormat('pt-PT', { dateStyle: 'long' }).format(new Date());
  const linhas = todas
    .map(({ evento: e, papeis }) => `<tr style="--c:${cor(e)}">
      <td class="d"><b>${esc(fmtDiaMes(e.data))}</b> <span>${esc(e.data.slice(0, 4))}</span></td>
      <td class="h">${esc(e.inicio)}–${esc(e.fim)}</td>
      <td class="t"><i class="pt" style="background:${cor(e)}"></i>${esc(TIPOS[e.tipo].curto)}</td>
      <td>${esc(e.titulo) || '<span class="v">Tema por definir</span>'}${respTexto(e) ? `<br><small>${esc(responsavel(e)?.rotulo)}: ${esc(respTexto(e))}</small>` : ''}</td>
      <td>${esc(papeis.join(' · '))}</td>
      <td class="s"><span class="es ${e.estado}">${SIMB_ESTADO[e.estado] || ''}</span> ${esc(ESTADOS[e.estado])}</td>
    </tr>`)
    .join('');
  return `${htmlCabImpressao('Resumo de Actividades Formativas e Científicas', `${nome}${grau ? ` · ${grau}` : ''} · ${periodo}`)}
    <div class="resumo-kpis">
      <div class="resumo-kpi"><b>${todas.length}</b><span>Total de participações</span></div>
      <div class="resumo-kpi"><b>${apresentacoes}</b><span>Como orador</span></div>
      <div class="resumo-kpi"><b>${moderacoes}</b><span>Como moderador</span></div>
      <div class="resumo-kpi"><b>${realizadas}</b><span>Sessões realizadas</span></div>
    </div>
    ${todas.length ? `<table><thead><tr><th>Data</th><th>Hora</th><th>Tipo</th><th>Tema</th><th>Papel</th><th>Estado</th></tr></thead><tbody>${linhas}</tbody></table>` : '<p class="v">Sem participações registadas para este período.</p>'}
    <div class="resumo-rodape">
      <span>Documento gerado automaticamente a partir do registo da Área C (ULS Santa Maria). Não contém dados de doentes.</span>
      <span>Emitido em ${esc(hojeTxt)}</span>
    </div>`;
}

function construirCartazEvento(e) {
  const link = linkEvento(e.id);
  const qr = qrSvg(link, { tamanhoPx: 140, rotulo: 'Código QR para abrir esta sessão' });
  const r = responsavel(e);
  return `<section class="cartaz-imp" style="--c:${cor(e)}">
    <div class="cartaz-topo">
      <img src="icons/icone-192.png" alt="" width="56" height="56">
      <div style="text-align:left"><strong>Serviço de Medicina Interna · Área C</strong><br><span style="color:#555;font-size:10pt">ULS Santa Maria · Actividades Formativas e Científicas</span></div>
    </div>
    <div class="cartaz-tipo">${esc(TIPOS[e.tipo].nome)}${r?.valor ? ` · ${esc(r.valor)}` : ''}</div>
    <div class="cartaz-data">${esc(fmtDiaMes(e.data))}</div>
    <p class="cartaz-hora">${esc(fmtLonga(e.data))} · ${esc(e.inicio)}–${esc(e.fim)}</p>
    <h1 class="cartaz-titulo">${esc(e.titulo || (e.tipo === 'visita' ? 'Visita Clínica' : 'Tema por definir'))}</h1>
    ${oradoresTexto(e) ? `<p class="cartaz-meta"><b>Orador(es):</b> ${esc(oradoresTexto(e))}</p>` : ''}
    ${e.moderador ? `<p class="cartaz-meta"><b>Moderação:</b> ${esc(e.moderador)}</p>` : ''}
    ${e.patrocinador ? `<p class="cartaz-meta"><b>Patrocínio:</b> ${esc(e.patrocinador)}</p>` : ''}
    ${e.local ? `<p class="cartaz-meta"><b>Local:</b> ${esc(e.local)}</p>` : ''}
    ${e.ligacao && urlSegura(e.ligacao) ? `<p class="cartaz-meta"><b>Ligação:</b> ${esc(e.ligacao)}</p>` : ''}
    ${qr ? `<div class="cartaz-qr">${qr}<span>Leia o código QR para ver os detalhes e adicionar ao calendário</span></div>` : ''}
  </section>`;
}

function gerarPdf() {
  const ano = Number($('#pdf-ano', dialogo).value);
  const formato = dialogo.querySelector('input[name="pdf-formato"]:checked')?.value || 'lista';
  const meses = [...dialogo.querySelectorAll('input[name="pdf-mes"]:checked')].map((c) => Number(c.value));
  const tipos = [...dialogo.querySelectorAll('input[name="pdf-tipo"]:checked')].map((c) => c.value);
  if (!meses.length || !tipos.length) return avisar('Escolha pelo menos um mês e um tipo de sessão.');
  const canceladas = $('#pdf-canceladas', dialogo).checked;
  dialogo.close();
  imprimirHtml(formato === 'calendario' ? construirCalendarioImpressao({ ano, meses, tipos, canceladas }) : construirImpressao({ ano, meses, tipos, canceladas }));
}

function gerarPdfOrador(nome, ano = null) {
  if (!nome) return avisar('Indique o nome do participante.');
  if (dialogo.open) dialogo.close();
  imprimirHtml(construirResumoOrador({ nome, ano: ano ? Number(ano) : null }));
}

function abrirResumoOradorDialogo() {
  const nomes = unicosOrdenados(dados.eventos.flatMap((e) => [...(e.oradores || []).map((o) => o.nome), e.moderador]));
  const ano = vista.anoEstat || anoPorDefeito();
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">✕</button>
    <h2 id="dialogo-titulo">Resumo de actividades por orador (PDF)</h2>
    <p style="color:var(--suave);margin-top:0">Gera um resumo formal em PDF com todas as sessões apresentadas ou moderadas (útil para CV ou avaliação de internato).</p>
    ${nomes.length ? `
      <form class="formulario" data-form-resumo-orador>
        <label class="largo">Orador / moderador<input name="nome" list="dl-participantes" placeholder="Escolha ou escreva o nome" required></label>
        <label>Período<select name="ano"><option value="">Todos os anos</option>${anos().map((a) => `<option value="${a}" ${a === ano ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
        <div class="accoes largo"><button type="button" class="btn" data-fechar>Cancelar</button><button class="btn btn-primario">Gerar PDF</button></div>
      </form>
      ${htmlDatalist('dl-participantes', nomes)}
    ` : '<p class="vazio">Ainda não há oradores ou moderadores registados nos dados.</p><div class="accoes"><button type="button" class="btn" data-fechar>Fechar</button></div>'}`);
}

function abrirQrEvento(id) {
  const e = dados.eventos.find((x) => x.id === id);
  if (!e) return;
  const link = linkEvento(id);
  const qr = qrSvg(link, { tamanhoPx: 196, rotulo: `Código QR para ${tituloEvento(e)}` });
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">✕</button>
    <h2 id="dialogo-titulo">QR e cartaz da sessão</h2>
    <p style="margin:0;color:var(--suave)">${esc(fmtDiaMes(e.data))} · ${esc(tituloEvento(e))}</p>
    <div class="qr-modal">
      ${qr || '<p class="vazio">Endereço demasiado longo para código QR.</p>'}
      <code style="font-size:.78rem">${esc(link)}</code>
    </div>
    <div class="accoes">
      <button type="button" class="btn" data-copiar-ev="${esc(id)}">Copiar ligação</button>
      <button type="button" class="btn btn-primario" data-cartaz-ev="${esc(id)}">Imprimir cartaz (PDF)</button>
      <button type="button" class="btn" data-ev="${esc(id)}">Voltar</button>
    </div>`);
}

// --- Separador: Edição -----------------------------------------------------------------
// O token fica só na sessão do navegador; só é guardado no dispositivo se o utilizador pedir («lembrar»).
const CHAVE_TOKEN_SESSAO = 'actividades-token-sessao';
function configGithub() {
  let g = {};
  try { g = JSON.parse(localStorage.getItem(CHAVE_GITHUB) || '{}'); } catch { g = {}; }
  const lembrado = g.token || '';
  const { token: _t, lembrar: _l, ...resto } = g;
  return { repo: 'lspinhia/Area-C', ramo: 'main', caminho: 'actividades/data/actividades.json', ...resto, token: sessionStorage.getItem(CHAVE_TOKEN_SESSAO) || lembrado, lembrar: !!lembrado };
}

function renderEdicao() {
  if (!edicao) {
    main.innerHTML = '<div class="cartao"><p>Active o modo de edição nas Definições (roda dentada, no fim dos separadores).</p></div>';
    return;
  }
  const g = configGithub();
  const cfg = dados.configuracao;
  let baseRasc = null;
  try { baseRasc = JSON.parse(localStorage.getItem(CHAVE_BASE) || 'null'); } catch { baseRasc = null; }
  const diff = haRascunho() ? resumoAlteracoes(baseRasc || publicados, dados) : null;
  const totalDiff = diff ? diff.adicionadas.length + diff.alteradas.length + diff.eliminadas.length : 0;
  const htmlDiff = diff
    ? totalDiff || diff.configAlterada
      ? `<p style="margin:6px 0 4px;font-size:.9rem"><b>+${diff.adicionadas.length}</b> nova(s) · <b>~${diff.alteradas.length}</b> alterada(s) · <b>-${diff.eliminadas.length}</b> eliminada(s)${diff.configAlterada ? ' · configuração alterada' : ''}</p>
         <ul class="diff-lista">
           ${diff.adicionadas.slice(0, 12).map((e) => `<li class="clicavel" data-ev="${esc(e.id)}"><span class="diff-tag add">+ Nova</span><span>${esc(fmtCurta(e.data))} · ${esc(tituloEvento(e))}</span></li>`).join('')}
           ${diff.alteradas.slice(0, 12).map((e) => `<li class="clicavel" data-ev="${esc(e.id)}"><span class="diff-tag mod">~ Edição</span><span>${esc(fmtCurta(e.data))} · ${esc(tituloEvento(e))}</span></li>`).join('')}
           ${diff.eliminadas.slice(0, 12).map((e) => `<li><span class="diff-tag del">- Removida</span><span>${esc(fmtCurta(e.data))} · ${esc(tituloEvento(e))}</span></li>`).join('')}
         </ul>`
      : '<p class="vazio" style="margin:6px 0 0">Sem diferenças face à base publicada.</p>'
    : '';
  main.innerHTML = `
    <div class="cabecalho-sep"><div><h2>Edição dos dados</h2>
      <p>As alterações ficam guardadas neste dispositivo até serem publicadas. A página pública só muda depois de publicar.</p></div></div>
    <div class="grelha">
      <section class="cartao"><h3>Estado</h3>
        <p>${haRascunho() ? '<b>Há alterações locais por publicar.</b>' : 'Sem alterações locais: está a ver os dados publicados.'}</p>
        <p>${dados.eventos.length} actividades no total.</p>
        <div class="barra">
          <button class="btn btn-primario" data-novo>+ Nova actividade</button>
          ${pilhaDesfazer.length ? '<button class="btn" data-desfazer>↶ Anular última</button>' : ''}
          <button class="btn" data-exportar-json>Exportar JSON</button>
          <label class="btn" style="cursor:pointer">Importar JSON<input type="file" accept="application/json,.json" data-importar hidden></label>
          ${haRascunho() ? '<button class="btn btn-perigo" data-descartar>Descartar alterações locais</button>' : ''}
        </div>
        ${htmlDiff}
      </section>
      <section class="cartao"><h3>Publicar no GitHub</h3>
        <p>Grava o ficheiro de dados directamente no repositório. A página pública e os calendários subscritos actualizam-se em 1 a 2 minutos.</p>
        <form data-form-github class="formulario">
          <label>Repositório<input name="repo" value="${esc(g.repo)}"></label>
          <label>Ramo<input name="ramo" value="${esc(g.ramo)}"></label>
          <label class="largo">Ficheiro<input name="caminho" value="${esc(g.caminho)}"></label>
          <label class="largo">Token de acesso pessoal<input name="token" type="password" autocomplete="off" value="${esc(g.token)}" placeholder="github_pat_…"></label>
          <label class="linha largo"><input type="checkbox" name="lembrar" ${g.lembrar ? 'checked' : ''}> Lembrar o token neste dispositivo (não use em computadores partilhados)</label>
          <div class="largo"><button type="button" class="ligacao-btn" data-esquecer-token>Esquecer o token</button></div>
          <div class="accoes largo" style="margin:0"><button type="submit" class="btn btn-primario" ${haRascunho() ? '' : 'disabled'}>Publicar alterações</button></div>
        </form>
      </section>
      <section class="cartao"><h3>Gerar sessões periódicas</h3>
        <p>Cria as sessões clínicas (terças-feiras), externas (2.ª terça-feira) e mensais (última sexta-feira) de um ano, excluindo feriados nacionais, o 13 de Junho e os períodos de pausa. Não duplica sessões já existentes.</p>
        <div class="barra"><input type="number" min="2000" max="2100" value="${Math.max(...anos()) + (dados.eventos.some((e) => e.data.startsWith(String(Math.max(...anos())))) ? 1 : 0)}" data-ano-gerar style="width:110px" aria-label="Ano a gerar"><button class="btn" data-gerar>Gerar</button></div>
      </section>
      <section class="cartao"><h3>Períodos de pausa</h3>
        <p>Intervalos sem sessões periódicas (por exemplo, férias de Verão). Aplica-se às gerações futuras; as sessões já criadas nesse período podem ser canceladas em bloco.</p>
        <ul class="lista">${(cfg.pausas || []).map((p, i) => `<li style="padding:6px 0;display:flex;gap:8px;align-items:center">${esc(fmtCurta(p.inicio))} – ${esc(fmtCurta(p.fim))} ${esc(p.nome || '')}<span class="espaco" style="flex:1"></span><button class="btn" data-cancelar-pausa="${i}">Cancelar sessões</button><button class="btn btn-perigo" data-remover-pausa="${i}" aria-label="Remover">✕</button></li>`).join('') || '<li class="vazio">Nenhum.</li>'}</ul>
        <form data-form-pausa class="barra" style="margin-top:8px"><input type="date" name="inicio" required aria-label="Início"><input type="date" name="fim" required aria-label="Fim"><input name="nome" placeholder="Descrição" style="flex:1"><button class="btn">Acrescentar</button></form>
      </section>
      <section class="cartao"><h3>Dias sem actividade adicionais</h3>
        <p>Outros dias a excluir, além dos feriados nacionais e do 13 de Junho (por exemplo, tolerâncias de ponto).</p>
        <ul class="lista">${(cfg.feriadosAdicionais || []).map((f, i) => `<li style="padding:6px 0;display:flex;gap:8px;align-items:center">${esc(fmtCurta(f.data))} ${esc(f.nome)}<span style="flex:1"></span><button class="btn btn-perigo" data-remover-feriado="${i}" aria-label="Remover">✕</button></li>`).join('') || '<li class="vazio">Nenhum.</li>'}</ul>
        <form data-form-feriado class="barra" style="margin-top:8px"><input type="date" name="data" required aria-label="Data"><input name="nome" placeholder="Descrição" required style="flex:1"><button class="btn">Acrescentar</button></form>
      </section>
      <section class="cartao instrucoes" style="grid-column:1/-1"><h3>Como editar</h3>
        <ol>
          <li>Abra uma actividade (em qualquer separador ou no calendário) e escolha <b>Editar</b>; para criar uma nova, use <b>+ Nova</b>.</li>
          <li>Ao mudar a data de uma <b>sessão externa</b>, mantenha seleccionada a opção «Trocar com a sessão clínica»: a sessão clínica passa automaticamente para a terça-feira libertada.</li>
          <li>As <b>visitas clínicas</b> e as sessões do <b>CAML</b> são introduzidas manualmente, com o dia e a hora efectivos.</li>
          <li>Depois de cada sessão, actualize o estado para <b>Realizada</b>, <b>Adiada</b> ou <b>Cancelada</b>; as estatísticas dependem disso.</li>
          <li>Para publicar, use <b>Publicar alterações</b> (requer um token do GitHub, ver abaixo) ou <b>Exportar JSON</b> e carregue o ficheiro em <code>actividades/data/actividades.json</code> no GitHub (botão <i>Add file → Upload files</i>).</li>
          <li><b>Token:</b> em GitHub → <i>Settings → Developer settings → Fine-grained tokens</i>, crie um token apenas para o repositório Area-C, com a permissão <i>Contents: Read and write</i>. Não partilhe o token.</li>
          <li><b>Não registe dados de doentes.</b> O site é público.</li>
        </ol>
      </section>
    </div>`;
}

async function publicarGithub(g) {
  const url = `https://api.github.com/repos/${g.repo}/contents/${g.caminho}`;
  const cab = { Authorization: `Bearer ${g.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  const r1 = await fetch(`${url}?ref=${encodeURIComponent(g.ramo)}`, { headers: cab, cache: 'no-store' });
  if (!r1.ok && r1.status !== 404) throw new Error(`GitHub respondeu ${r1.status} ao ler o ficheiro. Verifique o token e o repositório.`);
  let sha;
  let remoto = null;
  if (r1.ok) {
    const j = await r1.json();
    sha = j.sha;
    try { remoto = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(String(j.content).replace(/\n/g, '')), (c) => c.charCodeAt(0)))); } catch { remoto = null; }
  }
  // Conflito: alguém publicou depois de o rascunho ter começado?
  if (remoto && validarDados(remoto).length === 0) {
    let base = null;
    try { base = JSON.parse(localStorage.getItem(CHAVE_BASE) || 'null'); } catch { base = null; }
    if (remoto.actualizado !== (base?.actualizado ?? publicados?.actualizado)) {
      const quando = remoto.actualizado ? new Date(remoto.actualizado).toLocaleString('pt-PT') : 'data desconhecida';
      if (base) {
        const { dados: fundidos, conflitos } = fundirDados(base, dados, remoto);
        const aviso = conflitos.length
          ? `Os dados publicados mudaram (${quando}) desde que começou a editar, e ${conflitos.length} item(ns) foram alterados dos dois lados (${conflitos.slice(0, 5).join(', ')}). As alterações separadas são juntas; nesses itens prevalece a sua versão.\n\nPublicar?`
          : `Os dados publicados mudaram (${quando}) desde que começou a editar. As alterações de ambos serão juntas, sem perder nenhuma.\n\nPublicar?`;
        if (!confirm(aviso)) throw new Error('Publicação cancelada. Nada foi alterado no GitHub.');
        dados = fundidos;
      } else if (!confirm(`Os dados publicados mudaram (${quando}) desde que começou a editar e não é possível juntá-los automaticamente. Publicar vai SUBSTITUIR essas alterações pelo seu rascunho.\n\nPublicar mesmo assim?`)) {
        throw new Error('Publicação cancelada. Nada foi alterado no GitHub.');
      }
    }
  }
  const repetidas = duplicadas(dados.eventos);
  if (repetidas.length) {
    throw new Error(`Há sessões repetidas no mesmo dia (${repetidas.slice(0, 3).map((d) => d.chave.replaceAll('|', ' ').trim()).join('; ')}). Corrija ou cancele uma delas antes de publicar.`);
  }
  dados.actualizado = new Date().toISOString();
  const texto = JSON.stringify(dados, null, 2) + '\n';
  const bytes = new TextEncoder().encode(texto);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const r2 = await fetch(url, {
    method: 'PUT',
    headers: { ...cab, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: `Actualização das actividades (${new Date().toLocaleString('pt-PT')})`, content: btoa(bin), sha, branch: g.ramo }),
  });
  if (!r2.ok) throw new Error(`GitHub respondeu ${r2.status} ao gravar: ${(await r2.json().catch(() => ({}))).message || ''}`);
  publicados = structuredClone(dados);
  localStorage.removeItem(CHAVE_RASCUNHO);
  localStorage.removeItem(CHAVE_BASE);
}

// --- Diálogos: detalhe e formulário ------------------------------------------------------
function abrirDialogo(html) {
  $('.dialogo-corpo', dialogo).innerHTML = html;
  if (!dialogo.open) dialogo.showModal();
}

function mostrarDetalhe(id) {
  const e = dados.eventos.find((x) => x.id === id);
  if (!e) return;
  const f = feriadosMapa().get(e.data);
  const campo = (rotulo, valor) => (valor ? `<dt>${rotulo}</dt><dd>${valor}</dd>` : '');
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">✕</button>
    ${responsavel(e) ? `<p class="destaque-area" style="${estiloResp(e)}">${responsavel(e).rotulo}: <b>${esc(respTexto(e)) || 'por indicar'}</b></p>` : ''}
    <p class="detalhe-tipo" style="--c:${cor(e)}"><i class="ponto" style="--c:${cor(e)}"></i>${esc(TIPOS[e.tipo].nome)}</p>
    <h2 id="dialogo-titulo">${esc(e.titulo || (e.tipo === 'visita' ? 'Visita clínica' : 'Tema por definir'))}</h2>
    <p class="cap" style="margin:0">${esc(fmtLonga(e.data))}, ${esc(e.inicio)}–${esc(e.fim)} ${etiquetaEstado(e)}</p>
    ${f ? `<p class="aviso-dados">Este dia é ${esc(f.nome)}.</p>` : ''}
    <dl class="detalhe">
      ${campo('Orador(es)', (e.oradores || []).map((o) => `${esc(o.nome)}${o.grau ? ` <span class="etiqueta">${esc(o.grau)}</span>` : ''}`).join('<br>'))}
      ${campo('Moderador', esc(e.moderador))}
      ${campo('Patrocinador', esc(e.patrocinador))}
      ${e.tipo === 'externa' ? campo('Declaração de conflitos de interesse', e.declaracaoConflitos ? 'Registada' : 'Por registar') : ''}
      ${campo('Enfermaria', esc(e.enfermaria))}
      ${campo('Médico responsável', esc(e.responsavel))}
      ${campo('Local', esc(e.local))}
      ${campo('Ligação', e.ligacao ? ligacaoSegura(e.ligacao, e.ligacao) : '')}
      ${campo('Anexos', (e.anexos || []).map((a) => ligacaoSegura(a.url, a.nome || a.url)).join('<br>'))}
      ${campo('Notas', esc(e.notas).replace(/\n/g, '<br>'))}
    </dl>
    ${edicao ? `<div class="estado-rapido" role="group" aria-label="Alterar estado rapidamente"><span>Estado:</span>${Object.entries(ESTADOS).map(([k, v]) => `<button type="button" class="btn" data-estado-rapido="${k}" data-ev-id="${esc(e.id)}" aria-pressed="${e.estado === k}">${v}</button>`).join('')}</div>` : ''}
    <div class="accoes">
      <button class="btn" data-anuncio="${esc(e.id)}">Copiar anúncio</button>
      <button class="btn" data-qr-ev="${esc(e.id)}">QR / Cartaz</button>
      <button class="btn" data-copiar-ev="${esc(e.id)}">Copiar ligação</button>
      <button class="btn" data-ics-um="${esc(e.id)}">Adicionar ao calendário</button>
      ${edicao ? `<button class="btn btn-perigo" data-eliminar="${esc(e.id)}">Eliminar</button><button class="btn" data-duplicar="${esc(e.id)}">Duplicar</button><button class="btn btn-primario" data-editar="${esc(e.id)}">Editar</button>` : ''}
    </div>`);
}

// --- Pesquisa global / Paleta de comandos (Ctrl+K ou /) ------------------------------
let idxPaleta = 0;
function acoesPaleta() {
  return [
    { rotulo: 'Ir para Início', sub: 'Resumo e próxima sessão', acao: () => { location.hash = 'inicio'; } },
    { rotulo: 'Ir para Calendário', sub: 'Vista mensal e semanal', acao: () => { location.hash = 'calendario'; } },
    { rotulo: 'Ir para Estatísticas', sub: 'Gráficos e relatórios', acao: () => { location.hash = 'estatisticas'; } },
    { rotulo: 'Ir para Definições', sub: 'Tema, cores, letra e o meu sector', acao: () => { location.hash = 'definicoes'; } },
    { rotulo: 'Alternar tema claro / escuro', sub: `Actual: ${modoEfectivo()}`, acao: () => { tema = modoEfectivo() === 'escuro' ? 'claro' : 'escuro'; guardarOpcao(CHAVE_TEMA, tema); aplicarAparencia(); avisar(`Tema ${tema}.`); } },
    { rotulo: 'Exportar lista em PDF', sub: 'Escolher meses e tipos', acao: () => abrirPdf('') },
    { rotulo: 'Abrir Manual do Utilizador (PDF)', sub: 'Guia completo + resumo numa só página', acao: () => { const u = urlManual(); if (window.__TAURI__?.opener?.openUrl) window.__TAURI__.opener.openUrl(u).catch(() => {}); else window.open(u, '_blank', 'noopener'); } },
    ...(edicao ? [{ rotulo: '+ Nova actividade', sub: 'Abrir formulário de criação', acao: () => mostrarFormulario(null, 'clinica') }] : []),
  ];
}
function abrirPesquisa() {
  idxPaleta = 0;
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">✕</button>
    <h2 id="dialogo-titulo">Pesquisar actividades e acções</h2>
    <input type="search" id="paleta-q" class="paleta-input" placeholder="Pesquisar tema, orador, sector, patrocinador, data…" autocomplete="off" aria-label="Pesquisar">
    <ul class="paleta-lista" id="paleta-res"></ul>
    <p class="paleta-dica"><span><kbd>↑</kbd> <kbd>↓</kbd> navegar</span><span><kbd>Enter</kbd> abrir</span><span><kbd>Esc</kbd> fechar</span></p>`);
  const inp = $('#paleta-q', dialogo);
  const res = $('#paleta-res', dialogo);
  const desenhar = () => {
    const q = inp.value.trim().toLowerCase();
    const acoes = acoesPaleta().filter((a) => !q || `${a.rotulo} ${a.sub}`.toLowerCase().includes(q));
    const evs = q
      ? dados.eventos
          .filter((e) => JSON.stringify([e.titulo, e.oradores, e.moderador, e.patrocinador, e.responsavel, respTexto(e), e.local, e.notas, e.data, TIPOS[e.tipo].nome]).toLowerCase().includes(q))
          .slice(0, 14)
      : dados.eventos.filter((e) => e.data >= hojeIso() && e.estado !== 'cancelada').slice(0, 6);
    const itens = [];
    let html = '';
    if (evs.length) {
      html += `<li class="paleta-grupo">${q ? `Actividades (${evs.length})` : 'Próximas actividades'}</li>`;
      for (const e of evs) {
        const i = itens.length;
        itens.push({ tipo: 'ev', id: e.id });
        html += `<li><button type="button" class="paleta-item ${i === idxPaleta ? 'ativo' : ''}" data-paleta-i="${i}"><i class="ponto" style="--c:${cor(e)}"></i><span><b>${esc(tituloEvento(e))}</b><span class="paleta-sub">${esc(fmtCurta(e.data))}, ${esc(e.inicio)} · ${esc(ESTADOS[e.estado])}${oradoresTexto(e) ? ' · ' + esc(oradoresTexto(e)) : ''}</span></span></button></li>`;
      }
    }
    if (acoes.length) {
      html += '<li class="paleta-grupo">Acções rápidas</li>';
      for (const a of acoes) {
        const i = itens.length;
        itens.push({ tipo: 'acao', acao: a.acao });
        html += `<li><button type="button" class="paleta-item ${i === idxPaleta ? 'ativo' : ''}" data-paleta-i="${i}"><span><b>${esc(a.rotulo)}</b><span class="paleta-sub">${esc(a.sub)}</span></span></button></li>`;
      }
    }
    if (!itens.length) html = '<li class="vazio" style="padding:10px 6px">Sem resultados.</li>';
    res.innerHTML = html;
    res._itens = itens;
  };
  desenhar();
  inp.focus();
  inp.addEventListener('input', () => { idxPaleta = 0; desenhar(); });
  inp.addEventListener('keydown', (ev) => {
    const itens = res._itens || [];
    if (!itens.length) return;
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      idxPaleta = (idxPaleta + 1) % itens.length;
      desenhar();
      res.querySelector('.ativo')?.scrollIntoView({ block: 'nearest' });
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      idxPaleta = (idxPaleta - 1 + itens.length) % itens.length;
      desenhar();
      res.querySelector('.ativo')?.scrollIntoView({ block: 'nearest' });
    } else if (ev.key === 'Enter') {
      ev.preventDefault();
      const sel = itens[idxPaleta];
      if (!sel) return;
      dialogo.close();
      if (sel.tipo === 'ev') mostrarDetalhe(sel.id);
      else sel.acao();
    }
  });
  res.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-paleta-i]');
    if (!b) return;
    const sel = (res._itens || [])[Number(b.dataset.paletaI)];
    if (!sel) return;
    dialogo.close();
    if (sel.tipo === 'ev') mostrarDetalhe(sel.id);
    else sel.acao();
  });
}

function unicosOrdenados(valores) {
  return [...new Set(valores.map((v) => String(v || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-PT'));
}
function htmlDatalist(id, valores) {
  return `<datalist id="${id}">${valores.map((v) => `<option value="${esc(v)}">`).join('')}</datalist>`;
}

function linhaOrador(o = {}) {
  return `<div class="linha-din"><input name="orador-nome" list="dl-oradores" placeholder="Nome" value="${esc(o.nome)}" aria-label="Nome do orador">
    <select name="orador-grau" aria-label="Grau"><option value="">Grau…</option>${GRAUS.map((g) => `<option ${g === o.grau ? 'selected' : ''}>${g}</option>`).join('')}</select>
    <button type="button" class="btn" data-remover-linha aria-label="Remover">✕</button></div>`;
}
function linhaAnexo(a = {}) {
  return `<div class="linha-din"><input name="anexo-nome" placeholder="Descrição" value="${esc(a.nome)}" aria-label="Descrição do anexo">
    <input name="anexo-url" type="url" placeholder="https://…" value="${esc(a.url)}" aria-label="Endereço do anexo">
    <button type="button" class="btn" data-remover-linha aria-label="Remover">✕</button></div>`;
}

function mostrarFormulario(id, tipoNovo, base) {
  const orig = id ? dados.eventos.find((x) => x.id === id) : null;
  const tipo = orig?.tipo || base?.tipo || tipoNovo || 'clinica';
  const h = dados.configuracao.horarios?.[tipo] || { inicio: '12:00', fim: '13:00' };
  const e = orig || {
    tipo, data: base?.data || iso(vista.calData), inicio: h.inicio, fim: h.fim, titulo: '', oradores: [], moderador: '',
    local: dados.configuracao.localPorDefeito?.[tipo] || '', ligacao: '', estado: 'planeada', notas: '', anexos: [],
    patrocinador: '', declaracaoConflitos: false, areaResponsavel: '', areaOutra: '', setorResponsavel: '', setorOutro: '', enfermaria: '', responsavel: '', ...(base || {}),
  };
  const dlOradores = unicosOrdenados(dados.eventos.flatMap((x) => (x.oradores || []).map((o) => o.nome)));
  const dlModeradores = unicosOrdenados(dados.eventos.map((x) => x.moderador));
  const dlPatrocinadores = unicosOrdenados(dados.eventos.map((x) => x.patrocinador));
  const dlLocais = unicosOrdenados(dados.eventos.map((x) => x.local));
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">✕</button>
    <h2 id="dialogo-titulo">${orig ? 'Editar actividade' : 'Nova actividade'}</h2>
    ${htmlDatalist('dl-oradores', dlOradores)}
    ${htmlDatalist('dl-moderadores', dlModeradores)}
    ${htmlDatalist('dl-patrocinadores', dlPatrocinadores)}
    ${htmlDatalist('dl-locais', dlLocais)}
    <form class="formulario" data-form-evento="${esc(id || '')}">
      <p class="aviso-dados largo">Página pública: não introduza dados de doentes nem informação clínica identificável.</p>
      <label>Tipo<select name="tipo">${TIPOS_SESSAO.map((t) => `<option value="${t}" ${t === e.tipo ? 'selected' : ''}>${TIPOS[t].nome}</option>`).join('')}</select></label>
      <label>Estado<select name="estado">${Object.entries(ESTADOS).map(([k, v]) => `<option value="${k}" ${k === e.estado ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label>Data<input type="date" name="data" value="${esc(e.data)}" required></label>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <label>Início<input type="time" name="inicio" value="${esc(e.inicio)}" required></label>
        <label>Fim<input type="time" name="fim" value="${esc(e.fim)}" required></label>
      </div>
      ${orig?.tipo === 'externa' ? '<label class="linha largo"><input type="checkbox" name="trocar" checked> Se mudar a data, trocar com a sessão clínica dessa terça-feira</label>' : ''}
      <label class="largo">Tema ou título<input name="titulo" value="${esc(e.titulo)}"></label>
      <div class="largo linhas-dinamicas" data-lista="oradores"><label>Orador(es)</label>${(e.oradores?.length ? e.oradores : [{}]).map(linhaOrador).join('')}
        <button type="button" class="btn" data-acrescentar="orador">+ Orador</button></div>
      <div class="largo so-tipo destaque-campo" data-so="mensal caml" style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <label><b>Área responsável</b><select name="areaResponsavel" data-resp-select><option value="">— Seleccionar —</option>${AREAS.map((a) => `<option ${a === e.areaResponsavel ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
        <label data-so-outra>Indique qual<input name="areaOutra" value="${esc(e.areaOutra)}" placeholder="Outro serviço, unidade…"></label>
      </div>
      <div class="largo so-tipo destaque-campo" data-so="clinica" style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <label><b>Sector responsável</b><select name="setorResponsavel" data-resp-select><option value="">— Seleccionar —</option>${SETORES.map((a) => `<option ${a === e.setorResponsavel ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
        <label data-so-outra>Indique qual<input name="setorOutro" value="${esc(e.setorOutro)}" placeholder="Outro sector…"></label>
      </div>
      <label>Moderador<input name="moderador" list="dl-moderadores" value="${esc(e.moderador)}"></label>
      <label>Local<input name="local" list="dl-locais" value="${esc(e.local)}"></label>
      <label class="largo">Ligação (videoconferência ou página)<input type="url" name="ligacao" value="${esc(e.ligacao)}" placeholder="https://…"></label>
      <div class="largo so-tipo" data-so="externa" style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <label>Empresa patrocinadora<input name="patrocinador" list="dl-patrocinadores" value="${esc(e.patrocinador)}"></label>
        <label class="linha"><input type="checkbox" name="declaracaoConflitos" ${e.declaracaoConflitos ? 'checked' : ''}> Declaração de conflitos de interesse registada</label>
      </div>
      <div class="largo so-tipo" data-so="visita" style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <label>Sector (enfermaria)<select name="enfermaria"><option value="">—</option>${ENFERMARIAS.map((en) => `<option ${en === e.enfermaria ? 'selected' : ''}>${en}</option>`).join('')}</select></label>
        <label>Médico responsável<input name="responsavel" value="${esc(e.responsavel)}"></label>
      </div>
      <div class="largo linhas-dinamicas" data-lista="anexos"><label>Anexos (apresentação, bibliografia)</label>${(e.anexos || []).map(linhaAnexo).join('')}
        <button type="button" class="btn" data-acrescentar="anexo">+ Anexo</button></div>
      <label class="largo">Notas<textarea name="notas">${esc(e.notas)}</textarea></label>
      <p class="largo" data-aviso-dia style="margin:0;color:var(--aviso)"></p>
      <div class="accoes largo"><button type="button" class="btn" data-fechar>Cancelar</button><button class="btn btn-primario">Guardar</button></div>
    </form>`);
  actualizarFormulario();
}

const DIA_ESPERADO = { clinica: 2, externa: 2, mensal: 5, caml: 4 };
function actualizarFormulario() {
  const f = $('[data-form-evento]', dialogo);
  if (!f) return;
  const tipo = f.tipo.value;
  for (const el of f.querySelectorAll('.so-tipo')) el.style.display = el.dataset.so.split(' ').includes(tipo) ? 'grid' : 'none';
  for (const sel of f.querySelectorAll('[data-resp-select]')) {
    const outra = sel.closest('.so-tipo').querySelector('[data-so-outra]');
    outra.style.visibility = sel.value === 'Outro' ? 'visible' : 'hidden';
  }
  const avisos = [];
  if (f.data.value) {
    const d = deIso(f.data.value);
    if (DIA_ESPERADO[tipo] !== undefined && d.getDay() !== DIA_ESPERADO[tipo])
      avisos.push(`Atenção: esta actividade costuma realizar-se à ${['', 'segunda', 'terça', 'quarta', 'quinta', 'sexta'][DIA_ESPERADO[tipo]]}-feira.`);
    const fer = feriadosMapa().get(f.data.value);
    if (fer) avisos.push(`O dia escolhido é ${fer.nome}.`);
  }
  $('[data-aviso-dia]', f).textContent = avisos.join(' ');
}

function lerFormulario(f) {
  const fd = new FormData(f);
  const nomes = fd.getAll('orador-nome');
  const graus = fd.getAll('orador-grau');
  const anexosN = fd.getAll('anexo-nome');
  const anexosU = fd.getAll('anexo-url');
  const tipo = fd.get('tipo');
  const e = {
    tipo,
    data: fd.get('data'),
    inicio: fd.get('inicio'),
    fim: fd.get('fim'),
    titulo: fd.get('titulo').trim(),
    oradores: nomes.map((n, i) => ({ nome: n.trim(), grau: graus[i] })).filter((o) => o.nome),
    moderador: fd.get('moderador').trim(),
    local: fd.get('local').trim(),
    ligacao: fd.get('ligacao').trim(),
    estado: fd.get('estado'),
    notas: fd.get('notas').trim(),
    anexos: anexosU.map((u, i) => ({ nome: anexosN[i].trim(), url: u.trim() })).filter((a) => a.url),
  };
  if (tipo === 'externa') Object.assign(e, { patrocinador: fd.get('patrocinador').trim(), declaracaoConflitos: fd.get('declaracaoConflitos') === 'on' });
  if (tipo === 'mensal' || tipo === 'caml') Object.assign(e, { areaResponsavel: fd.get('areaResponsavel') || '', areaOutra: fd.get('areaResponsavel') === 'Outro' ? (fd.get('areaOutra') || '').trim() : '' });
  if (tipo === 'clinica') Object.assign(e, { setorResponsavel: fd.get('setorResponsavel') || '', setorOutro: fd.get('setorResponsavel') === 'Outro' ? (fd.get('setorOutro') || '').trim() : '' });
  if (tipo === 'visita') Object.assign(e, { enfermaria: fd.get('enfermaria'), responsavel: fd.get('responsavel').trim() });
  return { e, trocar: fd.get('trocar') === 'on' };
}

function gravarFormulario(f) {
  const id = f.dataset.formEvento;
  const { e, trocar } = lerFormulario(f);
  if (e.fim <= e.inicio) return avisar('A hora de fim deve ser posterior à de início.');
  if (e.tipo === 'visita' && !e.enfermaria) return avisar('Indique o sector (enfermaria) da visita.');
  if (e.ligacao && !urlSegura(e.ligacao)) return avisar('A ligação tem de começar por https://, http:// ou mailto:.');
  if (e.anexos.some((a) => !urlSegura(a.url))) return avisar('Os endereços dos anexos têm de começar por https://, http:// ou mailto:.');
  let lista = dados.eventos;
  let idFinal = id;
  const orig = id ? lista.find((x) => x.id === id) : null;
  // Mover a externa com troca: a clínica que estava nesse dia muda de lugar (verifica-se depois da troca).
  if (orig && orig.tipo === 'externa' && e.tipo === 'externa' && orig.data !== e.data && trocar) {
    try { lista = moverExterna(lista, id, e.data, dados.configuracao); } catch (err) { return avisar(err.message); }
  }
  const repetida = conflitoMesmoDia(lista, e, id);
  if (repetida) {
    return avisar(`Já existe uma actividade do tipo «${TIPOS[repetida.tipo].nome}» em ${deIso(e.data).toLocaleDateString('pt-PT')}${repetida.titulo ? ` (${repetida.titulo})` : ''}. Altere a data ou cancele a outra primeiro.`);
  }
  if (id) {
    const trocou = orig.tipo === 'externa' && e.tipo === 'externa' && orig.data !== e.data && trocar;
    if (!trocou && orig.data !== e.data) registarRemovida(dados.configuracao, orig);
    lista = lista.map((x) => (x.id === idFinal ? { id: idFinal, ...e } : x));
  } else {
    idFinal = `${e.tipo}-${e.data}-${Date.now().toString(36)}`;
    lista = [...lista, { id: idFinal, ...e }];
  }
  dialogo.close();
  guardar(lista, 'Actividade guardada neste dispositivo.');
}

// --- Encaminhamento e eventos ---------------------------------------------------------
function render() {
  document.body.classList.toggle('edicao', edicao);
  for (const a of document.querySelectorAll('.separadores a, .nav-movel a')) {
    const ativo = a.dataset.sep === vista.sep || (a.closest('.nav-movel') && a.dataset.sep === 'clinica' && TIPOS[vista.sep]);
    if (ativo) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  const s = vista.sep;
  if (s === 'inicio') renderInicio();
  else if (s === 'calendario') renderCalendario();
  else if (TIPOS[s]) renderTipo(s);
  else if (s === 'estatisticas') renderEstatisticas();
  else if (s === 'edicao') renderEdicao();
  else if (s === 'definicoes') renderDefinicoes();
}

function irPara() {
  const [h, sub = ''] = location.hash.slice(1).split('/');
  if (h === 'ev' && sub) {
    vista.sep = 'inicio';
    render();
    mostrarDetalhe(decodeURIComponent(sub));
    return;
  }
  vista.sep = SEPARADORES.includes(h) ? h : 'inicio';
  vista.sub = vista.sep === 'definicoes' && sub === 'acerca' ? 'acerca' : '';
  if (vista.sep === 'edicao' && !edicao) vista.sep = 'inicio';
  vista.estado = vista.pesquisa = '';
  vista.resp.clear();
  render();
  $(`.separadores a[data-sep="${vista.sep}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

document.addEventListener('click', async (ev) => {
  const t = ev.target.closest('button, [data-ev], [data-ir], [data-dia], rect[data-estat-mes]');
  if (!t) return;
  const d = t.dataset;
  if ('abrirPesquisa' in d) return abrirPesquisa();
  if ('desfazer' in d) return desfazerUltima();
  if ('fecharUpdate' in d) {
    const v = d.fecharUpdate;
    if (v) guardarOpcao(CHAVE_UPDATE_IGNORADA, v);
    $('#faixa-update').hidden = true;
    return;
  }
  if (d.anuncio) {
    const e = dados.eventos.find((x) => x.id === d.anuncio);
    if (!e) return;
    await navigator.clipboard?.writeText(formatarAnuncio(e)).catch(() => {});
    return avisar('Anúncio copiado (pronto a colar no WhatsApp ou email).');
  }
  if (d.copiarEv) {
    await navigator.clipboard?.writeText(linkEvento(d.copiarEv)).catch(() => {});
    return avisar('Ligação directa da sessão copiada.');
  }
  if (d.estadoRapido && d.evId) {
    const lista = dados.eventos.map((x) => (x.id === d.evId ? { ...x, estado: d.estadoRapido } : x));
    guardar(lista, `Estado actualizado para «${ESTADOS[d.estadoRapido]}».`);
    return mostrarDetalhe(d.evId);
  }
  if ('calMeuSector' in d) {
    vista.calResp = vista.calResp === meuSector ? '' : meuSector;
    return render();
  }
  if (d.estatMes !== undefined) {
    const m = Number(d.estatMes);
    const ano = vista.anoEstat;
    const evs = dados.eventos.filter((e) => e.data.startsWith(`${ano}-${pad(m + 1)}`) && e.estado !== 'cancelada');
    return abrirDrillDownEstat(`${nomeMes(ano, m)} de ${ano}`, evs);
  }
  if (d.estatFiltro) {
    const ano = vista.anoEstat;
    const val = d.estatValor;
    const doAno = dados.eventos.filter((e) => e.data.startsWith(String(ano)) && e.estado !== 'cancelada');
    let evs = [];
    if (d.estatFiltro === 'orador') evs = doAno.filter((e) => (e.oradores || []).some((o) => o.nome === val));
    else if (d.estatFiltro === 'patrocinador') evs = doAno.filter((e) => e.tipo === 'externa' && e.patrocinador === val);
    else if (d.estatFiltro === 'setor') evs = doAno.filter((e) => e.tipo === 'clinica' && (respTexto(e) || 'Por indicar') === val);
    else if (d.estatFiltro === 'area') evs = doAno.filter((e) => e.tipo === 'mensal' && (respTexto(e) || 'Por indicar') === val);
    else if (d.estatFiltro === 'caml') evs = doAno.filter((e) => e.tipo === 'caml' && (respTexto(e) || 'Por indicar') === val);
    else if (d.estatFiltro === 'visita') evs = doAno.filter((e) => e.tipo === 'visita' && e.enfermaria === val && e.estado === 'realizada');
    return abrirDrillDownEstat(`${val} (${ano})`, evs, { tipo: d.estatFiltro, valor: val });
  }
  if ('pdfOradorEscolher' in d) return abrirResumoOradorDialogo();
  if (d.pdfOrador) return gerarPdfOrador(d.pdfOrador, vista.anoEstat);
  if (d.qrEv) return abrirQrEvento(d.qrEv);
  if (d.cartazEv) {
    const e = dados.eventos.find((x) => x.id === d.cartazEv);
    if (!e) return;
    if (dialogo.open) dialogo.close();
    return imprimirHtml(construirCartazEvento(e));
  }
  if (d.ev) {
    if (dialogo.open) dialogo.close();
    return mostrarDetalhe(d.ev);
  }
  if (d.ir) return (location.hash = d.ir);
  if (d.dia) {
    vista.diaSel = d.dia;
    document.querySelectorAll('.mes .dia.seleccionado').forEach((el) => el.classList.remove('seleccionado'));
    t.classList.add('seleccionado');
    const evs = eventosFiltrados().filter((e) => e.data === d.dia);
    $('#dia-seleccionado').innerHTML = `<div class="cartao"><h3 class="cap">${esc(fmtLonga(d.dia))}</h3>${evs.length ? `<ul class="lista">${evs.map((e) => itemLista(e, false)).join('')}</ul>` : '<p class="vazio">Sem actividades.</p>'}${edicao ? `<button class="btn" data-novo data-data="${d.dia}">+ Nova neste dia</button>` : ''}</div>`;
    return;
  }
  if (d.filtroResp) {
    vista.resp.has(d.filtroResp) ? vista.resp.delete(d.filtroResp) : vista.resp.add(d.filtroResp);
    return render();
  }
  if ('limparResp' in d) {
    vista.resp.clear();
    return render();
  }
  if ('fechar' in d) return dialogo.close();
  if (d.nav !== undefined) {
    const n = Number(d.nav);
    const c = vista.calData;
    vista.calData = n === 0 ? new Date() : vista.calModo === 'mes' ? new Date(c.getFullYear(), c.getMonth() + n, 1, 12) : somarDias(c, 7 * n);
    return render();
  }
  if (d.modo) {
    vista.calModo = d.modo;
    return render();
  }
  if ('novo' in d) return mostrarFormulario(null, d.novo || undefined, d.data ? { data: d.data } : undefined);
  if (d.editar) return mostrarFormulario(d.editar);
  if (d.duplicar) {
    const o = dados.eventos.find((x) => x.id === d.duplicar);
    const { id, ...resto } = o;
    return mostrarFormulario(null, null, { ...resto, estado: 'planeada' });
  }
  if (d.eliminar) {
    const e = dados.eventos.find((x) => x.id === d.eliminar);
    if (!confirm(`Eliminar «${tituloEvento(e)}» de ${fmtCurta(e.data)}? Em alternativa, pode marcá-la como cancelada.`)) return;
    dialogo.close();
    registarRemovida(dados.configuracao, e);
    return guardar(dados.eventos.filter((x) => x.id !== d.eliminar), 'Actividade eliminada.');
  }
  if ('removerLinha' in d) return t.closest('.linha-din').remove();
  if (d.acrescentar) return t.insertAdjacentHTML('beforebegin', d.acrescentar === 'orador' ? linhaOrador() : linhaAnexo());
  if (d.copiar) {
    await navigator.clipboard?.writeText(d.copiar).catch(() => {});
    return avisar('Endereço copiado.');
  }
  if ('icsTodas' in d) return exportarIcs(dados.eventos, 'actividades-area-c.ics');
  if ('icsFiltro' in d) return exportarIcs(eventosFiltrados(), 'actividades-area-c.ics');
  if (d.icsTipo) return exportarIcs(dados.eventos.filter((e) => e.tipo === d.icsTipo), `actividades-${d.icsTipo}.ics`);
  if (d.icsUm) {
    const e = dados.eventos.find((x) => x.id === d.icsUm);
    return exportarIcs([e], `${e.id}.ics`);
  }
  if ('pdf' in d) return abrirPdf(d.pdf);
  if ('pdfGerar' in d) return gerarPdf();
  if ('pdfTodos' in d) {
    for (const c of dialogo.querySelectorAll(`input[name="${d.pdfTodos}"]`)) c.checked = d.valor === '1';
    return;
  }
  if ('esquecerToken' in d) {
    sessionStorage.removeItem(CHAVE_TOKEN_SESSAO);
    const { token: _t, ...resto } = JSON.parse(localStorage.getItem(CHAVE_GITHUB) || '{}');
    localStorage.setItem(CHAVE_GITHUB, JSON.stringify(resto));
    render();
    return avisar('Token esquecido neste dispositivo.');
  }
  if ('csv' in d) return exportarCsv();
  if ('imprimir' in d) return window.print();
  if ('exportarJson' in d) return descarregar('actividades.json', JSON.stringify(dados, null, 2) + '\n', 'application/json');
  if ('descartar' in d) {
    if (!confirm('Descartar todas as alterações locais e voltar aos dados publicados?')) return;
    localStorage.removeItem(CHAVE_RASCUNHO);
    localStorage.removeItem(CHAVE_BASE);
    pilhaDesfazer.length = 0;
    dados = structuredClone(publicados);
    cacheFeriados = null;
    actualizarFaixa();
    return render();
  }
  if ('gerar' in d) {
    const ano = Number($('[data-ano-gerar]').value);
    if (!ano) return;
    const { novas, avisos } = gerarAno(ano, dados.configuracao, dados.eventos);
    if (!novas.length) return avisar(`Não há sessões novas a gerar para ${ano}.`);
    guardar([...dados.eventos, ...novas], `${novas.length} sessões geradas para ${ano}.`);
    if (avisos.length) alert(`Sessões geradas para ${ano}. Observações:\n\n• ${avisos.join('\n• ')}`);
    return;
  }
  if (d.removerPausa !== undefined) {
    dados.configuracao.pausas.splice(Number(d.removerPausa), 1);
    return guardar();
  }
  if (d.cancelarPausa !== undefined) {
    const p = dados.configuracao.pausas[Number(d.cancelarPausa)];
    const alvo = dados.eventos.filter((e) => ['clinica', 'externa', 'mensal'].includes(e.tipo) && e.data >= p.inicio && e.data <= p.fim && e.estado === 'planeada');
    if (!alvo.length) return avisar('Não há sessões planeadas nesse período.');
    if (!confirm(`Marcar ${alvo.length} sessão(ões) periódica(s) desse período como canceladas?`)) return;
    const ids = new Set(alvo.map((e) => e.id));
    return guardar(dados.eventos.map((e) => (ids.has(e.id) ? { ...e, estado: 'cancelada', notas: (e.notas ? e.notas + ' ' : '') + `Período de pausa${p.nome ? ': ' + p.nome : ''}.` } : e)), 'Sessões canceladas.');
  }
  if (d.removerFeriado !== undefined) {
    dados.configuracao.feriadosAdicionais.splice(Number(d.removerFeriado), 1);
    return guardar();
  }
});

document.addEventListener('change', (ev) => {
  const t = ev.target;
  if ('mesSalto' in t.dataset && /^\d{4}-\d{2}$/.test(t.value)) {
    const [a, m] = t.value.split('-').map(Number);
    vista.calData = new Date(a, m - 1, 1, 12);
    return render();
  }
  if (t.dataset.filtro) {
    t.checked ? vista.filtros.add(t.dataset.filtro) : vista.filtros.delete(t.dataset.filtro);
    return render();
  }
  if (t.dataset.campoVista && t.dataset.campoVista !== 'pesquisa') {
    const k = t.dataset.campoVista;
    vista[k] = k.startsWith('ano') ? Number(t.value) : t.value;
    return render();
  }
  if (t.closest('[data-form-evento]')) return actualizarFormulario();
  if ('importar' in t.dataset && t.files[0]) {
    t.files[0].text().then((txt) => {
      try {
        const novo = JSON.parse(txt);
        const erros = validarDados(novo);
        if (erros.length) throw new Error(`${erros.slice(0, 4).join('; ')}${erros.length > 4 ? ` (e mais ${erros.length - 4})` : ''}`);
        dados = { configuracao: dados.configuracao, ...novo };
        guardar(dados.eventos, `Importadas ${dados.eventos.length} actividades.`);
      } catch (err) {
        avisar('Ficheiro inválido: ' + err.message);
      }
    });
  }
});

// Aplicação Tauri: as ligações externas abrem no navegador do sistema
document.addEventListener('click', (ev) => {
  const a = ev.target.closest?.('a[href]');
  const abrir = window.__TAURI__?.opener?.openUrl;
  if (a && abrir && /^(https?:|mailto:)/.test(a.href)) {
    ev.preventDefault();
    abrir(a.href).catch(() => {});
  }
});

// Teclado: atalhos globais (Ctrl+K, /), navegação no calendário e Enter/Espaço em botões simulados
document.addEventListener('keydown', (ev) => {
  const emCampo = ev.target.matches?.('input, textarea, select, [contenteditable="true"]');
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
    ev.preventDefault();
    return abrirPesquisa();
  }
  if (!dialogo.open && !emCampo) {
    if (ev.key === '/') {
      ev.preventDefault();
      return abrirPesquisa();
    }
    if (vista.sep === 'calendario') {
      if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
        const n = ev.key === 'ArrowLeft' ? -1 : 1;
        const c = vista.calData;
        vista.calData = vista.calModo === 'mes' ? new Date(c.getFullYear(), c.getMonth() + n, 1, 12) : somarDias(c, 7 * n);
        return render();
      }
      if (ev.key.toLowerCase() === 't') {
        vista.calData = new Date();
        return render();
      }
    }
  }
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches?.('[role="button"][data-ev], [role="button"][data-dia]')) {
    ev.preventDefault();
    ev.target.click();
  }
});

document.addEventListener('input', (ev) => {
  if (ev.target.dataset.campoVista === 'pesquisa') {
    vista.pesquisa = ev.target.value;
    clearTimeout(vista.tp);
    vista.tp = setTimeout(() => {
      const pos = ev.target.selectionStart;
      render();
      const i = $('[data-campo-vista="pesquisa"]');
      i.focus();
      i.setSelectionRange(pos, pos);
    }, 250);
  }
});

document.addEventListener('submit', async (ev) => {
  const f = ev.target;
  ev.preventDefault();
  if ('formEvento' in f.dataset) return gravarFormulario(f);
  if ('formResumoOrador' in f.dataset) return gerarPdfOrador(f.nome.value.trim(), f.ano.value || null);
  if ('formPausa' in f.dataset) {
    if (f.fim.value < f.inicio.value) return avisar('O fim deve ser posterior ao início.');
    (dados.configuracao.pausas ||= []).push({ inicio: f.inicio.value, fim: f.fim.value, nome: f.nome.value.trim() });
    return guardar(null, 'Período de pausa acrescentado.');
  }
  if ('formFeriado' in f.dataset) {
    (dados.configuracao.feriadosAdicionais ||= []).push({ data: f.data.value, nome: f.nome.value.trim() });
    dados.configuracao.feriadosAdicionais.sort((a, b) => a.data.localeCompare(b.data));
    return guardar(null, 'Dia acrescentado.');
  }
  if ('formGithub' in f.dataset) {
    const g = { repo: f.repo.value.trim(), ramo: f.ramo.value.trim(), caminho: f.caminho.value.trim(), token: f.token.value.trim() };
    const lembrar = f.lembrar.checked;
    if (!haRascunho()) return avisar('Não há alterações por publicar.');
    localStorage.setItem(CHAVE_GITHUB, JSON.stringify({ repo: g.repo, ramo: g.ramo, caminho: g.caminho })); // sem token
    if (!g.token) return avisar('Indique o token de acesso.');
    const b = f.querySelector('button');
    b.disabled = true;
    b.textContent = 'A publicar…';
    try {
      await publicarGithub(g);
      sessionStorage.setItem(CHAVE_TOKEN_SESSAO, g.token);
      if (lembrar) localStorage.setItem(CHAVE_GITHUB, JSON.stringify({ repo: g.repo, ramo: g.ramo, caminho: g.caminho, token: g.token }));
      actualizarFaixa();
      render();
      avisar('Publicado. A página pública actualiza-se dentro de 1 a 2 minutos.');
    } catch (err) {
      b.disabled = false;
      b.textContent = 'Publicar alterações';
      avisar(err.message);
    }
  }
});

// --- Aparência: tema (claro/escuro/automático), esquema de cores e esquema de fontes ---------------
// Cada escolha guarda-se neste dispositivo. O esquema de cores aplica-se a qualquer dos modos (claro ou escuro).
const CHAVE_TEMA = 'actividades-tema';
const CHAVE_ESQUEMA = 'actividades-esquema';
const CHAVE_FONTE = 'actividades-fonte';
const TEMAS = {
  auto: { nome: 'Automático', desc: 'Segue o sistema' },
  claro: { nome: 'Claro', desc: 'Fundo claro' },
  escuro: { nome: 'Escuro', desc: 'Fundo escuro' },
};
// amostra: cor do cabeçalho, fundo claro, fundo escuro e cor de destaque no modo escuro (as cores reais estão em estilos.css)
const ESQUEMAS = {
  azul: { nome: 'Azul', amostra: ['#123a6b', '#f4f6f9', '#10151c', '#8fb6ec'] },
  petroleo: { nome: 'Petróleo', amostra: ['#0b5560', '#f1f6f6', '#0e1718', '#6fd0d8'] },
  verde: { nome: 'Verde', amostra: ['#1c5c34', '#f3f7f3', '#0e1710', '#86d39e'] },
  violeta: { nome: 'Violeta', amostra: ['#4a2480', '#f6f4fa', '#14101b', '#c2a4f0'] },
  vinho: { nome: 'Vinho', amostra: ['#7a1a2d', '#faf4f4', '#181011', '#f0a0ad'] },
  cinzento: { nome: 'Cinzento', amostra: ['#3a3f45', '#f3f3f3', '#141414', '#c8cdd2'] },
};
// Só se usam tipos de letra que o dispositivo já tem (nada é descarregado).
const FONTES = {
  '': { nome: 'Predefinida', desc: 'Letra do sistema', f: 'predefinida', teste: null },
  arial: { nome: 'Arial', desc: 'Clássica e neutra', f: 'arial', teste: 'Arial' },
  'arial-narrow': { nome: 'Arial Narrow', desc: 'Compacta', f: 'arial-narrow', teste: 'Arial Narrow' },
  verdana: { nome: 'Verdana', desc: 'Larga e muito legível', f: 'verdana', teste: 'Verdana' },
  humanista: { nome: 'Humanista', desc: 'Segoe UI ou Calibri', f: 'humanista', teste: ['Segoe UI', 'Calibri', 'Trebuchet MS'] },
  georgia: { nome: 'Serifada', desc: 'Georgia', f: 'georgia', teste: 'Georgia' },
  editorial: { nome: 'Editorial', desc: 'Títulos em Georgia, texto em Arial', f: 'georgia', teste: 'Georgia' },
};
function lerOpcao(chave, validos, omissao) {
  let v = null;
  try { v = localStorage.getItem(chave); } catch { /* sem armazenamento */ }
  return v !== null && Object.hasOwn(validos, v) ? v : omissao;
}
function guardarOpcao(chave, valor) {
  try { localStorage.setItem(chave, valor); } catch { /* sem armazenamento: vale só nesta sessão */ }
}
let tema = lerOpcao(CHAVE_TEMA, TEMAS, 'auto');
let esquema = lerOpcao(CHAVE_ESQUEMA, ESQUEMAS, 'azul');
let fonte = lerOpcao(CHAVE_FONTE, FONTES, '');
const modoEfectivo = () => (tema === 'escuro' || (tema === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches) ? 'escuro' : 'claro');
function aplicarAparencia() {
  const r = document.documentElement;
  if (tema === 'auto') delete r.dataset.tema;
  else r.dataset.tema = tema;
  r.dataset.modo = modoEfectivo();
  if (esquema === 'azul') delete r.dataset.esquema;
  else r.dataset.esquema = esquema;
  if (fonte) r.dataset.fonte = fonte;
  else delete r.dataset.fonte;
  $('meta[name="theme-color"]').content = getComputedStyle(r).getPropertyValue('--topo').trim() || '#123a6b';
}
aplicarAparencia();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => tema === 'auto' && aplicarAparencia());

function fonteInstalada(teste) {
  if (!teste) return true;
  const ctx = document.createElement('canvas').getContext('2d');
  const txt = 'mmmmmmmmmmlliWWW@@@ÁÇÃ';
  return [].concat(teste).some((nome) => ['monospace', 'serif', 'sans-serif'].some((base) => {
    ctx.font = `72px ${base}`;
    const w0 = ctx.measureText(txt).width;
    ctx.font = `72px "${nome}", ${base}`;
    return ctx.measureText(txt).width !== w0;
  }));
}

document.addEventListener('change', (ev) => {
  const t = ev.target;
  if (!(t instanceof HTMLInputElement) || t.type !== 'radio') return;
  if (t.name === 'def-tema' && Object.hasOwn(TEMAS, t.value)) {
    tema = t.value;
    guardarOpcao(CHAVE_TEMA, tema);
    aplicarAparencia();
    avisar(tema === 'auto' ? 'Tema automático (segue o sistema).' : `Tema ${TEMAS[tema].nome.toLowerCase()}.`);
  } else if (t.name === 'def-esquema' && Object.hasOwn(ESQUEMAS, t.value)) {
    esquema = t.value;
    guardarOpcao(CHAVE_ESQUEMA, esquema);
    aplicarAparencia();
    avisar(`Esquema de cores: ${ESQUEMAS[esquema].nome}.`);
  } else if (t.name === 'def-fonte' && Object.hasOwn(FONTES, t.value)) {
    fonte = t.value;
    guardarOpcao(CHAVE_FONTE, fonte);
    aplicarAparencia();
    const f = FONTES[fonte];
    avisar(fonteInstalada(f.teste) ? `Tipo de letra: ${f.nome}.` : `${f.nome} não está instalada neste dispositivo; é usada uma letra semelhante.`);
  } else if (t.name === 'def-meu-sector') {
    meuSector = t.value;
    guardarOpcao(CHAVE_MEU_SECTOR, meuSector);
    avisar(meuSector ? `O meu sector: ${meuSector}.` : 'Sem sector destacado.');
  }
});

// --- Definições: geral e acerca ----------------------------------------------------------------
function modoExecucao() {
  if (window.__TAURI__) return 'Aplicação nativa (Tauri)';
  if (window.__DADOS_EMBUTIDOS__) return 'Ficheiro HTML autónomo';
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) return 'Aplicação web instalada (PWA)';
  return 'Página web';
}
const grupoOpcoes = (titulo, nome, itens, actual) => `
  <fieldset class="opcoes"><legend>${titulo}</legend><div class="opcoes-grelha">
    ${itens.map(([valor, html]) => `<label class="opcao"><input type="radio" name="${nome}" value="${esc(valor)}" ${valor === actual ? 'checked' : ''}>${html}</label>`).join('')}
  </div></fieldset>`;

function htmlGeral() {
  const d = (publicados || dados).actualizado;
  const dadosEm = d ? `Dados publicados em ${new Intl.DateTimeFormat('pt-PT', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(d))}.` : 'Sem data de publicação nos dados.';
  const links = window.__DADOS_EMBUTIDOS__ ? '' : `
    <h4>Descarregar</h4>
    <div class="ferramentas">
      <a id="lig-autonomo" class="btn" href="Actividades-Formativas-e-Cientificas.html" download>HTML autónomo</a>
      <a id="lig-zip" class="btn" href="Actividades-portatil.zip" download>ZIP portátil</a>
      <a id="lig-windows" class="btn" href="Instalador-Windows.zip" download>Instalador para Windows</a>
      <a id="lig-instaladores" class="btn" href="https://github.com/lspinhia/Area-C/releases/latest" target="_blank" rel="noopener">Instaladores (Windows, macOS, Linux)</a>
    </div>`;
  return `
    <section class="cartao"><h3>Aparência</h3>
      <p class="vazio" style="margin-top:0">As escolhas ficam guardadas neste dispositivo. O esquema de cores aplica-se ao modo claro e ao escuro.</p>
      ${grupoOpcoes('Tema', 'def-tema', Object.entries(TEMAS).map(([k, v]) => [k, `<b>${v.nome}</b><small>${v.desc}</small>`]), tema)}
      ${grupoOpcoes('Esquema de cores', 'def-esquema', Object.entries(ESQUEMAS).map(([k, v]) => [k, `<span class="amostra-cores" aria-hidden="true">${v.amostra.map((c) => `<i style="background:${c}"></i>`).join('')}</span><b>${v.nome}</b>`]), esquema)}
      ${grupoOpcoes('Tipo de letra', 'def-fonte', Object.entries(FONTES).map(([k, v]) => [k, `<span class="amostra-fonte" style="font-family:var(--f-${v.f})">Actividades</span><b>${v.nome}</b><small>${v.desc}${fonteInstalada(v.teste) ? '' : ' · não instalada neste dispositivo'}</small>`]), fonte)}
    </section>
    <section class="cartao" style="margin-top:16px"><h3>O meu sector</h3>
      <p class="vazio" style="margin-top:0">Destaca as sessões do seu sector no calendário, mostra a próxima sessão no Início e cria um filtro rápido.</p>
      ${grupoOpcoes('Sector preferido', 'def-meu-sector', [['', '<b>Nenhum</b><small>Ver todos por igual</small>'], ...SETORES.filter((s) => s !== 'Outro').map((s) => [s, `<b>${esc(s)}</b>`])], meuSector)}
    </section>
    <section class="cartao" style="margin-top:16px"><h3>Dados e ferramentas</h3>
      <p>${dadosEm} Sem dados clínicos de doentes.</p>
      <div class="ferramentas">
        <button class="btn" id="btn-modo-edicao" data-modo-edicao>${edicao ? 'Sair do modo de edição' : 'Modo de edição'}</button>
        <a class="btn" href="${esc(urlManual())}" target="_blank" rel="noopener">Manual do utilizador (PDF)</a>
      </div>
      ${links}
    </section>`;
}

function infoTecnica() {
  const ev = (publicados || dados).eventos;
  const datas = ev.map((e) => e.data).sort();
  const rasc = (() => { try { return localStorage.getItem(CHAVE_RASCUNHO); } catch { return null; } })();
  const origem = location.protocol === 'file:' ? 'Ficheiro local' : `${location.origin}${location.pathname}`;
  const publicado = (publicados || dados).actualizado;
  return [
    ['Aplicação', 'Actividades Formativas e Científicas — Medicina Interna, Área C (ULS Santa Maria)'],
    ['Versão', `${VERSAO_APP} (${fmt(DATA_VERSAO, { day: 'numeric', month: 'long', year: 'numeric' })})`],
    ['Direitos de autor', `© ${DATA_VERSAO.slice(0, 4)} Luís Santos Pinheiro - Desenvolvido com o Claude Code`],
    ['Modo de execução', modoExecucao()],
    ['Endereço', origem],
    ['Dados publicados em', publicado ? new Intl.DateTimeFormat('pt-PT', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(publicado)) : '—'],
    ['Actividades', ev.length ? `${ev.length} (de ${fmt(datas[0], { day: 'numeric', month: 'short', year: 'numeric' })} a ${fmt(datas[datas.length - 1], { day: 'numeric', month: 'short', year: 'numeric' })})` : '0'],
    ['Rascunho local', rasc ? `Sim (${(rasc.length / 1024).toFixed(1)} KB)` : 'Não'],
    ['Ligação à Internet', navigator.onLine ? 'Com ligação' : 'Sem ligação'],
    ['Funcionamento sem rede', 'serviceWorker' in navigator && location.protocol !== 'file:' ? (navigator.serviceWorker.controller ? 'Activo' : 'Ainda não activo (abra a aplicação mais uma vez com Internet)') : 'Não disponível neste modo'],
    ['Caches', '…', 'ac-cache'],
    ['Armazenamento usado', '…', 'ac-armaz'],
    ['Aparência', `Tema ${TEMAS[tema].nome.toLowerCase()} (modo ${modoEfectivo()}) · cores ${ESQUEMAS[esquema].nome} · letra ${FONTES[fonte].nome}`],
    ['Navegador', navigator.userAgent],
    ['Idioma', navigator.language],
    ['Ecrã', `${window.innerWidth} × ${window.innerHeight} px, densidade ${window.devicePixelRatio}`],
    ['Tecnologia', 'HTML, CSS e JavaScript nativos (módulos ES), sem dependências externas; service worker para uso sem rede; dados em JSON'],
    ['Código-fonte', 'https://github.com/lspinhia/Area-C', 'lig-fonte'],
    ['Manual do utilizador', `${BASE_PUBLICA}Manual-Utilizador-Area-C.pdf`, 'lig-manual'],
    ['Sítio público', 'https://lspinhia.github.io/Area-C/', 'lig-sitio'],
    ['Privacidade', 'Sem dados clínicos de doentes e sem registo de presenças. O token do GitHub, quando usado, fica só neste navegador (por omissão, apenas nesta sessão).'],
  ];
}
function htmlAcerca() {
  const linhas = infoTecnica().map(([r, v, id]) => {
    const conteudo = id && id.startsWith('lig-') ? ligacaoSegura(v, v) : esc(v);
    return `<dt>${esc(r)}</dt><dd${id && !id.startsWith('lig-') ? ` id="${id}"` : ''}>${conteudo}</dd>`;
  }).join('');
  return `
    <section class="cartao"><h3>Acerca</h3>
      <dl class="tecnico">${linhas}</dl>
      <div class="accoes" style="justify-content:flex-start"><button class="btn" data-copiar-info>Copiar informação técnica</button></div>
    </section>`;
}
async function preencherAcerca() {
  const cacheEl = $('#ac-cache');
  const armazEl = $('#ac-armaz');
  try {
    const nomes = typeof caches !== 'undefined' ? (await caches.keys()).filter((k) => k.startsWith('actividades-')) : [];
    if (cacheEl) cacheEl.textContent = nomes.length ? nomes.join(', ') : 'Nenhuma';
  } catch { if (cacheEl) cacheEl.textContent = 'Indisponível'; }
  try {
    const e = await navigator.storage?.estimate?.();
    if (armazEl) armazEl.textContent = e?.usage != null ? `${(e.usage / 1048576).toFixed(2)} MB${e.quota ? ` de ${Math.round(e.quota / 1048576)} MB disponíveis` : ''}` : 'Indisponível';
  } catch { if (armazEl) armazEl.textContent = 'Indisponível'; }
}
function renderDefinicoes() {
  const acerca = vista.sub === 'acerca';
  main.innerHTML = `
    <div class="cabecalho-sep"><div><h2>Definições</h2></div></div>
    <nav class="subsep" aria-label="Secções das definições">
      <a href="#definicoes" ${acerca ? '' : 'aria-current="page"'}>Geral</a>
      <a href="#definicoes/acerca" ${acerca ? 'aria-current="page"' : ''}>Acerca</a>
    </nav>
    ${acerca ? htmlAcerca() : htmlGeral()}`;
  if (acerca) preencherAcerca();
}

document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-modo-edicao], [data-copiar-info]');
  if (!b) return;
  if (b.hasAttribute('data-copiar-info')) {
    const texto = [...main.querySelectorAll('dl.tecnico dt')].map((dt) => `${dt.textContent}: ${dt.nextElementSibling.textContent}`).join('\n');
    try {
      await navigator.clipboard.writeText(`Actividades Formativas e Científicas\n${texto}`);
      avisar('Informação técnica copiada.');
    } catch {
      avisar('Não foi possível copiar automaticamente. Seleccione o texto e copie.');
    }
    return;
  }
  edicao = !edicao;
  localStorage.setItem(CHAVE_EDICAO, edicao ? '1' : '0');
  if (edicao && haRascunho()) dados = JSON.parse(localStorage.getItem(CHAVE_RASCUNHO));
  if (!edicao) dados = structuredClone(publicados);
  cacheFeriados = null;
  actualizarFaixa();
  avisar(edicao ? 'Modo de edição activo.' : 'Modo de consulta.');
  if (edicao) location.hash = 'edicao';
  else irPara();
});

// Instalação (PWA)
let pedidoInstalacao = null;
window.addEventListener('beforeinstallprompt', (ev) => {
  ev.preventDefault();
  pedidoInstalacao = ev;
  $('#btn-instalar').hidden = false;
});
$('#btn-instalar').addEventListener('click', async () => {
  if (!pedidoInstalacao) return;
  pedidoInstalacao.prompt();
  await pedidoInstalacao.userChoice;
  pedidoInstalacao = null;
  $('#btn-instalar').hidden = true;
});
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

let larguraAnterior = window.innerWidth;
window.addEventListener('resize', () => {
  const movel = (w) => w < 700;
  if (movel(window.innerWidth) !== movel(larguraAnterior) && vista.sep === 'calendario') render();
  larguraAnterior = window.innerWidth;
});
window.addEventListener('hashchange', irPara);

// Arranque
$('#rodape-copyright').textContent = `© ${DATA_VERSAO.slice(0, 4)} Luís Santos Pinheiro - Desenvolvido com o Claude Code`;
$('#rodape-versao').textContent = `Versão ${VERSAO_APP}`;
const _ligManual = $('#rodape-manual');
if (_ligManual) _ligManual.href = urlManual();
if (new URLSearchParams(location.search).has('editar')) {
  edicao = true;
  localStorage.setItem(CHAVE_EDICAO, '1');
}
carregar().then(() => {
  actualizarFaixa();
  irPara();
  if (window.__DADOS_EMBUTIDOS__) actualizarOnline();
  if (window.__TAURI__ || window.__DADOS_EMBUTIDOS__) verificarActualizacaoApp();
});

// Compara versões semver simples (ex.: 1.29.0 > 1.28.0)
function versaoMaisRecente(remota, local) {
  const a = String(remota).replace(/^v/, '').split('.').map(Number);
  const b = String(local).replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || 0) > (b[i] || 0)) return true;
    if ((a[i] || 0) < (b[i] || 0)) return false;
  }
  return false;
}

// Versão instalada/autónoma: verifica se há nova versão publicada no GitHub Releases
async function verificarActualizacaoApp() {
  try {
    const r = await fetch('https://api.github.com/repos/lspinhia/Area-C/releases/latest', { cache: 'no-store' });
    if (!r.ok) return;
    const j = await r.json();
    const tag = String(j.tag_name || '');
    const ignorada = (() => { try { return localStorage.getItem(CHAVE_UPDATE_IGNORADA) || ''; } catch { return ''; } })();
    if (!tag || tag === ignorada || !versaoMaisRecente(tag, VERSAO_APP)) return;
    const f = $('#faixa-update');
    if (!f) return;
    f.innerHTML = `Nova versão disponível: <b>${esc(tag)}</b> (actual: v${esc(VERSAO_APP)}). <a class="btn" href="https://github.com/lspinhia/Area-C/releases/latest" target="_blank" rel="noopener">Descarregar</a><button type="button" class="btn" data-fechar-update="${esc(tag)}">Ignorar</button>`;
    f.hidden = false;
  } catch { /* sem rede ou limite da API: ignora */ }
}

// Versão autónoma/instalada: vai buscar os dados publicados no sítio (se houver rede)
async function actualizarOnline() {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(`${URL_PUBLICADOS}?_=${Date.now()}`, { cache: 'no-store', signal: ctl.signal });
    clearTimeout(t);
    if (!r.ok) return;
    const novos = await r.json();
    if (validarDados(novos).length || !novos.eventos.length) return;
    if ((novos.actualizado || '') < (publicados.actualizado || '')) return; // nunca trocar por dados mais antigos
    try { localStorage.setItem(CHAVE_CACHE_PUBLICADOS, JSON.stringify(novos)); } catch { /* sem espaço: ignora */ }
    if (JSON.stringify(novos.eventos) === JSON.stringify(publicados.eventos) && novos.configuracao && JSON.stringify(novos.configuracao) === JSON.stringify(publicados.configuracao)) return;
    publicados = novos;
    cacheFeriados = null;
    if (!haRascunho() || !edicao) {
      dados = structuredClone(publicados);
      dados.eventos.sort(ordenar);
      render();
    }
    actualizarFaixa();
    avisar('Dados actualizados com a versão publicada.');
  } catch { /* sem rede: mantém os dados locais */ }
}
