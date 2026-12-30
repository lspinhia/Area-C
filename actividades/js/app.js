import {
  TIPOS, ENFERMARIAS, AREAS, SETORES, responsavel, ESTADOS, GRAUS, TAGS_TEMATICAS,
  iso, deIso, somarDias, pad, gerarAno, moverExterna, conflitoMesmoDia, registarRemovida,
  ordenar, urlSegura, validarDados, prontidaoEvento, distribuirRotacao,
  detetarNomesSemelhantes, unificarNomeParticipante, formatarResumoSemana, formatarPedidoTema,
  correspondePesquisa, normalizarPesquisa, sessoesDoParticipante, migrarParaV2, reunirDadosV2,
  normalizarCoi, COI_CAMPOS, formatarUrlReferencia, verificarDadosDoentes, bloqueiosNaData,
  slugMembro, slugSector, gerarDatasSerie, urlPedidoTemaMailto, formatarProgramaMarkdown,
} from './regras.js';
import { tituloEvento, urlGoogleCalendar, urlOutlookCalendar } from './ics.js';
import { icone } from './icons.js';
import {
  BASE_PUBLICA, URL_PUBLICADOS, CHAVE_RASCUNHO, CHAVE_EDICAO, CHAVE_BASE, CHAVE_GITHUB,
  CHAVE_MEU_SECTOR, CHAVE_MEU_PERFIL, CHAVE_UPDATE_IGNORADA, CHAVE_HERO_COMPACTO, CHAVE_TEMA, CHAVE_ESQUEMA,
  CHAVE_FONTE, CHAVE_TOKEN_SESSAO, CHAVE_CACHE_PUBLICADOS, CHAVE_UNDO, CHAVE_ULTIMA_VERSAO_VISTA,
  TIPOS_SESSAO, SEPARADORES, DEF_SUBS,
  appState, vista, $, main, dialogo, hojeIso, esc, ligacaoSegura, fmtCurta, fmtLonga, nomeMes,
  anos, anoPorDefeito, feriadosMapa, limparCacheFeriados, haRascunho, guardar, desfazerUltima,
  actualizarFaixa, oradoresTexto, respTexto, estiloResp, cor, etiquetaEstado, etiquetaProntidao,
  formatarAnuncio, linkEvento, urlManual, itemLista, unicosOrdenados, equipaActiva, htmlDatalist, descarregar,
  exportarIcs, eventosFiltrados, abrirDialogo, confirmarDialogo, avisar, copiarTexto, garantirConfiguracao, registarRender,
  TEMAS, ESQUEMAS, FONTES, aparencia, modoEfectivo, aplicarAparencia, fonteInstalada, guardarOpcao,
  inicioFimSemanaActual,
} from './state.js';
import {
  abrirPdf, gerarPdf, gerarPdfOrador, abrirResumoOradorDialogo, abrirQrEvento,
  construirCartazEvento, gerarRelatorioAnualPdf, imprimirHtml,
} from './pdf.js';
import { configGithub, publicarGithub, listarHistoricoGithub, carregarVersaoGithub } from './github.js';
import {
  renderInicio, renderCalendario, renderTipo, renderArquivo, renderEstatisticas,
  renderEdicao, renderDefinicoes, renderAcerca, renderKiosk,
} from './views.js';

// Versão da aplicação (SemVer; tem de coincidir com VERSAO em sw.js e manifestos Tauri).
const VERSAO_APP = '2.2.1';
const DATA_VERSAO = '2026-12-30';

const NOVIDADES_VERSAO = [
  'Vista Anual (12 meses) interactiva no Calendário, com feriados, bloqueios e pontos coloridos por tipo.',
  '«O meu perfil» nas Definições (além de «O meu sector»): próxima apresentação/moderação no Início, .ics pessoal e Portefólio PDF num clique.',
  'Equidade da equipa nas Estatísticas: membros activos ordenados de menor para maior carga para distribuir convites de forma justa.',
  'Filtro rápido «Por preparar» nas abas de tipo e atalho clicável no indicador do Início.',
  'Ordenação clicável nas tabelas (Data, Tema, Orador, Sector/Área e Estado) e exportação do programa em Markdown para actas.',
  'Criação em série (semanal/quinzenal) no formulário de nova actividade, saltando feriados e pausas automaticamente.',
  'Total de horas formativas no Portefólio de Internato (PDF) e separação rigorosa dos 13 domínios curriculares de Medicina Interna.',
  'Botão «Pedir por email» (mailto:) no detalhe da sessão, edição completa de membros (incl. estado activo/inactivo) e confirmação ao eliminar.',
  'Correcções de auditoria: scripts Node v2 unificados, cache offline dinâmica de anos/*.json, verificação anti-PII reforçada (URLs, fixos e email), fecho de diálogos no backdrop e Node 24 em todo o CI.',
];

