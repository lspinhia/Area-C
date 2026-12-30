// Estado partilhado, persistência local, aparência e utilitários de apresentação.
import {
  TIPOS, ESTADOS, responsavel, iso, deIso, somarDias, pad, mapaFeriados, ordenar, urlSegura, slugSector, prontidaoEvento,
} from './regras.js';
import { gerarIcs } from './ics.js';
import { icone } from './icons.js';

export const BASE_PUBLICA = 'https://lspinhia.github.io/Area-C/';
export const URL_PUBLICADOS = `${BASE_PUBLICA}data/actividades.json`;

// Chaves de armazenamento
export const CHAVE_RASCUNHO = 'actividades-rascunho';
export const CHAVE_EDICAO = 'actividades-modo-edicao';
export const CHAVE_BASE = 'actividades-rascunho-base';
export const CHAVE_GITHUB = 'actividades-github';
export const CHAVE_TOKEN_SESSAO = 'actividades-token-sessao';
export const CHAVE_MEU_SECTOR = 'actividades-meu-sector';
export const CHAVE_MEU_PERFIL = 'actividades-meu-perfil';
export const CHAVE_UPDATE_IGNORADA = 'actividades-update-ignorada';
export const CHAVE_UNDO = 'actividades-undo';
export const CHAVE_HERO_COMPACTO = 'actividades-hero-compacto';
export const CHAVE_TEMA = 'actividades-tema';
export const CHAVE_ESQUEMA = 'actividades-esquema';
export const CHAVE_FONTE = 'actividades-fonte';
export const CHAVE_CACHE_PUBLICADOS = 'actividades-publicados-cache';
export const CHAVE_ULTIMA_VERSAO_VISTA = 'actividades-versao-vista';

export const TIPOS_SESSAO = ['clinica', 'externa', 'mensal', 'caml', 'visita'];
export const SEPARADORES = ['inicio', 'calendario', ...TIPOS_SESSAO, 'arquivo', 'estatisticas', 'edicao', 'definicoes', 'acerca', 'kiosk'];
export const DEF_SUBS = ['aparencia', 'sector', 'calendarios', 'ferramentas'];
export const ACERCA_SUBS = ['info', 'manual', 'versoes'];

