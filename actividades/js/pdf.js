// Exportação em PDF (lista por mês, calendário mensal, resumo formal por orador, cartaz e relatório anual).
import {
  TIPOS, ESTADOS, ENFERMARIAS, responsavel, iso, deIso, somarDias, ordenar, urlSegura, sessoesDoParticipante,
  coberturaCurricular, normalizarCoi, COI_CAMPOS, formatarUrlReferencia,
} from './regras.js';
import { tituloEvento } from './ics.js';
import { qrSvg } from './qr.js';
import {
  appState, vista, $, dialogo, esc, anos, anoPorDefeito, feriadosMapa,
  fmtDiaMes, fmtLonga, nomeMes, DIAS, inicioSemana, cor, nomeCurto, respTexto, oradoresTexto,
  TIPOS_SESSAO, BASE_PUBLICA, linkEvento, abrirDialogo, avisar, unicosOrdenados, htmlDatalist, contagem, iconeAppUrl,
} from './state.js';

const SIMB_ESTADO = { planeada: '○', realizada: '✔', adiada: '↷', cancelada: '✖' };

export function htmlCabImpressao(titulo, subtitulo) {
  const qr = qrSvg(BASE_PUBLICA, { tamanhoPx: 64, rotulo: 'Abrir online' });
  return `<header class="cab-imp">
    <div class="cab-imp-esq">
      <img src="${esc(iconeAppUrl())}" alt="" width="54" height="54">
      <div><h1>${esc(titulo)}</h1><p>Serviço de Medicina Interna · Área C · ULS Santa Maria</p><p class="fil">${esc(subtitulo)}</p></div>
    </div>
    ${qr ? `<div class="cab-imp-qr">${qr}<span>Ver online / Subscrever</span></div>` : ''}
  </header>`;
}

export function imprimirHtml(html) {
  let c = $('#impressao');
  if (!c) {
    c = document.createElement('div');
    c.id = 'impressao';
    document.body.append(c);
  }
  c.innerHTML = html;
  document.documentElement.dataset.aImprimir = '1';
  document.body.classList.add('a-imprimir');
  const limpar = () => {
    delete document.documentElement.dataset.aImprimir;
    document.body.classList.remove('a-imprimir');
    window.removeEventListener('afterprint', limpar);
  };
  window.addEventListener('afterprint', limpar);
  setTimeout(() => window.print(), 150);
}

export function abrirPdf(tipoInicial) {
  const ano = vista.sep === 'estatisticas' ? vista.anoEstat : (vista.ano || anoPorDefeito());
  const mesesCom = new Set(appState.dados.eventos.filter((e) => e.data.startsWith(String(ano))).map((e) => Number(e.data.slice(5, 7)) - 1));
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
    const com = new Set(appState.dados.eventos.filter((e) => e.data.startsWith(String(a))).map((e) => Number(e.data.slice(5, 7)) - 1));
    dialogo.querySelectorAll('input[name="pdf-mes"]').forEach((c, m) => {
      c.parentElement.innerHTML = `<input type="checkbox" name="pdf-mes" value="${m}" ${c.checked ? 'checked' : ''}>${esc(nomeMes(a, m))}${com.has(m) ? '' : ' <small>(vazio)</small>'}`;
    });
  });
}

export function construirImpressao({ ano, meses, tipos, canceladas }) {
  const evs = appState.dados.eventos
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
  return `<div class="imp-paisagem">${htmlCabImpressao(`Área C — Actividades Formativas e Científicas (${ano})`, sub)}${legenda}${corpo || '<p class="v">Sem sessões para os critérios escolhidos.</p>'}</div>`;
}

export function construirCalendarioImpressao({ ano, meses, tipos, canceladas }) {
  const fer = feriadosMapa();
  const evs = appState.dados.eventos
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
  return `<div class="imp-paisagem">${paginas || '<p class="v">Sem meses seleccionados.</p>'}</div>`;
}