function mostrarNovidades() {
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">${icone('x', 16)}</button>
    <h2 id="dialogo-titulo">${icone('sparkles', 18)} Novidades da versão ${esc(VERSAO_APP)}</h2>
    <p style="color:var(--suave);margin-top:0">A evolução v${esc(VERSAO_APP)} mantém zero dependências, funcionamento offline e zero dados clínicos de doentes.</p>
    <ul class="novidades-lista">${NOVIDADES_VERSAO.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
    <div class="accoes"><button type="button" class="btn btn-primario" data-fechar>Excelente</button></div>`);
}

// --- Carregamento de dados ----------------------------------------------------
const maisRecente = (a, b) => (!a ? b : !b ? a : (b.actualizado || '') > (a.actualizado || '') ? b : a);

async function carregar() {
  try {
    if (window.__DADOS_EMBUTIDOS__) {
      let cache = null;
      try { cache = JSON.parse(localStorage.getItem(CHAVE_CACHE_PUBLICADOS) || 'null'); } catch { /* ignora cache inválida */ }
      appState.publicados = migrarParaV2(structuredClone(maisRecente(window.__DADOS_EMBUTIDOS__, cache)));
    } else {
      let carregado = null;
      try {
        const ri = await fetch('data/index.json', { cache: 'no-cache' });
        if (ri.ok) {
          const index = await ri.json();
          if (index?.versao === 2 && index?.ficheiros) {
            const [rc, re, ...ra] = await Promise.all([
              fetch(`data/${index.ficheiros.config}`, { cache: 'no-cache' }),
              fetch(`data/${index.ficheiros.equipa}`, { cache: 'no-cache' }),
              ...Object.values(index.ficheiros.anos || {}).map((p) => fetch(`data/${p}`, { cache: 'no-cache' })),
            ]);
            if (rc.ok && re.ok && ra.every((x) => x.ok)) {
              const config = await rc.json();
              const equipa = await re.json();
              const anosLista = await Promise.all(ra.map((x) => x.json()));
              carregado = reunirDadosV2({ index, config, equipa, anosLista });
            }
          }
        }
      } catch { /* fallback para actividades.json */ }
      if (!carregado) {
        const r = await fetch('data/actividades.json', { cache: 'no-cache' });
        if (!r.ok) throw new Error(r.status);
        carregado = migrarParaV2(await r.json());
      }
      appState.publicados = carregado;
    }
  } catch (err) {
    main.innerHTML = `<div class="cartao"><h2>Não foi possível carregar os dados</h2><p>${esc(err.message)}</p></div>`;
    throw err;
  }
  let rascunho = appState.edicao && localStorage.getItem(CHAVE_RASCUNHO);
  if (rascunho) {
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
  garantirConfiguracao(appState.publicados);
  appState.dados = rascunho ? migrarParaV2(JSON.parse(rascunho)) : structuredClone(appState.publicados);
  garantirConfiguracao(appState.dados);
  appState.dados.eventos.sort(ordenar);
  vista.ano = vista.anoEstat = anoPorDefeito();
  const primeiro = appState.dados.eventos[0]?.data;
  if (primeiro && hojeIso() < primeiro) vista.calData = deIso(primeiro);
}

// --- Diálogos: detalhe, formulário e edição rápida ----------------------------
function mostrarDetalhe(id) {
  const e = appState.dados.eventos.find((x) => x.id === id);
  if (!e) return;
  const f = feriadosMapa().get(e.data);
  const p = prontidaoEvento(e);
  const campo = (rotulo, valor) => (valor ? `<dt>${rotulo}</dt><dd>${valor}</dd>` : '');
  const mostrarPedido = e.estado !== 'cancelada' && e.tipo !== 'visita' && p.emFalta.length > 0;
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">${icone('x', 16)}</button>
    ${responsavel(e) ? `<p class="destaque-area" style="${estiloResp(e)}">${responsavel(e).rotulo}: <b>${esc(respTexto(e)) || 'por indicar'}</b></p>` : ''}
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px">
      <p class="detalhe-tipo" style="--c:${cor(e)}"><i class="ponto" style="--c:${cor(e)}"></i>${esc(TIPOS[e.tipo].nome)}</p>
      ${etiquetaProntidao(e)}
    </div>
    <h2 id="dialogo-titulo">${esc(e.titulo || (e.tipo === 'visita' ? 'Visita clínica' : 'Tema por definir'))}</h2>
    <p class="cap" style="margin:0">${esc(fmtLonga(e.data))}, ${esc(e.inicio)}–${esc(e.fim)} ${etiquetaEstado(e)}</p>
    ${(e.tags || []).length ? `<div class="tags-inline" style="margin-top:8px">${e.tags.map((tg) => `<span class="tag-pill">${esc(tg)}</span>`).join('')}</div>` : ''}
    ${f ? `<p class="aviso-dados">Este dia é ${esc(f.nome)}.</p>` : ''}
    ${p.emFalta.length && e.estado !== 'cancelada' ? `<p class="prontidao-aviso">${icone('info', 14)}<span>Em falta para preparação completa: <b>${esc(p.emFalta.join(', '))}</b></span></p>` : ''}
    <dl class="detalhe">
      ${campo('Orador(es)', (e.oradores || []).map((o) => `${esc(o.nome)}${o.grau ? ` <span class="etiqueta">${esc(o.grau)}</span>` : ''}`).join('<br>'))}
      ${campo('Moderador', esc(e.moderador))}
      ${campo('Patrocinador', esc(e.patrocinador))}
      ${e.tipo === 'externa' ? (() => {
        const coi = normalizarCoi(e);
        return campo('Conflitos de interesse (COI)', `<div class="coi-status">${COI_CAMPOS.map(([k, rot]) => `<span class="coi-pill ${coi[k] ? 'ok' : 'falta'}">${coi[k] ? '✓' : '○'} ${esc(rot)}</span>`).join('')}</div>`);
      })() : ''}
      ${campo('Enfermaria', esc(e.enfermaria))}
      ${campo('Médico responsável', esc(e.responsavel))}
      ${campo('Local', esc(e.local))}
      ${campo('Ligação', e.ligacao ? ligacaoSegura(e.ligacao, e.ligacao) : '')}
      ${campo('Objectivos de aprendizagem', esc(e.objectivos || '').replace(/\n/g, '<br>'))}
      ${(e.mensagensChave || []).length ? campo('Mensagens-chave (take-home)', `<ul class="takehome-lista">${e.mensagensChave.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>`) : ''}
      ${campo('Pontos-chave / Resumo', esc(e.resumo).replace(/\n/g, '<br>'))}
      ${(e.referencias || []).length ? campo('Referências (DOI / PubMed)', `<div class="ref-lista">${e.referencias.map((rf) => {
        const u = formatarUrlReferencia(rf);
        const rot = rf.titulo || rf.doi || rf.url || 'Referência';
        return u ? ligacaoSegura(u, rot) : esc(rot);
      }).join('')}</div>`) : ''}
      ${campo('Anexos', (e.anexos || []).map((a) => ligacaoSegura(a.url, a.nome || a.url)).join('<br>'))}
      ${e.feedbackUrl && urlSegura(e.feedbackUrl) ? campo('Avaliação anónima da sessão', ligacaoSegura(e.feedbackUrl, 'Abrir questionário de avaliação')) : ''}
      ${campo('Notas', esc(e.notas).replace(/\n/g, '<br>'))}
    </dl>
    ${appState.edicao ? `<div class="estado-rapido" role="group" aria-label="Alterar estado rapidamente"><span>Estado:</span>${Object.entries(ESTADOS).map(([k, v]) => `<button type="button" class="btn" data-estado-rapido="${k}" data-ev-id="${esc(e.id)}" aria-pressed="${e.estado === k}">${v}</button>`).join('')}</div>` : ''}
    <div class="accoes">
      <button class="btn" data-anuncio="${esc(e.id)}">${icone('message-circle', 14)}Copiar anúncio</button>
      ${mostrarPedido ? `<button class="btn" data-pedir-tema="${esc(e.id)}">${icone('mail', 14)}Pedir tema</button><a class="btn" href="${esc(urlPedidoTemaMailto(e, BASE_PUBLICA))}">${icone('external-link', 14)}Pedir por email</a>` : ''}
      <button class="btn" data-qr-ev="${esc(e.id)}">${icone('qr', 14)}QR / Cartaz</button>
      <button class="btn" data-copiar-ev="${esc(e.id)}">${icone('copy', 14)}Ligação</button>
      <button class="btn" data-ics-um="${esc(e.id)}">${icone('calendar', 14)}.ics</button>
      <a class="btn" href="${esc(urlGoogleCalendar(e))}" target="_blank" rel="noopener noreferrer">Google Calendar</a>
      <a class="btn" href="${esc(urlOutlookCalendar(e))}" target="_blank" rel="noopener noreferrer">Outlook</a>
      ${appState.edicao ? `<button class="btn btn-perigo" data-eliminar="${esc(e.id)}">${icone('trash', 14)}Eliminar</button><button class="btn" data-duplicar="${esc(e.id)}">Duplicar</button><button class="btn btn-primario" data-editar="${esc(e.id)}">${icone('edit', 14)}Editar</button>` : ''}
    </div>`);
}

function mostrarEdicaoRapida(id) {
  const e = appState.dados.eventos.find((x) => x.id === id);
  if (!e) return;
  const r = responsavel(e);
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">${icone('x', 16)}</button>
    <p class="detalhe-tipo" style="--c:${cor(e)}"><i class="ponto" style="--c:${cor(e)}"></i>Edição rápida · ${esc(fmtCurta(e.data))}</p>
    <h2 id="dialogo-titulo">${esc(TIPOS[e.tipo].curto)}</h2>
    <form class="formulario" data-form-rapido="${esc(e.id)}">
      <label class="largo">Tema ou título<input name="titulo" value="${esc(e.titulo)}" placeholder="Tema da sessão"></label>
      <label>Estado<select name="estado">${Object.entries(ESTADOS).map(([k, v]) => `<option value="${k}" ${k === e.estado ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      ${e.tipo === 'clinica'
        ? `<label>Sector responsável<select name="setorResponsavel"><option value="">— Por indicar —</option>${SETORES.map((s) => `<option ${s === e.setorResponsavel ? 'selected' : ''}>${s}</option>`).join('')}</select></label>`
        : e.tipo === 'mensal' || e.tipo === 'caml'
          ? `<label>Área responsável<select name="areaResponsavel"><option value="">— Por indicar —</option>${AREAS.map((a) => `<option ${a === e.areaResponsavel ? 'selected' : ''}>${a}</option>`).join('')}</select></label>`
          : `<label>Local<input name="local" value="${esc(e.local)}"></label>`}
      ${e.tipo !== 'visita' ? `<label class="largo">Orador principal<input name="orador1" list="dl-oradores-rapido" value="${esc(e.oradores?.[0]?.nome || '')}" placeholder="Nome do orador"></label>` : ''}
      ${htmlDatalist('dl-oradores-rapido', unicosOrdenados([...equipaActiva().map((m) => m.nome), ...appState.dados.eventos.flatMap((x) => (x.oradores || []).map((o) => o.nome))]))}
      <div class="accoes largo">
        <button type="button" class="btn" data-editar="${esc(e.id)}">Formulário completo</button>
        <button type="button" class="btn" data-fechar>Cancelar</button>
        <button class="btn btn-primario">Guardar rápido</button>
      </div>
    </form>`, 'dialogo-lateral');
}

function linhaOrador(o = {}) {
  return `<div class="linha-din"><input name="orador-nome" list="dl-oradores" placeholder="Nome" value="${esc(o.nome)}" aria-label="Nome do orador" data-auto-grau>
    <select name="orador-grau" aria-label="Grau"><option value="">Grau…</option>${GRAUS.map((g) => `<option ${g === o.grau ? 'selected' : ''}>${g}</option>`).join('')}</select>
    <button type="button" class="btn" data-remover-linha aria-label="Remover">✕</button></div>`;
}
function linhaAnexo(a = {}) {
  return `<div class="linha-din"><input name="anexo-nome" placeholder="Descrição" value="${esc(a.nome)}" aria-label="Descrição do anexo">
    <input name="anexo-url" type="url" placeholder="https://…" value="${esc(a.url)}" aria-label="Endereço do anexo">
    <button type="button" class="btn" data-remover-linha aria-label="Remover">✕</button></div>`;
}
function linhaReferencia(rf = {}) {
  return `<div class="linha-din linha-din-3"><input name="ref-titulo" placeholder="Título / Guideline" value="${esc(rf.titulo)}" aria-label="Título da referência">
    <input name="ref-doi" placeholder="DOI ou PMID" value="${esc(rf.doi)}" aria-label="DOI ou PMID">
    <input name="ref-url" type="url" placeholder="https://… (opcional)" value="${esc(rf.url)}" aria-label="URL da referência">
    <button type="button" class="btn" data-remover-linha aria-label="Remover">✕</button></div>`;
}

function mostrarFormulario(id, tipoNovo, base) {
  const orig = id ? appState.dados.eventos.find((x) => x.id === id) : null;
  const tipo = orig?.tipo || base?.tipo || tipoNovo || 'clinica';
  const h = appState.dados.configuracao.horarios?.[tipo] || { inicio: '12:00', fim: '13:00' };
  const e = orig || {
    tipo, data: base?.data || iso(vista.calData), inicio: h.inicio, fim: h.fim, titulo: '', oradores: [], moderador: '',
    local: appState.dados.configuracao.localPorDefeito?.[tipo] || '', ligacao: '', estado: 'planeada', notas: '', resumo: '',
    tags: [], anexos: [], patrocinador: '', declaracaoConflitos: false, areaResponsavel: '', areaOutra: '',
    setorResponsavel: '', setorOutro: '', enfermaria: '', responsavel: '', ...(base || {}),
  };
  const dlOradores = unicosOrdenados([
    ...equipaActiva().map((m) => m.nome),
    ...appState.dados.eventos.flatMap((x) => (x.oradores || []).map((o) => o.nome)),
  ]);
  const dlModeradores = unicosOrdenados([
    ...equipaActiva().map((m) => m.nome),
    ...appState.dados.eventos.map((x) => x.moderador),
  ]);
  const dlPatrocinadores = unicosOrdenados(appState.dados.eventos.map((x) => x.patrocinador));
  const dlLocais = unicosOrdenados(appState.dados.eventos.map((x) => x.local));
  const tagsSel = new Set(e.tags || []);
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">${icone('x', 16)}</button>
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
        <div class="coi-grid">
          <b style="font-size:.82rem;color:var(--texto)">Checklist de Conflitos de Interesse (COI)</b>
          ${(() => {
            const coi = normalizarCoi(e);
            return COI_CAMPOS.map(([k, rot]) => `<label class="linha"><input type="checkbox" name="coi-${k}" ${coi[k] ? 'checked' : ''}> ${esc(rot)}</label>`).join('');
          })()}
        </div>
      </div>
      <div class="largo so-tipo" data-so="visita" style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <label>Sector (enfermaria)<select name="enfermaria"><option value="">—</option>${ENFERMARIAS.map((en) => `<option ${en === e.enfermaria ? 'selected' : ''}>${en}</option>`).join('')}</select></label>
        <label>Médico responsável<input name="responsavel" value="${esc(e.responsavel)}"></label>
      </div>
      <fieldset class="pdf-grupo largo" style="margin:0"><legend>Áreas temáticas (tags para o Arquivo e Estatísticas)</legend>
        <div class="chips">${TAGS_TEMATICAS.map((tg) => `<label class="chip"><input type="checkbox" name="tag" value="${esc(tg)}" ${tagsSel.has(tg) ? 'checked' : ''}>${esc(tg)}</label>`).join('')}</div>
      </fieldset>
      <label class="largo">Objectivos de aprendizagem (opcional, sem dados de doentes)<textarea name="objectivos" placeholder="O que os participantes devem ficar a saber…">${esc(e.objectivos || '')}</textarea></label>
      <label class="largo">Mensagens-chave / take-home (uma por linha, máx. 5)<textarea name="mensagensChave" placeholder="Ex.: Optimizar diurético na primeiras 24h&#10;Reavaliar função renal e ionograma">${esc((e.mensagensChave || []).join('\n'))}</textarea></label>
      <label class="largo">Pontos-chave / Resumo educativo (sem dados de doentes)<textarea name="resumo" placeholder="Síntese da sessão, discussão clínica…">${esc(e.resumo || '')}</textarea></label>
      <div class="largo linhas-dinamicas" data-lista="referencias"><label>Referências científicas (DOI, PMID ou URL)</label>${(e.referencias || []).map(linhaReferencia).join('')}
        <button type="button" class="btn" data-acrescentar="referencia">+ Referência</button></div>
      <div class="largo linhas-dinamicas" data-lista="anexos"><label>Anexos (apresentação, bibliografia)</label>${(e.anexos || []).map(linhaAnexo).join('')}
        <button type="button" class="btn" data-acrescentar="anexo">+ Anexo</button></div>
      <label class="largo">Ligação de avaliação anónima (opcional, ex.: Microsoft/Google Forms)<input type="url" name="feedbackUrl" value="${esc(e.feedbackUrl || '')}" placeholder="https://…"></label>
      <label class="largo">Notas internas / logísticas<textarea name="notas">${esc(e.notas)}</textarea></label>
      ${!orig ? `<details class="serie-detalhe largo"><summary>Criar em série (múltiplas datas)</summary>
        <div class="formulario" style="margin-top:8px">
          <label>Número de ocorrências<input type="number" name="serie-repeticoes" min="1" max="20" value="1"></label>
          <label>Intervalo<select name="serie-passo"><option value="7">Semanal (7 dias)</option><option value="14">Quinzenal (14 dias)</option></select></label>
        </div>
        <p class="vazio" style="margin:6px 0 0;font-size:.82rem">Salta automaticamente feriados obrigatórios e períodos de pausa.</p>
      </details>` : ''}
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
    const setorSel = f.setorResponsavel?.value || '';
    const areaSel = f.areaResponsavel?.value || '';
    const nomesSel = [...f.querySelectorAll('input[name="orador-nome"]')].map((i) => i.value.trim()).filter(Boolean);
    const bls = bloqueiosNaData(appState.dados.configuracao?.bloqueios, f.data.value, { setor: setorSel, area: areaSel, nomes: nomesSel });
    for (const b of bls) avisos.push(`Bloqueio/Congresso: ${b.nome} (${fmtCurta(b.inicio)}–${fmtCurta(b.fim)}).`);
  }
  $('[data-aviso-dia]', f).textContent = avisos.join(' ');
}

function lerFormulario(f) {
  const fd = new FormData(f);
  const nomes = fd.getAll('orador-nome');
  const graus = fd.getAll('orador-grau');
  const anexosN = fd.getAll('anexo-nome');
  const anexosU = fd.getAll('anexo-url');
  const refTitulos = fd.getAll('ref-titulo');
  const refDois = fd.getAll('ref-doi');
  const refUrls = fd.getAll('ref-url');
  const tags = fd.getAll('tag').map(String).filter(Boolean);
  const tipo = fd.get('tipo');
  const porNomeEq = new Map((appState.dados.equipa || []).map((m) => [m.nome.trim().toLocaleLowerCase('pt-PT'), m]));
  const oradores = nomes.map((n, i) => {
    const nome = n.trim();
    if (!nome) return null;
    const eq = porNomeEq.get(nome.toLocaleLowerCase('pt-PT'));
    const o = { nome, grau: graus[i] || eq?.grau || '' };
    if (eq?.id) o.membroId = eq.id;
    return o;
  }).filter(Boolean);
  const mod = fd.get('moderador').trim();
  const eqMod = mod ? porNomeEq.get(mod.toLocaleLowerCase('pt-PT')) : null;
  const e = {
    tipo,
    data: fd.get('data'),
    inicio: fd.get('inicio'),
    fim: fd.get('fim'),
    titulo: fd.get('titulo').trim(),
    oradores,
    moderador: mod,
    local: fd.get('local').trim(),
    ligacao: fd.get('ligacao').trim(),
    estado: fd.get('estado'),
    notas: fd.get('notas').trim(),
    anexos: anexosU.map((u, i) => ({ nome: anexosN[i].trim(), url: u.trim() })).filter((a) => a.url),
  };
  if (eqMod?.id) e.moderadorId = eqMod.id;
  if (tags.length) e.tags = tags;
  const objectivos = (fd.get('objectivos') || '').trim();
  if (objectivos) e.objectivos = objectivos;
  const msgs = String(fd.get('mensagensChave') || '').split(/\r?\n/).map((l) => l.trim().replace(/^[•\-*]\s*/, '')).filter(Boolean).slice(0, 8);
  if (msgs.length) e.mensagensChave = msgs;
  const resumo = (fd.get('resumo') || '').trim();
  if (resumo) e.resumo = resumo;
  const referencias = refTitulos.map((t, i) => ({
    titulo: String(t || '').trim(),
    doi: String(refDois[i] || '').trim(),
    url: String(refUrls[i] || '').trim(),
  })).filter((rf) => rf.titulo || rf.doi || rf.url);
  if (referencias.length) e.referencias = referencias;
  const feedbackUrl = (fd.get('feedbackUrl') || '').trim();
  if (feedbackUrl) e.feedbackUrl = feedbackUrl;
  if (tipo === 'externa') {
    const coiChecklist = {
      declaracaoRecebida: fd.get('coi-declaracaoRecebida') === 'on',
      diapositivosRevistos: fd.get('coi-diapositivosRevistos') === 'on',
      neutralidadeVerificada: fd.get('coi-neutralidadeVerificada') === 'on',
    };
    Object.assign(e, {
      patrocinador: fd.get('patrocinador').trim(),
      declaracaoConflitos: coiChecklist.declaracaoRecebida,
      coiChecklist,
    });
  }
  if (tipo === 'mensal' || tipo === 'caml') Object.assign(e, { areaResponsavel: fd.get('areaResponsavel') || '', areaOutra: fd.get('areaResponsavel') === 'Outro' ? (fd.get('areaOutra') || '').trim() : '' });
  if (tipo === 'clinica') Object.assign(e, { setorResponsavel: fd.get('setorResponsavel') || '', setorOutro: fd.get('setorResponsavel') === 'Outro' ? (fd.get('setorOutro') || '').trim() : '' });
  if (tipo === 'visita') Object.assign(e, { enfermaria: fd.get('enfermaria'), responsavel: fd.get('responsavel').trim() });
  return { e, trocar: fd.get('trocar') === 'on' };
}

async function gravarFormulario(f) {
  const id = f.dataset.formEvento;
  const { e, trocar } = lerFormulario(f);
  if (e.fim <= e.inicio) return avisar('A hora de fim deve ser posterior à de início.');
  if (e.tipo === 'visita' && !e.enfermaria) return avisar('Indique o sector (enfermaria) da visita.');
  if (e.ligacao && !urlSegura(e.ligacao)) return avisar('A ligação tem de começar por https://, http:// ou mailto:.');
  if (e.feedbackUrl && !urlSegura(e.feedbackUrl)) return avisar('A ligação de avaliação tem de começar por https://, http:// ou mailto:.');
  if (e.anexos.some((a) => !urlSegura(a.url))) return avisar('Os endereços dos anexos têm de começar por https://, http:// ou mailto:.');
  if ((e.referencias || []).some((rf) => rf.url && !urlSegura(rf.url))) return avisar('Os endereços das referências têm de começar por https://, http:// ou mailto:.');
  const pii = verificarDadosDoentes(e);
  if (pii.length) {
    const ok = await confirmarDialogo(
      'Atenção: possível dado identificável de doente',
      `Foram detectados padrões semelhantes a dados de doentes:\n\n• ${pii.map((p) => `${p.motivo} («${p.trecho}»)`).join('\n• ')}\n\nO site é público. Confirma que NÃO contém dados de doentes?`,
      { perigo: true, confirmarTexto: 'Confirmo — guardar' },
    );
    if (!ok) return;
  }
  let lista = appState.dados.eventos;
  let idFinal = id;
  const orig = id ? lista.find((x) => x.id === id) : null;
  if (orig && orig.tipo === 'externa' && e.tipo === 'externa' && orig.data !== e.data && trocar) {
    try { lista = moverExterna(lista, id, e.data, appState.dados.configuracao); } catch (err) { return avisar(err.message); }
  }
  const repetida = conflitoMesmoDia(lista, e, id);
  if (repetida) {
    return avisar(`Já existe uma actividade do tipo «${TIPOS[repetida.tipo].nome}» em ${deIso(e.data).toLocaleDateString('pt-PT')}${repetida.titulo ? ` (${repetida.titulo})` : ''}. Altere a data ou cancele a outra primeiro.`);
  }
  const agoraIso = new Date().toISOString();
  if (id) {
    const trocou = orig.tipo === 'externa' && e.tipo === 'externa' && orig.data !== e.data && trocar;
    if (!trocou && (orig.data !== e.data || orig.tipo !== e.tipo)) registarRemovida(appState.dados.configuracao, orig);
    lista = lista.map((x) => (x.id === idFinal ? { id: idFinal, ...e, criadoEm: orig.criadoEm || agoraIso, actualizadoEm: agoraIso } : x));
  } else {
    const reps = Math.min(20, Math.max(1, Number(f['serie-repeticoes']?.value) || 1));
    const passo = Number(f['serie-passo']?.value) || 7;
    if (reps > 1) {
      const { datas, avisos } = gerarDatasSerie(e.data, reps, passo, {
        pausas: appState.dados.configuracao.pausas,
        feriadosAdicionais: appState.dados.configuracao.feriadosAdicionais,
        bloqueios: appState.dados.configuracao.bloqueios,
        setor: e.setorResponsavel || '',
        area: e.areaResponsavel || '',
        nomes: (e.oradores || []).map((o) => o.nome),
      });
      const criadas = [];
      let ignoradas = 0;
      for (let i = 0; i < datas.length; i++) {
        const dt = datas[i];
        const cand = { ...e, data: dt };
        if (conflitoMesmoDia(lista, cand)) {
          ignoradas++;
          continue;
        }
        const novoId = `${e.tipo}-${dt}-${Date.now().toString(36)}-${i}`;
        const reg = { id: novoId, ...cand, criadoEm: agoraIso, actualizadoEm: agoraIso };
        lista = [...lista, reg];
        criadas.push(reg);
      }
      dialogo.close();
      return guardar(lista, `${criadas.length} actividade(s) criada(s) em série${ignoradas ? ` (${ignoradas} ignorada(s) por conflito)` : ''}${avisos.length ? ` · ${avisos.length} aviso(s)` : ''}.`);
    }
    idFinal = `${e.tipo}-${e.data}-${Date.now().toString(36)}`;
    lista = [...lista, { id: idFinal, ...e, criadoEm: agoraIso, actualizadoEm: agoraIso }];
  }
  dialogo.close();
  guardar(lista, 'Actividade guardada neste dispositivo.');
}

// --- Assistentes de coordenação (P4, P5) --------------------------------------
function abrirFecharPassadas() {
  const hoje = hojeIso();
  const alvo = appState.dados.eventos.filter((e) => e.estado === 'planeada' && e.data < hoje).sort(ordenar);
  if (!alvo.length) return avisar('Não há sessões passadas por fechar.');
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">${icone('x', 16)}</button>
    <h2 id="dialogo-titulo">Fechar sessões passadas em bloco</h2>
    <p style="color:var(--suave);margin-top:0">Actualize rapidamente o estado das ${alvo.length} sessão(ões) anterior(es) a hoje ainda marcadas como «Planeada».</p>
    <form data-form-lote-estados>
      <div class="barra"><button type="button" class="btn btn-mini" data-lote-todos="realizada">Marcar todas como Realizadas</button><button type="button" class="btn btn-mini" data-lote-todos="cancelada">Todas Canceladas</button></div>
      <div class="lote-lista">
        ${alvo.map((e) => `<div class="lote-item">
          <span class="lote-data">${esc(fmtCurta(e.data))}</span>
          <span class="lote-nome"><b>${esc(TIPOS[e.tipo].curto)}</b>${e.titulo ? ' · ' + esc(e.titulo) : ''}</span>
          <select name="st-${esc(e.id)}" aria-label="Estado">
            ${Object.entries(ESTADOS).map(([k, v]) => `<option value="${k}" ${k === 'realizada' ? 'selected' : ''}>${v}</option>`).join('')}
          </select>
        </div>`).join('')}
      </div>
      <div class="accoes"><button type="button" class="btn" data-fechar>Cancelar</button><button class="btn btn-primario">Aplicar alterações</button></div>
    </form>`);
}

function abrirRotacaoWizard() {
  garantirConfiguracao(appState.dados);
  const ano = anoPorDefeito();
  const rotCfg = appState.dados.configuracao.rotacao;
  const renderPesos = (tipo) => {
    const ordem = tipo === 'mensal' ? rotCfg.ordemMensal : rotCfg.ordem;
    const pesos = tipo === 'mensal' ? rotCfg.pesosMensal : rotCfg.pesos;
    return ordem.map((s) => `<label>${esc(s)}<input type="number" name="peso-${esc(s)}" min="0.5" max="5" step="0.5" value="${pesos[s] ?? 1}"></label>`).join('');
  };
  const preview = (a, tipo, pesos) => {
    const ordem = tipo === 'mensal' ? rotCfg.ordemMensal : rotCfg.ordem;
    const { atribuicoes } = distribuirRotacao(appState.dados.eventos, a, ordem, hojeIso(), {
      tipo,
      pesos,
      bloqueios: appState.dados.configuracao.bloqueios || [],
    });
    return {
      atribuicoes,
      html: atribuicoes.length
        ? `<p><b>${atribuicoes.length}</b> sessão(ões) serão atribuídas:</p><ul class="diff-lista">${atribuicoes.slice(0, 14).map((x) => `<li><span class="diff-tag add">${esc(x.setor)}</span><span>${esc(fmtLonga(x.data))}${x.bloqueioIgnorado ? ' <small>(todos bloqueados)</small>' : ''}</span></li>`).join('')}</ul>${atribuicoes.length > 14 ? `<p class="vazio">E mais ${atribuicoes.length - 14}.</p>` : ''}`
        : '<p class="vazio">Não há sessões futuras sem responsável neste ano.</p>',
    };
  };
  const p0 = preview(ano, 'clinica', rotCfg.pesos);
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">${icone('x', 16)}</button>
    <h2 id="dialogo-titulo">Rotação inteligente 2.0</h2>
    <p style="color:var(--suave);margin-top:0">Distribui equilibradamente sessões futuras sem responsável, com pesos configuráveis e respeito automático a congressos/bloqueios.</p>
    <form data-form-rotacao>
      <div class="formulario">
        <label>Tipo de sessão<select name="tipoRot" id="rot-tipo"><option value="clinica">Sessão Clínica (sectores)</option><option value="mensal">Sessão Mensal (áreas)</option></select></label>
        <label>Ano<select name="ano" id="rot-ano">${anos().map((a) => `<option value="${a}" ${a === ano ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
      </div>
      <div class="pesos-grelha" id="rot-pesos">${renderPesos('clinica')}</div>
      <div id="rot-preview">${p0.html}</div>
      <div class="accoes"><button type="button" class="btn" data-fechar>Cancelar</button><button class="btn btn-primario" ${p0.atribuicoes.length ? '' : 'disabled'}>Aplicar distribuição</button></div>
    </form>`);
  const actualizarPreview = () => {
    const f = dialogo.querySelector('[data-form-rotacao]');
    const tipo = f.tipoRot.value;
    const a = Number(f.ano.value);
    const ordem = tipo === 'mensal' ? rotCfg.ordemMensal : rotCfg.ordem;
    const pesos = Object.fromEntries(ordem.map((s) => [s, Number(f[`peso-${s}`]?.value) || 1]));
    const pr = preview(a, tipo, pesos);
    $('#rot-preview', dialogo).innerHTML = pr.html;
    f.querySelector('.btn-primario').disabled = !pr.atribuicoes.length;
  };
  $('#rot-tipo', dialogo)?.addEventListener('change', (ev) => {
    $('#rot-pesos', dialogo).innerHTML = renderPesos(ev.target.value);
    dialogo.querySelectorAll('#rot-pesos input').forEach((inp) => inp.addEventListener('input', actualizarPreview));
    actualizarPreview();
  });
  $('#rot-ano', dialogo)?.addEventListener('change', actualizarPreview);
  dialogo.querySelectorAll('#rot-pesos input').forEach((inp) => inp.addEventListener('input', actualizarPreview));
}

function abrirEquipaEDuplicados() {
  const equipa = appState.dados.equipa || [];
  const grupos = detetarNomesSemelhantes(appState.dados.eventos);
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">${icone('x', 16)}</button>
    <h2 id="dialogo-titulo">Directório de equipa e unificação</h2>
    <p style="color:var(--suave);margin-top:0">Cada membro tem um identificador fixo (v2) e preenche automaticamente o grau no formulário e na edição rápida.</p>
    <h4>Membros (${equipa.length})</h4>
    <ul class="lista" style="max-height:180px;overflow-y:auto">
      ${equipa.map((m, i) => `<li class="${m.activo === false ? 'membro-inactivo' : ''}" style="display:flex;align-items:center;gap:8px;padding:6px 0"><span><b>${esc(m.nome)}</b>${m.grau ? ` <span class="etiqueta">${esc(m.grau)}</span>` : ''}${m.anoInternato ? ` <span class="etiqueta">${esc(m.anoInternato)}</span>` : ''}${m.activo === false ? ' <span class="etiqueta">Inactivo</span>' : ''}${m.setor ? ` <small class="vazio" style="font-style:normal">· ${esc(m.setor)}</small>` : ''}</span><span style="flex:1"></span><button type="button" class="btn btn-mini" data-editar-membro="${i}" aria-label="Editar membro">${icone('edit', 13)}</button><button type="button" class="btn btn-perigo btn-mini" data-remover-membro="${i}" aria-label="Remover membro">✕</button></li>`).join('') || '<li class="vazio">Nenhum membro registado.</li>'}
    </ul>
    <form class="barra" data-form-membro style="margin-top:8px">
      <input name="nome" placeholder="Nome completo" required style="flex:1;min-width:140px">
      <select name="grau"><option value="">Grau…</option>${GRAUS.map((g) => `<option>${g}</option>`).join('')}</select>
      <select name="setor"><option value="">Sector…</option>${SETORES.filter((s) => s !== 'Outro').map((s) => `<option>${s}</option>`).join('')}</select>
      <select name="anoInternato"><option value="">Ano int.…</option><option>IFG</option><option>1.º ano IFE</option><option>2.º ano IFE</option><option>3.º ano IFE</option><option>4.º ano IFE</option><option>5.º ano IFE</option></select>
      <button class="btn btn-primario">Adicionar</button>
    </form>
    <h4 style="margin-top:16px">Nomes semelhantes detectados (${grupos.length})</h4>
    ${grupos.length
      ? grupos.map((g, i) => `<form class="dedup-card" data-form-unificar="${i}">
          <p style="margin:0 0 6px;font-size:.86rem">Encontrados: ${g.variantes.map((v) => `<code>${esc(v.nome)}</code> (${v.contagem})`).join(', ')}</p>
          <div class="barra" style="margin:0">
            <input name="destino" value="${esc(g.variantes[0].nome)}" style="flex:1" aria-label="Nome final unificado">
            <input type="hidden" name="variantes" value="${esc(JSON.stringify(g.variantes.map((v) => v.nome)))}">
            <button class="btn btn-mini btn-primario">Unificar</button>
          </div>
        </form>`).join('')
      : '<p class="vazio">Sem nomes duplicados ou semelhantes detectados.</p>'}
    <div class="accoes"><button type="button" class="btn" data-fechar>Fechar</button></div>`);
}

function abrirEditarMembro(idx) {
  const m = (appState.dados.equipa || [])[idx];
  if (!m) return;
  const anosInt = ['IFG', '1.º ano IFE', '2.º ano IFE', '3.º ano IFE', '4.º ano IFE', '5.º ano IFE'];
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">${icone('x', 16)}</button>
    <h2 id="dialogo-titulo">Editar membro da equipa</h2>
    <form class="formulario" data-form-editar-membro="${idx}">
      <label class="largo">Nome completo<input name="nome" value="${esc(m.nome)}" required></label>
      <label>Grau<select name="grau"><option value="">—</option>${GRAUS.map((g) => `<option ${g === m.grau ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
      <label>Sector<select name="setor"><option value="">—</option>${SETORES.filter((s) => s !== 'Outro').map((s) => `<option ${s === m.setor ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
      <label>Ano de internato<select name="anoInternato"><option value="">—</option>${anosInt.map((a) => `<option ${a === m.anoInternato ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
      <label class="linha" style="align-self:end"><input type="checkbox" name="activo" ${m.activo !== false ? 'checked' : ''}> Membro activo</label>
      <div class="accoes largo">
        <button type="button" class="btn" data-abrir-equipa>Voltar</button>
        <button class="btn btn-primario">Guardar membro</button>
      </div>
    </form>`);
}

function abrirPorPreparar() {
  const hoje = hojeIso();
  const alvo = appState.dados.eventos
    .filter((e) => e.estado !== 'cancelada' && e.estado !== 'realizada' && e.data >= hoje && prontidaoEvento(e).pct < 100)
    .sort(ordenar);
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">${icone('x', 16)}</button>
    <h2 id="dialogo-titulo">Sessões por preparar (${alvo.length})</h2>
    <p style="color:var(--suave);margin-top:0">Actividades futuras com prontidão inferior a 100% (em falta tema, orador, sector/área, local/ligação ou COI).</p>
    ${alvo.length ? `<ul class="lista">${alvo.slice(0, 40).map((e) => itemLista(e)).join('')}</ul>` : '<p class="vazio">Todas as sessões futuras estão completamente preparadas.</p>'}
    <div class="accoes"><button type="button" class="btn" data-fechar>Fechar</button></div>`);
}

function abrirExportarMarkdown() {
  let evs = appState.dados.eventos;
  let titulo = 'Área C — Programa de Actividades';
  let fich = 'programa-area-c.md';
  if (vista.sep === 'estatisticas') {
    evs = evs.filter((e) => e.data.startsWith(String(vista.anoEstat)));
    titulo = `Área C — Programa de Actividades (${vista.anoEstat})`;
    fich = `programa-area-c-${vista.anoEstat}.md`;
  } else if (vista.sep === 'calendario') {
    const a = vista.calData.getFullYear();
    if (vista.calModo === 'ano') {
      evs = eventosFiltrados().filter((e) => e.data.startsWith(`${a}-`));
      titulo = `Área C — Programa de Actividades (${a})`;
      fich = `programa-area-c-${a}.md`;
    } else {
      const m = `${a}-${pad(vista.calData.getMonth() + 1)}`;
      evs = eventosFiltrados().filter((e) => e.data.startsWith(m));
      titulo = `Área C — Programa de ${nomeMes(a, vista.calData.getMonth())} de ${a}`;
      fich = `programa-area-c-${m}.md`;
    }
  }
  const md = formatarProgramaMarkdown(evs, titulo, BASE_PUBLICA);
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">${icone('x', 16)}</button>
    <h2 id="dialogo-titulo">Exportar programa em Markdown</h2>
    <p style="color:var(--suave);margin-top:0">Pronto para colar em actas do Serviço, emails internos, Notion ou GitHub.</p>
    <textarea class="md-preview" readonly aria-label="Programa em Markdown">${esc(md)}</textarea>
    <div class="accoes">
      <button type="button" class="btn" data-copiar-md>${icone('copy', 14)}Copiar Markdown</button>
      <button type="button" class="btn btn-primario" data-descarregar-md="${esc(fich)}">${icone('download', 14)}Descarregar .md</button>
    </div>`);
}

function abrirAtalhos() {
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">${icone('x', 16)}</button>
    <h2 id="dialogo-titulo">Atalhos de teclado</h2>
    <dl class="tecnico">
      <dt><kbd>Ctrl+K</kbd> ou <kbd>/</kbd></dt><dd>Abrir pesquisa global e paleta de acções</dd>
      <dt><kbd>?</kbd></dt><dd>Mostrar este guia de atalhos</dd>
      <dt><kbd>Esc</kbd></dt><dd>Fechar diálogo ou sair do Modo Ecrã</dd>
      <dt><kbd>←</kbd> / <kbd>→</kbd></dt><dd>Mês ou semana anterior / seguinte (no Calendário)</dd>
      <dt><kbd>T</kbd></dt><dd>Voltar a Hoje (no Calendário)</dd>
      <dt><kbd>↑</kbd> / <kbd>↓</kbd> + <kbd>Enter</kbd></dt><dd>Navegar e abrir resultado na pesquisa</dd>
    </dl>
    <div class="accoes"><button type="button" class="btn" data-fechar>Fechar</button></div>`);
}

function abrirDrillDownEstat(titulo, eventos, meta = null) {
  let sub = `${eventos.length} sessão(ões) encontrada(s).`;
  const btnResumo = meta?.tipo === 'orador'
    ? `<button type="button" class="btn btn-primario" data-pdf-orador="${esc(meta.valor)}">Gerar resumo em PDF</button>`
    : '';
  let listaEvs = eventos;
  if (meta?.tipo === 'orador') {
    const part = sessoesDoParticipante(appState.dados.eventos, meta.valor, vista.anoEstat, appState.dados.equipa);
    listaEvs = part.todas.map((x) => x.evento);
    sub = `${part.todas.length} participação(ões): ${part.apresentacoes} como orador · ${part.moderacoes} como moderador · ${part.horasRealizadas}h real. (${part.horasTotal}h).`;
  }
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">${icone('x', 16)}</button>
    <h2 id="dialogo-titulo">${esc(titulo)}</h2>
    <p style="color:var(--suave);margin-top:0">${esc(sub)}</p>
    ${listaEvs.length ? `<ul class="lista">${listaEvs.sort(ordenar).map((e) => itemLista(e)).join('')}</ul>` : '<p class="vazio">Sem sessões.</p>'}
    <div class="accoes">${btnResumo}<button type="button" class="btn" data-fechar>Fechar</button></div>`);
}

function exportarCsv() {
  const ano = vista.anoEstat;
  const cab = ['Data', 'Início', 'Fim', 'Tipo', 'Tema', 'Orador(es)', 'Grau', 'Moderador', 'Área / sector responsável', 'Áreas temáticas', 'Patrocinador', 'Conflitos declarados', 'Enfermaria', 'Responsável', 'Local', 'Estado', 'Resumo', 'Notas'];
  const q = (v) => {
    let t = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
    return `"${t.replace(/"/g, '""')}"`;
  };
  const linhas = appState.dados.eventos
    .filter((e) => e.data.startsWith(String(ano)))
    .map((e) => [
      e.data, e.inicio, e.fim, TIPOS[e.tipo].nome, e.titulo, oradoresTexto(e), (e.oradores || []).map((o) => o.grau).filter(Boolean).join(', '),
      e.moderador, respTexto(e), (e.tags || []).join(', '), e.patrocinador, e.tipo === 'externa' ? (e.declaracaoConflitos ? 'Sim' : 'Não') : '',
      e.enfermaria, e.responsavel, e.local, ESTADOS[e.estado], e.resumo, e.notas,
    ].map(q).join(';'));
  descarregar(`actividades-${ano}.csv`, '\uFEFF' + [cab.map(q).join(';'), ...linhas].join('\r\n'), 'text/csv;charset=utf-8');
}

// --- Pesquisa global / Paleta de comandos -------------------------------------
let idxPaleta = 0;
function acoesPaleta() {
  return [
    { rotulo: 'Ir para Início', sub: 'Resumo e próxima sessão', acao: () => { location.hash = 'inicio'; } },
    { rotulo: 'Ir para Calendário', sub: 'Vista mensal e semanal', acao: () => { location.hash = 'calendario'; } },
    { rotulo: 'Ir para Arquivo Científico', sub: 'Pesquisar temas, resumos e anexos', acao: () => { location.hash = 'arquivo'; } },
    { rotulo: 'Ir para Estatísticas', sub: 'Gráficos, comparação anual e relatórios', acao: () => { location.hash = 'estatisticas'; } },
    { rotulo: 'Abrir Modo Ecrã / Sala', sub: 'Ecrã inteiro com QR para auditório', acao: () => { location.hash = 'kiosk'; } },
    { rotulo: 'Ir para Definições', sub: 'Aparência, o meu sector, calendários e ferramentas', acao: () => { location.hash = 'definicoes'; } },
    { rotulo: 'Ir para Acerca e Manual', sub: 'Manual em PDF, novidades e informação técnica', acao: () => { location.hash = 'acerca'; } },
    { rotulo: 'Copiar resumo da semana (WhatsApp)', sub: 'Texto formatado com a agenda semanal', acao: async () => { const { inicio, fim } = inicioFimSemanaActual(); await copiarTexto(formatarResumoSemana(appState.dados.eventos, inicio, fim, BASE_PUBLICA), 'Resumo da semana copiado.'); } },
    { rotulo: 'Alternar tema (claro / intermédio / escuro)', sub: `Actual: ${TEMAS[aparencia.tema].nome}`, acao: () => { const ordem = ['claro', 'intermedio', 'escuro', 'auto']; aparencia.tema = ordem[(ordem.indexOf(aparencia.tema) + 1) % ordem.length]; guardarOpcao(CHAVE_TEMA, aparencia.tema); aplicarAparencia(); avisar(`Tema ${TEMAS[aparencia.tema].nome.toLowerCase()}.`); } },
    { rotulo: 'Exportar lista / calendário em PDF', sub: 'Escolher meses e tipos', acao: () => abrirPdf('') },
    { rotulo: `Ver novidades da versão ${VERSAO_APP}`, sub: 'Resumo das melhorias desta versão', acao: () => mostrarNovidades() },
    { rotulo: 'Atalhos de teclado', sub: 'Ver todos os atalhos (?)', acao: () => abrirAtalhos() },
    { rotulo: 'Abrir Manual do Utilizador (PDF)', sub: 'Guia completo + resumo numa só página', acao: () => { const u = urlManual(); if (window.__TAURI__?.opener?.openUrl) window.__TAURI__.opener.openUrl(u).catch(() => {}); else window.open(u, '_blank', 'noopener'); } },
    ...(appState.edicao ? [{ rotulo: '+ Nova actividade', sub: 'Abrir formulário de criação', acao: () => mostrarFormulario(null, 'clinica') }] : []),
  ];
}

function abrirPesquisa() {
  idxPaleta = 0;
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">${icone('x', 16)}</button>
    <h2 id="dialogo-titulo">Pesquisar actividades e acções</h2>
    <input type="search" id="paleta-q" class="paleta-input" placeholder="Pesquisar tema, orador, tag, resumo, sector, data…" autocomplete="off" aria-label="Pesquisar">
    <ul class="paleta-lista" id="paleta-res"></ul>
    <p class="paleta-dica"><span><kbd>↑</kbd> <kbd>↓</kbd> navegar</span><span><kbd>Enter</kbd> abrir</span><span><kbd>Esc</kbd> fechar</span></p>`);
  const inp = $('#paleta-q', dialogo);
  const res = $('#paleta-res', dialogo);
  const desenhar = () => {
    const q = inp.value.trim();
    const normQ = normalizarPesquisa(q);
    const acoes = acoesPaleta().filter((a) => !normQ || normalizarPesquisa(`${a.rotulo} ${a.sub}`).includes(normQ));
    const evs = normQ
      ? appState.dados.eventos.filter((e) => correspondePesquisa(e, normQ)).slice(0, 14)
      : appState.dados.eventos.filter((e) => e.data >= hojeIso() && e.estado !== 'cancelada').slice(0, 6);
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

// --- Encaminhamento e temporizador do Modo Ecrã / Wake Lock ------------------
let timerKiosk = null;
let timerKioskDados = null;
let wakeLockSentinel = null;

async function activarWakeLock() {
  try {
    if ('wakeLock' in navigator && document.visibilityState === 'visible' && !wakeLockSentinel) {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel.addEventListener('release', () => { wakeLockSentinel = null; });
    }
  } catch { /* não suportado ou recusado */ }
}

function libertarWakeLock() {
  if (wakeLockSentinel) {
    wakeLockSentinel.release().catch(() => {});
    wakeLockSentinel = null;
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && vista.sep === 'kiosk') activarWakeLock();
});

document.addEventListener('fullscreenchange', () => {
  if (vista.sep === 'kiosk') renderKiosk();
});

async function refrescarDadosKiosk() {
  if (!navigator.onLine || location.protocol === 'file:') return;
  try {
    if (window.__DADOS_EMBUTIDOS__) {
      await actualizarOnline();
    } else {
      const r = await fetch('data/actividades.json', { cache: 'no-store' });
      if (!r.ok) return;
      const novos = migrarParaV2(await r.json());
      if (validarDados(novos).length || !novos.eventos.length) return;
      garantirConfiguracao(novos);
      if ((novos.actualizado || '') >= (appState.publicados?.actualizado || '')) {
        appState.publicados = novos;
        if (!haRascunho() || !appState.edicao) {
          appState.dados = structuredClone(appState.publicados);
          appState.dados.eventos.sort(ordenar);
        }
        limparCacheFeriados();
      }
    }
    const ag = new Date();
    appState.kioskActualizadoEm = `${pad(ag.getHours())}:${pad(ag.getMinutes())}`;
    if (vista.sep === 'kiosk') renderKiosk();
  } catch { /* ignora erro transitório */ }
}

function render() {
  const isKiosk = vista.sep === 'kiosk';
  document.body.classList.toggle('edicao', appState.edicao);
  document.body.classList.toggle('kiosk', isKiosk);
  for (const a of document.querySelectorAll('.separadores a, .nav-movel a')) {
    const ativo = a.dataset.sep === vista.sep || (a.closest('.nav-movel') && a.dataset.sep === 'clinica' && TIPOS[vista.sep]);
    if (ativo) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  clearInterval(timerKiosk);
  clearInterval(timerKioskDados);
  if (!isKiosk) libertarWakeLock();
  const s = vista.sep;
  if (s === 'inicio') renderInicio();
  else if (s === 'calendario') renderCalendario();
  else if (TIPOS[s]) renderTipo(s);
  else if (s === 'arquivo') renderArquivo();
  else if (s === 'estatisticas') renderEstatisticas();
  else if (s === 'edicao') renderEdicao();
  else if (s === 'definicoes') renderDefinicoes();
  else if (s === 'acerca') renderAcerca(VERSAO_APP, DATA_VERSAO);
  else if (s === 'kiosk') {
    renderKiosk();
    activarWakeLock();
    timerKiosk = setInterval(() => { if (vista.sep === 'kiosk') renderKiosk(); }, 30000);
    timerKioskDados = setInterval(() => { if (vista.sep === 'kiosk') refrescarDadosKiosk(); }, 300000);
  }
}
registarRender(render);

function irPara() {
  const [h, sub = ''] = location.hash.slice(1).split('/');
  if (h === 'conteudo') {
    main.focus();
    return;
  }
  if (h === 'ev' && sub) {
    vista.sep = 'inicio';
    render();
    mostrarDetalhe(decodeURIComponent(sub));
    return;
  }
  if (h === 'definicoes' && sub === 'acerca') {
    vista.sep = 'acerca';
    vista.sub = '';
  } else {
    vista.sep = SEPARADORES.includes(h) ? h : 'inicio';
    vista.sub = vista.sep === 'definicoes' ? (DEF_SUBS.includes(sub) ? sub : 'aparencia') : '';
  }
  if (vista.sep === 'edicao' && !appState.edicao) vista.sep = 'inicio';
  vista.estado = vista.pesquisa = vista.tag = '';
  vista.soPorPreparar = false;
  vista.resp.clear();
  render();
  $(`.separadores a[data-sep="${vista.sep}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

// --- Eventos globais (click, change, input, submit) ---------------------------
document.addEventListener('click', async (ev) => {
  const t = ev.target.closest('button, [data-ev], [data-ir], [data-dia], rect[data-estat-mes]');
  if (!t) return;
  const d = t.dataset;
  if ('edicaoRapida' in d) {
    ev.stopPropagation();
    return mostrarEdicaoRapida(d.edicaoRapida);
  }
  if ('abrirPesquisa' in d) return abrirPesquisa();
  if ('ciclarTema' in d) {
    const ordem = ['claro', 'intermedio', 'escuro', 'auto'];
    aparencia.tema = ordem[(ordem.indexOf(aparencia.tema) + 1) % ordem.length];
    guardarOpcao(CHAVE_TEMA, aparencia.tema);
    aplicarAparencia();
    if (vista.sep === 'definicoes' && vista.sub === 'aparencia') render();
    avisar(aparencia.tema === 'auto' ? 'Tema automático (segue o sistema).' : `Tema ${TEMAS[aparencia.tema].nome.toLowerCase()}.`);
    return;
  }
  if ('verNovidades' in d) return mostrarNovidades();
  if ('atalhos' in d) return abrirAtalhos();
  if ('sairKiosk' in d) {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    location.hash = 'inicio';
    return;
  }
  if ('kioskFullscreen' in d) {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => avisar('Ecrã inteiro não disponível neste navegador.'));
    return;
  }
  if ('toggleHero' in d) {
    appState.heroCompacto = !appState.heroCompacto;
    guardarOpcao(CHAVE_HERO_COMPACTO, appState.heroCompacto ? '1' : '0');
    return render();
  }
  if ('desfazer' in d) return desfazerUltima();
  if ('recarregarDados' in d) return location.reload();
  if ('fecharUpdate' in d) {
    const v = d.fecharUpdate;
    if (v) guardarOpcao(CHAVE_UPDATE_IGNORADA, v);
    $('#faixa-update').hidden = true;
    return;
  }
  if ('resumoSemana' in d) {
    const { inicio, fim } = inicioFimSemanaActual();
    return copiarTexto(formatarResumoSemana(appState.dados.eventos, inicio, fim, BASE_PUBLICA), 'Resumo da semana copiado (pronto para WhatsApp ou email).');
  }
  if (d.pedirTema) {
    const e = appState.dados.eventos.find((x) => x.id === d.pedirTema);
    if (!e) return;
    return copiarTexto(formatarPedidoTema(e, BASE_PUBLICA), 'Mensagem de pedido de tema copiada.');
  }
  if (d.anuncio) {
    const e = appState.dados.eventos.find((x) => x.id === d.anuncio);
    if (!e) return;
    return copiarTexto(formatarAnuncio(e), 'Anúncio copiado (pronto a colar no WhatsApp ou email).');
  }
  if (d.copiarEv) {
    return copiarTexto(linkEvento(d.copiarEv), 'Ligação directa da sessão copiada.');
  }
  if (d.estadoRapido && d.evId) {
    const agoraIso = new Date().toISOString();
    const lista = appState.dados.eventos.map((x) => (x.id === d.evId ? { ...x, estado: d.estadoRapido, actualizadoEm: agoraIso } : x));
    guardar(lista, `Estado actualizado para «${ESTADOS[d.estadoRapido]}».`);
    return mostrarDetalhe(d.evId);
  }
  if ('togglePorPreparar' in d) {
    vista.soPorPreparar = !vista.soPorPreparar;
    return render();
  }
  if ('abrirPorPreparar' in d) return abrirPorPreparar();
  if ('exportarMd' in d) return abrirExportarMarkdown();
  if ('copiarMd' in d) {
    const ta = dialogo.querySelector('.md-preview');
    return copiarTexto(ta?.value || '', 'Programa em Markdown copiado.');
  }
  if (d.descarregarMd) {
    const ta = dialogo.querySelector('.md-preview');
    return descarregar(d.descarregarMd, ta?.value || '', 'text/markdown;charset=utf-8');
  }
  if ('icsPerfil' in d && appState.meuPerfil) {
    const part = sessoesDoParticipante(appState.dados.eventos, appState.meuPerfil, null, appState.dados.equipa);
    const slug = slugSector(appState.meuPerfil).toLowerCase() || 'perfil';
    return exportarIcs(part.todas.map((x) => x.evento), `area-c-${slug}.ics`);
  }
  if (d.ordenar) {
    if (vista.ordenarCol === d.ordenar) vista.ordenarDir = vista.ordenarDir === 'asc' ? 'desc' : 'asc';
    else { vista.ordenarCol = d.ordenar; vista.ordenarDir = 'asc'; }
    return render();
  }
  if (d.irMes && /^\d{4}-\d{2}$/.test(d.irMes)) {
    const [a, m] = d.irMes.split('-').map(Number);
    vista.calData = new Date(a, m - 1, 1, 12);
    vista.calModo = 'mes';
    return render();
  }
  if (d.diaAno && /^\d{4}-\d{2}-\d{2}$/.test(d.diaAno)) {
    const evs = eventosFiltrados().filter((e) => e.data === d.diaAno);
    if (evs.length === 1) return mostrarDetalhe(evs[0].id);
    if (evs.length > 1) return abrirDrillDownEstat(fmtLonga(d.diaAno), evs);
    return;
  }
  if ('calMeuSector' in d) {
    vista.calResp = vista.calResp === appState.meuSector ? '' : appState.meuSector;
    return render();
  }
  if ('arquivoTag' in d) {
    vista.arquivoTag = vista.arquivoTag === d.arquivoTag ? '' : d.arquivoTag;
    return render();
  }
  if ('abrirFecharPassadas' in d) return abrirFecharPassadas();
  if ('abrirRotacao' in d) return abrirRotacaoWizard();
  if ('abrirEquipa' in d) return abrirEquipaEDuplicados();
  if (d.loteTodos) {
    for (const sel of dialogo.querySelectorAll('[data-form-lote-estados] select')) sel.value = d.loteTodos;
    return;
  }
  if (d.editarMembro !== undefined) return abrirEditarMembro(Number(d.editarMembro));
  if (d.removerMembro !== undefined) {
    const idx = Number(d.removerMembro);
    const m = (appState.dados.equipa || [])[idx];
    if (!m) return;
    const ok = await confirmarDialogo(
      'Remover membro da equipa?',
      `Remover «${m.nome}» do directório?\n\nAs sessões já registadas mantêm o nome e histórico. Se apenas já não integra a Área C, considere editar o membro e desmarcar «Membro activo».`,
      { perigo: true, confirmarTexto: 'Remover' },
    );
    if (!ok) return;
    const eq = [...(appState.dados.equipa || [])];
    eq.splice(idx, 1);
    appState.dados.equipa = eq;
    guardar(null, 'Membro removido do directório.');
    return abrirEquipaEDuplicados();
  }
  if ('carregarHistorico' in d) {
    const f = $('[data-form-github]');
    const g = { repo: f.repo.value.trim(), ramo: f.ramo.value.trim(), caminho: f.caminho.value.trim(), token: f.token.value.trim() || configGithub().token };
    t.disabled = true;
    try {
      appState.historicoGithub = await listarHistoricoGithub(g);
      render();
      avisar(`${appState.historicoGithub.length} publicação(ões) carregada(s).`);
    } catch (err) {
      avisar(err.message);
      t.disabled = false;
    }
    return;
  }
  if (d.restaurarSha) {
    const ok = await confirmarDialogo(
      'Restaurar versão anterior?',
      `A versão ${d.restaurarSha.slice(0, 7)} será carregada para o seu rascunho local (não altera imediatamente o site público). Pode anular ou publicar quando estiver pronto.`,
      { confirmarTexto: 'Carregar no rascunho' },
    );
    if (!ok) return;
    const f = $('[data-form-github]');
    const g = { repo: f.repo.value.trim(), ramo: f.ramo.value.trim(), caminho: f.caminho.value.trim(), token: f.token.value.trim() || configGithub().token };
    try {
      const versao = await carregarVersaoGithub(g, d.restaurarSha);
      garantirConfiguracao(versao);
      appState.dados = versao;
      guardar(appState.dados.eventos, `Versão ${d.restaurarSha.slice(0, 7)} restaurada para o rascunho local.`);
    } catch (err) {
      avisar(err.message);
    }
    return;
  }
  if (d.relatorioAnual) return gerarRelatorioAnualPdf(Number(d.relatorioAnual));
  if (d.estatMes !== undefined) {
    const m = Number(d.estatMes);
    const ano = vista.anoEstat;
    const evs = appState.dados.eventos.filter((e) => e.data.startsWith(`${ano}-${pad(m + 1)}`) && e.estado !== 'cancelada');
    return abrirDrillDownEstat(`${nomeMes(ano, m)} de ${ano}`, evs);
  }
  if (d.estatFiltro) {
    const ano = vista.anoEstat;
    const val = d.estatValor;
    const doAno = appState.dados.eventos.filter((e) => e.data.startsWith(String(ano)) && e.estado !== 'cancelada');
    let evs = [];
    if (d.estatFiltro === 'orador') evs = doAno.filter((e) => (e.oradores || []).some((o) => o.nome === val));
    else if (d.estatFiltro === 'tag') evs = doAno.filter((e) => (e.tags || []).includes(val));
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
    const e = appState.dados.eventos.find((x) => x.id === d.cartazEv);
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
    $('#dia-seleccionado').innerHTML = `<div class="cartao"><h3 class="cap">${esc(fmtLonga(d.dia))}</h3>${evs.length ? `<ul class="lista">${evs.map((e) => itemLista(e, false)).join('')}</ul>` : '<p class="vazio">Sem actividades.</p>'}${appState.edicao ? `<button class="btn" data-novo data-data="${d.dia}">+ Nova neste dia</button>` : ''}</div>`;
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
    vista.calData = n === 0
      ? new Date()
      : vista.calModo === 'ano'
        ? new Date(c.getFullYear() + n, c.getMonth(), 1, 12)
        : vista.calModo === 'mes'
          ? new Date(c.getFullYear(), c.getMonth() + n, 1, 12)
          : somarDias(c, 7 * n);
    return render();
  }
  if (d.modo) {
    vista.calModo = d.modo;
    return render();
  }
  if ('novo' in d) return mostrarFormulario(null, d.novo || undefined, { ...(d.data ? { data: d.data } : {}), ...(d.tag ? { tags: [d.tag] } : {}) });
  if (d.editar) return mostrarFormulario(d.editar);
  if (d.duplicar) {
    const o = appState.dados.eventos.find((x) => x.id === d.duplicar);
    if (!o) return;
    const { id, ...resto } = o;
    return mostrarFormulario(null, null, { ...resto, data: iso(somarDias(deIso(o.data), 7)), estado: 'planeada' });
  }
  if (d.eliminar) {
    const e = appState.dados.eventos.find((x) => x.id === d.eliminar);
    if (!e) return;
    const ok = await confirmarDialogo(
      'Eliminar actividade?',
      `Eliminar «${tituloEvento(e)}» de ${fmtCurta(e.data)}?\n\nEm alternativa, pode marcá-la como cancelada.`,
      { perigo: true, confirmarTexto: 'Eliminar' },
    );
    if (!ok) return;
    dialogo.close();
    registarRemovida(appState.dados.configuracao, e);
    return guardar(appState.dados.eventos.filter((x) => x.id !== d.eliminar), 'Actividade eliminada.');
  }
  if ('removerLinha' in d) return t.closest('.linha-din').remove();
  if (d.acrescentar) {
    const htmlLinha = d.acrescentar === 'orador' ? linhaOrador() : d.acrescentar === 'referencia' ? linhaReferencia() : linhaAnexo();
    return t.insertAdjacentHTML('beforebegin', htmlLinha);
  }
  if (d.copiar) {
    return copiarTexto(d.copiar, 'Endereço copiado.');
  }
  if ('icsTodas' in d) return exportarIcs(appState.dados.eventos, 'actividades-area-c.ics');
  if ('icsFiltro' in d) return exportarIcs(eventosFiltrados(), 'actividades-area-c.ics');
  if (d.icsTipo) return exportarIcs(appState.dados.eventos.filter((e) => e.tipo === d.icsTipo), `actividades-${d.icsTipo}.ics`);
  if (d.icsUm) {
    const e = appState.dados.eventos.find((x) => x.id === d.icsUm);
    if (!e) return;
    return exportarIcs([e], `${e.id}.ics`);
  }
  if ('pdf' in d) return abrirPdf(d.pdf);
  if ('pdfGerar' in d) return gerarPdf();
  if ('pdfTodos' in d) {
    for (const c of dialogo.querySelectorAll(`input[name="${d.pdfTodos}"]`)) c.checked = d.valor === '1';
    return;
  }
  if ('esquecerToken' in d) {
    try {
      sessionStorage.removeItem(CHAVE_TOKEN_SESSAO);
      const { token: _t, ...resto } = JSON.parse(localStorage.getItem(CHAVE_GITHUB) || '{}');
      localStorage.setItem(CHAVE_GITHUB, JSON.stringify(resto));
    } catch { /* ignora erro de armazenamento */ }
    render();
    return avisar('Token esquecido neste dispositivo.');
  }
  if ('csv' in d) return exportarCsv();
  if ('imprimir' in d) return window.print();
  if ('exportarJson' in d) return descarregar('actividades.json', JSON.stringify(appState.dados, null, 2) + '\n', 'application/json');
  if ('descartar' in d) {
    const ok = await confirmarDialogo(
      'Descartar alterações locais?',
      'Todas as alterações ainda não publicadas neste dispositivo serão perdidas e voltará a ver os dados publicados.',
      { perigo: true, confirmarTexto: 'Descartar' },
    );
    if (!ok) return;
    try {
      localStorage.removeItem(CHAVE_RASCUNHO);
      localStorage.removeItem(CHAVE_BASE);
      sessionStorage.removeItem(CHAVE_UNDO);
    } catch { /* ignora */ }
    appState.pilhaDesfazer.length = 0;
    appState.dados = garantirConfiguracao(structuredClone(appState.publicados));
    limparCacheFeriados();
    actualizarFaixa();
    return render();
  }
  if ('gerar' in d) {
    const ano = Number($('[data-ano-gerar]').value);
    if (!ano) return;
    const { novas, avisos } = gerarAno(ano, appState.dados.configuracao, appState.dados.eventos);
    if (!novas.length) return avisar(`Não há sessões novas a gerar para ${ano}.`);
    guardar([...appState.dados.eventos, ...novas], `${novas.length} sessões geradas para ${ano}.`);
    if (avisos.length) {
      abrirDialogo(`<button class="btn fechar" data-fechar aria-label="Fechar">${icone('x', 16)}</button><h2 id="dialogo-titulo">Sessões geradas para ${ano}</h2><p>Observações:</p><ul class="lista">${avisos.map((a) => `<li style="padding:5px 0">${esc(a)}</li>`).join('')}</ul><div class="accoes"><button type="button" class="btn btn-primario" data-fechar>OK</button></div>`);
    }
    return;
  }
  if (d.restaurarRemovida) {
    garantirConfiguracao(appState.dados);
    appState.dados.configuracao.datasRemovidas = appState.dados.configuracao.datasRemovidas.filter((x) => x !== d.restaurarRemovida);
    return guardar(null, 'Data removida da lista de exclusões.');
  }
  if ('limparRemovidas' in d) {
    const ok = await confirmarDialogo(
      'Limpar datas excluídas?',
      'Ao limpar a lista de exclusões, a próxima geração de sessões periódicas poderá recriar sessões anteriormente apagadas.',
      { perigo: true, confirmarTexto: 'Limpar lista' },
    );
    if (!ok) return;
    garantirConfiguracao(appState.dados);
    appState.dados.configuracao.datasRemovidas = [];
    return guardar(null, 'Lista de datas excluídas limpa.');
  }
  if (d.removerPausa !== undefined) {
    const pausas = appState.dados.configuracao?.pausas;
    if (!Array.isArray(pausas) || !pausas[Number(d.removerPausa)]) return;
    pausas.splice(Number(d.removerPausa), 1);
    return guardar();
  }
  if (d.cancelarPausa !== undefined) {
    const p = appState.dados.configuracao?.pausas?.[Number(d.cancelarPausa)];
    if (!p) return;
    const alvo = appState.dados.eventos.filter((e) => ['clinica', 'externa', 'mensal'].includes(e.tipo) && e.data >= p.inicio && e.data <= p.fim && e.estado === 'planeada');
    if (!alvo.length) return avisar('Não há sessões planeadas nesse período.');
    const ok = await confirmarDialogo('Cancelar sessões da pausa?', `Marcar ${alvo.length} sessão(ões) periódica(s) desse período como canceladas?`, { perigo: true, confirmarTexto: 'Cancelar sessões' });
    if (!ok) return;
    const ids = new Set(alvo.map((e) => e.id));
    return guardar(appState.dados.eventos.map((e) => (ids.has(e.id) ? { ...e, estado: 'cancelada', notas: (e.notas ? e.notas + ' ' : '') + `Período de pausa${p.nome ? ': ' + p.nome : ''}.` } : e)), 'Sessões canceladas.');
  }
  if (d.removerFeriado !== undefined) {
    const fers = appState.dados.configuracao?.feriadosAdicionais;
    if (!Array.isArray(fers) || !fers[Number(d.removerFeriado)]) return;
    fers.splice(Number(d.removerFeriado), 1);
    return guardar();
  }
  if (d.removerBloqueio !== undefined) {
    const bls = appState.dados.configuracao?.bloqueios;
    if (!Array.isArray(bls) || !bls[Number(d.removerBloqueio)]) return;
    bls.splice(Number(d.removerBloqueio), 1);
    return guardar(null, 'Bloqueio removido.');
  }
});

// Drag-and-drop no calendário (modo de edição, desktop)
let dragEventoId = null;
document.addEventListener('dragstart', (ev) => {
  const el = ev.target.closest?.('[data-drag-id]');
  if (!el || !appState.edicao) return;
  dragEventoId = el.dataset.dragId;
  ev.dataTransfer.effectAllowed = 'move';
  ev.dataTransfer.setData('text/plain', dragEventoId);
  el.classList.add('a-arrastar');
});
document.addEventListener('dragend', (ev) => {
  ev.target.closest?.('[data-drag-id]')?.classList.remove('a-arrastar');
  document.querySelectorAll('.drop-alvo').forEach((n) => n.classList.remove('drop-alvo'));
  dragEventoId = null;
});
document.addEventListener('dragover', (ev) => {
  if (!dragEventoId) return;
  const alvo = ev.target.closest?.('[data-drop-data]');
  if (!alvo) return;
  ev.preventDefault();
  document.querySelectorAll('.drop-alvo').forEach((n) => { if (n !== alvo) n.classList.remove('drop-alvo'); });
  alvo.classList.add('drop-alvo');
});
document.addEventListener('drop', async (ev) => {
  if (!dragEventoId) return;
  const alvo = ev.target.closest?.('[data-drop-data]');
  if (!alvo) return;
  ev.preventDefault();
  const novaData = alvo.dataset.dropData;
  const id = dragEventoId;
  dragEventoId = null;
  document.querySelectorAll('.drop-alvo').forEach((n) => n.classList.remove('drop-alvo'));
  const orig = appState.dados.eventos.find((x) => x.id === id);
  if (!orig || orig.data === novaData) return;
  const avisosDrop = [];
  if (DIA_ESPERADO[orig.tipo] !== undefined && deIso(novaData).getDay() !== DIA_ESPERADO[orig.tipo]) {
    avisosDrop.push(`Esta actividade costuma realizar-se à ${['', 'segunda', 'terça', 'quarta', 'quinta', 'sexta'][DIA_ESPERADO[orig.tipo]]}-feira.`);
  }
  const fer = feriadosMapa().get(novaData);
  if (fer) avisosDrop.push(`O dia escolhido (${fmtCurta(novaData)}) é ${fer.nome}.`);
  const blsDrop = bloqueiosNaData(appState.dados.configuracao?.bloqueios, novaData, {
    setor: orig.setorResponsavel || '',
    area: orig.areaResponsavel || '',
    nomes: (orig.oradores || []).map((o) => o.nome),
  });
  for (const b of blsDrop) avisosDrop.push(`Bloqueio/Congresso: ${b.nome}.`);
  if (avisosDrop.length) {
    const ok = await confirmarDialogo('Confirmar mudança de data?', `${avisosDrop.join('\n')}\n\nDeseja mesmo mover «${tituloEvento(orig)}» para ${fmtLonga(novaData)}?`, { confirmarTexto: 'Mover mesmo assim' });
    if (!ok) return;
  }
  if (orig.tipo === 'externa') {
    try {
      const novaLista = moverExterna(appState.dados.eventos, id, novaData, appState.dados.configuracao);
      guardar(novaLista, `Sessão externa movida para ${fmtCurta(novaData)} (com troca automática).`);
    } catch (err) {
      avisar(err.message);
    }
    return;
  }
  const candidato = { ...orig, data: novaData, actualizadoEm: new Date().toISOString() };
  const rep = conflitoMesmoDia(appState.dados.eventos, candidato, id);
  if (rep) return avisar(`Já existe uma actividade desse tipo em ${fmtCurta(novaData)}.`);
  registarRemovida(appState.dados.configuracao, orig);
  guardar(appState.dados.eventos.map((x) => (x.id === id ? candidato : x)), `Sessão movida para ${fmtCurta(novaData)}.`);
});

// Deslize (swipe) horizontal no calendário em ecrãs táteis
let touchInicioX = 0;
let touchInicioY = 0;
document.addEventListener('touchstart', (ev) => {
  if (!ev.target.closest?.('.cal-swipe')) return;
  touchInicioX = ev.changedTouches[0].clientX;
  touchInicioY = ev.changedTouches[0].clientY;
}, { passive: true });
document.addEventListener('touchend', (ev) => {
  if (vista.sep !== 'calendario' || !ev.target.closest?.('.cal-swipe')) return;
  const dx = ev.changedTouches[0].clientX - touchInicioX;
  const dy = ev.changedTouches[0].clientY - touchInicioY;
  if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.6) {
    const n = dx < 0 ? 1 : -1;
    const c = vista.calData;
    vista.calData = vista.calModo === 'mes' ? new Date(c.getFullYear(), c.getMonth() + n, 1, 12) : somarDias(c, 7 * n);
    render();
  }
}, { passive: true });

document.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.matches?.('[data-auto-grau]')) {
    const membro = (appState.dados.equipa || []).find((m) => m.nome.trim().toLocaleLowerCase('pt-PT') === t.value.trim().toLocaleLowerCase('pt-PT'));
    if (membro?.grau) {
      const sel = t.closest('.linha-din')?.querySelector('select[name="orador-grau"]');
      if (sel && !sel.value) sel.value = membro.grau;
    }
    return;
  }
  if ('mesSalto' in t.dataset && /^\d{4}-\d{2}$/.test(t.value)) {
    const [a, m] = t.value.split('-').map(Number);
    vista.calData = new Date(a, m - 1, 1, 12);
    return render();
  }
  if (t.dataset.filtro) {
    t.checked ? vista.filtros.add(t.dataset.filtro) : vista.filtros.delete(t.dataset.filtro);
    return render();
  }
  if (t.dataset.campoVista && t.dataset.campoVista !== 'pesquisa' && t.dataset.campoVista !== 'arquivoQ') {
    const k = t.dataset.campoVista;
    vista[k] = k.startsWith('ano') ? Number(t.value) : t.value;
    return render();
  }
  if (t.closest('[data-form-evento]')) return actualizarFormulario();
  if ('meuPerfil' in t.dataset) {
    appState.meuPerfil = t.value;
    guardarOpcao(CHAVE_MEU_PERFIL, appState.meuPerfil);
    render();
    avisar(appState.meuPerfil ? `O meu perfil: ${appState.meuPerfil}.` : 'Sem perfil seleccionado.');
    return;
  }
  if ('importar' in t.dataset && t.files[0]) {
    t.files[0].text().then((txt) => {
      try {
        const novo = migrarParaV2(JSON.parse(txt));
        const erros = validarDados(novo);
        if (erros.length) throw new Error(`${erros.slice(0, 4).join('; ')}${erros.length > 4 ? ` (e mais ${erros.length - 4})` : ''}`);
        appState.dados = garantirConfiguracao({ configuracao: appState.dados.configuracao, ...novo });
        guardar(appState.dados.eventos, `Importadas ${appState.dados.eventos.length} actividades.`);
      } catch (err) {
        avisar('Ficheiro inválido: ' + err.message);
      }
    });
  }
  if (t instanceof HTMLInputElement && t.type === 'radio') {
    if (t.name === 'def-tema' && Object.hasOwn(TEMAS, t.value)) {
      aparencia.tema = t.value;
      guardarOpcao(CHAVE_TEMA, aparencia.tema);
      aplicarAparencia();
      avisar(aparencia.tema === 'auto' ? 'Tema automático (segue o sistema).' : `Tema ${TEMAS[aparencia.tema].nome.toLowerCase()}.`);
    } else if (t.name === 'def-esquema' && Object.hasOwn(ESQUEMAS, t.value)) {
      aparencia.esquema = t.value;
      guardarOpcao(CHAVE_ESQUEMA, aparencia.esquema);
      aplicarAparencia();
      avisar(`Esquema de cores: ${ESQUEMAS[aparencia.esquema].nome}.`);
    } else if (t.name === 'def-fonte' && Object.hasOwn(FONTES, t.value)) {
      aparencia.fonte = t.value;
      guardarOpcao(CHAVE_FONTE, aparencia.fonte);
      aplicarAparencia();
      const f = FONTES[aparencia.fonte];
      avisar(fonteInstalada(f.teste) ? `Tipo de letra: ${f.nome}.` : `${f.nome} não está instalada neste dispositivo; é usada uma letra semelhante.`);
    } else if (t.name === 'def-meu-sector') {
      appState.meuSector = t.value;
      guardarOpcao(CHAVE_MEU_SECTOR, appState.meuSector);
      render();
      avisar(appState.meuSector ? `O meu sector: ${appState.meuSector}.` : 'Sem sector destacado.');
    }
  }
});

