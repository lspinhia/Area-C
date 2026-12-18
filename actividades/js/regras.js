// Regras de calendário: feriados portugueses, tipos de actividade e geração
// das sessões periódicas. Módulo partilhado pelo navegador e pelos scripts Node.

export const TIPOS = {
  clinica: {
    nome: 'Sessão Clínica da Área C',
    curto: 'Sessão Clínica',
    cor: '#1d5fbf',
    descricao: 'Semanal, à terça-feira às 12:00. Não ocorre na semana da sessão externa.',
  },
  externa: {
    nome: 'Sessão Externa (patrocinada)',
    curto: 'Sessão Externa',
    cor: '#b25400',
    descricao: 'Mensal, por regra na 2.ª terça-feira às 12:00 (data editável). Substitui a sessão clínica dessa semana.',
  },
  mensal: {
    nome: 'Sessão Mensal do Serviço',
    curto: 'Sessão Mensal',
    cor: '#6f3cb4',
    descricao: 'Última sexta-feira de cada mês, às 12:00.',
  },
  caml: {
    nome: 'Sessão do CAML',
    curto: 'CAML',
    cor: '#0b7a6a',
    descricao: 'Periodicidade variável, à quinta-feira às 12:00. Introduzida manualmente.',
  },
  visita: {
    nome: 'Visitas Clínicas',
    curto: 'Visita Clínica',
    cor: '#b3261e',
    descricao: 'Enfermarias Medicina 1-D, 2-A e 2-C. Dia e hora variáveis; duração de 1 hora. Introduzidas manualmente.',
  },
};

export const AREAS = ['Área A', 'Área B', 'Área C', 'Área D', 'Direcção', 'Outro'];

export const SETORES = ['1-D', '2-A', '2-C', 'UCIMI', 'Coordenação', 'Outro'];

// Cores por sector (Sessão Clínica) e por área (Sessão Mensal e CAML); paleta distinguível por daltónicos.
export const COR_SETOR = {
  '1-D': '#0072B2', '2-A': '#D55E00', '2-C': '#009E73', UCIMI: '#CC79A7', 'Coordenação': '#B8860B', Outro: '#6B7280',
};
export const COR_AREA = {
  'Área A': '#0072B2', 'Área B': '#D55E00', 'Área C': '#009E73', 'Área D': '#CC79A7', 'Direcção': '#B8860B', Outro: '#6B7280',
};

export const ENFERMARIAS = ['Medicina 1-D', 'Medicina 2-A', 'Medicina 2-C'];

export const ESTADOS = {
  planeada: 'Planeada',
  realizada: 'Realizada',
  adiada: 'Adiada',
  cancelada: 'Cancelada',
};

export const GRAUS = [
  'Especialista',
  'Interno(a) de Formação Específica',
  'Interno(a) de Formação Geral',
  'Convidado(a) externo(a)',
];

// --- Datas -----------------------------------------------------------------

export const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const deIso = (s) => {
  const [a, m, d] = s.split('-').map(Number);
  return new Date(a, m - 1, d, 12); // meio-dia evita problemas de hora de Verão
};
export const somarDias = (d, n) => {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
};

// Domingo de Páscoa (algoritmo anónimo gregoriano, Meeus/Jones/Butcher).
export function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(ano, mes - 1, dia, 12);
}

