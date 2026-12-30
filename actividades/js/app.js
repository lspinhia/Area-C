import {
  TIPOS, ENFERMARIAS, AREAS, SETORES, responsavel, ESTADOS, GRAUS, TAGS_TEMATICAS,
  iso, deIso, somarDias, pad, gerarAno, moverExterna, conflitoMesmoDia, registarRemovida,
  ordenar, urlSegura, validarDados, prontidaoEvento, distribuirRotacao,
  detetarNomesSemelhantes, unificarNomeParticipante, formatarResumoSemana, formatarPedidoTema,
  correspondePesquisa, normalizarPesquisa, sessoesDoParticipante,
} from './regras.js';
import { tituloEvento } from './ics.js';
import { icone } from './icons.js';
import {
  BASE_PUBLICA, URL_PUBLICADOS, CHAVE_RASCUNHO, CHAVE_EDICAO, CHAVE_BASE, CHAVE_GITHUB,
  CHAVE_MEU_SECTOR, CHAVE_UPDATE_IGNORADA, CHAVE_HERO_COMPACTO, CHAVE_TEMA, CHAVE_ESQUEMA,
  CHAVE_FONTE, CHAVE_TOKEN_SESSAO, CHAVE_CACHE_PUBLICADOS, CHAVE_UNDO, TIPOS_SESSAO, SEPARADORES,
  appState, vista, $, main, dialogo, hojeIso, esc, ligacaoSegura, fmtCurta, fmtLonga, nomeMes,
  anos, anoPorDefeito, feriadosMapa, limparCacheFeriados, haRascunho, guardar, desfazerUltima,
  actualizarFaixa, oradoresTexto, respTexto, estiloResp, cor, etiquetaEstado, etiquetaProntidao,
  formatarAnuncio, linkEvento, urlManual, itemLista, unicosOrdenados, htmlDatalist, descarregar,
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
  renderEdicao, renderDefinicoes, renderKiosk,
} from './views.js';

// Versão da aplicação, no formato 1.<funcionalidade>.<correcção> (tem de coincidir com VERSAO em sw.js).
const VERSAO_APP = '1.32.0';
const DATA_VERSAO = '2026-12-30';

// --- Carregamento de dados ----------------------------------------------------
const maisRecente = (a, b) => (!a ? b : !b ? a : (b.actualizado || '') > (a.actualizado || '') ? b : a);