// Skip-link: focar o conteúdo sem alterar o hash da página
document.querySelector('.saltar')?.addEventListener('click', (ev) => {
  ev.preventDefault();
  main.focus();
  main.scrollIntoView({ behavior: 'smooth' });
});

// Tauri: abrir ligações externas e webcal:// no navegador/calendário do sistema
document.addEventListener('click', (ev) => {
  const a = ev.target.closest?.('a[href]');
  const abrir = window.__TAURI__?.opener?.openUrl;
  if (a && abrir && /^(https?:|mailto:|webcal:)/.test(a.href)) {
    ev.preventDefault();
    abrir(a.href).catch(() => {});
  }
});

document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-modo-edicao], [data-copiar-info]');
  if (!b) return;
  if (b.hasAttribute('data-copiar-info')) {
    const texto = [...main.querySelectorAll('dl.tecnico dt')].map((dt) => `${dt.textContent}: ${dt.nextElementSibling.textContent}`).join('\n');
    return copiarTexto(`Área C — Actividades Formativas e Científicas\n${texto}`, 'Informação técnica copiada.');
  }
  appState.edicao = !appState.edicao;
  try { localStorage.setItem(CHAVE_EDICAO, appState.edicao ? '1' : '0'); } catch { /* ignora */ }
  if (appState.edicao && haRascunho()) {
    try {
      const parsed = JSON.parse(localStorage.getItem(CHAVE_RASCUNHO));
      if (validarDados(parsed).length === 0) appState.dados = garantirConfiguracao(migrarParaV2(parsed));
      else throw new Error('inválido');
    } catch {
      appState.dados = garantirConfiguracao(structuredClone(appState.publicados));
      avisar('O rascunho local estava inválido; foram carregados os dados publicados.');
    }
  }
  if (!appState.edicao) appState.dados = garantirConfiguracao(structuredClone(appState.publicados));
  limparCacheFeriados();
  actualizarFaixa();
  avisar(appState.edicao ? 'Modo de edição activo.' : 'Modo de consulta.');
  if (appState.edicao) location.hash = 'edicao';
  else irPara();
});