export function construirResumoOrador({ nome, ano }) {
  const { todas, apresentacoes, moderacoes, grau, membro, dominios, etiquetasFormato, horasTotal, horasRealizadas } = sessoesDoParticipante(appState.dados.eventos, nome, ano || null, appState.dados.equipa);
  const realizadas = todas.filter((x) => x.evento.estado === 'realizada').length;
  const periodo = ano ? `Ano ${ano}` : 'Todos os anos';
  const hojeTxt = new Intl.DateTimeFormat('pt-PT', { dateStyle: 'long' }).format(new Date());
  const porTipo = TIPOS_SESSAO.map((t) => [t, todas.filter((x) => x.evento.tipo === t).length]).filter(([, n]) => n > 0);
  const metaExtra = [
    membro?.setor ? `Sector ${membro.setor}` : '',
    membro?.anoInternato ? membro.anoInternato : '',
  ].filter(Boolean).join(' · ');
  const linhas = todas
    .map(({ evento: e, papeis }) => `<tr style="--c:${cor(e)}">
      <td class="d"><b>${esc(fmtDiaMes(e.data))}</b> <span>${esc(e.data.slice(0, 4))}</span></td>
      <td class="h">${esc(e.inicio)}–${esc(e.fim)}</td>
      <td class="t"><i class="pt" style="background:${cor(e)}"></i>${esc(TIPOS[e.tipo].curto)}</td>
      <td>${esc(e.titulo) || '<span class="v">Tema por definir</span>'}${respTexto(e) ? `<br><small>${esc(responsavel(e)?.rotulo)}: ${esc(respTexto(e))}</small>` : ''}${(e.tags || []).length ? `<br><small>${esc(e.tags.join(', '))}</small>` : ''}${e.objectivos ? `<br><small>${esc(e.objectivos.slice(0, 120))}</small>` : ''}</td>
      <td>${esc(papeis.join(' · '))}</td>
      <td class="s"><span class="es ${e.estado}">${SIMB_ESTADO[e.estado] || ''}</span> ${esc(ESTADOS[e.estado])}</td>
    </tr>`)
    .join('');
  return `<div class="imp-retrato">${htmlCabImpressao('Área C — Portefólio de Actividades Formativas e Científicas', `${nome}${grau ? ` · ${grau}` : ''}${metaExtra ? ` · ${metaExtra}` : ''} · ${periodo}`)}
    <div class="resumo-kpis resumo-kpis-6">
      <div class="resumo-kpi"><b>${todas.length}</b><span>Participações</span></div>
      <div class="resumo-kpi"><b>${apresentacoes}</b><span>Como orador</span></div>
      <div class="resumo-kpi"><b>${moderacoes}</b><span>Como moderador</span></div>
      <div class="resumo-kpi"><b>${realizadas}</b><span>Realizadas</span></div>
      <div class="resumo-kpi"><b>${horasRealizadas}h</b><span>Horas real. (${horasTotal}h)</span></div>
      <div class="resumo-kpi"><b>${dominios.length}/13</b><span>Domínios MI</span></div>
    </div>
    ${porTipo.length ? `<p style="font-size:8.4pt;margin:0 0 6px"><b>Distribuição por tipo:</b> ${porTipo.map(([t, n]) => `${esc(TIPOS[t].curto)} (${n})`).join(' · ')}</p>` : ''}
    ${dominios.length ? `<p style="font-size:8.4pt;margin:0 0 6px"><b>Domínios curriculares de MI abordados:</b> ${dominios.map((d) => `${esc(d.tag)} (${d.count})`).join(' · ')}</p>` : ''}
    ${etiquetasFormato.length ? `<p style="font-size:8.4pt;margin:0 0 8px"><b>Formatos / outras etiquetas:</b> ${etiquetasFormato.map((d) => `${esc(d.tag)} (${d.count})`).join(' · ')}</p>` : ''}
    ${todas.length ? `<table><thead><tr><th>Data</th><th>Hora</th><th>Tipo</th><th>Tema</th><th>Papel</th><th>Estado</th></tr></thead><tbody>${linhas}</tbody></table>` : '<p class="v">Sem participações registadas para este período.</p>'}
    <div class="resumo-declaracao">
      <p>Este portefólio lista as participações formativas e científicas registadas no programa oficial da Área C do Serviço de Medicina Interna (ULS Santa Maria), podendo ser utilizado para instrução curricular ou avaliação de internato. <b>Não contém dados clínicos de doentes.</b></p>
      <div class="resumo-assinatura"><span>Orientador de Formação</span><span>Coordenação da Área C / SMI · ${esc(hojeTxt)}</span></div>
    </div></div>`;
}