// Histórico consolidado de versões (fonte única para a aba «Evolução das versões» e diálogo «Novidades»).
export const HISTORICO_VERSOES = [
  {
    versao: '2.3.0',
    data: '2026-12-30',
    titulo: 'Separador Acerca em 3 abas',
    tag: 'v2.3.0',
    itens: [
      'Separador Acerca («?») reorganizado em 3 abas: Acerca, Manual e Evolução das versões.',
      'Nova aba «Manual» com acesso directo ao PDF, descarga offline, Guia Rápido integrado e índice das 11 páginas.',
      'Nova aba «Evolução das versões» com o histórico completo desde a v1.0.0 até à versão actual.',
      'Janela «Novidades da versão» ligada directamente ao histórico completo (fonte única de verdade).',
    ],
  },
  {
    versao: '2.2.1',
    data: '2026-12-30',
    titulo: 'Correcção de contraste no tema Intermédio',
    tag: 'v2.2.1',
    itens: [
      'Corrige a cor do texto dos chips de filtro no Calendário (texto escuro sobre fundo branco).',
      'Corrige o contraste do rótulo «Ano» em Estatísticas e dos textos/botão «Limpar filtro» em legendas fora dos cartões.',
      'Reforça os testes E2E Playwright com asserções de cor computada no tema Intermédio.',
    ],
  },
  {
    versao: '2.2.0',
    data: '2026-12-30',
    titulo: 'Auditoria completa (Tiers 1, 2 e 3)',
    tag: 'v2.2.0',
    itens: [
      'Vista Anual (12 meses) interactiva no Calendário, com feriados, bloqueios e pontos coloridos por tipo.',
      '«O meu perfil» nas Definições (além de «O meu sector»): próxima apresentação/moderação no Início, .ics pessoal e Portefólio PDF num clique.',
      'Equidade da equipa nas Estatísticas: membros activos ordenados de menor para maior carga para distribuir convites de forma justa.',
      'Filtro rápido «Por preparar» nas abas de tipo e atalho clicável no indicador do Início.',
      'Ordenação clicável nas tabelas (Data, Tema, Orador, Sector/Área e Estado) e exportação do programa em Markdown para actas.',
      'Criação em série (semanal/quinzenal) no formulário de nova actividade, saltando feriados e pausas automaticamente.',
      'Total de horas formativas no Portefólio de Internato (PDF) e separação rigorosa dos 13 domínios curriculares de Medicina Interna.',
      'Botão «Pedir por email» (mailto:) no detalhe da sessão, edição completa de membros (incl. estado activo/inactivo) e confirmação ao eliminar.',
      'Correcções estruturais: helper v2 partilhado nos scripts Node, cache offline dinâmica de anos/*.json, verificação anti-PII reforçada (URLs, fixos e email), fecho de diálogos no backdrop e Node 24 em todo o CI.',
    ],
  },
  {
    versao: '2.1.1',
    data: '2026-12-30',
    titulo: 'Banner superior no tema Intermédio',
    tag: 'v2.1.1',
    itens: [
      'Corrige a cascata CSS do tema Intermédio para que o banner superior (--topo) e as cores de destaque sigam fielmente o esquema de cores seleccionado.',
      'Adiciona validação E2E do banner superior com tema Intermédio + esquema Petróleo.',
    ],
  },
  {
    versao: '2.1.0',
    data: '2026-12-30',
    titulo: 'Tema Intermédio, selector rápido e Definições em abas',
    tag: 'v2.1.0',
    itens: [
      'Novo tema Intermédio: fundo escuro suave (adaptado aos 6 esquemas de cores) com cartões e caixas claros.',
      'Selector rápido de tema com ícone directamente na barra superior, ao lado de «Modo Ecrã».',
      'Acesso directo a «Acerca e Manual» através do ícone «?» bem visível ao lado das Definições, com ligação destacada para o Manual em PDF.',
      'Definições reorganizadas em 4 abas (Aparência, O meu sector, Calendários .ics e Dados e ferramentas), eliminando a aba Geral.',
      'Separador seleccionado destacado a negrito e em MAIÚSCULAS (incluindo sub-abas e navegação móvel).',
      'Título da barra superior e ecrã de sala actualizados com «Área C» em primeiro lugar.',
      'Créditos de desenvolvimento («Desenvolvido com o Claude Code e Google Antigravity») no rodapé e no «Acerca».',
    ],
  },
  {
    versao: '2.0.0',
    data: '2026-12-30',
    titulo: 'Plataforma completa v2 particionada por ano',
    tag: 'v2.0.0',
    itens: [
      'Esquema v2 com dados particionados por ano (index.json, config.json, equipa.json e anos/YYYY.json) e IDs estáveis de equipa — migração automática v1→v2.',
      'Alerta preventivo anti-dados de doentes antes de guardar e publicar.',
      'Submissão de alterações como proposta via Pull Request directamente na aplicação (além da publicação directa em main).',
      'Rotação inteligente 2.0 com pesos configuráveis, suporte a Sessão Mensal (Áreas A–D) e respeito automático a congressos/bloqueios.',
      'Checklist COI de 3 itens nas Sessões Externas e tabela de transparência de patrocínios nas Estatísticas e no Relatório Anual (PDF).',
      'Arquivo Científico v2 com Objectivos, Mensagens-chave (take-home) e referências clicáveis DOI / PubMed.',
      'Portefólio de Internato (PDF) com domínios temáticos cobertos, ano de internato e painel de lacunas curriculares de Medicina Interna.',
      'Ligações directas para Google Calendar e Outlook Web, feeds .ics por área temática, resumo semanal automático e testes E2E Playwright.',
    ],
  },
  {
    versao: '1.32.0',
    data: '2026-12-30',
    titulo: 'Auditoria técnica e fiabilidade',
    tag: 'v1.32.0',
    itens: [
      'Correcção de bugs de edição, datas, validação de horários/pausas e segurança XSS/CSV.',
      'Validação rigorosa da consistência de versões e do hash SHA-256 da CSP.',
      'Actualização dos workflows GitHub Actions para acções nativas Node 24 e reconstrução do Manual PDF.',
    ],
  },
  {
    versao: '1.31.0',
    data: '2026-12-19',
    titulo: 'Arquivo Científico, Modo Ecrã e arrastar-e-largar',
    tag: 'v1.31.0',
    itens: [
      'Biblioteca de ícones SVG inline (zero dependências), barra de separadores translúcida e hero colapsável.',
      'Estado «A DECORRER AGORA» em directo, indicador de prontidão das sessões e tags temáticas.',
      'Novo separador Arquivo Científico, Modo Ecrã / Sala de Reuniões (#kiosk com Wake Lock) e arrastar-e-largar no calendário.',
      'Edição rápida em painel lateral, fecho de sessões passadas em bloco, rotação automática e directório de equipa com detecção de nomes semelhantes.',
    ],
  },
  {
    versao: '1.30.0–1.30.1',
    data: '2026-12-18',
    titulo: 'Códigos QR, Calendário PDF e Cartaz',
    tag: 'v1.30.1',
    itens: [
      'Gerador de código QR ISO/IEC 18004 (versões 1–10) sem dependências externas.',
      'Calendário mensal para afixar em PDF (A4 paisagem), resumo por orador (PDF) e cartaz de sessão única (A4 retrato).',
      'Ajustes de impressão e orientação automática dos PDFs.',
    ],
  },
  {
    versao: '1.29.0–1.29.1',
    data: '2026-12-18',
    titulo: 'Pesquisa global, «O meu sector» e navegação móvel',
    tag: 'v1.29.1',
    itens: [
      'Cartão de destaque da próxima sessão no Início, faixa «O meu sector» e indicadores com barra de progresso.',
      'Pesquisa global e paleta de comandos (Ctrl+K ou /) insensível a acentos, atalhos de teclado e navegação inferior móvel.',
      'Estatísticas interactivas com drill-down, resumo de alterações (diff) e histórico de publicações.',
    ],
  },
  {
    versao: '1.28.0',
    data: '2026-12-18',
    titulo: 'Instaladores nativos Tauri e versão autónoma',
    tag: 'v1.28.0',
    itens: [
      'Aplicação desktop nativa (Tauri) para Windows (.exe), macOS (.dmg) e Linux (.AppImage/.deb) gerada automaticamente em GitHub Actions.',
      'Instalador Windows .bat sem direitos de administrador (%LOCALAPPDATA%) e ficheiro HTML autónomo offline.',
    ],
  },
  {
    versao: '1.0.0–1.2.0',
    data: '2026-12-09',
    titulo: 'Lançamento inicial da Área C',
    tag: 'v1.0.0',
    itens: [
      'Aplicação web progressiva (PWA) offline para gestão das actividades formativas e científicas da Área C (ULS Santa Maria).',
      'Calendário mensal e semanal, os 5 tipos de sessão, feriados portugueses/Lisboa automáticos, exportação .ics/CSV/PDF e publicação via GitHub.',
      'Temas Claro/Escuro, 6 esquemas de cores e 7 tipos de letra do sistema.',
    ],
  },
];