// Teclado: atalhos globais
document.addEventListener('keydown', (ev) => {
  const emCampo = ev.target.matches?.('input, textarea, select, [contenteditable="true"]');
  if (ev.key === 'Escape' && vista.sep === 'kiosk' && !dialogo.open) {
    location.hash = 'inicio';
    return;
  }
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
    ev.preventDefault();
    return abrirPesquisa();
  }
  if (!dialogo.open && !emCampo) {
    if (ev.key === '/') {
      ev.preventDefault();
      return abrirPesquisa();
    }
    if (ev.key === '?') {
      ev.preventDefault();
      return abrirAtalhos();
    }
    if (vista.sep === 'calendario') {
      if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
        const n = ev.key === 'ArrowLeft' ? -1 : 1;
        const c = vista.calData;
        vista.calData = vista.calModo === 'ano'
          ? new Date(c.getFullYear() + n, c.getMonth(), 1, 12)
          : vista.calModo === 'mes'
            ? new Date(c.getFullYear(), c.getMonth() + n, 1, 12)
            : somarDias(c, 7 * n);
        return render();
      }
      if (ev.key.toLowerCase() === 't') {
        vista.calData = new Date();
        return render();
      }
    }
  }
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches?.('[role="button"][data-ev], [role="button"][data-dia], [role="button"][data-ir], [role="button"][data-estat-mes], [role="button"][data-abrir-fechar-passadas]')) {
    ev.preventDefault();
    ev.target.click();
  }
});

