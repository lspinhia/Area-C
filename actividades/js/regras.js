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

export const TAGS_TEMATICAS = [
  'Cardiologia',
  'Infecciologia',
  'Pneumologia',
  'Nefrologia',
  'Gastrenterologia',
  'Neurologia',
  'Endocrinologia',
  'Autoimunidade',
  'Hematologia',
  'Oncologia',
  'Cuidados Paliativos',
  'Geriatria',
  'Urgência / Crítico',
  'Guidelines',
  'Caso Clínico',
  'Journal Club',
  'Qualidade / Gestão',
];

export const DOMINIOS_CURRICULARES = [
  'Cardiologia',
  'Infecciologia',
  'Pneumologia',
  'Nefrologia',
  'Gastrenterologia',
  'Neurologia',
  'Endocrinologia',
  'Autoimunidade',
  'Hematologia',
  'Oncologia',
  'Cuidados Paliativos',
  'Geriatria',
  'Urgência / Crítico',
];

export const COI_CAMPOS = [
  ['declaracaoRecebida', 'Declaração de conflitos recebida'],
  ['diapositivosRevistos', 'Diapositivos revistos pela coordenação'],
  ['neutralidadeVerificada', 'Neutralidade científica verificada'],
];

export function normalizarCoi(e) {
  return {
    declaracaoRecebida: Boolean(e?.coiChecklist?.declaracaoRecebida ?? e?.declaracaoConflitos),
    diapositivosRevistos: Boolean(e?.coiChecklist?.diapositivosRevistos),
    neutralidadeVerificada: Boolean(e?.coiChecklist?.neutralidadeVerificada),
  };
}

export function coberturaCurricular(eventos, ano = null) {
  const contagem = new Map(DOMINIOS_CURRICULARES.map((d) => [d, 0]));
  for (const e of eventos || []) {
    if (!e || e.estado === 'cancelada') continue;
    if (ano && !String(e.data || '').startsWith(`${ano}-`)) continue;
    for (const tg of e.tags || []) {
      if (contagem.has(tg)) contagem.set(tg, contagem.get(tg) + 1);
    }
  }
  const cobertos = [...contagem.entries()].filter(([, n]) => n > 0).map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'pt-PT'));
  const lacunas = [...contagem.entries()].filter(([, n]) => n === 0).map(([tag]) => tag);
  const pct = DOMINIOS_CURRICULARES.length ? Math.round((100 * cobertos.length) / DOMINIOS_CURRICULARES.length) : 0;
  return { cobertos, lacunas, pct };
}

export const slugSector = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export const slugMembro = (nome) => {
  const base = slugSector(normalizarNome(nome)).toLowerCase();
  return base ? `m-${base}` : `m-${Date.now().toString(36)}`;
};

export function formatarUrlReferencia(ref) {
  const u = String(ref?.url || '').trim();
  if (u && urlSegura(u)) return u;
  const raw = String(ref?.doi || '').trim();
  if (!raw) return '';
  const doiLimpo = raw.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '').replace(/^doi\s*:\s*/i, '');
  if (/^10\.\d{4,9}\/\S+$/i.test(doiLimpo)) return `https://doi.org/${doiLimpo}`;
  const pmid = raw.match(/^(?:pmid\s*:?\s*)?(\d{5,9})$/i);
  if (pmid) return `https://pubmed.ncbi.nlm.nih.gov/${pmid[1]}/`;
  return '';
}