export function lerOpcao(chave, validos, omissao) {
  let v = null;
  try { v = localStorage.getItem(chave); } catch { /* sem armazenamento */ }
  return v !== null && Object.hasOwn(validos, v) ? v : omissao;
}
export function guardarOpcao(chave, valor) {
  try { localStorage.setItem(chave, valor); } catch { /* vale só nesta sessão */ }
}

function carregarPilhaDesfazer() {
  try {
    const raw = sessionStorage.getItem(CHAVE_UNDO);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(-10) : [];
  } catch {
    return [];
  }
}

export const appState = {
  dados: null,
  publicados: null,
  edicao: (() => { try { return localStorage.getItem(CHAVE_EDICAO) === '1'; } catch { return false; } })(),
  meuSector: (() => { try { return localStorage.getItem(CHAVE_MEU_SECTOR) || ''; } catch { return ''; } })(),
  meuPerfil: (() => { try { return localStorage.getItem(CHAVE_MEU_PERFIL) || ''; } catch { return ''; } })(),
  heroCompacto: (() => { try { return localStorage.getItem(CHAVE_HERO_COMPACTO) === '1'; } catch { return false; } })(),
  pilhaDesfazer: carregarPilhaDesfazer(),
  cacheFeriados: null,
  historicoGithub: [],
  ultimoCheckPwa: 0,
  kioskActualizadoEm: '',
  atualizacaoInfo: null,
};