document.addEventListener('input', (ev) => {
  const k = ev.target.dataset.campoVista;
  if (k === 'pesquisa' || k === 'arquivoQ') {
    const sepAtual = vista.sep;
    vista[k] = ev.target.value;
    clearTimeout(vista.tp);
    vista.tp = setTimeout(() => {
      if (vista.sep !== sepAtual || dialogo.open) return;
      const pos = ev.target.selectionStart;
      render();
      const i = $(`[data-campo-vista="${k}"]`);
      if (i) {
        i.focus();
        i.setSelectionRange(pos, pos);
      }
    }, 250);
  }
});

document.addEventListener('submit', async (ev) => {
  const f = ev.target;
  ev.preventDefault();
  if ('formEvento' in f.dataset) return gravarFormulario(f);
  if ('formRapido' in f.dataset) {
    const id = f.dataset.formRapido;
    const orig = appState.dados.eventos.find((x) => x.id === id);
    if (!orig) return;
    const upd = { ...orig, titulo: f.titulo.value.trim(), estado: f.estado.value, actualizadoEm: new Date().toISOString() };
    if (orig.tipo === 'clinica' && f.setorResponsavel) {
      upd.setorResponsavel = f.setorResponsavel.value;
      if (upd.setorResponsavel !== 'Outro') upd.setorOutro = '';
    } else if ((orig.tipo === 'mensal' || orig.tipo === 'caml') && f.areaResponsavel) {
      upd.areaResponsavel = f.areaResponsavel.value;
      if (upd.areaResponsavel !== 'Outro') upd.areaOutra = '';
    } else if (f.local) upd.local = f.local.value.trim();
    if (f.orador1) {
      const nome = f.orador1.value.trim();
      const nomeAntigo = (orig.oradores?.[0]?.nome || '').trim();
      const resto = (orig.oradores || []).slice(1);
      if (!nome) {
        upd.oradores = resto;
      } else if (nome.toLocaleLowerCase('pt-PT') === nomeAntigo.toLocaleLowerCase('pt-PT')) {
        upd.oradores = [{ ...(orig.oradores?.[0] || {}), nome, grau: orig.oradores?.[0]?.grau || '' }, ...resto];
      } else {
        const membro = (appState.dados.equipa || []).find((m) => m.nome.trim().toLocaleLowerCase('pt-PT') === nome.toLocaleLowerCase('pt-PT'));
        upd.oradores = [{ nome, grau: membro?.grau || '', ...(membro?.id ? { membroId: membro.id } : {}) }, ...resto];
      }
    }
    const piiRap = verificarDadosDoentes(upd);
    if (piiRap.length) {
      const ok = await confirmarDialogo(
        'Atenção: possível dado identificável de doente',
        `Foram detectados padrões semelhantes a dados de doentes:\n\n• ${piiRap.map((p) => `${p.motivo} («${p.trecho}»)`).join('\n• ')}\n\nO site é público. Confirma que NÃO contém dados de doentes?`,
        { perigo: true, confirmarTexto: 'Confirmo — guardar' },
      );
      if (!ok) return;
    }
    dialogo.close();
    return guardar(appState.dados.eventos.map((x) => (x.id === id ? upd : x)), 'Sessão actualizada.');
  }
  if ('formLoteEstados' in f.dataset) {
    const fd = new FormData(f);
    let cont = 0;
    const lista = appState.dados.eventos.map((e) => {
      const novoEst = fd.get(`st-${e.id}`);
      if (novoEst && novoEst !== e.estado) {
        cont++;
        return { ...e, estado: novoEst };
      }
      return e;
    });
    dialogo.close();
    return guardar(lista, `${cont} sessão(ões) actualizada(s).`);
  }
  if ('formRotacao' in f.dataset) {
    garantirConfiguracao(appState.dados);
    const rotCfg = appState.dados.configuracao.rotacao;
    const tipo = f.tipoRot?.value === 'mensal' ? 'mensal' : 'clinica';
    const ordem = tipo === 'mensal' ? rotCfg.ordemMensal : rotCfg.ordem;
    const pesos = Object.fromEntries(ordem.map((s) => [s, Number(f[`peso-${s}`]?.value) || 1]));
    if (tipo === 'mensal') rotCfg.pesosMensal = pesos;
    else rotCfg.pesos = pesos;
    const ano = Number(f.ano.value);
    const { eventos, atribuicoes } = distribuirRotacao(appState.dados.eventos, ano, ordem, hojeIso(), {
      tipo,
      pesos,
      bloqueios: appState.dados.configuracao.bloqueios || [],
    });
    dialogo.close();
    return guardar(eventos, `${atribuicoes.length} sessão(ões) atribuída(s) com rotação inteligente.`);
  }
  if ('formBloqueio' in f.dataset) {
    garantirConfiguracao(appState.dados);
    if (f.fim.value < f.inicio.value) return avisar('O fim deve ser posterior ao início.');
    const ambito = f.ambito.value;
    const alvo = ambito === 'todos' ? '' : f.alvo.value.trim();
    if (ambito !== 'todos' && !alvo) return avisar('Indique o sector, área ou membro para este bloqueio.');
    appState.dados.configuracao.bloqueios.push({ inicio: f.inicio.value, fim: f.fim.value, nome: f.nome.value.trim(), ambito, alvo });
    appState.dados.configuracao.bloqueios.sort((a, b) => a.inicio.localeCompare(b.inicio));
    return guardar(null, 'Bloqueio/congresso acrescentado.');
  }
  if ('formEditarMembro' in f.dataset) {
    const idx = Number(f.dataset.formEditarMembro);
    const eq = [...(appState.dados.equipa || [])];
    const m = eq[idx];
    if (!m) return;
    const nome = f.nome.value.trim();
    if (!nome) return;
    eq[idx] = {
      ...m,
      nome,
      grau: f.grau.value,
      setor: f.setor.value,
      activo: !!f.activo?.checked,
    };
    if (f.anoInternato?.value) eq[idx].anoInternato = f.anoInternato.value;
    else delete eq[idx].anoInternato;
    eq.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-PT'));
    appState.dados.equipa = eq;
    guardar(null, 'Membro actualizado.');
    return abrirEquipaEDuplicados();
  }
  if ('formMembro' in f.dataset) {
    const nome = f.nome.value.trim();
    if (!nome) return;
    const usados = new Set((appState.dados.equipa || []).map((m) => m.id).filter(Boolean));
    let id = slugMembro(nome);
    if (usados.has(id)) {
      let n = 2;
      while (usados.has(`${id}-${n}`)) n++;
      id = `${id}-${n}`;
    }
    const novoM = { id, nome, grau: f.grau.value, setor: f.setor.value, activo: true };
    if (f.anoInternato?.value) novoM.anoInternato = f.anoInternato.value;
    const eq = [...(appState.dados.equipa || []), novoM];
    eq.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-PT'));
    appState.dados.equipa = eq;
    guardar(null, 'Membro adicionado ao directório.');
    return abrirEquipaEDuplicados();
  }
  if ('formUnificar' in f.dataset) {
    const destino = f.destino.value.trim();
    const variantes = JSON.parse(f.variantes.value || '[]');
    if (!destino || !variantes.length) return;
    const membro = (appState.dados.equipa || []).find((m) => m.nome === destino);
    const lista = unificarNomeParticipante(appState.dados.eventos, variantes, destino, membro?.grau || '');
    guardar(lista, `Nomes unificados como «${destino}».`);
    return abrirEquipaEDuplicados();
  }
  if ('formResumoOrador' in f.dataset) return gerarPdfOrador(f.nome.value.trim(), f.ano.value || null);
  if ('formPausa' in f.dataset) {
    if (f.fim.value < f.inicio.value) return avisar('O fim deve ser posterior ao início.');
    (appState.dados.configuracao.pausas ||= []).push({ inicio: f.inicio.value, fim: f.fim.value, nome: f.nome.value.trim() });
    return guardar(null, 'Período de pausa acrescentado.');
  }
  if ('formFeriado' in f.dataset) {
    (appState.dados.configuracao.feriadosAdicionais ||= []).push({ data: f.data.value, nome: f.nome.value.trim() });
    appState.dados.configuracao.feriadosAdicionais.sort((a, b) => a.data.localeCompare(b.data));
    return guardar(null, 'Dia acrescentado.');
  }
  if ('formDefaults' in f.dataset) {
    garantirConfiguracao(appState.dados);
    const novosH = {};
    const novosL = {};
    for (const t of TIPOS_SESSAO) {
      const ini = f[`ini-${t}`]?.value || '';
      const fim = f[`fim-${t}`]?.value || '';
      if (!ini || !fim || fim <= ini) return avisar(`Horário inválido para ${TIPOS[t].curto}: a hora de fim deve ser posterior à de início.`);
      novosH[t] = { inicio: ini, fim };
      novosL[t] = (f[`loc-${t}`]?.value || '').trim();
    }
    appState.dados.configuracao.horarios = novosH;
    appState.dados.configuracao.localPorDefeito = novosL;
    return guardar(null, 'Horários e locais por defeito guardados.');
  }
  if ('formGithub' in f.dataset) {
    const tokenInput = f.token.value.trim();
    const g = { repo: f.repo.value.trim(), ramo: f.ramo.value.trim(), caminho: f.caminho.value.trim(), token: tokenInput || configGithub().token };
    const nota = f.nota?.value?.trim() || '';
    const modo = f.querySelector('input[name="modoPub"]:checked')?.value === 'pr' ? 'pr' : 'direto';
    const lembrar = f.lembrar.checked;
    if (!haRascunho()) return avisar('Não há alterações por publicar.');
    try { localStorage.setItem(CHAVE_GITHUB, JSON.stringify({ repo: g.repo, ramo: g.ramo, caminho: g.caminho })); } catch { /* ignora */ }
    if (!g.token) return avisar('Indique o token de acesso.');
    const b = f.querySelector('button[type="submit"]');
    b.disabled = true;
    b.textContent = modo === 'pr' ? 'A criar proposta…' : 'A publicar…';
    try {
      const res = await publicarGithub(g, nota, { modo, versaoApp: VERSAO_APP });
      try {
        sessionStorage.setItem(CHAVE_TOKEN_SESSAO, g.token);
        if (lembrar) localStorage.setItem(CHAVE_GITHUB, JSON.stringify({ repo: g.repo, ramo: g.ramo, caminho: g.caminho, token: g.token }));
      } catch { /* ignora */ }
      actualizarFaixa();
      render();
      if (res?.modo === 'pr') {
        abrirDialogo(`
          <button class="btn fechar" data-fechar aria-label="Fechar">${icone('x', 16)}</button>
          <h2 id="dialogo-titulo">Proposta criada (Pull Request #${esc(res.prNumero)})</h2>
          <p>As suas alterações foram submetidas num ramo separado para revisão antes de entrarem em <code>${esc(g.ramo)}</code>.</p>
          <div class="pr-caixa">${ligacaoSegura(res.prUrl, res.prUrl)}</div>
          <div class="accoes"><button type="button" class="btn btn-primario" data-fechar>OK</button></div>`);
      } else {
        avisar('Publicado (esquema v2 particionado). A página pública actualiza-se dentro de 1 a 2 minutos.');
      }
    } catch (err) {
      b.disabled = false;
      b.textContent = 'Publicar alterações';
      avisar(err.message);
    }
  }
});

