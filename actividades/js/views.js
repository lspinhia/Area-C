// Vistas principais da aplicação: Início, Calendário, Tipos, Arquivo Científico, Estatísticas, Edição, Definições e Modo Ecrã (Kiosk).
import {
  TIPOS, ENFERMARIAS, AREAS, SETORES, ESTADOS, TAGS_TEMATICAS, responsavel, iso, deIso, somarDias, pad,
  resumoAlteracoes, diferencasEvento, ordenar, urlSegura, slugSector, correspondePesquisa,
  coberturaCurricular, normalizarCoi, COI_CAMPOS, formatarUrlReferencia, bloqueiosNaData,
  prontidaoEvento, sessoesDoParticipante, equidadeEquipa,
} from './regras.js';
import { tituloEvento } from './ics.js';
import { qrSvg } from './qr.js';
import { icone } from './icons.js';
import {
  appState, vista, main, $, esc, ligacaoSegura, anos, anoPorDefeito, feriadosMapa,
  hojeIso, fmt, fmtCurta, fmtLonga, fmtMes, fmtDiaMes, nomeMes, DIAS, minutos,
  inicioSemana, contagem, itemLista, oradoresTexto, respTexto, nomeCurto, estiloResp, linhaResp,
  cor, etiquetaEstado, eDoMeuSector, textoContagemDias, estadoEmDireto, etiquetaProntidao,
  haRascunho, eventosFiltrados, eventosDoMesSemDuplicar, urlIcs, urlIcsSector, urlIcsTema, urlManual, BASE_PUBLICA,
  TIPOS_SESSAO, CHAVE_BASE, TEMAS, ESQUEMAS, FONTES, aparencia, modoEfectivo, fonteInstalada, iconeAppUrl,
  unicosOrdenados, equipaActiva, HISTORICO_VERSOES,
} from './state.js';
import { configGithub } from './github.js';

// --- Alertas ------------------------------------------------------------------
function proximasAreaC() {
  const hoje = hojeIso();
  return [
    ['mensal', 'Sessão do Serviço'],
    ['caml', 'Sessão do CAML'],
  ].map(([tipo, nome]) => {
    const e = appState.dados.eventos.find((x) => x.tipo === tipo && x.areaResponsavel === 'Área C' && x.data >= hoje && x.estado !== 'cancelada');
    return e
      ? { e, info: true, t: `Próxima ${nome} atribuída à Área C: ${fmtLonga(e.data)}, ${e.inicio}${e.titulo ? ' — ' + e.titulo : ''}.` }
      : { info: true, t: `Próxima ${nome} atribuída à Área C: ainda não definida.` };
  });
}

export function alertas() {
  const hoje = hojeIso();
  const limite = iso(somarDias(new Date(), 30));
  const fer = feriadosMapa();
  const lista = [];
  const activos = appState.dados.eventos.filter((e) => e.estado !== 'cancelada');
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
  const porDia = new Map();
  for (const e of activos) if (e.data >= hoje) porDia.set(e.data, [...(porDia.get(e.data) || []), e]);
  for (const [, evs] of porDia)
    for (let i = 0; i < evs.length; i++)
      for (let j = i + 1; j < evs.length; j++)
        if (evs[i].inicio < evs[j].fim && evs[j].inicio < evs[i].fim)
          lista.push({ e: evs[i], t: `Sobreposição em ${fmtCurta(evs[i].data)}: ${tituloEvento(evs[i])} e ${tituloEvento(evs[j])}.` });
  const porActualizar = activos.filter((e) => e.data < hoje && e.estado === 'planeada');
  if (porActualizar.length) {
    lista.push({
      e: porActualizar[porActualizar.length - 1],
      fecharPassadas: true,
      t: `${porActualizar.length} actividade(s) passada(s) ainda com o estado «Planeada».`,
    });
  }
  return [...proximasAreaC(), ...lista];
}

// --- Início -------------------------------------------------------------------
export function renderInicio() {
  const hoje = hojeIso();
  const fim = iso(somarDias(new Date(), 7));
  const fim60 = iso(somarDias(new Date(), 60));
  const agoraMin = new Date().getHours() * 60 + new Date().getMinutes();
  const proximaSessao =
    appState.dados.eventos.find((e) => e.data === hoje && e.estado !== 'cancelada' && minutos(e.fim) > agoraMin) ||
    appState.dados.eventos.find((e) => e.data > hoje && e.estado !== 'cancelada');
  const proximaMeuSector = appState.meuSector
    ? appState.dados.eventos.find((e) => e.data >= hoje && e.estado !== 'cancelada' && eDoMeuSector(e))
    : null;
  let proximas = appState.dados.eventos.filter((e) => e.data >= hoje && e.data <= fim);
  let tituloProx = 'Próximos 7 dias';
  if (!proximas.length) {
    proximas = appState.dados.eventos.filter((e) => e.data >= hoje && e.estado !== 'cancelada').slice(0, 6);
    tituloProx = 'Próximas actividades';
  }
  const ano = anoPorDefeito();
  const doAno = appState.dados.eventos.filter((e) => e.data.startsWith(String(ano)));
  const c = contagem(doAno);
  const prox60 = appState.dados.eventos.filter((e) => e.data >= hoje && e.data <= fim60 && e.estado !== 'cancelada' && e.tipo !== 'visita');
  const prontas60 = prox60.filter((e) => e.titulo && (e.oradores || []).length).length;
  const pctProntas = prox60.length ? Math.round((100 * prontas60) / prox60.length) : null;
  const al = alertas();
  const passadasPlaneadas = appState.dados.eventos.filter((e) => e.estado === 'planeada' && e.data < hoje).length;
  const dir = proximaSessao ? estadoEmDireto(proximaSessao) : null;

  const destaqueHtml = proximaSessao
    ? `<section class="destaque-prox ${dir?.estado === 'agora' ? 'ao-vivo' : ''}" style="--c:${cor(proximaSessao)}">
        <div class="destaque-data" aria-label="${esc(fmtLonga(proximaSessao.data))}, ${esc(proximaSessao.inicio)}">
          <b>${esc(fmtDiaMes(proximaSessao.data))}</b>
          <small>${esc(fmt(proximaSessao.data, { weekday: 'short' }).replace('.', ''))} · ${esc(proximaSessao.inicio)}</small>
        </div>
        <div class="destaque-corpo">
          <div class="destaque-prox-topo">
            ${dir?.estado === 'agora'
              ? `<span class="em-direto"><span class="em-direto-ponto" aria-hidden="true"></span>${esc(dir.texto)}</span>`
              : dir?.estado === 'breve'
                ? `<span class="contagem em-breve">${icone('clock', 13)}${esc(dir.texto)}</span>`
                : `<span class="contagem">${esc(textoContagemDias(proximaSessao.data))}</span>`}
            <span class="detalhe-tipo" style="--c:${cor(proximaSessao)}"><i class="ponto" style="--c:${cor(proximaSessao)}"></i>${esc(TIPOS[proximaSessao.tipo].nome)}</span>
            ${responsavel(proximaSessao)?.valor ? `<span class="etiqueta area" style="${estiloResp(proximaSessao)}">${esc(responsavel(proximaSessao).valor)}</span>` : ''}
            ${etiquetaProntidao(proximaSessao)}
          </div>
          <h2>${esc(proximaSessao.titulo || (proximaSessao.tipo === 'visita' ? 'Visita clínica' : 'Tema por definir'))}</h2>
          <p class="meta cap">${esc(fmtLonga(proximaSessao.data))}, ${esc(proximaSessao.inicio)}–${esc(proximaSessao.fim)}${oradoresTexto(proximaSessao) ? ' · ' + esc(oradoresTexto(proximaSessao)) : ''}${proximaSessao.local ? ' · ' + esc(proximaSessao.local) : ''}</p>
          ${(proximaSessao.tags || []).length ? `<div class="tags-inline">${proximaSessao.tags.map((tg) => `<span class="tag-pill">${esc(tg)}</span>`).join('')}</div>` : ''}
          <div class="barra">
            ${proximaSessao.ligacao && urlSegura(proximaSessao.ligacao)
              ? `<a class="btn btn-primario" href="${esc(proximaSessao.ligacao)}" target="_blank" rel="noopener noreferrer">${icone('video', 15)}Entrar na videoconferência</a>`
              : `<button class="btn btn-primario" data-ev="${esc(proximaSessao.id)}">Ver detalhes</button>`}
            <button class="btn" data-anuncio="${esc(proximaSessao.id)}">${icone('message-circle', 15)}Copiar anúncio</button>
            <button class="btn" data-ics-um="${esc(proximaSessao.id)}">${icone('calendar', 15)}Adicionar ao calendário</button>
            <button class="btn" data-resumo-semana>${icone('share', 15)}Resumo da semana</button>
            ${proximaSessao.ligacao && urlSegura(proximaSessao.ligacao) ? `<button class="btn" data-ev="${esc(proximaSessao.id)}">Detalhes</button>` : ''}
          </div>
        </div>
      </section>`
    : '';

  const meuSectorHtml = appState.meuSector
    ? `<div class="meu-sector-faixa">
        <span><b>O meu sector (${esc(appState.meuSector)}):</b> ${proximaMeuSector ? `próxima sessão em <span class="cap">${esc(fmtLonga(proximaMeuSector.data))}</span> (${esc(TIPOS[proximaMeuSector.tipo].curto)}${proximaMeuSector.titulo ? ' — ' + esc(proximaMeuSector.titulo) : ''}).` : 'sem próximas sessões agendadas.'}</span>
        <div class="barra" style="margin:0">
          ${proximaMeuSector ? `<button class="btn" data-ev="${esc(proximaMeuSector.id)}">Ver sessão</button>` : ''}
          <button class="btn" data-copiar="${esc(urlIcsSector(appState.meuSector))}" title="Feed .ics filtrado para ${esc(appState.meuSector)} + sessões gerais">${icone('copy', 14)}Feed ${esc(appState.meuSector)}</button>
          <a class="btn" href="${esc(urlIcsSector(appState.meuSector).replace(/^https?:/, 'webcal:'))}">${icone('calendar', 14)}Subscrever</a>
        </div>
      </div>`
    : '';

  const partPerfil = appState.meuPerfil
    ? sessoesDoParticipante(appState.dados.eventos, appState.meuPerfil, null, appState.dados.equipa)
    : null;
  const proximaPerfil = partPerfil
    ? partPerfil.todas.find((x) => x.evento.data >= hoje)
    : null;
  const nomePerfilExib = partPerfil?.membro?.nome || appState.meuPerfil;
  const meuPerfilHtml = appState.meuPerfil
    ? `<div class="meu-sector-faixa">
        <span>${icone('user', 14)} <b>O meu perfil (${esc(nomePerfilExib)}):</b> ${proximaPerfil ? `próxima participação (${esc(proximaPerfil.papeis.join(' / '))}) em <span class="cap">${esc(fmtLonga(proximaPerfil.evento.data))}</span> (${esc(TIPOS[proximaPerfil.evento.tipo].curto)}${proximaPerfil.evento.titulo ? ' — ' + esc(proximaPerfil.evento.titulo) : ''}).` : 'sem próximas apresentações ou moderações agendadas.'}</span>
        <div class="barra" style="margin:0">
          ${proximaPerfil ? `<button class="btn" data-ev="${esc(proximaPerfil.evento.id)}">Ver sessão</button>` : ''}
          <button class="btn" data-ics-perfil>${icone('calendar', 14)}O meu .ics</button>
          <button class="btn" data-pdf-orador="${esc(nomePerfilExib)}">${icone('printer', 14)}Portefólio PDF</button>
        </div>
      </div>`
    : '';

  main.innerHTML = `
    <div class="hero-wrap ${appState.heroCompacto ? 'compacto' : ''}">
      ${appState.heroCompacto ? '' : `
      <picture class="hero">
        <source media="(max-width: 700px)" srcset="img/area-cool-1x1.webp">
        <img src="img/area-cool-banner.webp" alt="Área Cool — Serviço de Medicina Interna, Área C" width="1800" height="641" fetchpriority="high">
      </picture>`}
      <button type="button" class="btn-hero-toggle" data-toggle-hero title="${appState.heroCompacto ? 'Mostrar banner' : 'Minimizar banner'}">
        ${icone(appState.heroCompacto ? 'eye' : 'eye-off', 14)}<span>${appState.heroCompacto ? 'Mostrar banner' : 'Minimizar banner'}</span>
      </button>
    </div>
    ${destaqueHtml}
    ${meuPerfilHtml}
    ${meuSectorHtml}
    <div class="indicadores">
      <div class="indicador"><b>${c.total - c.cancelada}</b><span>Actividades previstas em ${ano}</span></div>
      <div class="indicador"><b>${c.realizada}</b><span>Realizadas</span></div>
      <div class="indicador"><b>${c.cancelada + c.adiada}</b><span>Canceladas ou adiadas</span></div>
      <div class="indicador"><b>${c.taxa === null ? '—' : c.taxa + '%'}</b><span>Taxa de realização</span>${c.taxa !== null ? `<div class="progresso" aria-hidden="true"><div class="progresso-barra" style="width:${c.taxa}%"></div></div>` : ''}</div>
      <div class="indicador ${prontas60 < prox60.length ? 'indicador-clicavel" data-abrir-por-preparar tabindex="0" role="button" title="Ver sessões por preparar (<100%)' : ''}"><b>${prox60.length ? `${prontas60}/${prox60.length}` : '—'}</b><span>Preparadas (próx. 60 dias)${prontas60 < prox60.length ? ' · ver' : ''}</span>${pctProntas !== null ? `<div class="progresso" aria-hidden="true"><div class="progresso-barra" style="width:${pctProntas}%"></div></div>` : ''}</div>
    </div>
    <div class="grelha">
      <section class="cartao"><h3>${tituloProx}</h3>
        ${proximas.length ? `<ul class="lista">${proximas.map((e) => itemLista(e)).join('')}</ul>` : '<p class="vazio">Sem actividades agendadas.</p>'}
      </section>
      <section class="cartao">
        <div class="cartao-topo">
          <h3>Alertas (${al.length})</h3>
          ${appState.edicao && passadasPlaneadas ? `<button type="button" class="btn btn-mini" data-abrir-fechar-passadas>${icone('check', 13)}Fechar passadas (${passadasPlaneadas})</button>` : ''}
        </div>
        ${al.length ? `<ul class="lista alertas">${al.slice(0, 14).map((a) => {
          const acaoAttr = a.fecharPassadas && appState.edicao
            ? 'data-abrir-fechar-passadas tabindex="0" role="button"'
            : a.e
              ? `data-ev="${esc(a.e.id)}" tabindex="0" role="button"`
              : '';
          return `<li class="${a.info ? 'info' : ''} ${acaoAttr ? 'clicavel' : ''}" ${acaoAttr}>${a.info ? icone('info', 15, 'ico-alerta info') : icone('alert', 15, 'ico-alerta')}<span>${esc(a.t)}</span></li>`;
        }).join('')}</ul>${al.length > 14 ? `<p class="vazio">E mais ${al.length - 14}.</p>` : ''}` : '<p class="vazio">Sem alertas.</p>'}
      </section>
      <section class="cartao"><h3>Por tipo de actividade em ${ano}</h3>
        <table><thead><tr><th>Tipo</th><th class="num">Previstas</th><th class="num">Realizadas</th></tr></thead><tbody>
        ${TIPOS_SESSAO.map((t) => {
          const ct = contagem(doAno.filter((e) => e.tipo === t));
          return `<tr class="clicavel" data-ir="${t}" tabindex="0" role="button"><td><i class="ponto" style="--c:${TIPOS[t].cor}"></i>${esc(TIPOS[t].curto)}</td><td class="num">${ct.total - ct.cancelada}</td><td class="num">${ct.realizada}</td></tr>`;
        }).join('')}
        </tbody></table>
      </section>
      <section class="cartao"><h3>Subscrever o calendário</h3>
        <div class="qr-caixa">
          ${qrSvg(BASE_PUBLICA, { tamanhoPx: 108, rotulo: 'Código QR para abrir a aplicação no telemóvel' })}
          <div class="qr-caixa-info">
            <p>Acrescente as actividades ao Outlook, ao Google Calendar ou ao telemóvel (lembrete automático de 30 min).</p>
            <input readonly value="${esc(urlIcs())}" style="width:100%" aria-label="Endereço do calendário">
          </div>
        </div>
        <div class="barra" style="margin:0">
          <button class="btn" data-copiar="${esc(urlIcs())}">${icone('copy', 14)}Copiar endereço</button>
          <a class="btn" href="${esc(urlIcs().replace(/^https?:/, 'webcal:'))}">${icone('calendar', 14)}Subscrever</a>
          <button class="btn" data-ics-todas>${icone('download', 14)}.ics</button>
          <a class="btn" href="#kiosk">${icone('tv', 14)}Modo Ecrã</a>
        </div>
      </section>
    </div>`;
}