export const vista = {
  sep: 'inicio',
  calModo: window.innerWidth < 700 ? 'semana' : 'mes',
  calData: new Date(),
  calResp: '',
  diaSel: '',
  filtros: new Set(TIPOS_SESSAO),
  resp: new Set(),
  ano: null,
  estado: '',
  tag: '',
  pesquisa: '',
  soPorPreparar: false,
  ordenarCol: 'data',
  ordenarDir: 'asc',
  anoEstat: null,
  sub: '',
  arquivoQ: '',
  arquivoTag: '',
  arquivoAno: '',
};

export const $ = (s, el = document) => el.querySelector(s);
export const main = $('#conteudo');
export const dialogo = $('#dialogo');
export const hojeIso = () => iso(new Date());

export const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const ligacaoSegura = (url, texto) =>
  urlSegura(url) ? `<a href="${esc(String(url).trim())}" target="_blank" rel="noopener noreferrer">${esc(texto)}</a>` : esc(texto);

export const fmt = (s, o) => new Intl.DateTimeFormat('pt-PT', o).format(deIso(s));
export const fmtCurta = (s) => fmt(s, { weekday: 'short', day: 'numeric', month: 'short' });
export const fmtLonga = (s) => fmt(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const fmtMes = (d) => new Intl.DateTimeFormat('pt-PT', { month: 'long', year: 'numeric' }).format(d);
export const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
export const fmtDiaMes = (s) => {
  const d = deIso(s);
  return `${pad(d.getDate())}/${MESES_CURTOS[d.getMonth()]}`;
};
export const DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
export const nomeMes = (a, m) => new Intl.DateTimeFormat('pt-PT', { month: 'long' }).format(new Date(a, m, 1));
export const minutos = (h) => {
  const [a, b] = h.split(':').map(Number);
  return a * 60 + b;
};

let cbRender = () => {};
export function registarRender(fn) {
  cbRender = fn;
}
export function chamarRender() {
  cbRender();
}

export function avisar(texto) {
  const a = $('#aviso');
  if (!a) return;
  a.textContent = texto;
  a.classList.add('visivel');
  clearTimeout(avisar.t);
  avisar.t = setTimeout(() => a.classList.remove('visivel'), 3400);
}

export async function copiarTexto(texto, msgOk = 'Copiado.') {
  const t = String(texto ?? '');
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(t);
      avisar(msgOk);
      return true;
    }
  } catch { /* tenta alternativa */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = t;
    ta.readOnly = true;
    ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0';
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    if (ok) {
      avisar(msgOk);
      return true;
    }
  } catch { /* ignora */ }
  avisar('Não foi possível copiar automaticamente. Seleccione o texto e copie manualmente.');
  return false;
}

export const iconeAppUrl = () => document.querySelector('.topo img')?.src || 'icons/icone-192.png';

export function garantirConfiguracao(dados) {
  if (!dados || typeof dados !== 'object') return dados;
  if (!dados.configuracao || typeof dados.configuracao !== 'object' || Array.isArray(dados.configuracao)) {
    dados.configuracao = {};
  }
  const c = dados.configuracao;
  const padraoHorarios = {
    clinica: { inicio: '12:00', fim: '13:00' },
    externa: { inicio: '12:00', fim: '13:00' },
    mensal: { inicio: '12:00', fim: '13:00' },
    caml: { inicio: '12:00', fim: '13:00' },
    visita: { inicio: '09:00', fim: '10:00' },
  };
  if (!c.horarios || typeof c.horarios !== 'object' || Array.isArray(c.horarios)) c.horarios = {};
  for (const t of TIPOS_SESSAO) {
    if (!c.horarios[t] || typeof c.horarios[t] !== 'object') c.horarios[t] = { ...padraoHorarios[t] };
  }
  if (!c.localPorDefeito || typeof c.localPorDefeito !== 'object' || Array.isArray(c.localPorDefeito)) c.localPorDefeito = {};
  for (const t of TIPOS_SESSAO) {
    if (typeof c.localPorDefeito[t] !== 'string') c.localPorDefeito[t] = '';
  }
  if (!Array.isArray(c.feriadosAdicionais)) c.feriadosAdicionais = [];
  if (!Array.isArray(c.pausas)) c.pausas = [];
  if (!Array.isArray(c.datasRemovidas)) c.datasRemovidas = [];
  if (!Array.isArray(c.bloqueios)) c.bloqueios = [];
  if (!c.rotacao || typeof c.rotacao !== 'object' || Array.isArray(c.rotacao)) c.rotacao = {};
  if (!Array.isArray(c.rotacao.ordem) || !c.rotacao.ordem.length) c.rotacao.ordem = ['1-D', '2-A', '2-C', 'UCIMI'];
  if (!c.rotacao.pesos || typeof c.rotacao.pesos !== 'object') c.rotacao.pesos = { '1-D': 1, '2-A': 1, '2-C': 1, UCIMI: 1 };
  if (!Array.isArray(c.rotacao.ordemMensal) || !c.rotacao.ordemMensal.length) c.rotacao.ordemMensal = ['Área A', 'Área B', 'Área C', 'Área D'];
  if (!c.rotacao.pesosMensal || typeof c.rotacao.pesosMensal !== 'object') c.rotacao.pesosMensal = { 'Área A': 1, 'Área B': 1, 'Área C': 1, 'Área D': 1 };
  return dados;
}