// --- Aparência, PWA e actualizações -------------------------------------------
aplicarAparencia();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => aparencia.tema === 'auto' && aplicarAparencia());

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
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const tinhaControlador = !!navigator.serviceWorker.controller;
  let avisouSw = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!tinhaControlador || avisouSw) return;
    avisouSw = true;
    const f = $('#faixa-update');
    if (f) {
      f.innerHTML = `Nova versão da aplicação pronta. <button type="button" class="btn" data-recarregar-dados>Actualizar agora</button><button type="button" class="btn" data-fechar-update="">Mais tarde</button>`;
      f.hidden = false;
    }
  });
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

let larguraAnterior = window.innerWidth;
window.addEventListener('resize', () => {
  const movel = (w) => w < 700;
  if (movel(window.innerWidth) !== movel(larguraAnterior) && vista.sep === 'calendario') render();
  larguraAnterior = window.innerWidth;
});
window.addEventListener('hashchange', irPara);

function versaoMaisRecente(remota, local) {
  const a = String(remota).replace(/^v/, '').split('.').map(Number);
  const b = String(local).replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || 0) > (b[i] || 0)) return true;
    if ((a[i] || 0) < (b[i] || 0)) return false;
  }
  return false;
}

function detectarAssetInstalador(assets = []) {
  const ua = navigator.userAgent || '';
  const padrao = /Windows/i.test(ua)
    ? /_x64-setup\.exe$/i
    : /Macintosh|Mac OS/i.test(ua)
      ? /_universal\.dmg$/i
      : /Linux/i.test(ua)
        ? /\.AppImage$/i
        : null;
  if (!padrao) return null;
  const hit = assets.find((a) => padrao.test(a?.name || '') && urlSegura(a?.browser_download_url));
  return hit ? { nome: hit.name, url: hit.browser_download_url } : null;
}