// Feriados nacionais obrigatórios (Código do Trabalho, art. 234.º) e feriado
// municipal de Lisboa. "Facultativo" assinala dias de tolerância de ponto
// habitual, que não são excluídos mas geram alerta.
export function feriados(ano, extra = []) {
  const p = pascoa(ano);
  const lista = [
    [`${ano}-01-01`, 'Ano Novo'],
    [iso(somarDias(p, -2)), 'Sexta-feira Santa'],
    [iso(p), 'Domingo de Páscoa'],
    [`${ano}-04-25`, 'Dia da Liberdade'],
    [`${ano}-05-01`, 'Dia do Trabalhador'],
    [iso(somarDias(p, 60)), 'Corpo de Deus'],
    [`${ano}-06-10`, 'Dia de Portugal'],
    [`${ano}-06-13`, 'Santo António (feriado municipal de Lisboa)'],
    [`${ano}-08-15`, 'Assunção de Nossa Senhora'],
    [`${ano}-10-05`, 'Implantação da República'],
    [`${ano}-11-01`, 'Todos os Santos'],
    [`${ano}-12-01`, 'Restauração da Independência'],
    [`${ano}-12-08`, 'Imaculada Conceição'],
    [`${ano}-12-25`, 'Natal'],
  ].map(([data, nome]) => ({ data, nome, facultativo: false }));
  const facultativos = [
    [iso(somarDias(p, -47)), 'Carnaval (tolerância de ponto habitual)'],
    [`${ano}-12-24`, 'Véspera de Natal (tolerância de ponto habitual)'],
    [`${ano}-12-31`, 'Véspera de Ano Novo (tolerância de ponto habitual)'],
  ].map(([data, nome]) => ({ data, nome, facultativo: true }));
  const adicionais = extra
    .filter((f) => f.data.startsWith(String(ano)))
    .map((f) => ({ facultativo: false, ...f }));
  return [...lista, ...facultativos, ...adicionais].sort((a, b) => a.data.localeCompare(b.data));
}

export function mapaFeriados(anos, extra = []) {
  const m = new Map();
  for (const a of anos) for (const f of feriados(a, extra)) m.set(f.data, f);
  return m;
}

// n-ésima ocorrência de um dia da semana (0 = domingo) num mês.
export function enesimoDiaSemana(ano, mes, diaSemana, n) {
  const d = new Date(ano, mes, 1, 12);
  while (d.getDay() !== diaSemana) d.setDate(d.getDate() + 1);
  d.setDate(d.getDate() + 7 * (n - 1));
  return d;
}

export function ultimoDiaSemana(ano, mes, diaSemana) {
  const d = new Date(ano, mes + 1, 0, 12);
  while (d.getDay() !== diaSemana) d.setDate(d.getDate() - 1);
  return d;
}

const emPausa = (data, pausas = []) => pausas.some((p) => data >= p.inicio && data <= p.fim);

// --- Geração das sessões periódicas -----------------------------------------

function novaSessao(tipo, data, config, notas = '') {
  const h = config.horarios?.[tipo] || { inicio: '12:00', fim: '13:00' };
  return {
    id: `${tipo}-${data}`,
    tipo,
    data,
    inicio: h.inicio,
    fim: h.fim,
    titulo: '',
    oradores: [],
    moderador: '',
    local: config.localPorDefeito?.[tipo] || '',
    ligacao: '',
    estado: 'planeada',
    notas,
    anexos: [],
    ...(tipo === 'externa' ? { patrocinador: '', declaracaoConflitos: false } : {}),
    ...(tipo === 'mensal' ? { areaResponsavel: '', areaOutra: '' } : {}),
    ...(tipo === 'clinica' ? { setorResponsavel: '', setorOutro: '' } : {}),
  };
}

/**
 * Gera as sessões periódicas (clínica, externa, mensal) de um ano.
 * Não altera nem duplica sessões que já existam (mesmo id ou mesmo tipo na mesma data).
 * Devolve { novas, avisos }.
 */