let ultimoFocoDialogo = null;
export function abrirDialogo(html, classe = '') {
  if (!dialogo.open) ultimoFocoDialogo = document.activeElement;
  dialogo.className = classe;
  $('.dialogo-corpo', dialogo).innerHTML = html;
  if (!dialogo.open) dialogo.showModal();
}
if (dialogo) {
  dialogo.addEventListener('close', () => {
    const alvo = ultimoFocoDialogo;
    ultimoFocoDialogo = null;
    if (alvo && typeof alvo.focus === 'function' && document.contains(alvo)) {
      alvo.focus();
    }
  });
  dialogo.addEventListener('click', (ev) => {
    // Fecha diálogos só de leitura ao clicar no backdrop (fora do cartão).
    if (ev.target === dialogo && !dialogo.querySelector('form, [data-conf-ok]')) {
      dialogo.close();
    }
  });
}

export function confirmarDialogo(titulo, mensagem, { perigo = false, confirmarTexto = 'Confirmar', cancelarTexto = 'Cancelar' } = {}) {
  return new Promise((resolve) => {
    let decidido = false;
    abrirDialogo(`
      <button type="button" class="btn fechar" data-conf-cancelar aria-label="Fechar">✕</button>
      <h2 id="dialogo-titulo">${esc(titulo)}</h2>
      <p style="white-space:pre-line;line-height:1.5">${esc(mensagem)}</p>
      <div class="accoes">
        <button type="button" class="btn" data-conf-cancelar>${esc(cancelarTexto)}</button>
        <button type="button" class="btn ${perigo ? 'btn-perigo-solido' : 'btn-primario'}" data-conf-ok>${esc(confirmarTexto)}</button>
      </div>`);
    const finalizar = (v) => {
      if (decidido) return;
      decidido = true;
      dialogo.removeEventListener('close', aoFechar);
      dialogo.removeEventListener('click', aoClicar);
      if (dialogo.open) dialogo.close();
      resolve(v);
    };
    const aoFechar = () => finalizar(false);
    const aoClicar = (ev) => {
      if (ev.target.closest('[data-conf-ok]')) finalizar(true);
      else if (ev.target.closest('[data-conf-cancelar]')) finalizar(false);
    };
    dialogo.addEventListener('close', aoFechar);
    dialogo.addEventListener('click', aoClicar);
  });
}

export function anos() {
  const s = new Set(appState.dados.eventos.map((e) => Number(e.data.slice(0, 4))));
  s.add(new Date().getFullYear());
  return [...s].sort();
}
export function anoPorDefeito() {
  const a = new Date().getFullYear();
  const lista = anos();
  return appState.dados.eventos.some((e) => e.data.startsWith(String(a))) ? a : lista.find((x) => x > a) || a;
}
export function limparCacheFeriados() {
  appState.cacheFeriados = null;
}
export function feriadosMapa() {
  if (!appState.cacheFeriados) {
    garantirConfiguracao(appState.dados);
    appState.cacheFeriados = mapaFeriados([...anos(), Math.max(...anos()) + 1], appState.dados.configuracao.feriadosAdicionais);
  }
  return appState.cacheFeriados;
}

export function haRascunho() {
  try { return !!localStorage.getItem(CHAVE_RASCUNHO); } catch { return false; }
}

function persistirDesfazer() {
  try { sessionStorage.setItem(CHAVE_UNDO, JSON.stringify(appState.pilhaDesfazer.slice(-10))); } catch { /* ignora limite */ }
}