async function verificarActualizacaoApp() {
  try {
    const r = await fetch('https://api.github.com/repos/lspinhia/Area-C/releases/latest', { cache: 'no-store' });
    if (!r.ok) return;
    const j = await r.json();
    const tag = String(j.tag_name || '');
    const ignorada = (() => { try { return localStorage.getItem(CHAVE_UPDATE_IGNORADA) || ''; } catch { return ''; } })();
    if (!tag || tag === ignorada || !versaoMaisRecente(tag, VERSAO_APP)) return;
    const asset = detectarAssetInstalador(j.assets || []);
    appState.atualizacaoInfo = { tag, asset, url: j.html_url || 'https://github.com/lspinhia/Area-C/releases/latest' };
    const f = $('#faixa-update');
    if (!f) return;
    const dlBtn = asset
      ? `<a class="btn btn-primario" href="${esc(asset.url)}" target="_blank" rel="noopener">Descarregar para este sistema</a>`
      : '';
    f.innerHTML = `Nova versão disponível: <b>${esc(tag)}</b> (actual: v${esc(VERSAO_APP)}). ${dlBtn}<a class="btn" href="${esc(appState.atualizacaoInfo.url)}" target="_blank" rel="noopener">Notas da versão</a><button type="button" class="btn" data-fechar-update="${esc(tag)}">Ignorar</button>`;
    f.hidden = false;
  } catch { /* ignora */ }
}