export function gerarAno(ano, config = {}, existentes = []) {
  const fer = mapaFeriados([ano], config.feriadosAdicionais);
  const pausas = config.pausas || [];
  const ids = new Set(existentes.map((e) => e.id));
  // Datas que o utilizador apagou de propósito (config.datasRemovidas) não voltam a ser geradas.
  const ocupado = new Set([...existentes.map((e) => `${e.tipo}|${e.data}`), ...(config.datasRemovidas || [])]);
  const novas = [];
  const avisos = [];
  const bloqueado = (d) => {
    const f = fer.get(d);
    return (f && !f.facultativo) || emPausa(d, pausas);
  };
  const juntar = (s) => {
    if (ids.has(s.id) || ocupado.has(`${s.tipo}|${s.data}`)) return false;
    ids.add(s.id);
    ocupado.add(`${s.tipo}|${s.data}`);
    novas.push(s);
    return true;
  };

  // Datas das sessões externas: as já existentes nesse mês prevalecem (data editada).
  const externasPorMes = new Map();
  for (const e of existentes) {
    if (e.tipo === 'externa' && e.data.startsWith(`${ano}-`) && e.estado !== 'cancelada') {
      externasPorMes.set(e.data.slice(0, 7), e.data);
    }
  }

  for (let mes = 0; mes < 12; mes++) {
    const chave = `${ano}-${pad(mes + 1)}`;
    // Sessão externa: 2.ª terça-feira (ou seguinte, se feriado).
    if (!externasPorMes.has(chave)) {
      let d = enesimoDiaSemana(ano, mes, 2, 2);
      let nota = '';
      if (emPausa(iso(d), pausas)) {
        avisos.push(`${chave}: sessão externa não gerada (período de pausa).`);
      } else {
        while (bloqueado(iso(d))) {
          nota = `Data ajustada: ${iso(d)} é feriado (${fer.get(iso(d)).nome}).`;
          d = somarDias(d, 7);
        }
        const s = novaSessao('externa', iso(d), config, nota);
        juntar(s);
        externasPorMes.set(chave, iso(d)); // a data fica reservada para a externa, mesmo que tenha sido apagada
        if (nota) avisos.push(`${chave}: ${nota}`);
      }
    }
    // Sessão mensal: última sexta-feira (ou a anterior, se feriado).
    let m = ultimoDiaSemana(ano, mes, 5);
    if (emPausa(iso(m), pausas)) {
      avisos.push(`${chave}: sessão mensal não gerada (período de pausa).`);
    } else {
      let nota = '';
      while (bloqueado(iso(m))) {
        nota = `Data ajustada: ${iso(m)} é feriado (${fer.get(iso(m)).nome}).`;
        m = somarDias(m, -7);
      }
      juntar(novaSessao('mensal', iso(m), config, nota));
      if (nota) avisos.push(`${chave}: sessão mensal — ${nota}`);
    }
  }

  // Sessão clínica: todas as terças-feiras, excepto a da sessão externa e feriados.
  const datasExternas = new Set(externasPorMes.values());
  for (let d = enesimoDiaSemana(ano, 0, 2, 1); d.getFullYear() === ano; d = somarDias(d, 7)) {
    const s = iso(d);
    if (datasExternas.has(s)) continue;
    if (bloqueado(s)) {
      if (fer.has(s)) avisos.push(`${s}: sem sessão clínica (${fer.get(s).nome}).`);
      continue;
    }
    juntar(novaSessao('clinica', s, config));
  }

  novas.sort(ordenar);
  return { novas, avisos };
}

// Responsável de uma sessão: área (Sessão Mensal) ou sector (Sessão Clínica).
export function responsavel(e) {
  if (e.tipo === 'mensal' || e.tipo === 'caml') {
    const v = e.areaResponsavel === 'Outro' ? e.areaOutra || 'Outro' : e.areaResponsavel || '';
    return { rotulo: 'Área responsável', valor: v, bruto: e.areaResponsavel || '', cor: COR_AREA[e.areaResponsavel] || null, paleta: COR_AREA, lista: AREAS };
  }
  if (e.tipo === 'visita') {
    // O sector da visita clínica é a própria enfermaria (Medicina 1-D, 2-A, 2-C).
    const curto = (n) => n.replace('Medicina ', '');
    const paleta = Object.fromEntries(ENFERMARIAS.map((n) => [n, COR_SETOR[curto(n)]]));
    return {
      rotulo: 'Sector', valor: curto(e.enfermaria || ''), bruto: e.enfermaria || '', cor: paleta[e.enfermaria] || null,
      paleta, lista: ENFERMARIAS, nome: curto,
    };
  }
  if (e.tipo === 'clinica') {
    const v = e.setorResponsavel === 'Outro' ? e.setorOutro || 'Outro' : e.setorResponsavel || '';
    return { rotulo: 'Sector responsável', valor: v, bruto: e.setorResponsavel || '', cor: COR_SETOR[e.setorResponsavel] || null, paleta: COR_SETOR, lista: SETORES };
  }
  return null;
}