export function construirCartazEvento(e) {
  const link = linkEvento(e.id);
  const qr = qrSvg(link, { tamanhoPx: 140, rotulo: 'Código QR para abrir esta sessão' });
  const r = responsavel(e);
  return `<div class="imp-retrato"><section class="cartaz-imp" style="--c:${cor(e)}">
    <div class="cartaz-topo">
      <img src="${esc(iconeAppUrl())}" alt="" width="56" height="56">
      <div style="text-align:left"><strong>Área C — Actividades Formativas e Científicas</strong><br><span style="color:#555;font-size:10pt">Serviço de Medicina Interna · ULS Santa Maria</span></div>
    </div>
    <div class="cartaz-tipo">${esc(TIPOS[e.tipo].nome)}${r?.valor ? ` · ${esc(r.valor)}` : ''}</div>
    <div class="cartaz-data">${esc(fmtDiaMes(e.data))}</div>
    <p class="cartaz-hora">${esc(fmtLonga(e.data))} · ${esc(e.inicio)}–${esc(e.fim)}</p>
    <h1 class="cartaz-titulo">${esc(e.titulo || (e.tipo === 'visita' ? 'Visita Clínica' : 'Tema por definir'))}</h1>
    ${e.objectivos ? `<p class="cartaz-meta" style="font-style:italic;max-width:140mm;margin:0 auto 10px">${esc(e.objectivos)}</p>` : ''}
    ${oradoresTexto(e) ? `<p class="cartaz-meta"><b>Orador(es):</b> ${esc(oradoresTexto(e))}</p>` : ''}
    ${e.moderador ? `<p class="cartaz-meta"><b>Moderação:</b> ${esc(e.moderador)}</p>` : ''}
    ${e.patrocinador ? `<p class="cartaz-meta"><b>Patrocínio:</b> ${esc(e.patrocinador)}</p>` : ''}
    ${e.local ? `<p class="cartaz-meta"><b>Local:</b> ${esc(e.local)}</p>` : ''}
    ${e.ligacao && urlSegura(e.ligacao) ? `<p class="cartaz-meta"><b>Ligação:</b> ${esc(e.ligacao)}</p>` : ''}
    ${e.feedbackUrl && urlSegura(e.feedbackUrl) ? `<p class="cartaz-meta" style="font-size:9.5pt;color:#444"><b>Avaliação anónima:</b> ${esc(e.feedbackUrl)}</p>` : ''}
    ${qr ? `<div class="cartaz-qr">${qr}<span>Leia o código QR para ver os detalhes e adicionar ao calendário</span></div>` : ''}
  </section></div>`;
}