async function actualizarOnline() {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(`${URL_PUBLICADOS}?_=${Date.now()}`, { cache: 'no-store', signal: ctl.signal });
    clearTimeout(t);
    if (!r.ok) return;
    const novos = migrarParaV2(await r.json());
    if (validarDados(novos).length || !novos.eventos.length) return;
    if ((novos.actualizado || '') < (appState.publicados.actualizado || '')) return;
    try { localStorage.setItem(CHAVE_CACHE_PUBLICADOS, JSON.stringify(novos)); } catch { /* ignora */ }
    if (JSON.stringify(novos.eventos) === JSON.stringify(appState.publicados.eventos) && JSON.stringify(novos.configuracao) === JSON.stringify(appState.publicados.configuracao) && JSON.stringify(novos.equipa) === JSON.stringify(appState.publicados.equipa)) return;
    appState.publicados = novos;
    limparCacheFeriados();
    if (!haRascunho() || !appState.edicao) {
      appState.dados = structuredClone(appState.publicados);
      appState.dados.eventos.sort(ordenar);
      render();
    }
    actualizarFaixa();
    avisar('Dados actualizados com a versão publicada.');
  } catch { /* ignora */ }
}

async function verificarDadosNovosPwa() {
  if (window.__DADOS_EMBUTIDOS__ || !navigator.onLine || location.protocol === 'file:') return;
  if (Date.now() - appState.ultimoCheckPwa < 60000) return;
  appState.ultimoCheckPwa = Date.now();
  try {
    const r = await fetch('data/actividades.json', { cache: 'no-store' });
    if (!r.ok) return;
    const rem = await r.json();
    if (rem?.actualizado && appState.publicados?.actualizado && rem.actualizado > appState.publicados.actualizado) {
      const f = $('#faixa-update');
      if (f) {
        f.innerHTML = `Novos dados publicados disponíveis. <button type="button" class="btn" data-recarregar-dados>Actualizar agora</button><button type="button" class="btn" data-fechar-update="">Mais tarde</button>`;
        f.hidden = false;
      }
    }
  } catch { /* ignora */ }
}

// Arranque
$('#rodape-copyright').textContent = `© ${DATA_VERSAO.slice(0, 4)} Luís Santos Pinheiro · Desenvolvido com o Claude Code e Google Antigravity`;
$('#rodape-versao').textContent = `Versão ${VERSAO_APP}`;
const _ligManual = $('#rodape-manual');
if (_ligManual) _ligManual.href = urlManual();
if (new URLSearchParams(location.search).has('editar')) {
  appState.edicao = true;
  localStorage.setItem(CHAVE_EDICAO, '1');
}
carregar().then(() => {
  actualizarFaixa();
  irPara();
  try {
    const vistaAntes = localStorage.getItem(CHAVE_ULTIMA_VERSAO_VISTA);
    localStorage.setItem(CHAVE_ULTIMA_VERSAO_VISTA, VERSAO_APP);
    if (vistaAntes && vistaAntes !== VERSAO_APP && !location.hash.startsWith('#ev/') && location.hash !== '#kiosk') {
      setTimeout(() => mostrarNovidades(), 350);
    }
  } catch { /* ignora */ }
  if (window.__DADOS_EMBUTIDOS__) actualizarOnline();
  else window.addEventListener('focus', () => verificarDadosNovosPwa());
  if (window.__TAURI__ || window.__DADOS_EMBUTIDOS__) verificarActualizacaoApp();
});