// Regista que uma sessão periódica foi apagada (ou mudou de data), para a geração não a repor.
export function registarRemovida(config, e) {
  if (!['clinica', 'externa', 'mensal'].includes(e.tipo)) return;
  config.datasRemovidas = config.datasRemovidas || [];
  const chave = `${e.tipo}|${e.data}`;
  if (!config.datasRemovidas.includes(chave)) config.datasRemovidas.push(chave);
}

// Devolve um id que ainda não exista na lista (acrescenta -2, -3… se for preciso).
export function idLivre(eventos, base) {
  const usados = new Set(eventos.map((e) => e.id));
  if (!usados.has(base)) return base;
  let n = 2;
  while (usados.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

// Duas sessões do mesmo tipo no mesmo dia (visitas: na mesma enfermaria) não podem coexistir,
// excepto se uma estiver cancelada. A Sessão Externa ocupa o lugar da Sessão Clínica (terça às 12:00):
// quando ocorre uma, não ocorre a outra, por isso também não podem estar activas no mesmo dia.
const chaveDia = (e) => `${e.tipo === 'externa' ? 'clinica' : e.tipo}|${e.data}|${e.tipo === 'visita' ? e.enfermaria || '' : ''}`;

// Procura outra sessão activa que ocupe o mesmo dia que `e` (ignora a de id `idIgnorar` e as canceladas).
export function conflitoMesmoDia(eventos, e, idIgnorar) {
  if (!e || e.estado === 'cancelada') return undefined;
  const chave = chaveDia(e);
  return eventos.find((x) => x.id !== idIgnorar && x.estado !== 'cancelada' && chaveDia(x) === chave);
}

// Lista as sessões repetidas no mesmo dia: [{ chave, ids }].
export function duplicadas(eventos) {
  const grupos = new Map();
  for (const e of eventos) {
    if (e.estado === 'cancelada') continue;
    const k = chaveDia(e);
    grupos.set(k, [...(grupos.get(k) || []), e.id]);
  }
  return [...grupos].filter(([, ids]) => ids.length > 1).map(([chave, ids]) => ({ chave, ids }));
}

export const ordenar = (a, b) =>
  a.data.localeCompare(b.data) || a.inicio.localeCompare(b.inicio) || a.tipo.localeCompare(b.tipo);

/**
 * Move a sessão externa de um mês para outra terça-feira, trocando-a com a
 * sessão clínica: cria (ou reactiva) a clínica na data antiga e cancela a
 * clínica que existia na data nova. Devolve a nova lista de eventos.
 */
export function moverExterna(eventos, idExterna, novaData, config = {}) {
  const lista = eventos.map((e) => ({ ...e }));
  const ext = lista.find((e) => e.id === idExterna);
  if (!ext) throw new Error('Sessão externa não encontrada.');
  const antiga = ext.data;
  if (antiga === novaData) return lista;
  const outra = lista.find((e) => e.id !== ext.id && e.tipo === 'externa' && e.data === novaData && e.estado !== 'cancelada');
  if (outra) throw new Error('Já existe uma sessão externa nesse dia.');
  // Os ids não mudam ao mover uma sessão: os calendários (.ics), as ligações e a junção de alterações
  // continuam a reconhecer a mesma actividade. O id é só um identificador, não a data.
  ext.data = novaData;
  // A sessão clínica que estava na nova data troca de lugar com a externa: passa para a data antiga
  // (mantendo sector, tema, oradores e notas). Nunca se apaga uma sessão.
  const fer = mapaFeriados([Number(antiga.slice(0, 4))], config.feriadosAdicionais);
  const f = fer.get(antiga);
  const antigaServe = deIso(antiga).getDay() === 2 && !(f && !f.facultativo);
  const resultado = [...lista];
  const deslocada = resultado.find((e) => e.tipo === 'clinica' && e.data === novaData);
  const naAntiga = resultado.find((e) => e.tipo === 'clinica' && e.data === antiga);
  if (deslocada && antigaServe && !naAntiga) {
    deslocada.data = antiga;
  } else {
    if (deslocada) {
      deslocada.estado = 'cancelada';
      deslocada.notas = `${deslocada.notas ? deslocada.notas + ' ' : ''}Substituída pela sessão externa.`.trim();
    }
    if (antigaServe) {
      if (naAntiga) naAntiga.estado = 'planeada';
      else {
        const nova = novaSessao('clinica', antiga, config);
        nova.id = idLivre(resultado, nova.id);
        resultado.push(nova);
      }
    }
  }
  return resultado.sort(ordenar);
}

// --- Segurança e validação dos dados ----------------------------------------------
// Só se aceitam ligações http, https e mailto (nunca javascript:, data:, etc.).
export function urlSegura(u) {
  try {
    return ['http:', 'https:', 'mailto:'].includes(new URL(String(u).trim()).protocol);
  } catch {
    return false;
  }
}

// Devolve a lista de erros de um objecto de dados (vazia se estiver válido).
export function validarDados(dados) {
  const erros = [];
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return ['O ficheiro não tem a estrutura esperada.'];
  if (!Array.isArray(dados.eventos)) return ['Ficheiro sem lista de eventos.'];
  if (dados.configuracao !== undefined && (typeof dados.configuracao !== 'object' || dados.configuracao === null || Array.isArray(dados.configuracao))) {
    erros.push('Configuração inválida.');
  }
  const ids = new Set();
  for (const e of dados.eventos) {
    if (!e || typeof e !== 'object' || Array.isArray(e)) {
      erros.push('Há um evento com formato inválido.');
      continue;
    }
    const ref = e.id || JSON.stringify(e).slice(0, 60);
    if (!e.id) erros.push(`Evento sem id: ${ref}`);
    if (ids.has(e.id)) erros.push(`Id repetido: ${e.id}`);
    ids.add(e.id);
    if (!TIPOS[e.tipo]) erros.push(`${ref}: tipo desconhecido "${e.tipo}"`);
    if (!ESTADOS[e.estado]) erros.push(`${ref}: estado desconhecido "${e.estado}"`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.data || '')) erros.push(`${ref}: data inválida`);
    if (!/^\d{2}:\d{2}$/.test(e.inicio || '') || !/^\d{2}:\d{2}$/.test(e.fim || '')) erros.push(`${ref}: hora inválida`);
    else if (e.fim <= e.inicio) erros.push(`${ref}: a hora de fim deve ser posterior à de início`);
    if (e.areaResponsavel && !AREAS.includes(e.areaResponsavel)) erros.push(`${ref}: área responsável inválida "${e.areaResponsavel}"`);
    if (e.setorResponsavel && !SETORES.includes(e.setorResponsavel)) erros.push(`${ref}: sector responsável inválido "${e.setorResponsavel}"`);
    if (e.tipo === 'visita' && !ENFERMARIAS.includes(e.enfermaria)) erros.push(`${ref}: enfermaria em falta ou inválida`);
    if (e.oradores !== undefined && !Array.isArray(e.oradores)) erros.push(`${ref}: lista de oradores inválida`);
    if (e.anexos !== undefined && !Array.isArray(e.anexos)) erros.push(`${ref}: lista de anexos inválida`);
    if (e.ligacao && !urlSegura(e.ligacao)) erros.push(`${ref}: ligação não permitida (só http, https ou mailto)`);
    for (const a of Array.isArray(e.anexos) ? e.anexos : []) {
      if (!a || !urlSegura(a.url)) erros.push(`${ref}: anexo com endereço não permitido`);
    }
  }
  for (const c of dados.configuracao?.datasRemovidas || []) {
    if (!/^(clinica|externa|mensal)\|\d{4}-\d{2}-\d{2}$/.test(c)) erros.push(`datasRemovidas: entrada inválida "${c}"`);
  }
  return erros;
}

// Fusão a três vias: «base» é a versão publicada em que o rascunho começou, «meu» o rascunho,
// «deles» o que está agora publicado. Alterações em actividades diferentes juntam-se; se a mesma
// actividade mudou dos dois lados, prevalece a minha e o id fica em «conflitos».
export function fundirDados(base, meu, deles) {
  const porId = (l) => new Map((l || []).map((e) => [e.id, e]));
  const b = porId(base.eventos);
  const m = porId(meu.eventos);
  const d = porId(deles.eventos);
  const igual = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const conflitos = [];
  const resultado = new Map(d);
  for (const id of new Set([...b.keys(), ...m.keys()])) {
    const eb = b.get(id);
    const em = m.get(id);
    const ed = d.get(id);
    if (igual(eb, em) || igual(em, ed)) continue;
    if (!igual(eb, ed)) conflitos.push(id);
    if (em) resultado.set(id, em);
    else resultado.delete(id);
  }
  let configuracao = deles.configuracao;
  if (!igual(base.configuracao, meu.configuracao) && !igual(meu.configuracao, deles.configuracao)) {
    if (!igual(base.configuracao, deles.configuracao)) conflitos.push('configuração');
    configuracao = { ...meu.configuracao };
  }
  if (configuracao) {
    configuracao = { ...configuracao };
    const un = [...new Set([...(meu.configuracao?.datasRemovidas || []), ...(deles.configuracao?.datasRemovidas || [])])].sort();
    if (un.length) configuracao.datasRemovidas = un;
  }
  return { dados: { ...deles, configuracao, eventos: [...resultado.values()].sort(ordenar), actualizado: new Date().toISOString() }, conflitos };
}

// Compara a versão base com o rascunho actual e devolve { adicionadas, alteradas, eliminadas, configAlterada }.
export function resumoAlteracoes(base, actual) {
  const porId = (l) => new Map((l || []).map((e) => [e.id, e]));
  const b = porId(base?.eventos);
  const a = porId(actual?.eventos);
  const adicionadas = [];
  const alteradas = [];
  const eliminadas = [];
  for (const [id, ev] of a) {
    if (!b.has(id)) adicionadas.push(ev);
    else if (JSON.stringify(b.get(id)) !== JSON.stringify(ev)) alteradas.push(ev);
  }
  for (const [id, ev] of b) {
    if (!a.has(id)) eliminadas.push(ev);
  }
  adicionadas.sort(ordenar);
  alteradas.sort(ordenar);
  eliminadas.sort(ordenar);
  const configAlterada = JSON.stringify(base?.configuracao) !== JSON.stringify(actual?.configuracao);
  return { adicionadas, alteradas, eliminadas, configAlterada };
}

// Reúne todas as sessões não canceladas em que um participante esteve como orador ou moderador.
export function sessoesDoParticipante(eventos, nome, ano = null) {
  const alvo = String(nome || '').trim().toLocaleLowerCase('pt-PT');
  const todas = [];
  let apresentacoes = 0;
  let moderacoes = 0;
  let grau = '';
  for (const e of (eventos || []).slice().sort(ordenar)) {
    if (e.estado === 'cancelada') continue;
    if (ano && !e.data.startsWith(`${ano}-`)) continue;
    const orador = (e.oradores || []).find((o) => String(o?.nome || '').trim().toLocaleLowerCase('pt-PT') === alvo);
    const mod = String(e.moderador || '').trim().toLocaleLowerCase('pt-PT') === alvo;
    if (!orador && !mod) continue;
    const papeis = [];
    if (orador) {
      papeis.push('Orador');
      apresentacoes++;
      if (orador.grau) grau = orador.grau;
    }
    if (mod) {
      papeis.push('Moderador');
      moderacoes++;
    }
    todas.push({ evento: e, papeis });
  }
  return { todas, apresentacoes, moderacoes, grau };
}