export function gerarRelatorioAnualPdf(ano) {
  const doAno = appState.dados.eventos.filter((e) => e.data.startsWith(String(ano))).sort(ordenar);
  const tot = contagem(doAno);
  const hojeTxt = new Intl.DateTimeFormat('pt-PT', { dateStyle: 'long' }).format(new Date());
  const porTipo = TIPOS_SESSAO.map((t) => [t, contagem(doAno.filter((e) => e.tipo === t))]);
  const setores = ['1-D', '2-A', '2-C', 'UCIMI'].map((s) => [s, doAno.filter((e) => e.tipo === 'clinica' && e.estado !== 'cancelada' && e.setorResponsavel === s).length]);
  const visitas = ENFERMARIAS.map((en) => [en, doAno.filter((e) => e.tipo === 'visita' && e.enfermaria === en && e.estado === 'realizada').length]);
  const oradores = new Map();
  const tags = new Map();
  const patrocinadores = new Map();
  for (const e of doAno.filter((x) => x.estado !== 'cancelada')) {
    for (const o of e.oradores || []) if (o?.nome) oradores.set(o.nome, (oradores.get(o.nome) || 0) + 1);
    for (const tg of e.tags || []) if (tg) tags.set(tg, (tags.get(tg) || 0) + 1);
    if (e.tipo === 'externa') {
      const pat = String(e.patrocinador || '').trim() || 'Por indicar';
      const coi = normalizarCoi(e);
      const feitos = COI_CAMPOS.filter(([k]) => coi[k]).length;
      const cur = patrocinadores.get(pat) || { total: 0, coiOk: 0, itens: 0 };
      cur.total++;
      cur.itens += feitos;
      if (feitos === COI_CAMPOS.length) cur.coiOk++;
      patrocinadores.set(pat, cur);
    }
  }
  const cob = coberturaCurricular(doAno, ano);
  const topOradores = [...oradores].sort((a, b) => b[1] - a[1]).slice(0, 12);
  const topTags = [...tags].sort((a, b) => b[1] - a[1]).slice(0, 12);
  const patLista = [...patrocinadores.entries()].sort((a, b) => b[1].total - a[1].total);
  const html = `<div class="imp-retrato">${htmlCabImpressao(`Área C — Relatório Anual de Actividades (${ano})`, `Medicina Interna, Área C · ULS Santa Maria · Emitido em ${hojeTxt}`)}
    <div class="resumo-kpis">
      <div class="resumo-kpi"><b>${tot.total - tot.cancelada}</b><span>Previstas (activas)</span></div>
      <div class="resumo-kpi"><b>${tot.realizada}</b><span>Realizadas</span></div>
      <div class="resumo-kpi"><b>${tot.taxa === null ? '—' : tot.taxa + '%'}</b><span>Taxa de realização</span></div>
      <div class="resumo-kpi"><b>${cob.pct}%</b><span>Cobertura curricular</span></div>
    </div>
    <h2>1. Resumo por tipo de actividade</h2>
    <table><thead><tr><th>Tipo</th><th class="num">Total</th><th class="num">Planeadas</th><th class="num">Realizadas</th><th class="num">Adiadas</th><th class="num">Canceladas</th><th class="num">Taxa</th></tr></thead><tbody>
      ${porTipo.map(([t, c]) => `<tr><td><i class="pt" style="background:${TIPOS[t].cor}"></i>${esc(TIPOS[t].nome)}</td><td class="num">${c.total}</td><td class="num">${c.planeada}</td><td class="num">${c.realizada}</td><td class="num">${c.adiada}</td><td class="num">${c.cancelada}</td><td class="num">${c.taxa === null ? '—' : c.taxa + '%'}</td></tr>`).join('')}
    </tbody></table>
    <div class="rel-duas-colunas">
      <div>
        <h2>2. Rotação por sector (Sessão Clínica)</h2>
        <table><thead><tr><th>Sector</th><th class="num">Sessões</th></tr></thead><tbody>
          ${setores.map(([s, n]) => `<tr><td>${esc(s)}</td><td class="num">${n}</td></tr>`).join('')}
        </tbody></table>
      </div>
      <div>
        <h2>3. Visitas clínicas realizadas</h2>
        <table><thead><tr><th>Enfermaria</th><th class="num">Realizadas</th></tr></thead><tbody>
          ${visitas.map(([en, n]) => `<tr><td>${esc(en)}</td><td class="num">${n}</td></tr>`).join('')}
        </tbody></table>
      </div>
    </div>
    <div class="rel-duas-colunas">
      <div>
        <h2>4. Principais oradores</h2>
        ${topOradores.length ? `<table><thead><tr><th>Nome</th><th class="num">Sessões</th></tr></thead><tbody>${topOradores.map(([n, v]) => `<tr><td>${esc(n)}</td><td class="num">${v}</td></tr>`).join('')}</tbody></table>` : '<p class="v">Sem registos de oradores.</p>'}
      </div>
      <div>
        <h2>5. Cobertura curricular (${cob.pct}%)</h2>
        ${topTags.length ? `<table><thead><tr><th>Área temática</th><th class="num">Sessões</th></tr></thead><tbody>${topTags.map(([n, v]) => `<tr><td>${esc(n)}</td><td class="num">${v}</td></tr>`).join('')}</tbody></table>` : '<p class="v">Sem áreas temáticas atribuídas.</p>'}
        ${cob.lacunas.length ? `<p style="font-size:7.6pt;color:#555;margin:4px 0 0"><b>Domínios sem sessões:</b> ${esc(cob.lacunas.join(', '))}</p>` : ''}
      </div>
    </div>
    <h2>6. Transparência de patrocínios e conflitos de interesse (COI)</h2>
    ${patLista.length ? `<table><thead><tr><th>Patrocinador</th><th class="num">Sessões externas</th><th class="num">Checklist COI completa</th><th class="num">Itens verificados</th></tr></thead><tbody>
      ${patLista.map(([p, st]) => `<tr><td>${esc(p)}</td><td class="num">${st.total}</td><td class="num">${st.coiOk}/${st.total}</td><td class="num">${st.itens}/${st.total * COI_CAMPOS.length}</td></tr>`).join('')}
    </tbody></table>` : '<p class="v">Sem sessões externas registadas neste ano.</p>'}
    <div class="cal-imp-pagina" style="break-before:page;page-break-before:always">
      <h2>7. Registo cronológico completo (${doAno.length} actividades)</h2>
      <table><thead><tr><th>Data</th><th>Hora</th><th>Tipo</th><th>Tema</th><th>Orador(es)</th><th>Sector/Área</th><th>Estado</th></tr></thead><tbody>
        ${doAno.map((e) => `<tr class="${e.estado === 'cancelada' ? 'canc' : ''}" style="--c:${cor(e)}">
          <td class="d">${esc(fmtDiaMes(e.data))}</td>
          <td class="h">${esc(e.inicio)}</td>
          <td class="t"><i class="pt" style="background:${cor(e)}"></i>${esc(TIPOS[e.tipo].curto)}</td>
          <td>${esc(e.titulo) || '<span class="v">—</span>'}</td>
          <td>${esc(oradoresTexto(e)) || '<span class="v">—</span>'}</td>
          <td>${esc(respTexto(e)) || '<span class="v">—</span>'}</td>
          <td class="s"><span class="es ${e.estado}">${SIMB_ESTADO[e.estado] || ''}</span> ${esc(ESTADOS[e.estado])}</td>
        </tr>`).join('')}
      </tbody></table>
    </div>
    <div class="resumo-rodape"><span>Relatório gerado automaticamente a partir do registo da Área C (ULS Santa Maria). Sem dados de doentes.</span><span>Emitido em ${esc(hojeTxt)}</span></div></div>`;
  imprimirHtml(html);
}