async function carregar() {
  try {
    if (window.__DADOS_EMBUTIDOS__) {
      let cache = null;
      try { cache = JSON.parse(localStorage.getItem(CHAVE_CACHE_PUBLICADOS) || 'null'); } catch { /* ignora cache inválida */ }
      appState.publicados = structuredClone(maisRecente(window.__DADOS_EMBUTIDOS__, cache));
    } else {
      const r = await fetch('data/actividades.json', { cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      appState.publicados = await r.json();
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
  appState.dados = rascunho ? JSON.parse(rascunho) : structuredClone(appState.publicados);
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
      ${e.tipo === 'externa' ? campo('Declaração de conflitos de interesse', e.declaracaoConflitos ? 'Registada' : 'Por registar') : ''}
      ${campo('Enfermaria', esc(e.enfermaria))}
      ${campo('Médico responsável', esc(e.responsavel))}
      ${campo('Local', esc(e.local))}
      ${campo('Ligação', e.ligacao ? ligacaoSegura(e.ligacao, e.ligacao) : '')}
      ${campo('Pontos-chave / Resumo', esc(e.resumo).replace(/\n/g, '<br>'))}
      ${campo('Anexos', (e.anexos || []).map((a) => ligacaoSegura(a.url, a.nome || a.url)).join('<br>'))}
      ${campo('Notas', esc(e.notas).replace(/\n/g, '<br>'))}
    </dl>
    ${appState.edicao ? `<div class="estado-rapido" role="group" aria-label="Alterar estado rapidamente"><span>Estado:</span>${Object.entries(ESTADOS).map(([k, v]) => `<button type="button" class="btn" data-estado-rapido="${k}" data-ev-id="${esc(e.id)}" aria-pressed="${e.estado === k}">${v}</button>`).join('')}</div>` : ''}
    <div class="accoes">
      <button class="btn" data-anuncio="${esc(e.id)}">${icone('message-circle', 14)}Copiar anúncio</button>
      ${mostrarPedido ? `<button class="btn" data-pedir-tema="${esc(e.id)}">${icone('mail', 14)}Pedir tema</button>` : ''}
      <button class="btn" data-qr-ev="${esc(e.id)}">${icone('qr', 14)}QR / Cartaz</button>
      <button class="btn" data-copiar-ev="${esc(e.id)}">${icone('copy', 14)}Ligação</button>
      <button class="btn" data-ics-um="${esc(e.id)}">${icone('calendar', 14)}Calendário</button>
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
      ${htmlDatalist('dl-oradores-rapido', unicosOrdenados([...(appState.dados.equipa || []).map((m) => m.nome), ...appState.dados.eventos.flatMap((x) => (x.oradores || []).map((o) => o.nome))]))}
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
    ...(appState.dados.equipa || []).map((m) => m.nome),
    ...appState.dados.eventos.flatMap((x) => (x.oradores || []).map((o) => o.nome)),
  ]);
  const dlModeradores = unicosOrdenados([
    ...(appState.dados.equipa || []).map((m) => m.nome),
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
        <label class="linha"><input type="checkbox" name="declaracaoConflitos" ${e.declaracaoConflitos ? 'checked' : ''}> Declaração de conflitos de interesse registada</label>
      </div>
      <div class="largo so-tipo" data-so="visita" style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <label>Sector (enfermaria)<select name="enfermaria"><option value="">—</option>${ENFERMARIAS.map((en) => `<option ${en === e.enfermaria ? 'selected' : ''}>${en}</option>`).join('')}</select></label>
        <label>Médico responsável<input name="responsavel" value="${esc(e.responsavel)}"></label>
      </div>
      <fieldset class="pdf-grupo largo" style="margin:0"><legend>Áreas temáticas (tags para o Arquivo e Estatísticas)</legend>
        <div class="chips">${TAGS_TEMATICAS.map((tg) => `<label class="chip"><input type="checkbox" name="tag" value="${esc(tg)}" ${tagsSel.has(tg) ? 'checked' : ''}>${esc(tg)}</label>`).join('')}</div>
      </fieldset>
      <label class="largo">Pontos-chave / Resumo educativo (sem dados de doentes)<textarea name="resumo" placeholder="Mensagens principais a reter, guidelines citadas…">${esc(e.resumo || '')}</textarea></label>
      <div class="largo linhas-dinamicas" data-lista="anexos"><label>Anexos (apresentação, bibliografia)</label>${(e.anexos || []).map(linhaAnexo).join('')}
        <button type="button" class="btn" data-acrescentar="anexo">+ Anexo</button></div>
      <label class="largo">Notas internas / logísticas<textarea name="notas">${esc(e.notas)}</textarea></label>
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
  const tags = fd.getAll('tag').map(String).filter(Boolean);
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
  if (tags.length) e.tags = tags;
  const resumo = (fd.get('resumo') || '').trim();
  if (resumo) e.resumo = resumo;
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
  if (id) {
    const trocou = orig.tipo === 'externa' && e.tipo === 'externa' && orig.data !== e.data && trocar;
    if (!trocou && (orig.data !== e.data || orig.tipo !== e.tipo)) registarRemovida(appState.dados.configuracao, orig);
    lista = lista.map((x) => (x.id === idFinal ? { id: idFinal, ...e } : x));
  } else {
    idFinal = `${e.tipo}-${e.data}-${Date.now().toString(36)}`;
    lista = [...lista, { id: idFinal, ...e }];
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
  const ano = anoPorDefeito();
  const { atribuicoes } = distribuirRotacao(appState.dados.eventos, ano, ['1-D', '2-A', '2-C', 'UCIMI'], hojeIso());
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">${icone('x', 16)}</button>
    <h2 id="dialogo-titulo">Distribuir sectores automaticamente</h2>
    <p style="color:var(--suave);margin-top:0">Atribui de forma equilibrada as sessões clínicas futuras ainda sem sector responsável (ordem 1-D, 2-A, 2-C, UCIMI).</p>
    <form data-form-rotacao>
      <label>Ano<select name="ano" id="rot-ano">${anos().map((a) => `<option value="${a}" ${a === ano ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
      <div id="rot-preview" style="margin-top:12px">
        ${atribuicoes.length
          ? `<p><b>${atribuicoes.length}</b> sessão(ões) serão atribuídas:</p><ul class="diff-lista">${atribuicoes.slice(0, 14).map((x) => `<li><span class="diff-tag add">${esc(x.setor)}</span><span>${esc(fmtLonga(x.data))}</span></li>`).join('')}</ul>${atribuicoes.length > 14 ? `<p class="vazio">E mais ${atribuicoes.length - 14}.</p>` : ''}`
          : '<p class="vazio">Não há sessões clínicas futuras sem sector neste ano.</p>'}
      </div>
      <div class="accoes"><button type="button" class="btn" data-fechar>Cancelar</button><button class="btn btn-primario" ${atribuicoes.length ? '' : 'disabled'}>Aplicar distribuição</button></div>
    </form>`);
  $('#rot-ano', dialogo)?.addEventListener('change', (ev) => {
    const a = Number(ev.target.value);
    const { atribuicoes: atr } = distribuirRotacao(appState.dados.eventos, a, ['1-D', '2-A', '2-C', 'UCIMI'], hojeIso());
    $('#rot-preview', dialogo).innerHTML = atr.length
      ? `<p><b>${atr.length}</b> sessão(ões) serão atribuídas:</p><ul class="diff-lista">${atr.slice(0, 14).map((x) => `<li><span class="diff-tag add">${esc(x.setor)}</span><span>${esc(fmtLonga(x.data))}</span></li>`).join('')}</ul>${atr.length > 14 ? `<p class="vazio">E mais ${atr.length - 14}.</p>` : ''}`
      : '<p class="vazio">Não há sessões clínicas futuras sem sector neste ano.</p>';
    dialogo.querySelector('[data-form-rotacao] .btn-primario').disabled = !atr.length;
  });
}

function abrirEquipaEDuplicados() {
  const equipa = appState.dados.equipa || [];
  const grupos = detetarNomesSemelhantes(appState.dados.eventos);
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">${icone('x', 16)}</button>
    <h2 id="dialogo-titulo">Directório de equipa e unificação</h2>
    <p style="color:var(--suave);margin-top:0">O directório preenche automaticamente o grau ao escolher um orador no formulário.</p>
    <h4>Membros (${equipa.length})</h4>
    <ul class="lista" style="max-height:180px;overflow-y:auto">
      ${equipa.map((m, i) => `<li style="display:flex;align-items:center;gap:8px;padding:6px 0"><span><b>${esc(m.nome)}</b>${m.grau ? ` <span class="etiqueta">${esc(m.grau)}</span>` : ''}${m.setor ? ` <small class="vazio" style="font-style:normal">· ${esc(m.setor)}</small>` : ''}</span><span style="flex:1"></span><button type="button" class="btn btn-perigo btn-mini" data-remover-membro="${i}">✕</button></li>`).join('') || '<li class="vazio">Nenhum membro registado.</li>'}
    </ul>
    <form class="barra" data-form-membro style="margin-top:8px">
      <input name="nome" placeholder="Nome completo" required style="flex:1;min-width:140px">
      <select name="grau"><option value="">Grau…</option>${GRAUS.map((g) => `<option>${g}</option>`).join('')}</select>
      <select name="setor"><option value="">Sector…</option>${SETORES.filter((s) => s !== 'Outro').map((s) => `<option>${s}</option>`).join('')}</select>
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
    const part = sessoesDoParticipante(appState.dados.eventos, meta.valor, vista.anoEstat);
    listaEvs = part.todas.map((x) => x.evento);
    sub = `${part.todas.length} participação(ões): ${part.apresentacoes} como orador · ${part.moderacoes} como moderador.`;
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
    { rotulo: 'Ir para Definições', sub: 'Tema, cores, letra e o meu sector', acao: () => { location.hash = 'definicoes'; } },
    { rotulo: 'Copiar resumo da semana (WhatsApp)', sub: 'Texto formatado com a agenda semanal', acao: async () => { const { inicio, fim } = inicioFimSemanaActual(); await copiarTexto(formatarResumoSemana(appState.dados.eventos, inicio, fim, BASE_PUBLICA), 'Resumo da semana copiado.'); } },
    { rotulo: 'Alternar tema claro / escuro', sub: `Actual: ${modoEfectivo()}`, acao: () => { aparencia.tema = modoEfectivo() === 'escuro' ? 'claro' : 'escuro'; guardarOpcao(CHAVE_TEMA, aparencia.tema); aplicarAparencia(); avisar(`Tema ${aparencia.tema}.`); } },
    { rotulo: 'Exportar lista / calendário em PDF', sub: 'Escolher meses e tipos', acao: () => abrirPdf('') },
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
      const novos = await r.json();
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
  else if (s === 'definicoes') renderDefinicoes(VERSAO_APP, DATA_VERSAO);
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
  vista.sep = SEPARADORES.includes(h) ? h : 'inicio';
  vista.sub = vista.sep === 'definicoes' && sub === 'acerca' ? 'acerca' : '';
  if (vista.sep === 'edicao' && !appState.edicao) vista.sep = 'inicio';
  vista.estado = vista.pesquisa = vista.tag = '';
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
    const lista = appState.dados.eventos.map((x) => (x.id === d.evId ? { ...x, estado: d.estadoRapido } : x));
    guardar(lista, `Estado actualizado para «${ESTADOS[d.estadoRapido]}».`);
    return mostrarDetalhe(d.evId);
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
  if (d.removerMembro !== undefined) {
    const eq = [...(appState.dados.equipa || [])];
    eq.splice(Number(d.removerMembro), 1);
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
  if (d.acrescentar) return t.insertAdjacentHTML('beforebegin', d.acrescentar === 'orador' ? linhaOrador() : linhaAnexo());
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
  const candidato = { ...orig, data: novaData };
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
  if ('importar' in t.dataset && t.files[0]) {
    t.files[0].text().then((txt) => {
      try {
        const novo = JSON.parse(txt);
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
    return copiarTexto(`Actividades Formativas e Científicas\n${texto}`, 'Informação técnica copiada.');
  }
  appState.edicao = !appState.edicao;
  try { localStorage.setItem(CHAVE_EDICAO, appState.edicao ? '1' : '0'); } catch { /* ignora */ }
  if (appState.edicao && haRascunho()) {
    try {
      const parsed = JSON.parse(localStorage.getItem(CHAVE_RASCUNHO));
      if (validarDados(parsed).length === 0) appState.dados = garantirConfiguracao(parsed);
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
        vista.calData = vista.calModo === 'mes' ? new Date(c.getFullYear(), c.getMonth() + n, 1, 12) : somarDias(c, 7 * n);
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
    const upd = { ...orig, titulo: f.titulo.value.trim(), estado: f.estado.value };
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
        upd.oradores = [{ nome, grau: orig.oradores?.[0]?.grau || '' }, ...resto];
      } else {
        const membro = (appState.dados.equipa || []).find((m) => m.nome.trim().toLocaleLowerCase('pt-PT') === nome.toLocaleLowerCase('pt-PT'));
        upd.oradores = [{ nome, grau: membro?.grau || '' }, ...resto];
      }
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
    const ano = Number(f.ano.value);
    const { eventos, atribuicoes } = distribuirRotacao(appState.dados.eventos, ano, ['1-D', '2-A', '2-C', 'UCIMI'], hojeIso());
    dialogo.close();
    return guardar(eventos, `${atribuicoes.length} sessão(ões) atribuída(s) com rotação equilibrada.`);
  }
  if ('formMembro' in f.dataset) {
    const nome = f.nome.value.trim();
    if (!nome) return;
    const eq = [...(appState.dados.equipa || []), { nome, grau: f.grau.value, setor: f.setor.value }];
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
    const lembrar = f.lembrar.checked;
    if (!haRascunho()) return avisar('Não há alterações por publicar.');
    try { localStorage.setItem(CHAVE_GITHUB, JSON.stringify({ repo: g.repo, ramo: g.ramo, caminho: g.caminho })); } catch { /* ignora */ }
    if (!g.token) return avisar('Indique o token de acesso.');
    const b = f.querySelector('button[type="submit"]');
    b.disabled = true;
    b.textContent = 'A publicar…';
    try {
      await publicarGithub(g, nota);
      try {
        sessionStorage.setItem(CHAVE_TOKEN_SESSAO, g.token);
        if (lembrar) localStorage.setItem(CHAVE_GITHUB, JSON.stringify({ repo: g.repo, ramo: g.ramo, caminho: g.caminho, token: g.token }));
      } catch { /* ignora */ }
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
  } catch { /* ignora */ }
}

async function actualizarOnline() {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(`${URL_PUBLICADOS}?_=${Date.now()}`, { cache: 'no-store', signal: ctl.signal });
    clearTimeout(t);
    if (!r.ok) return;
    const novos = await r.json();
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
$('#rodape-copyright').textContent = `© ${DATA_VERSAO.slice(0, 4)} Luís Santos Pinheiro`;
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
  if (window.__DADOS_EMBUTIDOS__) actualizarOnline();
  else window.addEventListener('focus', () => verificarDadosNovosPwa());
  if (window.__TAURI__ || window.__DADOS_EMBUTIDOS__) verificarActualizacaoApp();
});