export function guardar(novosEventos, mensagem, registarUndo = true) {
  if (registarUndo && appState.dados) {
    appState.pilhaDesfazer.push(structuredClone(appState.dados));
    if (appState.pilhaDesfazer.length > 10) appState.pilhaDesfazer.shift();
    persistirDesfazer();
  }
  if (novosEventos) appState.dados.eventos = novosEventos.sort(ordenar);
  appState.dados.actualizado = new Date().toISOString();
  appState.cacheFeriados = null;
  try {
    if (!localStorage.getItem(CHAVE_BASE)) localStorage.setItem(CHAVE_BASE, JSON.stringify(appState.publicados));
    localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify(appState.dados));
  } catch {
    avisar('Atenção: não foi possível guardar o rascunho neste dispositivo (armazenamento cheio). Exporte o JSON para não perder as alterações.');
  }
  actualizarFaixa();
  chamarRender();
  if (mensagem) avisar(mensagem);
}

export function desfazerUltima() {
  if (!appState.pilhaDesfazer.length) return;
  appState.dados = appState.pilhaDesfazer.pop();
  persistirDesfazer();
  appState.cacheFeriados = null;
  try {
    localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify(appState.dados));
  } catch { /* ignora */ }
  actualizarFaixa();
  chamarRender();
  avisar('Última alteração anulada.');
}

export function actualizarFaixa() {
  const f = $('#faixa-rascunho');
  if (!f) return;
  f.hidden = !(appState.edicao && haRascunho());
  const btnUndo = appState.pilhaDesfazer.length ? ' <button type="button" class="btn" data-desfazer>↶ Anular última</button>' : '';
  f.innerHTML = `Modo de edição: há alterações guardadas neste dispositivo por publicar. <a href="#edicao">Rever e publicar</a>${btnUndo}`;
}

// --- Utilitários de apresentação ---------------------------------------------
export const oradoresTexto = (e) => (e.oradores || []).map((o) => o.nome).filter(Boolean).join(', ');
export const respTexto = (e) => responsavel(e)?.valor || '';
export const nomeCurto = (e) => TIPOS[e.tipo].curto;
export const nomeCal = (e) => nomeCurto(e) + (respTexto(e) ? ' · ' + respTexto(e) : '');
export const estiloResp = (e) => (responsavel(e)?.cor ? `--rc:${responsavel(e).cor}` : '');
export const linhaResp = (e) => (respTexto(e) ? `<span class="resp" style="${estiloResp(e)}">${esc(respTexto(e))}</span>` : '');
export const cor = (e) => TIPOS[e.tipo]?.cor || '#666';
export const etiquetaEstado = (e) => `<span class="etiqueta ${e.estado}">${esc(ESTADOS[e.estado] || e.estado)}</span>`;
export const eDoMeuSector = (e) => {
  if (!appState.meuSector) return false;
  const r = responsavel(e);
  return r?.valor === appState.meuSector || r?.bruto === appState.meuSector;
};

export function textoContagemDias(dataIso) {
  const diff = Math.round((deIso(dataIso) - deIso(hojeIso())) / 86400000);
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Amanhã';
  if (diff > 1) return `Em ${diff} dias`;
  return `Há ${Math.abs(diff)} dia(s)`;
}

// Detecta se uma sessão está a decorrer agora ou começa em breve (< 120 min).
export function estadoEmDireto(e) {
  if (!e || e.estado === 'cancelada' || e.data !== hojeIso()) return null;
  const agora = new Date();
  const minAgora = agora.getHours() * 60 + agora.getMinutes();
  const mIni = minutos(e.inicio);
  const mFim = minutos(e.fim);
  if (minAgora >= mIni && minAgora < mFim) return { estado: 'agora', texto: 'A DECORRER AGORA', faltaMin: 0 };
  if (minAgora < mIni && mIni - minAgora <= 180) {
    const falta = mIni - minAgora;
    const h = Math.floor(falta / 60);
    const m = falta % 60;
    const txt = h ? `Começa em ${h}h${m ? ` ${m}m` : ''}` : `Começa em ${m} min`;
    return { estado: 'breve', texto: txt, faltaMin: falta };
  }
  return null;
}