export function gerarPdf() {
  const ano = Number($('#pdf-ano', dialogo).value);
  const formato = dialogo.querySelector('input[name="pdf-formato"]:checked')?.value || 'lista';
  const meses = [...dialogo.querySelectorAll('input[name="pdf-mes"]:checked')].map((c) => Number(c.value));
  const tipos = [...dialogo.querySelectorAll('input[name="pdf-tipo"]:checked')].map((c) => c.value);
  if (!meses.length || !tipos.length) return avisar('Escolha pelo menos um mês e um tipo de sessão.');
  const canceladas = $('#pdf-canceladas', dialogo).checked;
  dialogo.close();
  imprimirHtml(formato === 'calendario' ? construirCalendarioImpressao({ ano, meses, tipos, canceladas }) : construirImpressao({ ano, meses, tipos, canceladas }));
}

export function gerarPdfOrador(nome, ano = null) {
  if (!nome) return avisar('Indique o nome do participante.');
  if (dialogo.open) dialogo.close();
  imprimirHtml(construirResumoOrador({ nome, ano: ano ? Number(ano) : null }));
}

export function abrirResumoOradorDialogo() {
  const nomes = unicosOrdenados([
    ...(appState.dados.equipa || []).map((m) => m.nome),
    ...appState.dados.eventos.flatMap((e) => [...(e.oradores || []).map((o) => o.nome), e.moderador]),
  ]);
  const ano = vista.anoEstat || anoPorDefeito();
  abrirDialogo(`
    <button class="btn fechar" data-fechar aria-label="Fechar">✕</button>
    <h2 id="dialogo-titulo">Resumo de actividades por orador (PDF)</h2>
    <p style="color:var(--suave);margin-top:0">Gera uma declaração formal em PDF com todas as sessões apresentadas ou moderadas (útil para CV ou avaliação de internato).</p>
    ${nomes.length ? `
      <form class="formulario" data-form-resumo-orador>
        <label class="largo">Orador / moderador<input name="nome" list="dl-participantes" placeholder="Escolha ou escreva o nome" required></label>
        <label>Período<select name="ano"><option value="">Todos os anos (acumulado)</option>${anos().map((a) => `<option value="${a}" ${a === ano ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
        <div class="accoes largo"><button type="button" class="btn" data-fechar>Cancelar</button><button class="btn btn-primario">Gerar PDF</button></div>
      </form>
      ${htmlDatalist('dl-participantes', nomes)}
    ` : '<p class="vazio">Ainda não há oradores ou moderadores registados nos dados.</p><div class="accoes"><button type="button" class="btn" data-fechar>Fechar</button></div>'}`);
}

export function abrirQrEvento(id) {
  const e = appState.dados.eventos.find((x) => x.id === id);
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