// --- Calendário ---------------------------------------------------------------
function legenda() {
  return `<div class="legenda">${TIPOS_SESSAO.map((t) => `<span><i class="ponto" style="--c:${TIPOS[t].cor}"></i>${esc(TIPOS[t].nome)}</span>`).join('')}<span>▨ Feriado</span>${appState.edicao ? '<span>↔ Arraste uma sessão para mudar de dia</span>' : ''}</div>`;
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

function vistaMes(movel) {
  const d = vista.calData;
  const primeiro = new Date(d.getFullYear(), d.getMonth(), 1, 12);
  let dia = inicioSemana(primeiro);
  const fer = feriadosMapa();
  const evs = eventosFiltrados();
  const porDia = new Map();
  for (const e of evs) porDia.set(e.data, [...(porDia.get(e.data) || []), e]);
  const hoje = hojeIso();
  let html = '<div class="mes cal-swipe">' + DIAS.map((n) => `<div class="dsem">${n}</div>`).join('');
  for (let i = 0; i < 42; i++) {
    const s = iso(dia);
    const fora = dia.getMonth() !== d.getMonth();
    if (i === 35 && fora) break;
    const f = fer.get(s);
    const bls = bloqueiosNaData(appState.dados.configuracao?.bloqueios, s);
    const blTodos = bls.filter((b) => !b.ambito || b.ambito === 'todos');
    const sel = movel && vista.diaSel === s ? 'seleccionado' : '';
    const btnAdd = !movel && appState.edicao ? `<button type="button" class="btn-dia-novo" data-novo data-data="${s}" aria-label="Nova actividade em ${esc(fmtLonga(s))}" title="Nova actividade neste dia">+</button>` : '';
    html += `<div class="dia ${fora ? 'fora' : ''} ${f && !f.facultativo ? 'feriado' : ''} ${blTodos.length ? 'bloqueio' : ''} ${s === hoje ? 'hoje' : ''} ${sel}" data-drop-data="${s}" ${movel ? `data-dia="${s}" tabindex="0" role="button" aria-label="${esc(fmtLonga(s))}"` : ''}>
      <div class="dia-topo"><span class="num-dia">${dia.getDate()}</span>${btnAdd}</div>
      ${f ? `<span class="nome-feriado">${esc(f.nome.replace(/ \(.*\)/, ''))}</span>` : ''}
      ${!movel && bls.length ? `<span class="nome-bloqueio" title="${esc(bls.map((b) => `${b.nome}${b.alvo ? ' (' + b.alvo + ')' : ''}`).join(', '))}">${esc(bls[0].nome || 'Bloqueio')}</span>` : ''}
      ${(porDia.get(s) || []).map((e) => movel
        ? `<span class="evento-chip ${e.estado === 'cancelada' ? 'cancelado' : ''} ${eDoMeuSector(e) ? 'meu-sector-destaque' : ''}" style="--c:${cor(e)}" aria-hidden="true"></span>`
        : `<button class="evento-chip ${e.estado === 'cancelada' ? 'cancelado' : ''} ${eDoMeuSector(e) ? 'meu-sector-destaque' : ''} ${appState.edicao ? 'arrastavel' : ''}" ${appState.edicao ? `draggable="true" data-drag-id="${esc(e.id)}"` : ''} style="--c:${cor(e)}" data-ev="${esc(e.id)}" title="${esc(tituloEvento(e))}">${esc(e.inicio)} ${esc(nomeCurto(e))}${linhaResp(e)}</button>`).join('')}
    </div>`;
    dia = somarDias(dia, 1);
  }
  html += '</div>';
  if (movel) html += '<div id="dia-seleccionado" style="margin-top:12px"></div><p class="vazio">Toque num dia para ver as actividades (ou deslize para mudar de mês).</p>';
  return html + legenda();
}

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
  const ALT = 48;
  const fer = feriadosMapa();
  const hoje = hojeIso();
  let html = `<div class="semana cal-swipe" style="--ndias:${mostrar.length}"><div class="cab"></div>`;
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
    const colunas = [];
    const pos = new Map();
    for (const e of doDia) {
      let c = colunas.findIndex((fimCol) => fimCol <= e.inicio);
      if (c === -1) c = colunas.push('') - 1;
      colunas[c] = e.fim;
      pos.set(e.id, c);
    }
    const n = Math.max(1, colunas.length);
    html += `<div class="coluna ${f && !f.facultativo ? 'feriado' : ''}" data-drop-data="${s}" style="height:${(hFim - hIni) * ALT}px">`;
    if (s === hoje) {
      const agora = new Date();
      const minAgora = agora.getHours() * 60 + agora.getMinutes();
      if (minAgora >= hIni * 60 && minAgora <= hFim * 60) {
        html += `<div class="agora-linha" style="top:${((minAgora - hIni * 60) / 60) * ALT}px" aria-hidden="true"></div>`;
      }
    }
    for (const e of doDia) {
      const top = ((minutos(e.inicio) - hIni * 60) / 60) * ALT;
      const alt = Math.max(22, ((minutos(e.fim) - minutos(e.inicio)) / 60) * ALT - 2);
      const c = pos.get(e.id);
      html += `<button class="bloco ${e.estado === 'cancelada' ? 'cancelado' : ''} ${eDoMeuSector(e) ? 'meu-sector-destaque' : ''} ${appState.edicao ? 'arrastavel' : ''}" ${appState.edicao ? `draggable="true" data-drag-id="${esc(e.id)}"` : ''} data-ev="${esc(e.id)}" style="--c:${cor(e)};top:${top}px;height:${alt}px;left:calc(${(100 / n) * c}% + 2px);right:auto;width:calc(${100 / n}% - 4px)">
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
  let html = '<div class="agenda cartao cal-swipe">';
  for (let i = 0; i < 7; i++) {
    const s = iso(somarDias(ini, i));
    const doDia = evs.filter((e) => e.data === s);
    const f = fer.get(s);
    if (!doDia.length && i > 4) continue;
    html += `<div class="dia-agenda"><h3 class="cap">${esc(fmt(s, { weekday: 'long', day: 'numeric', month: 'long' }))}${f ? ` <span class="etiqueta">${esc(f.nome)}</span>` : ''}</h3>
      ${doDia.length ? `<ul class="lista">${doDia.map((e) => itemLista(e, false)).join('')}</ul>` : '<p class="vazio" style="margin:0">Sem actividades.</p>'}</div>`;
  }
  return html + '</div>' + legenda();
}

function vistaAno() {
  const ano = vista.calData.getFullYear();
  const fer = feriadosMapa();
  const evs = eventosFiltrados().filter((e) => e.data.startsWith(`${ano}-`));
  const porDia = new Map();
  for (const e of evs) porDia.set(e.data, [...(porDia.get(e.data) || []), e]);
  const hoje = hojeIso();
  const letras = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
  let html = '<div class="cal-ano-grelha">';
  for (let m = 0; m < 12; m++) {
    const primeiro = new Date(ano, m, 1, 12);
    const ultimo = new Date(ano, m + 1, 0, 12);
    const offset = (primeiro.getDay() + 6) % 7;
    const totalMes = evs.filter((e) => Number(e.data.slice(5, 7)) - 1 === m && e.estado !== 'cancelada').length;
    html += `<section class="cal-ano-mes">
      <div class="cal-ano-cab"><button type="button" class="cal-ano-titulo" data-ir-mes="${ano}-${pad(m + 1)}">${esc(nomeMes(ano, m))}</button><small class="vazio" style="font-style:normal">${totalMes}</small></div>
      <div class="cal-ano-dias">${letras.map((l) => `<span class="cal-ano-dsem">${l}</span>`).join('')}`;
    for (let i = 0; i < offset; i++) html += '<span class="cal-ano-dia vazio-dia"></span>';
    for (let d = 1; d <= ultimo.getDate(); d++) {
      const s = `${ano}-${pad(m + 1)}-${pad(d)}`;
      const f = fer.get(s);
      const bls = bloqueiosNaData(appState.dados.configuracao?.bloqueios, s);
      const doDia = porDia.get(s) || [];
      const cls = [
        'cal-ano-dia',
        f && !f.facultativo ? 'feriado' : '',
        bls.some((b) => !b.ambito || b.ambito === 'todos') ? 'bloqueio' : '',
        s === hoje ? 'hoje' : '',
        doDia.length ? 'com-ev' : '',
      ].filter(Boolean).join(' ');
      const tip = [
        f ? f.nome : '',
        ...bls.map((b) => `Bloqueio: ${b.nome}`),
        ...doDia.map((e) => `${e.inicio} ${tituloEvento(e)}`),
      ].filter(Boolean).join(' · ');
      const pts = doDia.length ? `<span class="cal-ano-pontos">${doDia.slice(0, 4).map((e) => `<i style="--c:${cor(e)}"></i>`).join('')}</span>` : '';
      html += doDia.length
        ? `<button type="button" class="${cls}" data-dia-ano="${s}" title="${esc(tip)}"><span>${d}</span>${pts}</button>`
        : `<span class="${cls}" title="${esc(tip)}"><span>${d}</span></span>`;
    }
    html += '</div></section>';
  }
  return html + '</div>' + legenda();
}

export function renderCalendario() {
  const movel = window.innerWidth < 700;
  const mesValor = `${vista.calData.getFullYear()}-${pad(vista.calData.getMonth() + 1)}`;
  const titulo =
    vista.calModo === 'ano'
      ? String(vista.calData.getFullYear())
      : vista.calModo === 'mes'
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
      <button class="btn" data-nav="-1" aria-label="Anterior">${icone('chevron-left', 16)}</button>
      <button class="btn" data-nav="0">Hoje</button>
      <button class="btn" data-nav="1" aria-label="Seguinte">${icone('chevron-right', 16)}</button>
      <h2 class="cap" style="margin:0 8px">${esc(titulo)}</h2>
      <input type="month" value="${mesValor}" data-mes-salto aria-label="Ir para o mês" title="Ir para o mês">
      <span class="espaco"></span>
      <button class="btn" data-modo="semana" aria-pressed="${vista.calModo === 'semana'}">Semana</button>
      <button class="btn" data-modo="mes" aria-pressed="${vista.calModo === 'mes'}">Mês</button>
      <button class="btn" data-modo="ano" aria-pressed="${vista.calModo === 'ano'}">${icone('grid', 14)}Ano</button>
      <button class="btn" data-resumo-semana>${icone('message-circle', 14)}<span class="ocultar-movel">Resumo semanal</span></button>
      <button class="btn" data-exportar-md>${icone('file-text', 14)}<span class="ocultar-movel">Markdown</span></button>
      <button class="btn" data-ics-filtro>${icone('download', 14)}.ics</button>
      <button class="btn" data-pdf>${icone('printer', 14)}PDF</button>
      ${appState.edicao ? `<button class="btn btn-primario" data-novo>${icone('plus', 14)}Nova</button>` : ''}
    </div>
    <div class="barra">
      ${chips}
      <span class="espaco"></span>
      ${appState.meuSector ? `<button class="btn" data-cal-meu-sector aria-pressed="${vista.calResp === appState.meuSector}">Só ${esc(appState.meuSector)}</button>` : ''}
      <label class="ocultar-movel">Sector/Área <select data-campo-vista="calResp">${opcoesResp.map((v) => `<option value="${v}" ${vista.calResp === v ? 'selected' : ''}>${v || 'Todos'}</option>`).join('')}</select></label>
    </div>
    ${vista.calModo === 'ano' ? vistaAno() : vista.calModo === 'mes' ? vistaMes(movel) : movel ? vistaAgenda() : vistaSemana()}
  `;
}

// --- Separadores por tipo -----------------------------------------------------
export function renderTipo(tipo) {
  const t = TIPOS[tipo];
  const doAnoTodos = appState.dados.eventos.filter((e) => e.tipo === tipo && e.data.startsWith(String(vista.ano)));
  const doAno = vista.resp.size ? doAnoTodos.filter((e) => vista.resp.has(responsavel(e)?.bruto)) : doAnoTodos;
  const c = contagem(doAno);
  const q = vista.pesquisa.trim();
  const hoje = hojeIso();
  const lista = doAno.filter(
    (e) =>
      (!vista.estado || e.estado === vista.estado) &&
      (!vista.tag || (e.tags || []).includes(vista.tag)) &&
      (!vista.soPorPreparar || (e.estado !== 'cancelada' && e.estado !== 'realizada' && e.data >= hoje && prontidaoEvento(e).pct < 100)) &&
      (!q || correspondePesquisa(e, q)),
  );
  const mult = vista.ordenarDir === 'desc' ? -1 : 1;
  lista.sort((a, b) => {
    const col = vista.ordenarCol || 'data';
    if (col === 'titulo') return mult * String(a.titulo || '').localeCompare(String(b.titulo || ''), 'pt-PT') || ordenar(a, b);
    if (col === 'orador') return mult * oradoresTexto(a).localeCompare(oradoresTexto(b), 'pt-PT') || ordenar(a, b);
    if (col === 'resp') {
      const ra = tipo === 'externa' ? a.patrocinador || '' : respTexto(a);
      const rb = tipo === 'externa' ? b.patrocinador || '' : respTexto(b);
      return mult * ra.localeCompare(rb, 'pt-PT') || ordenar(a, b);
    }
    if (col === 'estado') return mult * String(ESTADOS[a.estado] || a.estado).localeCompare(String(ESTADOS[b.estado] || b.estado), 'pt-PT') || ordenar(a, b);
    return mult * ordenar(a, b);
  });
  const thOrd = (col, rotulo, cls = '') => {
    const activa = (vista.ordenarCol || 'data') === col;
    const seta = activa ? (vista.ordenarDir === 'desc' ? ' ▼' : ' ▲') : '';
    return `<th class="${cls}"><button type="button" class="ord-btn ${activa ? 'activa' : ''}" data-ordenar="${col}">${esc(rotulo)}${seta}</button></th>`;
  };
  const mobileSwitcher = `<div class="mobile-tipo-nav" role="tablist" aria-label="Tipos de sessão">${TIPOS_SESSAO.map(
    (k) => `<a href="#${k}" role="tab" aria-selected="${k === tipo}" class="${k === tipo ? 'sel' : ''}"><i class="ponto" style="--c:${TIPOS[k].cor}"></i>${esc(TIPOS[k].curto)}</a>`,
  ).join('')}</div>`;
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
    ${mobileSwitcher}
    <div class="cabecalho-sep">
      <div><h2><i class="ponto" style="--c:${t.cor}"></i>${esc(t.nome)}</h2><p>${esc(t.descricao)}</p></div>
      <div class="barra" style="margin:0">
        ${appState.edicao ? `<button class="btn btn-primario" data-novo="${tipo}">${icone('plus', 14)}Nova</button>` : ''}
        <button class="btn" data-ics-tipo="${tipo}">${icone('download', 14)}.ics</button>
        <button class="btn" data-pdf="${tipo}">${icone('printer', 14)}PDF</button>
        <button class="btn" data-copiar="${esc(urlIcs(tipo))}" title="Endereço para subscrever apenas este tipo">${icone('copy', 14)}Subscrição</button>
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
      <label class="ocultar-movel">Área temática <select data-campo-vista="tag"><option value="">Todas</option>${TAGS_TEMATICAS.map((tg) => `<option value="${esc(tg)}" ${tg === vista.tag ? 'selected' : ''}>${esc(tg)}</option>`).join('')}</select></label>
      <button type="button" class="btn" data-toggle-por-preparar aria-pressed="${vista.soPorPreparar}">${icone('filter', 14)}Por preparar</button>
      <input type="search" placeholder="Pesquisar tema, orador…" value="${esc(vista.pesquisa)}" data-campo-vista="pesquisa" aria-label="Pesquisar">
    </div>
    <div class="cartao tabela-envolvente">
      ${lista.length ? `<table><thead><tr>${thOrd('data', 'Data')}<th>Hora</th>${thOrd('titulo', 'Tema')}${tipo !== 'visita' ? thOrd('orador', 'Orador(es)') : ''}${colExtra.map((h, i) => {
        const cls = tipo !== 'externa' && tipo !== 'visita' && !responsavel({ tipo }) && i === 0 ? 'ocultar-movel' : responsavel({ tipo }) && i === 1 ? 'ocultar-movel' : '';
        return i === 0 && (tipo === 'externa' || tipo === 'visita' || responsavel({ tipo })) ? thOrd('resp', h, cls) : `<th class="${cls}">${h}</th>`;
      }).join('')}${thOrd('estado', 'Estado')}${appState.edicao ? '<th></th>' : ''}</tr></thead><tbody>
        ${lista.map((e) => `<tr class="clicavel" data-ev="${esc(e.id)}" tabindex="0" role="button" style="${estiloResp(e)}">
          <td style="white-space:nowrap">${esc(fmtCurta(e.data))}</td>
          <td>${esc(e.inicio)}</td>
          <td>${esc(e.titulo) || '<span class="vazio">—</span>'}${etiquetaProntidao(e) ? ' ' + etiquetaProntidao(e) : ''}${(e.tags || []).length ? `<div class="tags-mini">${e.tags.slice(0, 3).map((tg) => `<span>${esc(tg)}</span>`).join('')}</div>` : ''}</td>
          ${tipo !== 'visita' ? `<td>${esc(oradoresTexto(e)) || '<span class="vazio">—</span>'}</td>` : ''}
          ${celExtra(e)}
          <td>${etiquetaEstado(e)}</td>
          ${appState.edicao ? `<td class="td-acc"><button type="button" class="btn-icone" data-edicao-rapida="${esc(e.id)}" title="Edição rápida" aria-label="Edição rápida">${icone('edit', 14)}</button></td>` : ''}
        </tr>`).join('')}
      </tbody></table>` : `<p class="vazio">${tipo === 'caml' || tipo === 'visita' ? 'Ainda não há registos. Estas actividades são introduzidas manualmente no modo de edição.' : 'Sem resultados.'}</p>`}
    </div>`;
}

// --- Arquivo Científico -------------------------------------------------------
export function renderArquivo() {
  const q = vista.arquivoQ.trim();
  const comConteudo = appState.dados.eventos.filter(
    (e) => e.estado !== 'cancelada' && (e.titulo || e.resumo || e.objectivos || (e.mensagensChave || []).length || (e.referencias || []).length || (e.tags || []).length || (e.anexos || []).length),
  );
  const comRefs = comConteudo.filter((e) => (e.referencias || []).length || (e.mensagensChave || []).length).length;
  const filtrados = comConteudo
    .filter((e) => {
      if (vista.arquivoAno && !e.data.startsWith(String(vista.arquivoAno))) return false;
      if (vista.arquivoTag && !(e.tags || []).includes(vista.arquivoTag)) return false;
      if (q && !correspondePesquisa(e, q)) return false;
      return true;
    })
    .sort((a, b) => b.data.localeCompare(a.data));

  const contTags = new Map();
  for (const e of comConteudo) for (const tg of e.tags || []) contTags.set(tg, (contTags.get(tg) || 0) + 1);
  const tagsOrdenadas = [...new Set([...contTags.keys(), ...TAGS_TEMATICAS])];

  main.innerHTML = `
    <div class="cabecalho-sep">
      <div><h2>${icone('book', 20)} Arquivo Científico</h2><p>Repositório pesquisável com objectivos, mensagens-chave, referências DOI/PubMed, áreas temáticas e anexos (${comConteudo.length} sessão(ões)${comRefs ? ` · ${comRefs} com referências/take-home` : ''}).</p></div>
    </div>
    <div class="barra">
      <input type="search" placeholder="Pesquisar tema, ponto-chave, orador, anexo…" value="${esc(vista.arquivoQ)}" data-campo-vista="arquivoQ" style="flex:1;min-width:220px" aria-label="Pesquisar no arquivo">
      <label>Ano <select data-campo-vista="arquivoAno"><option value="">Todos</option>${anos().map((a) => `<option value="${a}" ${String(a) === String(vista.arquivoAno) ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
      ${vista.arquivoTag ? `<button type="button" class="btn" data-arquivo-tag="">Limpar etiqueta</button>` : ''}
    </div>
    <div class="legenda-resp" style="margin-bottom:14px">
      ${tagsOrdenadas.filter((tg) => contTags.get(tg) || vista.arquivoTag === tg).map((tg) => `<button type="button" class="${vista.arquivoTag === tg ? 'sel' : ''}" style="--rc:var(--primaria)" data-arquivo-tag="${esc(tg)}" aria-pressed="${vista.arquivoTag === tg}">${esc(tg)}<small>${contTags.get(tg) || 0}</small></button>`).join('') || '<span class="vazio">Ainda não existem etiquetas atribuídas às sessões. No modo de edição, adicione «Áreas temáticas» e «Pontos-chave» às sessões.</span>'}
    </div>
    ${filtrados.length
      ? `<div class="grelha arquivo-grelha">${filtrados.map((e) => `
          <article class="cartao arquivo-card" style="--c:${cor(e)}">
            <div class="arquivo-topo">
              <span class="detalhe-tipo" style="--c:${cor(e)}"><i class="ponto" style="--c:${cor(e)}"></i>${esc(TIPOS[e.tipo].curto)}</span>
              <span class="vazio" style="font-style:normal;font-size:.82rem">${esc(fmtCurta(e.data))}</span>
            </div>
            <h3>${esc(e.titulo || 'Sessão sem título')}</h3>
            ${oradoresTexto(e) ? `<p class="arquivo-meta">${esc(oradoresTexto(e))}${e.moderador ? ` · Moderação: ${esc(e.moderador)}` : ''}</p>` : ''}
            ${e.objectivos ? `<p class="arquivo-resumo"><b>Objectivos:</b> ${esc(e.objectivos)}</p>` : ''}
            ${(e.mensagensChave || []).length ? `<ul class="takehome-lista">${e.mensagensChave.slice(0, 4).map((m) => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}
            ${e.resumo ? `<p class="arquivo-resumo">${esc(e.resumo)}</p>` : ''}
            ${(e.referencias || []).length ? `<div class="ref-lista">${e.referencias.map((rf) => {
              const u = formatarUrlReferencia(rf);
              const rot = rf.titulo || rf.doi || rf.url || 'Referência';
              return u ? `<a class="ref-pill" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${icone('external-link', 11)}${esc(rot)}</a>` : `<span class="tag-pill">${esc(rot)}</span>`;
            }).join('')}</div>` : ''}
            ${(e.tags || []).length ? `<div class="tags-inline">${e.tags.map((tg) => `<span class="tag-pill">${esc(tg)}</span>`).join('')}</div>` : ''}
            ${(e.anexos || []).length ? `<div class="arquivo-anexos">${e.anexos.map((a) => `<span class="anexo-link">${icone('external-link', 12)}${ligacaoSegura(a.url, a.nome || a.url)}</span>`).join('')}</div>` : ''}
            <div class="barra" style="margin:10px 0 0">
              <button type="button" class="btn btn-mini" data-ev="${esc(e.id)}">Ver sessão</button>
              <button type="button" class="btn btn-mini" data-qr-ev="${esc(e.id)}">${icone('qr', 13)}QR</button>
            </div>
          </article>`).join('')}</div>`
      : `<div class="cartao"><p class="vazio">${comConteudo.length ? 'Nenhuma sessão corresponde à pesquisa.' : 'Ainda não há sessões com tema, resumo ou anexos preenchidos.'}</p></div>`}`;
}

// --- Estatísticas -------------------------------------------------------------
export function renderEstatisticas() {
  const ano = vista.anoEstat;
  const doAno = appState.dados.eventos.filter((e) => e.data.startsWith(String(ano)));
  const linhas = TIPOS_SESSAO.map((t) => [t, contagem(doAno.filter((e) => e.tipo === t))]);
  const tot = contagem(doAno);
  const anoAnt = ano - 1;
  const doAnoAnt = appState.dados.eventos.filter((e) => e.data.startsWith(String(anoAnt)));
  const temComparacao = doAnoAnt.length > 0;
  const totAnt = contagem(doAnoAnt);

  const shareInternos = (evs) => {
    let totO = 0, intO = 0;
    for (const e of evs.filter((x) => x.estado !== 'cancelada')) {
      for (const o of e.oradores || []) {
        if (!o?.nome) continue;
        totO++;
        if (/interno/i.test(o.grau || '')) intO++;
      }
    }
    return totO ? Math.round((100 * intO) / totO) : null;
  };
  const intAtual = shareInternos(doAno);
  const intAnt = shareInternos(doAnoAnt);

  // Barras mensais empilhadas
  const W = 720, H = 240, mL = 28, mB = 22, mT = 10;
  const meses = eventosDoMesSemDuplicar(ano);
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
    const totalMes = m.reduce((a, b) => a + b, 0);
    const nomeCompleto = nomeMes(ano, i);
    m.forEach((v, j) => {
      if (!v) return;
      const h = v * escala;
      y -= h;
      svg += `<rect class="clicavel" data-estat-mes="${i}" tabindex="0" role="button" aria-label="${esc(nomeCompleto)}: ${totalMes} actividade(s)" x="${mL + i * larg + larg * 0.18}" y="${y}" width="${larg * 0.64}" height="${h - 1}" fill="${TIPOS[TIPOS_SESSAO[j]].cor}" rx="2"><title>${TIPOS[TIPOS_SESSAO[j]].curto}: ${v} (clique para ver a lista)</title></rect>`;
    });
    const nome = new Intl.DateTimeFormat('pt-PT', { month: 'short' }).format(new Date(ano, i, 1)).replace('.', '');
    svg += `<text x="${mL + i * larg + larg / 2}" y="${H - 6}" text-anchor="middle">${nome}</text>`;
  });
  svg += '</svg>';

  const oradores = new Map();
  const graus = new Map();
  const tagsMapa = new Map();
  for (const e of doAno.filter((x) => x.estado !== 'cancelada')) {
    for (const o of e.oradores || []) {
      if (!o.nome) continue;
      oradores.set(o.nome, (oradores.get(o.nome) || 0) + 1);
      graus.set(o.grau || 'Não indicado', (graus.get(o.grau || 'Não indicado') || 0) + 1);
    }
    for (const tg of e.tags || []) if (tg) tagsMapa.set(tg, (tagsMapa.get(tg) || 0) + 1);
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
  const coiResumo = new Map();
  for (const e of doAno.filter((x) => x.tipo === 'externa' && x.estado !== 'cancelada')) {
    if (e.patrocinador) patrocinadores.set(e.patrocinador, (patrocinadores.get(e.patrocinador) || 0) + 1);
    const pat = String(e.patrocinador || '').trim() || 'Por indicar';
    const coi = normalizarCoi(e);
    const feitos = COI_CAMPOS.filter(([k]) => coi[k]).length;
    const cur = coiResumo.get(pat) || { total: 0, completas: 0, itens: 0 };
    cur.total++;
    cur.itens += feitos;
    if (feitos === COI_CAMPOS.length) cur.completas++;
    coiResumo.set(pat, cur);
  }
  const cob = coberturaCurricular(doAno, ano);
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

  const deltaTxt = (atual, ant, suf = '') => {
    if (atual === null || ant === null) return '';
    const d = atual - ant;
    if (d === 0) return `<small class="delta">= igual a ${anoAnt}</small>`;
    return `<small class="delta ${d > 0 ? 'pos' : 'neg'}">${d > 0 ? '+' : ''}${d}${suf} vs. ${anoAnt}</small>`;
  };

  main.innerHTML = `
    <div class="cabecalho-sep">
      <div><h2>Estatísticas e relatório</h2><p>Clique numa barra do gráfico ou das listas para consultar as sessões correspondentes.</p></div>
      <div class="barra" style="margin:0">
        <label>Ano <select data-campo-vista="anoEstat">${anos().map((a) => `<option ${a === ano ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
        <button class="btn btn-primario" data-relatorio-anual="${ano}">${icone('printer', 14)}Relatório Anual (PDF)</button>
        <button class="btn" data-csv>${icone('download', 14)}Excel (CSV)</button>
        <button class="btn" data-exportar-md>${icone('file-text', 14)}Markdown</button>
        <button class="btn" data-pdf-orador-escolher>${icone('users', 14)}Por orador (PDF)</button>
        <button class="btn" data-pdf>${icone('calendar', 14)}Lista/Calendário (PDF)</button>
      </div>
    </div>
    ${temComparacao ? `
      <div class="indicadores">
        <div class="indicador"><b>${tot.total - tot.cancelada}</b><span>Previstas em ${ano}</span>${deltaTxt(tot.total - tot.cancelada, totAnt.total - totAnt.cancelada)}</div>
        <div class="indicador"><b>${tot.realizada}</b><span>Realizadas</span>${deltaTxt(tot.realizada, totAnt.realizada)}</div>
        <div class="indicador"><b>${tot.taxa === null ? '—' : tot.taxa + '%'}</b><span>Taxa de realização</span>${deltaTxt(tot.taxa, totAnt.taxa, ' pp')}</div>
        <div class="indicador"><b>${intAtual === null ? '—' : intAtual + '%'}</b><span>Participação de internos</span>${deltaTxt(intAtual, intAnt, ' pp')}</div>
      </div>` : ''}
    <div class="grelha">
      <section class="cartao" style="grid-column:1/-1"><h3>Resumo por tipo de actividade — ${ano}</h3>
        <div class="tabela-envolvente"><table><thead><tr><th>Tipo</th><th class="num">Total</th><th class="num">Planeadas</th><th class="num">Realizadas</th><th class="num">Adiadas</th><th class="num">Canceladas</th><th class="num">Taxa de realização</th></tr></thead><tbody>
        ${linhas.map(([t, c]) => `<tr><td><i class="ponto" style="--c:${TIPOS[t].cor}"></i>${esc(TIPOS[t].nome)}</td><td class="num">${c.total}</td><td class="num">${c.planeada}</td><td class="num">${c.realizada}</td><td class="num">${c.adiada}</td><td class="num">${c.cancelada}</td><td class="num">${c.taxa === null ? '—' : c.taxa + '%'}</td></tr>`).join('')}
        <tr><th>Total</th><th class="num">${tot.total}</th><th class="num">${tot.planeada}</th><th class="num">${tot.realizada}</th><th class="num">${tot.adiada}</th><th class="num">${tot.cancelada}</th><th class="num">${tot.taxa === null ? '—' : tot.taxa + '%'}</th></tr>
        </tbody></table></div>
      </section>
      <section class="cartao grafico" style="grid-column:1/-1"><h3>Actividades previstas por mês</h3>${svg}${legenda()}</section>
      <section class="cartao"><h3>Rotação por sector (Sessão Clínica)</h3><p style="margin-top:0;color:var(--suave);font-size:.9rem">${esc(rotacaoMsg)}</p>${barrasH(new Map(setoresRotacao), 'setor')}</section>
      <section class="cartao"><h3>Cobertura curricular (${cob.pct}%)</h3>
        <p style="margin-top:0;color:var(--suave);font-size:.85rem">${cob.cobertos.length} de ${cob.cobertos.length + cob.lacunas.length} domínios essenciais de Medicina Interna abordados em ${ano}.</p>
        ${barrasH(tagsMapa, 'tag')}
        ${cob.lacunas.length ? `<div style="margin-top:10px"><small style="color:var(--suave);font-weight:600">Domínios sem sessões em ${ano}:</small><div class="lacuna-grelha">${cob.lacunas.map((lg) => appState.edicao ? `<button type="button" class="lacuna-pill" data-novo="clinica" data-tag="${esc(lg)}" title="Criar sessão com este domínio">+ ${esc(lg)}</button>` : `<span class="lacuna-pill">${esc(lg)}</span>`).join('')}</div></div>` : '<p style="color:var(--ok);font-size:.85rem;margin-top:8px">Todos os domínios essenciais estão cobertos neste ano!</p>'}
      </section>
      <section class="cartao"><h3>Transparência de patrocínios &amp; COI</h3>
        ${coiResumo.size ? `<div class="tabela-envolvente"><table><thead><tr><th>Patrocinador</th><th class="num">Sessões</th><th class="num">COI completa</th><th class="num">Checklist</th></tr></thead><tbody>${[...coiResumo.entries()].sort((a, b) => b[1].total - a[1].total).map(([p, st]) => `<tr><td>${esc(p)}</td><td class="num">${st.total}</td><td class="num">${st.completas}/${st.total}</td><td class="num">${st.itens}/${st.total * COI_CAMPOS.length}</td></tr>`).join('')}</tbody></table></div>` : '<p class="vazio">Sem sessões externas registadas neste ano.</p>'}
      </section>
      <section class="cartao"><h3>Sessões por orador</h3><p style="margin-top:0;color:var(--suave);font-size:.82rem">Clique num nome para ver todas as participações (como orador e moderador).</p>${barrasH(oradores, 'orador')}</section>
      <section class="cartao"><h3>Intervenções por grau do orador</h3>${barrasH(graus, '')}</section>
      <section class="cartao"><h3>Sessões externas por patrocinador</h3>${barrasH(patrocinadores, 'patrocinador')}</section>
      <section class="cartao"><h3>Sessões clínicas por sector responsável</h3>${barrasH(setores, 'setor')}</section>
      <section class="cartao"><h3>Sessões mensais por área responsável</h3>${barrasH(areas, 'area')}</section>
      <section class="cartao"><h3>Sessões do CAML por área responsável</h3>${barrasH(areasCaml, 'caml')}</section>
      <section class="cartao"><h3>Visitas clínicas realizadas por enfermaria</h3>${barrasH(visitas, 'visita')}</section>
      ${(() => {
        const eq = equidadeEquipa(doAno, appState.dados.equipa, ano);
        if (!eq.lista.length) return '';
        const maxEq = Math.max(1, ...eq.lista.map((x) => x.total));
        return `<section class="cartao" style="grid-column:1/-1"><h3>Equidade da equipa (${eq.lista.length} membro(s) activo(s))</h3>
          <p style="margin-top:0;color:var(--suave);font-size:.85rem">${eq.semParticipacao ? `${eq.semParticipacao} membro(s) activo(s) ainda sem apresentações nem moderações em ${ano}.` : `Todos os membros activos têm pelo menos uma participação em ${ano}.`} Ordenado de menor para maior carga.</p>
          ${eq.lista.map((x) => `<button type="button" class="barra-h clicavel" data-estat-filtro="orador" data-estat-valor="${esc(x.nome)}"><span>${esc(x.nome)}${x.setor ? ` <small class="vazio" style="font-style:normal">(${esc(x.setor)})</small>` : ''}${x.total === 0 ? ' <span class="eq-zero">0</span>' : ''}</span><span class="trilho"><span class="enchimento" style="display:block;width:${(100 * x.total) / maxEq}%"></span></span><span title="${x.apresentacoes} orador · ${x.moderacoes} moderador">${x.total}</span></button>`).join('')}
        </section>`;
      })()}
    </div>`;
}

// --- Edição -------------------------------------------------------------------
export function renderEdicao() {
  if (!appState.edicao) {
    main.innerHTML = '<div class="cartao"><p>Active o modo de edição nas Definições (roda dentada, no fim dos separadores).</p></div>';
    return;
  }
  const g = configGithub();
  const cfg = appState.dados.configuracao;
  let baseRasc = null;
  try { baseRasc = JSON.parse(localStorage.getItem(CHAVE_BASE) || 'null'); } catch { baseRasc = null; }
  const refBase = baseRasc || appState.publicados;
  const diff = haRascunho() ? resumoAlteracoes(refBase, appState.dados) : null;
  const totalDiff = diff ? diff.adicionadas.length + diff.alteradas.length + diff.eliminadas.length : 0;
  const mapaBase = new Map((refBase?.eventos || []).map((x) => [x.id, x]));
  const passadasPlaneadas = appState.dados.eventos.filter((e) => e.estado === 'planeada' && e.data < hojeIso()).length;

  const htmlDiff = diff
    ? totalDiff || diff.configAlterada || diff.equipaAlterada
      ? `<p style="margin:8px 0 4px;font-size:.9rem"><b>+${diff.adicionadas.length}</b> nova(s) · <b>~${diff.alteradas.length}</b> alterada(s) · <b>-${diff.eliminadas.length}</b> eliminada(s)${diff.configAlterada ? ' · configuração alterada' : ''}${diff.equipaAlterada ? ' · directório de equipa alterado' : ''}</p>
         <ul class="diff-lista">
           ${diff.adicionadas.slice(0, 12).map((e) => `<li class="clicavel" data-ev="${esc(e.id)}"><span class="diff-tag add">+ Nova</span><span>${esc(fmtCurta(e.data))} · ${esc(tituloEvento(e))}</span></li>`).join('')}
           ${diff.alteradas.slice(0, 12).map((e) => {
             const campos = diferencasEvento(mapaBase.get(e.id), e);
             return `<li class="diff-item-mod"><div class="diff-mod-topo clicavel" data-ev="${esc(e.id)}"><span class="diff-tag mod">~ Edição</span><span>${esc(fmtCurta(e.data))} · ${esc(tituloEvento(e))}</span></div>${campos.length ? `<div class="diff-campos">${campos.map((c) => `<div><b>${esc(c.campo)}:</b> <del>${esc(c.antes)}</del> → <ins>${esc(c.depois)}</ins></div>`).join('')}</div>` : ''}</li>`;
           }).join('')}
           ${diff.eliminadas.slice(0, 12).map((e) => `<li><span class="diff-tag del">- Removida</span><span>${esc(fmtCurta(e.data))} · ${esc(tituloEvento(e))}</span></li>`).join('')}
         </ul>`
      : '<p class="vazio" style="margin:6px 0 0">Sem diferenças face à base publicada.</p>'
    : '';

  const htmlHist = appState.historicoGithub.length
    ? `<ul class="diff-lista" style="margin-top:8px">${appState.historicoGithub.map((c) => `
        <li>
          <code style="font-size:.76rem">${esc(c.curto)}</code>
          <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(c.mensagem)}">${esc(c.mensagem)}<br><small class="vazio" style="font-style:normal">${esc(c.data ? new Date(c.data).toLocaleString('pt-PT') : '')}</small></span>
          <button type="button" class="btn btn-mini" data-restaurar-sha="${esc(c.sha)}">Restaurar</button>
        </li>`).join('')}</ul>`
    : '';

  main.innerHTML = `
    <div class="cabecalho-sep"><div><h2>Edição dos dados</h2>
      <p>As alterações ficam guardadas neste dispositivo até serem publicadas. A página pública só muda depois de publicar.</p></div></div>
    <div class="grelha">
      <section class="cartao"><h3>Estado e alterações por publicar</h3>
        <p>${haRascunho() ? '<b>Há alterações locais por publicar.</b>' : 'Sem alterações locais: está a ver os dados publicados.'}</p>
        <p>${appState.dados.eventos.length} actividades no total · ${(appState.dados.equipa || []).length} membro(s) no directório.</p>
        <div class="barra">
          <button class="btn btn-primario" data-novo>${icone('plus', 14)}Nova actividade</button>
          ${appState.pilhaDesfazer.length ? `<button class="btn" data-desfazer>${icone('undo', 14)}Anular última (${appState.pilhaDesfazer.length})</button>` : ''}
          <button class="btn" data-exportar-json>${icone('download', 14)}Exportar JSON</button>
          <label class="btn" style="cursor:pointer">${icone('upload', 14)}Importar JSON<input type="file" accept="application/json,.json" data-importar hidden></label>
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
          <label class="largo">Nota de publicação (opcional)<input name="nota" placeholder="Ex.: Programa de Março actualizado"></label>
          <label class="largo">Token de acesso pessoal<input name="token" type="password" autocomplete="off" value="" placeholder="${g.token ? 'Token guardado (deixe em branco para manter)' : 'github_pat_…'}"></label>
          ${g.token ? `<p class="largo" style="margin:-6px 0 0;font-size:.8rem;color:var(--ok)">${g.lembrar ? 'Token guardado neste dispositivo.' : 'Token activo nesta sessão (apaga-se ao fechar o navegador).'}</p>` : ''}
          <label class="linha largo"><input type="checkbox" name="lembrar" ${g.lembrar ? 'checked' : ''}> Lembrar o token neste dispositivo (não use em computadores partilhados)</label>
          <div class="largo modo-pub">
            <label class="chip"><input type="radio" name="modoPub" value="direto" checked>Publicar directamente (<code>${esc(g.ramo)}</code>)</label>
            <label class="chip"><input type="radio" name="modoPub" value="pr">Submeter como proposta (Pull Request)</label>
          </div>
          <p class="largo vazio" style="margin:-4px 0 0;font-style:normal;font-size:.78rem">O modo proposta cria um ramo e um Pull Request para revisão (requer permissão <i>Pull requests: Read and write</i> no token).</p>
          <div class="largo" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <button type="button" class="ligacao-btn" data-esquecer-token>Esquecer o token</button>
            <button type="button" class="btn btn-mini" data-carregar-historico>${icone('history', 14)}Ver histórico de publicações</button>
          </div>
          <div class="accoes largo" style="margin:0"><button type="submit" class="btn btn-primario" ${haRascunho() ? '' : 'disabled'}>Publicar alterações</button></div>
        </form>
        ${htmlHist}
      </section>
      <section class="cartao"><h3>Ferramentas de coordenação</h3>
        <p>Automatize tarefas recorrentes e mantenha as estatísticas limpas.</p>
        <div class="ferramentas-lista">
          <button type="button" class="btn" data-abrir-fechar-passadas>${icone('check', 15)}Fechar sessões passadas em bloco${passadasPlaneadas ? ` (${passadasPlaneadas})` : ''}</button>
          <button type="button" class="btn" data-abrir-rotacao>${icone('sparkles', 15)}Rotação inteligente 2.0 (sectores / áreas)</button>
          <button type="button" class="btn" data-abrir-equipa>${icone('users', 15)}Directório de equipa e unificar nomes</button>
        </div>
      </section>
      <section class="cartao"><h3>Congressos e indisponibilidades</h3>
        <p>Bloqueios usados como alerta no formulário e ignorados automaticamente pela rotação inteligente.</p>
        <ul class="lista">${(cfg.bloqueios || []).map((b, i) => `<li style="padding:6px 0;display:flex;gap:8px;align-items:center;font-size:.86rem"><span><b>${esc(b.nome || 'Bloqueio')}</b> · ${esc(fmtCurta(b.inicio))} – ${esc(fmtCurta(b.fim))}<br><small class="vazio" style="font-style:normal">${b.ambito === 'todos' ? 'Toda a Área C' : b.ambito === 'sector' ? `Sector/Área: ${esc(b.alvo)}` : `Membro: ${esc(b.alvo)}`}</small></span><span style="flex:1"></span><button class="btn btn-perigo btn-mini" data-remover-bloqueio="${i}" aria-label="Remover">✕</button></li>`).join('') || '<li class="vazio">Nenhum bloqueio registado.</li>'}</ul>
        <form data-form-bloqueio class="formulario" style="margin-top:8px">
          <label>Início<input type="date" name="inicio" required></label>
          <label>Fim<input type="date" name="fim" required></label>
          <label class="largo">Descrição (ex.: Congresso Nacional MI)<input name="nome" required placeholder="CNMI, ESC, férias…"></label>
          <label>Âmbito<select name="ambito"><option value="todos">Toda a Área C</option><option value="sector">Sector / Área</option><option value="membro">Membro da equipa</option></select></label>
          <label>Alvo (se aplicável)<input name="alvo" list="dl-bloqueio-alvos" placeholder="Ex.: 1-D, Área C ou nome"></label>
          <datalist id="dl-bloqueio-alvos">${[...SETORES.filter((s) => s !== 'Outro'), ...AREAS.filter((a) => a !== 'Outro'), ...(appState.dados.equipa || []).map((m) => m.nome)].map((v) => `<option value="${esc(v)}">`).join('')}</datalist>
          <div class="largo"><button type="submit" class="btn">Acrescentar bloqueio</button></div>
        </form>
      </section>
      <section class="cartao"><h3>Gerar sessões periódicas</h3>
        <p>Cria as sessões clínicas (terças-feiras), externas (2.ª terça-feira) e mensais (última sexta-feira) de um ano, excluindo feriados nacionais, o 13 de Junho e os períodos de pausa. Não duplica sessões já existentes.</p>
        <div class="barra"><input type="number" min="2000" max="2100" value="${Math.max(...anos()) + (appState.dados.eventos.some((e) => e.data.startsWith(String(Math.max(...anos())))) ? 1 : 0)}" data-ano-gerar style="width:110px" aria-label="Ano a gerar"><button class="btn" data-gerar>Gerar</button></div>
        ${(cfg.datasRemovidas || []).length ? `
          <details class="removidas-detalhe">
            <summary>Datas excluídas da geração automática (${cfg.datasRemovidas.length})</summary>
            <p class="vazio" style="margin:6px 0">Sessões apagadas ou movidas ficam aqui para não voltarem a ser criadas ao regerar um ano.</p>
            <ul class="lista" style="max-height:170px;overflow-y:auto">
              ${cfg.datasRemovidas.slice().sort().map((ent) => {
                const [tp, dt] = ent.split('|');
                return `<li style="padding:4px 0;display:flex;align-items:center;gap:8px;font-size:.86rem"><span><b>${esc(TIPOS[tp]?.curto || tp)}</b> · ${esc(fmtCurta(dt))}</span><span style="flex:1"></span><button type="button" class="btn btn-mini" data-restaurar-removida="${esc(ent)}">Permitir regerar</button></li>`;
              }).join('')}
            </ul>
            <div class="barra" style="margin:8px 0 0"><button type="button" class="btn btn-mini btn-perigo" data-limpar-removidas>Limpar todas</button></div>
          </details>` : ''}
      </section>
      <section class="cartao" style="grid-column:1/-1"><h3>Horários e locais por defeito</h3>
        <p>Aplicam-se automaticamente ao criar novas actividades e ao gerar sessões periódicas de anos futuros.</p>
        <form data-form-defaults>
          <div class="defaults-grelha">
            <div class="defaults-cab"><span>Tipo</span><span>Início</span><span>Fim</span><span>Local por defeito</span></div>
            ${TIPOS_SESSAO.map((t) => {
              const h = cfg.horarios?.[t] || { inicio: '12:00', fim: '13:00' };
              const loc = cfg.localPorDefeito?.[t] || '';
              return `<div class="defaults-linha">
                <span class="defaults-tipo"><i class="ponto" style="--c:${TIPOS[t].cor}"></i>${esc(TIPOS[t].curto)}</span>
                <input type="time" name="ini-${t}" value="${esc(h.inicio)}" required aria-label="Início ${esc(TIPOS[t].curto)}">
                <input type="time" name="fim-${t}" value="${esc(h.fim)}" required aria-label="Fim ${esc(TIPOS[t].curto)}">
                <input type="text" name="loc-${t}" value="${esc(loc)}" placeholder="Local predefinido (opcional)" aria-label="Local ${esc(TIPOS[t].curto)}">
              </div>`;
            }).join('')}
          </div>
          <div class="accoes" style="justify-content:flex-start;margin-top:12px"><button type="submit" class="btn btn-primario">Guardar predefinições</button></div>
        </form>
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
          <li>Abra uma actividade (em qualquer separador ou no calendário) e escolha <b>Editar</b>; para criar uma nova, use <b>+ Nova</b>. No calendário de computador, pode também <b>arrastar uma sessão</b> para outro dia.</li>
          <li>Ao mudar ou arrastar uma <b>sessão externa</b> para outra terça-feira, a sessão clínica troca automaticamente de lugar.</li>
          <li>As <b>visitas clínicas</b> e as sessões do <b>CAML</b> são introduzidas manualmente, com o dia e a hora efectivos.</li>
          <li>Use <b>Fechar sessões passadas em bloco</b> e <b>Distribuir sectores automaticamente</b> para poupar tempo na coordenação.</li>
          <li>Para publicar, use <b>Publicar alterações</b> (token do GitHub) ou <b>Exportar JSON</b>. Se algo correr mal, pode restaurar uma versão anterior no <b>Histórico de publicações</b>.</li>
          <li><b>Não registe dados de doentes.</b> O site é público.</li>
        </ol>
      </section>
    </div>`;
}

// --- Definições ---------------------------------------------------------------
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

function htmlDefAparencia() {
  return `
    <section class="cartao"><h3>Aparência</h3>
      <p class="vazio" style="margin-top:0">As escolhas ficam guardadas neste dispositivo. O esquema de cores aplica-se aos modos claro, intermédio e escuro.</p>
      ${grupoOpcoes('Tema', 'def-tema', Object.entries(TEMAS).map(([k, v]) => [k, `<b>${icone(v.ico, 15)} ${v.nome}</b><small>${v.desc}</small>`]), aparencia.tema)}
      ${grupoOpcoes('Esquema de cores', 'def-esquema', Object.entries(ESQUEMAS).map(([k, v]) => [k, `<span class="amostra-cores" aria-hidden="true">${v.amostra.map((c) => `<i style="background:${c}"></i>`).join('')}</span><b>${v.nome}</b>`]), aparencia.esquema)}
      ${grupoOpcoes('Tipo de letra', 'def-fonte', Object.entries(FONTES).map(([k, v]) => [k, `<span class="amostra-fonte" style="font-family:var(--f-${v.f})">Actividades</span><b>${v.nome}</b><small>${v.desc}${fonteInstalada(v.teste) ? '' : ' · não instalada neste dispositivo'}</small>`]), aparencia.fonte)}
      <div class="ferramentas" style="margin-top:8px">
        <button type="button" class="btn" data-toggle-hero>${icone(appState.heroCompacto ? 'eye' : 'eye-off', 14)}${appState.heroCompacto ? 'Mostrar banner no Início' : 'Minimizar banner no Início'}</button>
        <button type="button" class="btn" data-atalhos>${icone('keyboard', 14)}Ver atalhos de teclado (?)</button>
      </div>
    </section>`;
}

function htmlDefSector() {
  const nomesPerfil = unicosOrdenados([
    ...equipaActiva().map((m) => m.nome),
    ...appState.dados.eventos.flatMap((e) => [...(e.oradores || []).map((o) => o?.nome), e.moderador]),
  ]);
  const sectorIcsHtml = appState.meuSector
    ? `<div class="meu-sector-faixa" style="margin:10px 0 0">
         <span>Calendário dedicado (<b>${esc(appState.meuSector)}</b> + Sessões Externas e Mensais):<br><code style="font-size:.8rem">${esc(urlIcsSector(appState.meuSector))}</code></span>
         <div class="barra" style="margin:0">
           <button type="button" class="btn btn-mini" data-copiar="${esc(urlIcsSector(appState.meuSector))}">${icone('copy', 13)}Copiar</button>
           <a class="btn btn-mini" href="${esc(urlIcsSector(appState.meuSector).replace(/^https?:/, 'webcal:'))}">${icone('calendar', 13)}Subscrever</a>
         </div>
       </div>`
    : '';
  return `
    <section class="cartao"><h3>O meu perfil (orador / moderador)</h3>
      <p class="vazio" style="margin-top:0">Mostra no Início a sua próxima apresentação ou moderação e permite exportar o seu calendário <code>.ics</code> e Portefólio PDF num clique.</p>
      <div class="barra" style="margin-bottom:0">
        <label style="flex:1;min-width:220px">Nome<br><select data-meu-perfil style="width:100%"><option value="">— Nenhum seleccionado —</option>${nomesPerfil.map((n) => `<option value="${esc(n)}" ${n === appState.meuPerfil ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
        ${appState.meuPerfil ? `<button type="button" class="btn" data-ics-perfil>${icone('calendar', 14)}O meu .ics</button><button type="button" class="btn" data-pdf-orador="${esc(appState.meuPerfil)}">${icone('printer', 14)}Portefólio PDF</button>` : ''}
      </div>
    </section>
    <section class="cartao" style="margin-top:16px"><h3>O meu sector</h3>
      <p class="vazio" style="margin-top:0">Destaca as sessões do seu sector no calendário, mostra a próxima sessão no Início e disponibiliza um calendário .ics personalizado.</p>
      ${grupoOpcoes('Sector preferido', 'def-meu-sector', [['', '<b>Nenhum</b><small>Ver todos por igual</small>'], ...SETORES.filter((s) => s !== 'Outro').map((s) => [s, `<b>${esc(s)}</b>`])], appState.meuSector)}
      ${sectorIcsHtml}
    </section>`;
}

function htmlDefCalendarios() {
  const tagsUsadas = [...new Set(appState.dados.eventos.filter((e) => e.estado !== 'cancelada').flatMap((e) => e.tags || []))].sort((a, b) => a.localeCompare(b, 'pt-PT'));
  return `
    <section class="cartao"><h3>Calendários .ics por sector e tema</h3>
      <p class="vazio" style="margin-top:0">Cada feed por sector inclui as sessões do sector seleccionado mais as Sessões Externas e Mensais do Serviço.</p>
      <div class="ferramentas">
        ${SETORES.filter((s) => s !== 'Outro').map((s) => `<button type="button" class="btn btn-mini" data-copiar="${esc(urlIcsSector(s))}">${icone('copy', 13)}${esc(s)}</button>`).join('')}
      </div>
      ${tagsUsadas.length ? `<details class="removidas-detalhe" open><summary>Feeds por área temática (${tagsUsadas.length})</summary><div class="ferramentas" style="margin-top:8px">${tagsUsadas.map((tg) => `<button type="button" class="btn btn-mini" data-copiar="${esc(urlIcsTema(tg))}">${icone('copy', 13)}${esc(tg)}</button>`).join('')}</div></details>` : ''}
    </section>`;
}

function htmlDefFerramentas() {
  const d = (appState.publicados || appState.dados).actualizado;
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
    <section class="cartao"><h3>Dados e ferramentas</h3>
      <p>${dadosEm} Sem dados clínicos de doentes.</p>
      <div class="ferramentas">
        <button class="btn" id="btn-modo-edicao" data-modo-edicao>${appState.edicao ? 'Sair do modo de edição' : 'Modo de edição'}</button>
        <a class="btn" href="#kiosk">${icone('tv', 14)}Modo Ecrã / Sala</a>
        <a class="btn" href="${esc(urlManual())}" target="_blank" rel="noopener">${icone('book', 14)}Manual do utilizador (PDF)</a>
        <a class="btn" href="#acerca">${icone('help-circle', 14)}Acerca e informação técnica</a>
      </div>
      ${links}
    </section>`;
}

function infoTecnica(versaoApp, dataVersao) {
  const ev = (appState.publicados || appState.dados).eventos;
  const datas = ev.map((e) => e.data).sort();
  const rasc = (() => { try { return localStorage.getItem('actividades-rascunho'); } catch { return null; } })();
  const origem = location.protocol === 'file:' ? 'Ficheiro local' : `${location.origin}${location.pathname}`;
  const publicado = (appState.publicados || appState.dados).actualizado;
  return [
    ['Aplicação', 'Área C — Actividades Formativas e Científicas (Medicina Interna, ULS Santa Maria)'],
    ['Versão', `${versaoApp} (${fmt(dataVersao, { day: 'numeric', month: 'long', year: 'numeric' })})`],
    ['Direitos de autor', `© ${dataVersao.slice(0, 4)} Luís Santos Pinheiro`],
    ['Desenvolvimento', 'Desenvolvido com o Claude Code e Google Antigravity'],
    ['Modo de execução', modoExecucao()],
    ['Endereço', origem],
    ['Dados publicados em', publicado ? new Intl.DateTimeFormat('pt-PT', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(publicado)) : '—'],
    ['Actividades', ev.length ? `${ev.length} (de ${fmt(datas[0], { day: 'numeric', month: 'short', year: 'numeric' })} a ${fmt(datas[datas.length - 1], { day: 'numeric', month: 'short', year: 'numeric' })})` : '0'],
    ['Rascunho local', rasc ? `Sim (${(rasc.length / 1024).toFixed(1)} KB)` : 'Não'],
    ['Ligação à Internet', navigator.onLine ? 'Com ligação' : 'Sem ligação'],
    ['Funcionamento sem rede', 'serviceWorker' in navigator && location.protocol !== 'file:' ? (navigator.serviceWorker.controller ? 'Activo' : 'Ainda não activo (abra a aplicação mais uma vez com Internet)') : 'Não disponível neste modo'],
    ['Caches', '…', 'ac-cache'],
    ['Armazenamento usado', '…', 'ac-armaz'],
    ['Aparência', `Tema ${TEMAS[aparencia.tema].nome.toLowerCase()} (modo ${modoEfectivo()}) · cores ${ESQUEMAS[aparencia.esquema].nome} · letra ${FONTES[aparencia.fonte].nome}`],
    ['Navegador', navigator.userAgent],
    ['Idioma', navigator.language],
    ['Ecrã', `${window.innerWidth} × ${window.innerHeight} px, densidade ${window.devicePixelRatio}`],
    ['Tecnologia', 'HTML, CSS e JavaScript nativos (módulos ES modulares), zero dependências externas; Esquema v2 particionado por ano (JSON) com IDs estáveis de equipa; service worker offline; Git Data API com Pull Requests'],
    ['Código-fonte', 'https://github.com/lspinhia/Area-C', 'lig-fonte'],
    ['Manual do utilizador', `${BASE_PUBLICA}Manual-Utilizador-Area-C.pdf`, 'lig-manual'],
    ['Sítio público', 'https://lspinhia.github.io/Area-C/', 'lig-sitio'],
    ['Privacidade', 'Sem dados clínicos de doentes e sem registo de presenças. O token do GitHub, quando usado, fica só neste navegador (por omissão, apenas nesta sessão).'],
  ];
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

function htmlAcercaInfo(versaoApp, dataVersao) {
  const linhas = infoTecnica(versaoApp, dataVersao).map(([r, v, id]) => {
    const conteudo = id && id.startsWith('lig-') ? ligacaoSegura(v, v) : esc(v);
    return `<dt>${esc(r)}</dt><dd${id && !id.startsWith('lig-') ? ` id="${id}"` : ''}>${conteudo}</dd>`;
  }).join('');
  return `
    <section class="cartao">
      <div class="ferramentas" style="margin:0 0 14px">
        <a class="btn btn-primario" href="${esc(urlManual())}" target="_blank" rel="noopener">${icone('book', 15)}Manual do Utilizador (PDF)</a>
        <a class="btn" href="#acerca/versoes">${icone('history', 14)}Evolução das versões</a>
        <button class="btn" data-ver-novidades>${icone('sparkles', 14)}Novidades da v${esc(versaoApp)}</button>
        <button class="btn" data-copiar-info>${icone('copy', 14)}Copiar informação técnica</button>
      </div>
      <dl class="tecnico">${linhas}</dl>
    </section>`;
}

function htmlAcercaManual(versaoApp) {
  return `
    <section class="cartao">
      <h3>Manual do Utilizador (PDF — v${esc(versaoApp)})</h3>
      <p style="color:var(--suave);margin-top:0">Guia ilustrado de 11 páginas com Guia Rápido numa só página, capturas reais da aplicação, regras automáticas, QR Codes, PDFs e gestão de edição.</p>
      <div class="ferramentas" style="margin:0 0 10px">
        <a class="btn btn-primario" href="${esc(urlManual())}" target="_blank" rel="noopener">${icone('book', 15)}Abrir Manual do Utilizador (PDF)</a>
        <a class="btn" href="${esc(urlManual())}" download="Manual-Utilizador-Area-C.pdf">${icone('download', 14)}Descarregar PDF</a>
        <button type="button" class="btn" data-atalhos>${icone('keyboard', 14)}Ver atalhos de teclado (?)</button>
      </div>
      <div class="manual-resumo-grelha">
        <div class="cartao" style="box-shadow:none">
          <h4>Acesso e instalação</h4>
          <ul>
            <li><b>Web:</b> <code>lspinhia.github.io/Area-C</code></li>
            <li><b>PWA:</b> Chrome / Edge → <i>Instalar</i> (funciona offline).</li>
            <li><b>Desktop:</b> instaladores Windows, macOS e Linux nas <i>Releases</i> do GitHub.</li>
            <li><b>Sem admin:</b> <code>Instalador-Windows.zip</code> ou HTML autónomo.</li>
          </ul>
        </div>
        <div class="cartao" style="box-shadow:none">
          <h4>Temas e navegação</h4>
          <ul>
            <li><b>3 temas:</b> Claro, Intermédio (cartões claros + fundo suave) e Escuro, além do Automático.</li>
            <li><b>Selector rápido:</b> ícone ao lado de <i>Modo Ecrã</i>.</li>
            <li><b>Aba activa:</b> destacada a <b>NEGRITO e MAIÚSCULAS</b>.</li>
            <li><b>Pesquisa global:</b> <kbd>Ctrl+K</kbd> ou <kbd>/</kbd> (insensível a acentos).</li>
          </ul>
        </div>
        <div class="cartao" style="box-shadow:none">
          <h4>Calendários, listas e PDFs</h4>
          <ul>
            <li><b>Vistas:</b> Semana, Mês, Ano (12 meses) e Agenda móvel.</li>
            <li><b>Por preparar:</b> filtro rápido nas abas de tipo e no Início.</li>
            <li><b>5 formatos PDF:</b> Relatório Anual, Portefólio com horas, Lista, Calendário mensal e Cartaz.</li>
            <li><b>Exportar:</b> <code>.ics</code> (geral, sector, tema, perfil), CSV e Markdown.</li>
          </ul>
        </div>
        <div class="cartao" style="box-shadow:none">
          <h4>Edição e privacidade</h4>
          <ul>
            <li><b>Zero dados clínicos:</b> alerta preventivo anti-PII antes de guardar e publicar.</li>
            <li><b>Esquema v2:</b> dados particionados por ano e equipa com IDs fixos.</li>
            <li><b>Criação em série:</b> semanal/quinzenal saltando feriados e pausas.</li>
            <li><b>GitHub:</b> publicação atómica em <code>main</code> ou proposta via Pull Request.</li>
          </ul>
        </div>
      </div>
      <h4>Índice do Manual em PDF</h4>
      <dl class="tecnico">
        <dt>Página 1–2</dt><dd>Capa e Guia Rápido numa Só Página (pronto a imprimir)</dd>
        <dt>Página 3</dt><dd>Novidades da versão e resumo das correcções</dd>
        <dt>Página 4–5</dt><dd>Visão geral, instalação, Início e Modo Ecrã (Kiosk)</dd>
        <dt>Página 6–7</dt><dd>Detalhe, checklist COI, Calendário (Mês/Semana/Ano) e atalhos</dd>
        <dt>Página 8–9</dt><dd>Arquivo Científico v2 (DOI/PubMed), regras, feeds .ics, Estatísticas e PDFs</dd>
        <dt>Página 10–11</dt><dd>Definições (4 abas), Acerca (?), Pull Requests, FAQ e créditos</dd>
      </dl>
    </section>`;
}

function htmlAcercaVersoes(versaoApp) {
  const cartoes = HISTORICO_VERSOES.map((v) => {
    const actual = v.versao === versaoApp;
    const dataFmt = v.data ? fmt(v.data, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    const linkRel = v.tag
      ? `<div class="versao-rodape">${ligacaoSegura(`https://github.com/lspinhia/Area-C/releases/tag/${v.tag}`, `Ver release ${v.tag} no GitHub`)}</div>`
      : '';
    return `<article class="cartao versao-card ${actual ? 'actual' : ''}">
      <div class="versao-cab">
        <span class="versao-badge">v${esc(v.versao)}</span>
        ${actual ? '<span class="versao-atual">Actual</span>' : ''}
        <span class="versao-data">${esc(dataFmt)}</span>
      </div>
      <h3>${esc(v.titulo)}</h3>
      <ul class="novidades-lista">${v.itens.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>
      ${linkRel}
    </article>`;
  }).join('');
  return `<div class="versoes-lista">${cartoes}</div>`;
}

export function renderAcerca(versaoApp, dataVersao) {
  const abas = [
    ['info', 'Acerca'],
    ['manual', 'Manual'],
    ['versoes', 'Evolução das versões'],
  ];
  const sub = abas.some(([k]) => k === vista.sub) ? vista.sub : 'info';
  const corpo =
    sub === 'manual'
      ? htmlAcercaManual(versaoApp)
      : sub === 'versoes'
        ? htmlAcercaVersoes(versaoApp)
        : htmlAcercaInfo(versaoApp, dataVersao);
  main.innerHTML = `
    <div class="cabecalho-sep">
      <div><h2>${icone('help-circle', 20)} Acerca e Manual</h2><p>Informações da aplicação, manual do utilizador e histórico completo de versões.</p></div>
    </div>
    <nav class="subsep" aria-label="Secções de Acerca">
      ${abas.map(([k, rot]) => `<a href="#acerca/${k}" ${k === sub ? 'aria-current="page"' : ''}>${rot}</a>`).join('')}
    </nav>
    ${corpo}`;
  if (sub === 'info') preencherAcerca();
}

export function renderDefinicoes() {
  const abas = [
    ['aparencia', 'Aparência'],
    ['sector', 'O meu perfil e sector'],
    ['calendarios', 'Calendários (.ics)'],
    ['ferramentas', 'Dados e ferramentas'],
  ];
  const sub = abas.some(([k]) => k === vista.sub) ? vista.sub : 'aparencia';
  const corpo =
    sub === 'sector'
      ? htmlDefSector()
      : sub === 'calendarios'
        ? htmlDefCalendarios()
        : sub === 'ferramentas'
          ? htmlDefFerramentas()
          : htmlDefAparencia();
  main.innerHTML = `
    <div class="cabecalho-sep"><div><h2>Definições</h2></div></div>
    <nav class="subsep" aria-label="Secções das definições">
      ${abas.map(([k, rot]) => `<a href="#definicoes/${k}" ${k === sub ? 'aria-current="page"' : ''}>${rot}</a>`).join('')}
    </nav>
    ${corpo}`;
}

// --- Modo Ecrã / Sala de Reuniões (Kiosk) -------------------------------------
export function renderKiosk() {
  const agora = new Date();
  const hoje = hojeIso();
  const minAgora = agora.getHours() * 60 + agora.getMinutes();
  const proxima =
    appState.dados.eventos.find((e) => e.data === hoje && e.estado !== 'cancelada' && minutos(e.fim) > minAgora) ||
    appState.dados.eventos.find((e) => e.data > hoje && e.estado !== 'cancelada');
  const fimSemana = iso(somarDias(agora, 14));
  const outras = appState.dados.eventos
    .filter((e) => e.estado !== 'cancelada' && e.data >= hoje && e.data <= fimSemana && e.id !== proxima?.id)
    .slice(0, 6);
  const horaStr = `${pad(agora.getHours())}:${pad(agora.getMinutes())}`;
  const dataStr = fmtLonga(hoje);
  const dir = proxima ? estadoEmDireto(proxima) : null;
  const qr = proxima ? qrSvg(`${BASE_PUBLICA}#ev/${encodeURIComponent(proxima.id)}`, { tamanhoPx: 200, rotulo: 'Abrir sessão no telemóvel' }) : qrSvg(BASE_PUBLICA, { tamanhoPx: 200, rotulo: 'Abrir aplicação' });

  main.innerHTML = `
    <div class="kiosk-ecra">
      <header class="kiosk-topo">
        <div class="kiosk-marca">
          <img src="${esc(iconeAppUrl())}" alt="Área Cool" width="52" height="52">
          <div>
            <h1>Área C — Actividades Formativas e Científicas</h1>
            <p>Serviço de Medicina Interna · ULS Santa Maria</p>
          </div>
        </div>
        <div class="kiosk-relogio">
          <b>${esc(horaStr)}</b>
          <span class="cap">${esc(dataStr)}${appState.kioskActualizadoEm ? ` · act. ${esc(appState.kioskActualizadoEm)}` : ''}</span>
        </div>
        <div style="display:flex;gap:8px;align-items:center">
          <button type="button" class="btn btn-claro" data-kiosk-fullscreen title="Alternar ecrã inteiro">${document.fullscreenElement ? 'Sair ecrã inteiro' : 'Ecrã inteiro'}</button>
          <button type="button" class="btn btn-claro" data-sair-kiosk title="Sair (Esc)">${icone('x', 16)}Sair</button>
        </div>
      </header>
      <div class="kiosk-corpo">
        ${proxima ? `
          <section class="kiosk-destaque" style="--c:${cor(proxima)}">
            <div class="kiosk-destaque-esq">
              <div class="destaque-prox-topo">
                ${dir?.estado === 'agora'
                  ? `<span class="em-direto"><span class="em-direto-ponto"></span>${esc(dir.texto)}</span>`
                  : dir?.estado === 'breve'
                    ? `<span class="contagem em-breve">${esc(dir.texto)}</span>`
                    : `<span class="contagem">${esc(textoContagemDias(proxima.data))}</span>`}
                <span class="kiosk-tipo">${esc(TIPOS[proxima.tipo].nome)}</span>
                ${respTexto(proxima) ? `<span class="etiqueta area" style="${estiloResp(proxima)}">${esc(respTexto(proxima))}</span>` : ''}
              </div>
              <h2>${esc(proxima.titulo || (proxima.tipo === 'visita' ? 'Visita Clínica' : 'Tema por definir'))}</h2>
              <p class="kiosk-quando cap">${esc(fmtLonga(proxima.data))} · ${esc(proxima.inicio)}–${esc(proxima.fim)}</p>
              ${oradoresTexto(proxima) ? `<p class="kiosk-info"><b>Orador(es):</b> ${esc(oradoresTexto(proxima))}</p>` : ''}
              ${proxima.moderador ? `<p class="kiosk-info"><b>Moderação:</b> ${esc(proxima.moderador)}</p>` : ''}
              ${proxima.local ? `<p class="kiosk-info"><b>Local:</b> ${esc(proxima.local)}</p>` : ''}
              ${proxima.patrocinador ? `<p class="kiosk-info"><b>Patrocínio:</b> ${esc(proxima.patrocinador)}</p>` : ''}
            </div>
            <div class="kiosk-qr">
              ${qr}
              <span>Leia com o telemóvel para abrir os detalhes ou juntar ao calendário</span>
            </div>
          </section>` : '<section class="kiosk-destaque"><h2>Sem próximas sessões agendadas</h2></section>'}
        <aside class="kiosk-lado">
          <h3>Próximas sessões</h3>
          ${outras.length ? `<ul class="kiosk-lista">${outras.map((e) => `
            <li style="--c:${cor(e)}">
              <div class="kiosk-li-data"><b>${esc(fmtDiaMes(e.data))}</b><small>${esc(e.inicio)}</small></div>
              <div><strong>${esc(TIPOS[e.tipo].curto)}${respTexto(e) ? ` · ${esc(respTexto(e))}` : ''}</strong><span>${esc(e.titulo || oradoresTexto(e) || 'Tema por definir')}</span></div>
            </li>`).join('')}</ul>` : '<p class="vazio">Sem outras sessões nos próximos 14 dias.</p>'}
        </aside>
      </div>
    </div>`;
}