export function etiquetaProntidao(e) {
  if (!e || e.estado === 'cancelada' || e.estado === 'realizada') return '';
  const p = prontidaoEvento(e);
  if (!p.total) return '';
  const cls = p.pct === 100 ? 'ok' : p.pct >= 50 ? 'media' : 'baixa';
  const tip = p.emFalta.length ? `Em falta: ${p.emFalta.join(', ')}` : 'Sessão completamente preparada';
  return `<span class="prontidao ${cls}" title="${esc(tip)}">${p.feitos}/${p.total}</span>`;
}

export function formatarAnuncio(e) {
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

export const linkEvento = (id) => {
  const base = window.__DADOS_EMBUTIDOS__ || !/^https?:$/.test(location.protocol) ? BASE_PUBLICA : `${location.origin}${location.pathname}`;
  return `${base}#ev/${encodeURIComponent(id)}`;
};

export const urlIcs = (tipo = 'todas') =>
  new URL(`ics/${tipo}.ics`, window.__DADOS_EMBUTIDOS__ || !/^https?:$/.test(location.protocol) ? BASE_PUBLICA : location.href).href;

export const urlIcsSector = (sector) =>
  urlIcs(`sector-${slugSector(sector)}`);

export const urlIcsTema = (tag) =>
  urlIcs(`tema-${slugSector(tag).toLowerCase()}`);

export const urlManual = () =>
  window.__DADOS_EMBUTIDOS__ || !/^https?:$/.test(location.protocol) ? `${BASE_PUBLICA}Manual-Utilizador-Area-C.pdf` : 'Manual-Utilizador-Area-C.pdf';

export function inicioSemana(d) {
  const r = new Date(d);
  r.setHours(12, 0, 0, 0);
  r.setDate(r.getDate() - ((r.getDay() + 6) % 7));
  return r;
}

export function contagem(evs) {
  const c = { total: evs.length, planeada: 0, realizada: 0, adiada: 0, cancelada: 0 };
  for (const e of evs) c[e.estado]++;
  const fechadas = c.realizada + c.adiada + c.cancelada;
  c.taxa = fechadas ? Math.round((100 * c.realizada) / fechadas) : null;
  return c;
}

export function itemLista(e, mostrarData = true) {
  const sub =
    e.tipo === 'visita'
      ? [e.enfermaria, e.responsavel].filter(Boolean).join(' · ')
      : [responsavel(e)?.valor && `${responsavel(e).rotulo}: ${responsavel(e).valor}`, oradoresTexto(e), e.patrocinador].filter(Boolean).join(' · ');
  const dir = estadoEmDireto(e);
  return `<li><button class="item ${e.estado === 'cancelada' ? 'cancelado' : ''}" data-ev="${esc(e.id)}" style="--c:${cor(e)}">
    <span class="faixa-cor"></span>
    <span class="quando">${mostrarData ? esc(fmtCurta(e.data)) : ''}<small>${esc(e.inicio)}–${esc(e.fim)}</small></span>
    <span class="oque"><b>${dir?.estado === 'agora' ? '<span class="em-direto-ponto" aria-hidden="true"></span>' : ''}${esc(TIPOS[e.tipo].curto)}${e.titulo ? ': ' + esc(e.titulo) : ''}</b><small>${esc(sub) || '<i>Sem orador atribuído</i>'}</small></span>
    ${etiquetaEstado(e)}
  </button></li>`;
}

export const unicosOrdenados = (valores) =>
  [...new Set(valores.map((v) => String(v || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-PT'));
export const equipaActiva = () => (appState.dados?.equipa || []).filter((m) => m && m.activo !== false);
export function htmlDatalist(id, valores) {
  return `<datalist id="${id}">${valores.map((v) => `<option value="${esc(v)}">`).join('')}</datalist>`;
}

export async function descarregar(nome, conteudo, tipo) {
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
export const exportarIcs = (eventos, nome) => descarregar(nome, gerarIcs(eventos), 'text/calendar;charset=utf-8');

export function eventosFiltrados() {
  return appState.dados.eventos.filter((e) => {
    if (!vista.filtros.has(e.tipo)) return false;
    if (!vista.calResp) return true;
    const r = responsavel(e);
    return r?.valor === vista.calResp || r?.bruto === vista.calResp;
  });
}

// --- Aparência ---------------------------------------------------------------
export const TEMAS = {
  auto: { nome: 'Automático', curto: 'Auto', desc: 'Segue o sistema', ico: 'monitor' },
  claro: { nome: 'Claro', curto: 'Claro', desc: 'Fundo claro', ico: 'sun' },
  intermedio: { nome: 'Intermédio', curto: 'Intermédio', desc: 'Fundo escuro suave e cartões claros', ico: 'contrast' },
  escuro: { nome: 'Escuro', curto: 'Escuro', desc: 'Fundo escuro', ico: 'moon' },
};
export const ESQUEMAS = {
  azul: { nome: 'Azul', amostra: ['#123a6b', '#f4f6f9', '#10151c', '#8fb6ec'] },
  petroleo: { nome: 'Petróleo', amostra: ['#0b5560', '#f1f6f6', '#0e1718', '#6fd0d8'] },
  verde: { nome: 'Verde', amostra: ['#1c5c34', '#f3f7f3', '#0e1710', '#86d39e'] },
  violeta: { nome: 'Violeta', amostra: ['#4a2480', '#f6f4fa', '#14101b', '#c2a4f0'] },
  vinho: { nome: 'Vinho', amostra: ['#7a1a2d', '#faf4f4', '#181011', '#f0a0ad'] },
  cinzento: { nome: 'Cinzento', amostra: ['#3a3f45', '#f3f3f3', '#141414', '#c8cdd2'] },
};
export const FONTES = {
  '': { nome: 'Predefinida', desc: 'Letra do sistema', f: 'predefinida', teste: null },
  arial: { nome: 'Arial', desc: 'Clássica e neutra', f: 'arial', teste: 'Arial' },
  'arial-narrow': { nome: 'Arial Narrow', desc: 'Compacta', f: 'arial-narrow', teste: 'Arial Narrow' },
  verdana: { nome: 'Verdana', desc: 'Larga e muito legível', f: 'verdana', teste: 'Verdana' },
  humanista: { nome: 'Humanista', desc: 'Segoe UI ou Calibri', f: 'humanista', teste: ['Segoe UI', 'Calibri', 'Trebuchet MS'] },
  georgia: { nome: 'Serifada', desc: 'Georgia', f: 'georgia', teste: 'Georgia' },
  editorial: { nome: 'Editorial', desc: 'Títulos em Georgia, texto em Arial', f: 'georgia', teste: 'Georgia' },
};

export const aparencia = {
  tema: lerOpcao(CHAVE_TEMA, TEMAS, 'auto'),
  esquema: lerOpcao(CHAVE_ESQUEMA, ESQUEMAS, 'azul'),
  fonte: lerOpcao(CHAVE_FONTE, FONTES, ''),
};

export const modoEfectivo = () => {
  if (aparencia.tema === 'intermedio') return 'intermedio';
  if (aparencia.tema === 'escuro') return 'escuro';
  if (aparencia.tema === 'claro') return 'claro';
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
};

export function aplicarAparencia() {
  const r = document.documentElement;
  if (aparencia.tema === 'auto') delete r.dataset.tema;
  else r.dataset.tema = aparencia.tema;
  r.dataset.modo = modoEfectivo();
  if (aparencia.esquema === 'azul') delete r.dataset.esquema;
  else r.dataset.esquema = aparencia.esquema;
  if (aparencia.fonte) r.dataset.fonte = aparencia.fonte;
  else delete r.dataset.fonte;
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.content = getComputedStyle(r).getPropertyValue('--topo').trim() || '#123a6b';
  const btnTema = $('#btn-tema');
  if (btnTema) {
    const info = TEMAS[aparencia.tema] || TEMAS.auto;
    btnTema.innerHTML = `${icone(info.ico, 16)}<span class="ocultar-movel">${esc(info.curto || info.nome)}</span>`;
    btnTema.title = `Tema: ${info.nome} (clique para alternar)`;
    btnTema.setAttribute('aria-label', `Mudar tema — actual: ${info.nome}`);
  }
}

export function fonteInstalada(teste) {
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

export function eventosDoMesSemDuplicar(ano) {
  return [...Array(12)].map((_, m) => {
    const k = `${ano}-${pad(m + 1)}`;
    return TIPOS_SESSAO.map((t) =>
      appState.dados.eventos.filter((e) => e.tipo === t && e.estado !== 'cancelada' && e.data.startsWith(k)).length,
    );
  });
}

export function inicioFimSemanaActual() {
  const ini = inicioSemana(new Date());
  return { inicio: iso(ini), fim: iso(somarDias(ini, 6)) };
}