// --- Alerta preventivo anti-dados de doentes (zero-PII guardrail) -----------
const PADROES_URL_DOENTES = [
  ['Número de SNS / utente', /\b(?:sns|n\.?º?\s*utente|utente)\s*[:#=-]?\s*\d{9}\b/i],
  ['Número de processo / episódio', /\b(?:proc(?:esso)?|nhc|epis[oó]dio|nid)\s*[:#.=-]?\s*\d{5,}\b/i],
  ['NIF / CC / BI', /\b(?:nif|cc|b\.?i\.?)\s*[:#=-]?\s*\d{8,9}\b/i],
  ['Data de nascimento explícita', /\b(?:nasc(?:id[oa]|imento)?|d\.?n\.?)\s*[:.-]?\s*\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\b/i],
  ['Contacto telefónico móvel', /\b(?:\+351\s*)?9[1236]\d[\s-]?\d{3}[\s-]?\d{3}\b/],
  ['Contacto telefónico fixo', /\b(?:\+351\s*)?2\d{2}[\s-]?\d{3}[\s-]?\d{3}\b/],
  ['Iniciais associadas a doente', /\b(?:doente|sr\.?a?)\s+[a-záéíóúàâãêôõç]\.\s*[a-záéíóúàâãêôõç]\./i],
];
const PADROES_DADOS_DOENTES = [
  ...PADROES_URL_DOENTES,
  ['Endereço de email pessoal', /\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/i],
];

export function verificarDadosDoentes(alvo) {
  const textos = typeof alvo === 'string'
    ? [alvo]
    : alvo && typeof alvo === 'object'
      ? [
          alvo.titulo,
          alvo.resumo,
          alvo.objectivos,
          ...(Array.isArray(alvo.mensagensChave) ? alvo.mensagensChave : []),
          alvo.notas,
          ...(Array.isArray(alvo.anexos) ? alvo.anexos.map((a) => a?.nome) : []),
          ...(Array.isArray(alvo.referencias) ? alvo.referencias.map((r) => r?.titulo) : []),
        ]
      : [];
  const urls = alvo && typeof alvo === 'object'
    ? [
        alvo.ligacao,
        ...(Array.isArray(alvo.anexos) ? alvo.anexos.map((a) => a?.url) : []),
        ...(Array.isArray(alvo.referencias) ? alvo.referencias.map((r) => r?.url) : []),
      ]
    : [];
  const achados = [];
  const vistos = new Set();
  const testar = (lista, padroes) => {
    for (const t of lista) {
      const s = String(t || '');
      if (!s) continue;
      for (const [motivo, re] of padroes) {
        const m = s.match(re);
        if (m) {
          const chave = `${motivo}|${m[0]}`;
          if (!vistos.has(chave)) {
            vistos.add(chave);
            achados.push({ motivo, trecho: m[0] });
          }
        }
      }
    }
  };
  testar(textos, PADROES_DADOS_DOENTES);
  testar(urls, PADROES_URL_DOENTES);
  return achados;
}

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
        let saltada = false;
        while (bloqueado(iso(d))) {
          const f = fer.get(iso(d));
          if (f && !f.facultativo) {
            nota = `Data ajustada: ${iso(d)} é feriado (${f.nome}).`;
            d = somarDias(d, 7);
            if (d.getFullYear() !== ano || d.getMonth() !== mes) {
              avisos.push(`${chave}: sessão externa não gerada (sem terça-feira disponível no mês após ajuste).`);
              saltada = true;
              break;
            }
          } else {
            avisos.push(`${chave}: sessão externa não gerada (período de pausa após ajuste).`);
            saltada = true;
            break;
          }
        }
        if (!saltada) {
          const s = novaSessao('externa', iso(d), config, nota);
          juntar(s);
          externasPorMes.set(chave, iso(d)); // a data fica reservada para a externa, mesmo que tenha sido apagada
          if (nota) avisos.push(`${chave}: ${nota}`);
        }
      }
    }
    // Sessão mensal: última sexta-feira (ou a anterior, se feriado).
    let m = ultimoDiaSemana(ano, mes, 5);
    if (emPausa(iso(m), pausas)) {
      avisos.push(`${chave}: sessão mensal não gerada (período de pausa).`);
    } else {
      let nota = '';
      let saltada = false;
      while (bloqueado(iso(m))) {
        const f = fer.get(iso(m));
        if (f && !f.facultativo) {
          nota = `Data ajustada: ${iso(m)} é feriado (${f.nome}).`;
          m = somarDias(m, -7);
          if (m.getFullYear() !== ano || m.getMonth() !== mes) {
            avisos.push(`${chave}: sessão mensal não gerada (sem sexta-feira disponível no mês após ajuste).`);
            saltada = true;
            break;
          }
        } else {
          avisos.push(`${chave}: sessão mensal não gerada (período de pausa após ajuste).`);
          saltada = true;
          break;
        }
      }
      if (!saltada) {
        juntar(novaSessao('mensal', iso(m), config, nota));
        if (nota) avisos.push(`${chave}: sessão mensal — ${nota}`);
      }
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
  const deslocada = resultado.find((e) => e.tipo === 'clinica' && e.data === novaData && e.estado !== 'cancelada');
  const naAntigaActiva = resultado.find((e) => e.tipo === 'clinica' && e.data === antiga && e.estado !== 'cancelada');
  const naAntigaCanc = resultado.find((e) => e.tipo === 'clinica' && e.data === antiga);
  if (deslocada && antigaServe && !naAntigaActiva) {
    if (naAntigaCanc) {
      // Já existe uma clínica cancelada na data antiga: reactiva-a e cancela a deslocada? Não — mantém o sector da deslocada movendo-a e evita duplicação mantendo a cancelada.
      deslocada.data = antiga;
    } else {
      deslocada.data = antiga;
    }
  } else {
    if (deslocada) {
      deslocada.estado = 'cancelada';
      deslocada.notas = `${deslocada.notas ? deslocada.notas + ' ' : ''}Substituída pela sessão externa.`.trim();
    }
    if (antigaServe && !naAntigaActiva) {
      if (naAntigaCanc) naAntigaCanc.estado = 'planeada';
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

export function dataIsoValida(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = deIso(s);
  return !Number.isNaN(d.getTime()) && iso(d) === s;
}

export function horaValida(s) {
  return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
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
    if (!dataIsoValida(e.data)) erros.push(`${ref}: data inválida`);
    if (!horaValida(e.inicio) || !horaValida(e.fim)) erros.push(`${ref}: hora inválida`);
    else if (e.fim <= e.inicio) erros.push(`${ref}: a hora de fim deve ser posterior à de início`);
    if (e.areaResponsavel && !AREAS.includes(e.areaResponsavel)) erros.push(`${ref}: área responsável inválida "${e.areaResponsavel}"`);
    if (e.setorResponsavel && !SETORES.includes(e.setorResponsavel)) erros.push(`${ref}: sector responsável inválido "${e.setorResponsavel}"`);
    if (e.tipo === 'visita' && !ENFERMARIAS.includes(e.enfermaria)) erros.push(`${ref}: enfermaria em falta ou inválida`);
    if (e.oradores !== undefined) {
      if (!Array.isArray(e.oradores)) erros.push(`${ref}: lista de oradores inválida`);
      else {
        for (const o of e.oradores) {
          if (!o || typeof o !== 'object' || Array.isArray(o) || typeof o.nome !== 'string') {
            erros.push(`${ref}: entrada de orador inválida`);
          } else if (o.grau !== undefined && typeof o.grau !== 'string') {
            erros.push(`${ref}: grau de orador inválido`);
          }
        }
      }
    }
    if (e.anexos !== undefined && !Array.isArray(e.anexos)) erros.push(`${ref}: lista de anexos inválida`);
    if (e.tags !== undefined && (!Array.isArray(e.tags) || e.tags.some((t) => typeof t !== 'string'))) erros.push(`${ref}: lista de áreas temáticas (tags) inválida`);
    if (e.resumo !== undefined && typeof e.resumo !== 'string') erros.push(`${ref}: resumo inválido`);
    if (e.objectivos !== undefined && typeof e.objectivos !== 'string') erros.push(`${ref}: objectivos inválidos`);
    if (e.mensagensChave !== undefined && (!Array.isArray(e.mensagensChave) || e.mensagensChave.some((x) => typeof x !== 'string'))) erros.push(`${ref}: mensagens-chave inválidas`);
    if (e.referencias !== undefined) {
      if (!Array.isArray(e.referencias)) erros.push(`${ref}: lista de referências inválida`);
      else {
        for (const rf of e.referencias) {
          if (!rf || typeof rf !== 'object') erros.push(`${ref}: referência inválida`);
          else if (rf.url && !urlSegura(rf.url)) erros.push(`${ref}: referência com endereço não permitido`);
        }
      }
    }
    if (e.coiChecklist !== undefined && (!e.coiChecklist || typeof e.coiChecklist !== 'object' || Array.isArray(e.coiChecklist))) {
      erros.push(`${ref}: checklist COI inválida`);
    }
    if (e.feedbackUrl && !urlSegura(e.feedbackUrl)) erros.push(`${ref}: ligação de feedback não permitida (só http, https ou mailto)`);
    if (e.ligacao && !urlSegura(e.ligacao)) erros.push(`${ref}: ligação não permitida (só http, https ou mailto)`);
    for (const a of Array.isArray(e.anexos) ? e.anexos : []) {
      if (!a || !urlSegura(a.url)) erros.push(`${ref}: anexo com endereço não permitido`);
    }
  }
  if (dados.equipa !== undefined) {
    if (!Array.isArray(dados.equipa)) erros.push('Directório de equipa inválido.');
    else {
      const mIds = new Set();
      for (const m of dados.equipa) {
        if (!m || typeof m !== 'object' || !String(m.nome || '').trim()) erros.push('Directório de equipa: membro sem nome.');
        else if (m.grau !== undefined && typeof m.grau !== 'string') erros.push(`Directório de equipa (${m.nome}): grau inválido.`);
        else if (m.setor !== undefined && typeof m.setor !== 'string') erros.push(`Directório de equipa (${m.nome}): sector inválido.`);
        else if (m.id !== undefined) {
          if (typeof m.id !== 'string' || !m.id.trim()) erros.push(`Directório de equipa (${m.nome}): id inválido.`);
          else if (mIds.has(m.id)) erros.push(`Directório de equipa: id repetido "${m.id}".`);
          else mIds.add(m.id);
        }
      }
    }
  }
  const cfg = dados.configuracao;
  if (cfg && typeof cfg === 'object' && !Array.isArray(cfg)) {
    if (cfg.pausas !== undefined) {
      if (!Array.isArray(cfg.pausas)) erros.push('Configuração: lista de pausas inválida.');
      else {
        for (const p of cfg.pausas) {
          if (!p || typeof p !== 'object' || !dataIsoValida(p.inicio) || !dataIsoValida(p.fim)) {
            erros.push('Configuração: período de pausa com data inválida.');
          } else if (p.fim < p.inicio) {
            erros.push(`Configuração: pausa "${p.nome || ''}" tem fim anterior ao início.`);
          }
        }
      }
    }
    if (cfg.bloqueios !== undefined) {
      if (!Array.isArray(cfg.bloqueios)) erros.push('Configuração: lista de bloqueios/congressos inválida.');
      else {
        for (const bl of cfg.bloqueios) {
          if (!bl || typeof bl !== 'object' || !dataIsoValida(bl.inicio) || !dataIsoValida(bl.fim)) {
            erros.push('Configuração: bloqueio/congresso com data inválida.');
          } else if (bl.fim < bl.inicio) {
            erros.push(`Configuração: bloqueio "${bl.nome || ''}" tem fim anterior ao início.`);
          }
        }
      }
    }
    if (cfg.feriadosAdicionais !== undefined) {
      if (!Array.isArray(cfg.feriadosAdicionais)) erros.push('Configuração: lista de feriados adicionais inválida.');
      else {
        for (const f of cfg.feriadosAdicionais) {
          if (!f || typeof f !== 'object' || !dataIsoValida(f.data) || typeof f.nome !== 'string') {
            erros.push('Configuração: feriado adicional inválido.');
          }
        }
      }
    }
    if (cfg.horarios !== undefined) {
      if (!cfg.horarios || typeof cfg.horarios !== 'object' || Array.isArray(cfg.horarios)) {
        erros.push('Configuração: horários inválidos.');
      } else {
        for (const [k, h] of Object.entries(cfg.horarios)) {
          if (!h || !horaValida(h.inicio) || !horaValida(h.fim)) erros.push(`Configuração: horário inválido para "${k}".`);
          else if (h.fim <= h.inicio) erros.push(`Configuração: hora de fim deve ser posterior à de início para "${k}".`);
        }
      }
    }
    for (const c of cfg.datasRemovidas || []) {
      if (typeof c !== 'string' || !/^(clinica|externa|mensal)\|\d{4}-\d{2}-\d{2}$/.test(c) || !dataIsoValida(c.split('|')[1])) {
        erros.push(`datasRemovidas: entrada inválida "${c}"`);
      }
    }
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
  let equipa = deles.equipa;
  if (!igual(base.equipa, meu.equipa)) {
    const porChave = (arr) => new Map((arr || []).map((m) => [m.id || normalizarNome(m.nome), m]));
    const eb = porChave(base.equipa);
    const em = porChave(meu.equipa);
    const ed = porChave(deles.equipa);
    for (const k of new Set([...eb.keys(), ...em.keys()])) {
      const mb = eb.get(k);
      const mm = em.get(k);
      const md = ed.get(k);
      if (igual(mb, mm) || igual(mm, md)) continue;
      if (!igual(mb, md)) conflitos.push(`equipa:${mm?.nome || mb?.nome || k}`);
      if (mm) ed.set(k, mm);
      else ed.delete(k);
    }
    equipa = [...ed.values()].sort((x, y) => String(x.nome).localeCompare(String(y.nome), 'pt-PT'));
  }
  const saida = { ...deles, configuracao, eventos: [...resultado.values()].sort(ordenar), actualizado: new Date().toISOString() };
  if (equipa !== undefined) saida.equipa = equipa;
  return { dados: saida, conflitos };
}

// Compara a versão base com o rascunho actual e devolve { adicionadas, alteradas, eliminadas, configAlterada, equipaAlterada }.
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
  const equipaAlterada = JSON.stringify(base?.equipa || []) !== JSON.stringify(actual?.equipa || []);
  return { adicionadas, alteradas, eliminadas, configAlterada, equipaAlterada };
}

// --- Pesquisa insensível a acentos e maiúsculas ------------------------------
export function normalizarPesquisa(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-PT');
}

export function textoPesquisavelEvento(e) {
  if (!e) return '';
  const r = responsavel(e);
  return [
    e.titulo,
    ...(e.oradores || []).map((o) => [o?.nome, o?.grau].filter(Boolean).join(' ')),
    e.moderador,
    e.patrocinador,
    e.responsavel,
    e.enfermaria,
    r?.valor,
    r?.bruto,
    ...(e.tags || []),
    e.resumo,
    e.objectivos,
    ...(e.mensagensChave || []),
    ...(e.referencias || []).map((rf) => [rf?.titulo, rf?.doi].filter(Boolean).join(' ')),
    e.local,
    e.notas,
    e.data,
    ...(e.anexos || []).map((a) => [a?.nome, a?.url].filter(Boolean).join(' ')),
    TIPOS[e.tipo]?.nome,
    TIPOS[e.tipo]?.curto,
    ESTADOS[e.estado],
  ]
    .filter(Boolean)
    .join(' ');
}

export function correspondePesquisa(e, q) {
  const normQ = normalizarPesquisa(q).trim();
  if (!normQ) return true;
  const alvo = normalizarPesquisa(textoPesquisavelEvento(e));
  return normQ.split(/\s+/).every((tok) => alvo.includes(tok));
}

export function duracaoEventoHoras(e) {
  if (!horaValida(e?.inicio) || !horaValida(e?.fim) || e.fim <= e.inicio) return 0;
  const [hi, mi] = e.inicio.split(':').map(Number);
  const [hf, mf] = e.fim.split(':').map(Number);
  return Math.max(0, (hf * 60 + mf - (hi * 60 + mi)) / 60);
}

// Reúne todas as sessões não canceladas em que um participante esteve como orador ou moderador.
// Suporta correspondência por id estável de equipa (membroId / moderadorId) ou por nome normalizado.
// Separa os 13 domínios curriculares de MI das etiquetas de formato e calcula horas formativas.
export function sessoesDoParticipante(eventos, nome, ano = null, equipa = []) {
  const alvoNorm = normalizarNome(nome);
  const membro = (equipa || []).find((m) => m.id === nome || normalizarNome(m.nome) === alvoNorm);
  const alvoId = membro?.id || '';
  const nomeFinalNorm = membro ? normalizarNome(membro.nome) : alvoNorm;
  const mesmoParticipante = (nomeEv, idEv) => {
    if (alvoId && idEv && idEv === alvoId) return true;
    return !!nomeFinalNorm && normalizarNome(nomeEv) === nomeFinalNorm;
  };
  const setDominios = new Set(DOMINIOS_CURRICULARES);
  const todas = [];
  const domMap = new Map();
  const fmtMap = new Map();
  let apresentacoes = 0;
  let moderacoes = 0;
  let horasTotal = 0;
  let horasRealizadas = 0;
  let grau = membro?.grau || '';
  for (const e of (eventos || []).slice().sort(ordenar)) {
    if (e.estado === 'cancelada') continue;
    if (ano && !e.data.startsWith(`${ano}-`)) continue;
    const orador = (e.oradores || []).find((o) => mesmoParticipante(o?.nome, o?.membroId));
    const mod = mesmoParticipante(e.moderador, e.moderadorId);
    if (!orador && !mod) continue;
    const papeis = [];
    if (orador) {
      papeis.push('Orador');
      apresentacoes++;
      if (!grau && orador.grau) grau = orador.grau;
    }
    if (mod) {
      papeis.push('Moderador');
      moderacoes++;
    }
    const h = duracaoEventoHoras(e);
    horasTotal += h;
    if (e.estado === 'realizada') horasRealizadas += h;
    for (const tg of e.tags || []) {
      if (!tg) continue;
      if (setDominios.has(tg)) domMap.set(tg, (domMap.get(tg) || 0) + 1);
      else fmtMap.set(tg, (fmtMap.get(tg) || 0) + 1);
    }
    todas.push({ evento: e, papeis });
  }
  const dominios = [...domMap.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-PT')).map(([tag, count]) => ({ tag, count }));
  const etiquetasFormato = [...fmtMap.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-PT')).map(([tag, count]) => ({ tag, count }));
  return {
    todas,
    apresentacoes,
    moderacoes,
    grau,
    membro: membro || null,
    dominios,
    etiquetasFormato,
    horasTotal: Math.round(horasTotal * 10) / 10,
    horasRealizadas: Math.round(horasRealizadas * 10) / 10,
  };
}

// Equidade de participações por membro activo da equipa (para distribuição justa de convites).
export function equidadeEquipa(eventos, equipa = [], ano = null) {
  const activos = (equipa || []).filter((m) => m && m.activo !== false && String(m.nome || '').trim());
  const lista = activos.map((m) => {
    const res = sessoesDoParticipante(eventos, m.id || m.nome, ano, activos);
    return {
      id: m.id || '',
      nome: m.nome,
      grau: m.grau || '',
      setor: m.setor || '',
      apresentacoes: res.apresentacoes,
      moderacoes: res.moderacoes,
      total: res.todas.length,
      horasTotal: res.horasTotal,
    };
  }).sort((a, b) => a.total - b.total || a.apresentacoes - b.apresentacoes || a.nome.localeCompare(b.nome, 'pt-PT'));
  const semParticipacao = lista.filter((x) => x.total === 0).length;
  return { lista, semParticipacao };
}

// Gera datas em série (semanal/quinzenal), saltando feriados obrigatórios e pausas.
export function gerarDatasSerie(dataInicial, repeticoes, passoDias = 7, opcoes = {}) {
  const n = Math.min(20, Math.max(1, Math.floor(Number(repeticoes) || 1)));
  const passo = Math.max(1, Math.floor(Number(passoDias) || 7));
  if (!dataIsoValida(dataInicial)) return { datas: [], avisos: ['Data inicial inválida.'] };
  const pausas = opcoes?.pausas || [];
  const ferExtra = opcoes?.feriadosAdicionais || [];
  const bloqueios = opcoes?.bloqueios || [];
  const datas = [];
  const avisos = [];
  const ferCache = new Map();
  const obterFeriados = (ano) => {
    if (!ferCache.has(ano)) ferCache.set(ano, mapaFeriados([ano], ferExtra));
    return ferCache.get(ano);
  };
  let cur = deIso(dataInicial);
  let iter = 0;
  while (datas.length < n && iter < n * 6 + 30) {
    const s = iso(cur);
    const f = obterFeriados(cur.getFullYear()).get(s);
    const emFer = f && !f.facultativo;
    const pausado = emPausa(s, pausas);
    if (iter === 0 || (!emFer && !pausado)) {
      datas.push(s);
      const bls = bloqueiosNaData(bloqueios, s, { setor: opcoes?.setor || '', area: opcoes?.area || '', nomes: opcoes?.nomes || [] });
      if (bls.length) avisos.push(`${s}: coincide com bloqueio (${bls.map((b) => b.nome).join(', ')}).`);
      if (iter === 0 && (emFer || pausado)) avisos.push(`${s}: data inicial coincide com feriado ou pausa.`);
    } else if (emFer) {
      avisos.push(`${s}: saltado (${f.nome}).`);
    } else if (pausado) {
      avisos.push(`${s}: saltado (período de pausa).`);
    }
    cur = somarDias(cur, passo);
    iter++;
  }
  return { datas, avisos };
}

// --- Prontidão de preparação de uma sessão ----------------------------------
export function prontidaoEvento(e) {
  if (!e || e.estado === 'cancelada') return { feitos: 0, total: 0, pct: 0, emFalta: [] };
  const checks = [];
  if (e.tipo === 'visita') {
    checks.push(['Sector (enfermaria)', !!String(e.enfermaria || '').trim()]);
    checks.push(['Médico responsável', !!String(e.responsavel || '').trim()]);
    checks.push(['Tema ou notas', !!(String(e.titulo || '').trim() || String(e.notas || '').trim())]);
  } else {
    checks.push(['Tema', !!String(e.titulo || '').trim()]);
    checks.push(['Orador(es)', (e.oradores || []).some((o) => String(o?.nome || '').trim())]);
    const r = responsavel(e);
    if (r) checks.push([r.rotulo, !!r.bruto]);
    checks.push(['Local ou ligação', !!(String(e.local || '').trim() || String(e.ligacao || '').trim())]);
    if (e.tipo === 'externa') {
      const coi = normalizarCoi(e);
      checks.push(['Patrocinador', !!String(e.patrocinador || '').trim()]);
      checks.push(['Declaração de conflitos', coi.declaracaoRecebida]);
      if (e.coiChecklist) {
        checks.push(['Diapositivos revistos', coi.diapositivosRevistos]);
        checks.push(['Neutralidade verificada', coi.neutralidadeVerificada]);
      }
    }
  }
  const feitos = checks.filter(([, ok]) => ok).length;
  const total = checks.length;
  const emFalta = checks.filter(([, ok]) => !ok).map(([rot]) => rot);
  return { feitos, total, pct: total ? Math.round((100 * feitos) / total) : 0, emFalta };
}

// --- Bloqueios / congressos e rotação inteligente 2.0 -----------------------
export function bloqueiosNaData(bloqueios, dataIso, { setor = '', area = '', nomes = [] } = {}) {
  const nomesNorm = (nomes || []).map((n) => normalizarNome(n)).filter(Boolean);
  return (bloqueios || []).filter((b) => {
    if (!b || dataIso < b.inicio || dataIso > b.fim) return false;
    if (!b.ambito || b.ambito === 'todos') return true;
    if (b.ambito === 'sector') {
      const alvo = String(b.alvo || '').trim();
      return alvo && (alvo === setor || alvo === area);
    }
    if (b.ambito === 'membro') {
      const alvoNorm = normalizarNome(b.alvo);
      return !!alvoNorm && nomesNorm.includes(alvoNorm);
    }
    return false;
  });
}

export function distribuirRotacao(eventos, ano, ordem = ['1-D', '2-A', '2-C', 'UCIMI'], aPartirDe = '', opcoes = {}) {
  const tipo = opcoes?.tipo === 'mensal' ? 'mensal' : 'clinica';
  const campo = tipo === 'mensal' ? 'areaResponsavel' : 'setorResponsavel';
  const campoOutro = tipo === 'mensal' ? 'areaOutra' : 'setorOutro';
  const pesos = opcoes?.pesos || {};
  const bloqueios = Array.isArray(opcoes?.bloqueios) ? opcoes.bloqueios : [];
  const carga = new Map(ordem.map((s) => [s, 0]));
  const anoStr = String(ano);
  for (const e of eventos) {
    if (e.tipo === tipo && e.estado !== 'cancelada' && e.data.startsWith(`${anoStr}-`) && carga.has(e[campo])) {
      carga.set(e[campo], carga.get(e[campo]) + 1);
    }
  }
  const atribuicoes = [];
  const lista = eventos.map((e) => {
    if (e.tipo !== tipo || e.estado === 'cancelada' || !e.data.startsWith(`${anoStr}-`)) return e;
    if (aPartirDe && e.data < aPartirDe) return e;
    if (e[campo]) return e;
    const disponiveis = ordem.filter((s) => !bloqueiosNaData(bloqueios, e.data, tipo === 'mensal' ? { area: s } : { setor: s }).length);
    const candidatos = disponiveis.length ? disponiveis : ordem;
    // Escolhe o candidato com menor rácio carga/peso; desempata pela ordem configurada.
    let escolhido = candidatos[0];
    let menorRacio = (carga.get(escolhido) ?? 0) / Math.max(0.25, Number(pesos[escolhido]) || 1);
    for (const s of candidatos) {
      const r = (carga.get(s) ?? 0) / Math.max(0.25, Number(pesos[s]) || 1);
      if (r < menorRacio - 1e-9) {
        menorRacio = r;
        escolhido = s;
      }
    }
    carga.set(escolhido, (carga.get(escolhido) ?? 0) + 1);
    atribuicoes.push({ id: e.id, data: e.data, setor: escolhido, tipo, bloqueioIgnorado: !disponiveis.length });
    return { ...e, [campo]: escolhido, [campoOutro]: '' };
  });
  return { eventos: lista.sort(ordenar), atribuicoes };
}

// --- Esquema v2: migração automática e particionamento por ano --------------
export function migrarParaV2(dados) {
  const clone = structuredClone(dados || {});
  clone.versao = 2;
  if (!clone.configuracao || typeof clone.configuracao !== 'object' || Array.isArray(clone.configuracao)) {
    clone.configuracao = {};
  }
  const cfg = clone.configuracao;
  if (!Array.isArray(cfg.bloqueios)) cfg.bloqueios = [];
  if (!cfg.rotacao || typeof cfg.rotacao !== 'object') cfg.rotacao = {};
  if (!Array.isArray(cfg.rotacao.ordem) || !cfg.rotacao.ordem.length) cfg.rotacao.ordem = ['1-D', '2-A', '2-C', 'UCIMI'];
  if (!cfg.rotacao.pesos || typeof cfg.rotacao.pesos !== 'object') cfg.rotacao.pesos = { '1-D': 1, '2-A': 1, '2-C': 1, UCIMI: 1 };
  if (!Array.isArray(cfg.rotacao.ordemMensal) || !cfg.rotacao.ordemMensal.length) cfg.rotacao.ordemMensal = ['Área A', 'Área B', 'Área C', 'Área D'];
  if (!cfg.rotacao.pesosMensal || typeof cfg.rotacao.pesosMensal !== 'object') cfg.rotacao.pesosMensal = { 'Área A': 1, 'Área B': 1, 'Área C': 1, 'Área D': 1 };

  const idsUsados = new Set();
  const equipaNorm = Array.isArray(clone.equipa) ? clone.equipa : [];
  clone.equipa = equipaNorm.map((m) => {
    let id = typeof m.id === 'string' && m.id.trim() ? m.id.trim() : slugMembro(m.nome);
    if (idsUsados.has(id)) {
      let n = 2;
      while (idsUsados.has(`${id}-${n}`)) n++;
      id = `${id}-${n}`;
    }
    idsUsados.add(id);
    return {
      ...m,
      id,
      activo: m.activo !== false,
    };
  }).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-PT'));

  const porNome = new Map(clone.equipa.map((m) => [normalizarNome(m.nome), m]));
  clone.eventos = (Array.isArray(clone.eventos) ? clone.eventos : []).map((ev) => {
    const e = { ...ev };
    if (Array.isArray(e.oradores)) {
      e.oradores = e.oradores.map((o) => {
        if (!o || typeof o !== 'object') return o;
        const match = porNome.get(normalizarNome(o.nome));
        const membroId = o.membroId || match?.id || '';
        return membroId ? { ...o, membroId } : { ...o };
      });
    }
    if (e.moderador && !e.moderadorId) {
      const match = porNome.get(normalizarNome(e.moderador));
      if (match?.id) e.moderadorId = match.id;
    }
    if (e.tipo === 'externa') {
      const coi = normalizarCoi(e);
      e.coiChecklist = coi;
      e.declaracaoConflitos = coi.declaracaoRecebida;
    }
    return e;
  }).sort(ordenar);
  return clone;
}

export function particionarDadosV2(dados) {
  const v2 = migrarParaV2(dados);
  const actualizado = v2.actualizado || new Date().toISOString();
  v2.actualizado = actualizado;
  const anosMap = new Map();
  for (const e of v2.eventos) {
    const a = String(e.data || '').slice(0, 4);
    if (!/^\d{4}$/.test(a)) continue;
    if (!anosMap.has(a)) anosMap.set(a, []);
    anosMap.get(a).push(e);
  }
  const anosOrdenados = [...anosMap.keys()].sort();
  const anosFicheiros = Object.fromEntries(anosOrdenados.map((a) => [a, `anos/${a}.json`]));
  const anosObjs = new Map(anosOrdenados.map((a) => [a, { versao: 2, ano: Number(a), eventos: anosMap.get(a) }]));
  return {
    index: {
      versao: 2,
      actualizado,
      anos: anosOrdenados.map(Number),
      ficheiros: { config: 'config.json', equipa: 'equipa.json', anos: anosFicheiros },
    },
    config: { versao: 2, actualizado, configuracao: v2.configuracao },
    equipa: { versao: 2, actualizado, equipa: v2.equipa },
    anos: anosObjs,
    combinado: v2,
  };
}

export function reunirDadosV2({ index, config, equipa, anosLista = [] }) {
  const eventos = anosLista.flatMap((a) => (Array.isArray(a?.eventos) ? a.eventos : [])).sort(ordenar);
  return migrarParaV2({
    versao: 2,
    actualizado: index?.actualizado || config?.actualizado || new Date().toISOString(),
    configuracao: config?.configuracao || {},
    equipa: Array.isArray(equipa?.equipa) ? equipa.equipa : [],
    eventos,
  });
}

// --- Normalização e deduplicação de nomes -----------------------------------
export function normalizarNome(nome) {
  return String(nome || '')
    .trim()
    .replace(/^(?:prof\.?\s*(?:doutor(?:a)?|dra?\.?)?|dra\.?|dr\.?|enfa\.?|enf\.?)\s+/i, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-PT')
    .replace(/\s+/g, ' ');
}

export function detetarNomesSemelhantes(eventos) {
  const contagens = new Map();
  const somar = (raw) => {
    const n = String(raw || '').trim();
    if (!n) return;
    contagens.set(n, (contagens.get(n) || 0) + 1);
  };
  for (const e of eventos || []) {
    for (const o of e.oradores || []) somar(o?.nome);
    somar(e.moderador);
  }
  const grupos = new Map();
  for (const [nome, contagem] of contagens) {
    const norm = normalizarNome(nome);
    const tokens = norm.split(' ').filter(Boolean);
    const chave = tokens.length >= 2 ? `${tokens[0]} ${tokens[tokens.length - 1]}` : norm;
    if (!chave) continue;
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push({ nome, contagem, norm });
  }
  const resultado = [];
  for (const [chave, vars] of grupos) {
    if (vars.length < 2) continue;
    const variantes = vars
      .map(({ nome, contagem }) => ({ nome, contagem }))
      .sort((a, b) => b.contagem - a.contagem || a.nome.localeCompare(b.nome, 'pt-PT'));
    resultado.push({ chave, variantes });
  }
  return resultado.sort((a, b) => a.chave.localeCompare(b.chave, 'pt-PT'));
}

export function unificarNomeParticipante(eventos, variantes, destino, grauPadrao = '') {
  const alvo = String(destino || '').trim();
  if (!alvo) return (eventos || []).slice().sort(ordenar);
  const conjunto = new Set((variantes || []).map((v) => String(v).trim()));
  return (eventos || [])
    .map((e) => {
      let mudou = false;
      const oradores = (e.oradores || []).map((o) => {
        const n = String(o?.nome || '').trim();
        if (!conjunto.has(n)) return o;
        mudou = true;
        return { ...o, nome: alvo, grau: o.grau || grauPadrao || '' };
      });
      let moderador = e.moderador;
      if (conjunto.has(String(e.moderador || '').trim())) {
        moderador = alvo;
        mudou = true;
      }
      return mudou ? { ...e, oradores, moderador } : e;
    })
    .sort(ordenar);
}

// --- Filtro por sector (feeds .ics e vistas) --------------------------------
export function filtrarEventosSector(eventos, sector, incluirGerais = true) {
  const alvo = String(sector || '').trim();
  if (!alvo) return (eventos || []).slice().sort(ordenar);
  return (eventos || [])
    .filter((e) => {
      const r = responsavel(e);
      if (r && (r.valor === alvo || r.bruto === alvo)) return true;
      if (incluirGerais && (e.tipo === 'externa' || e.tipo === 'mensal')) return true;
      return false;
    })
    .sort(ordenar);
}

// --- Diferenças campo-a-campo entre dois eventos ----------------------------
const ROTULOS_CAMPOS_DIFF = {
  data: 'Data',
  inicio: 'Início',
  fim: 'Fim',
  titulo: 'Tema',
  estado: 'Estado',
  oradores: 'Orador(es)',
  moderador: 'Moderador',
  local: 'Local',
  ligacao: 'Ligação',
  patrocinador: 'Patrocinador',
  declaracaoConflitos: 'Conflitos de interesse',
  coiChecklist: 'Checklist COI',
  setorResponsavel: 'Sector responsável',
  setorOutro: 'Outro sector',
  areaResponsavel: 'Área responsável',
  areaOutra: 'Outra área',
  enfermaria: 'Enfermaria',
  responsavel: 'Médico responsável',
  tags: 'Áreas temáticas',
  objectivos: 'Objectivos',
  mensagensChave: 'Mensagens-chave',
  resumo: 'Pontos-chave',
  referencias: 'Referências',
  feedbackUrl: 'Ligação de feedback',
  notas: 'Notas',
  anexos: 'Anexos',
};

function valorCampoDiff(campo, val) {
  if (val === undefined || val === null || val === '') return '';
  if (campo === 'estado') return ESTADOS[val] || String(val);
  if (campo === 'declaracaoConflitos') return val ? 'Sim' : 'Não';
  if (campo === 'coiChecklist') {
    const n = COI_CAMPOS.filter(([k]) => val?.[k]).length;
    return `${n}/${COI_CAMPOS.length}`;
  }
  if (campo === 'mensagensChave') return (Array.isArray(val) ? val : []).filter(Boolean).join(' · ');
  if (campo === 'referencias') return (Array.isArray(val) ? val : []).map((r) => r?.titulo || r?.doi || r?.url || '').filter(Boolean).join(', ');
  if (campo === 'oradores') return (Array.isArray(val) ? val : []).map((o) => (o?.grau ? `${o.nome} (${o.grau})` : o?.nome || '')).filter(Boolean).join(', ');
  if (campo === 'tags') return (Array.isArray(val) ? val : []).join(', ');
  if (campo === 'anexos') return (Array.isArray(val) ? val : []).map((a) => a?.nome || a?.url || '').filter(Boolean).join(', ');
  return String(val);
}

export function diferencasEvento(antes, depois) {
  const diffs = [];
  for (const [chave, rotulo] of Object.entries(ROTULOS_CAMPOS_DIFF)) {
    const a = valorCampoDiff(chave, antes?.[chave]);
    const d = valorCampoDiff(chave, depois?.[chave]);
    if (a !== d) diffs.push({ campo: rotulo, chave, antes: a || '—', depois: d || '—' });
  }
  return diffs;
}

// --- Kit de comunicação (WhatsApp / email) ----------------------------------
function formatarDataPt(dataIso) {
  return new Intl.DateTimeFormat('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' }).format(deIso(dataIso));
}

export function formatarResumoSemana(eventos, inicioIso, fimIso, baseUrl = 'https://lspinhia.github.io/Area-C/') {
  const lista = (eventos || [])
    .filter((e) => e.data >= inicioIso && e.data <= fimIso && e.estado !== 'cancelada')
    .sort(ordenar);
  const cab = `*Agenda Formativa — Área C (Medicina Interna)*\n${formatarDataPt(inicioIso)} a ${formatarDataPt(fimIso)}`;
  if (!lista.length) return `${cab}\n\nSem actividades agendadas neste período.\n${baseUrl}`;
  const blocos = lista.map((e) => {
    const r = responsavel(e);
    const orads = (e.oradores || []).map((o) => o.nome).filter(Boolean).join(', ');
    return [
      `• *${formatarDataPt(e.data)}, ${e.inicio}–${e.fim}*`,
      `  ${TIPOS[e.tipo]?.curto || e.tipo}${r?.valor ? ` (${r.valor})` : ''}${e.titulo ? `: ${e.titulo}` : ''}`,
      orads ? `  Orador(es): ${orads}` : null,
      e.local ? `  Local: ${e.local}` : null,
      e.ligacao && urlSegura(e.ligacao) ? `  Link: ${e.ligacao}` : null,
    ].filter(Boolean).join('\n');
  });
  return `${cab}\n\n${blocos.join('\n\n')}\n\nCalendário completo: ${baseUrl}`;
}

export function formatarPedidoTema(e, baseUrl = 'https://lspinhia.github.io/Area-C/') {
  const r = responsavel(e);
  const resp = r?.valor ? ` (${r.rotulo}: ${r.valor})` : '';
  const falta = [];
  if (!String(e.titulo || '').trim()) falta.push('tema');
  if (!(e.oradores || []).some((o) => String(o?.nome || '').trim())) falta.push('orador(es)');
  if (e.tipo === 'externa' && !String(e.patrocinador || '').trim()) falta.push('patrocinador');
  const pedido = falta.length ? falta.join(' e ') : 'confirmação dos detalhes';
  return [
    `Bom dia!`,
    `Para preparação da *${TIPOS[e.tipo]?.nome || e.tipo}* de *${formatarDataPt(e.data)}, ${e.inicio}–${e.fim}*${resp}, solicitamos por favor a indicação de: *${pedido}*.`,
    e.local ? `Local previsto: ${e.local}` : null,
    `Detalhes da sessão: ${baseUrl}#ev/${encodeURIComponent(e.id)}`,
    `Obrigado!`,
  ].filter(Boolean).join('\n');
}

export function urlPedidoTemaMailto(e, baseUrl = 'https://lspinhia.github.io/Area-C/') {
  const assunto = `Área C — Pedido de tema: ${TIPOS[e.tipo]?.curto || e.tipo} (${e.data})`;
  const corpo = formatarPedidoTema(e, baseUrl).replace(/\*/g, '');
  return `mailto:?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(corpo)}`;
}

export function formatarProgramaMarkdown(eventos, titulo = 'Área C — Programa de Actividades', baseUrl = 'https://lspinhia.github.io/Area-C/') {
  const lista = (eventos || []).filter((e) => e && e.estado !== 'cancelada').slice().sort(ordenar);
  const linhas = [`# ${titulo}`, ''];
  if (!lista.length) {
    linhas.push('_Sem actividades agendadas neste período._', '');
    linhas.push(`Calendário completo: ${baseUrl}`);
    return linhas.join('\n') + '\n';
  }
  const porMes = new Map();
  for (const e of lista) {
    const k = String(e.data || '').slice(0, 7);
    if (!porMes.has(k)) porMes.set(k, []);
    porMes.get(k).push(e);
  }
  const escMd = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
  for (const [ym, evs] of porMes) {
    const [a, m] = ym.split('-').map(Number);
    const nome = new Intl.DateTimeFormat('pt-PT', { month: 'long', year: 'numeric' }).format(new Date(a, m - 1, 1));
    linhas.push(`## ${nome.charAt(0).toUpperCase() + nome.slice(1)}`, '');
    linhas.push('| Data | Hora | Tipo | Tema | Orador(es) | Sector / Área | Local | Estado |');
    linhas.push('|---|---|---|---|---|---|---|---|');
    for (const e of evs) {
      const orads = (e.oradores || []).map((o) => o?.nome).filter(Boolean).join(', ') || '—';
      const r = responsavel(e)?.valor || '—';
      linhas.push(`| ${escMd(e.data)} | ${escMd(e.inicio)}–${escMd(e.fim)} | ${escMd(TIPOS[e.tipo]?.curto || e.tipo)} | ${escMd(e.titulo || 'Por definir')} | ${escMd(orads)} | ${escMd(r)} | ${escMd(e.local || '—')} | ${escMd(ESTADOS[e.estado] || e.estado)} |`);
    }
    linhas.push('');
  }
  linhas.push(`Calendário completo: ${baseUrl}`);
  return linhas.join('\n') + '\n';
}
