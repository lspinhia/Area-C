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

export const slugSector = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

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
    if (e.ligacao && !urlSegura(e.ligacao)) erros.push(`${ref}: ligação não permitida (só http, https ou mailto)`);
    for (const a of Array.isArray(e.anexos) ? e.anexos : []) {
      if (!a || !urlSegura(a.url)) erros.push(`${ref}: anexo com endereço não permitido`);
    }
  }
  if (dados.equipa !== undefined) {
    if (!Array.isArray(dados.equipa)) erros.push('Directório de equipa inválido.');
    else {
      for (const m of dados.equipa) {
        if (!m || typeof m !== 'object' || !String(m.nome || '').trim()) erros.push('Directório de equipa: membro sem nome.');
        else if (m.grau !== undefined && typeof m.grau !== 'string') erros.push(`Directório de equipa (${m.nome}): grau inválido.`);
        else if (m.setor !== undefined && typeof m.setor !== 'string') erros.push(`Directório de equipa (${m.nome}): sector inválido.`);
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
    const porNome = (arr) => new Map((arr || []).map((m) => [normalizarNome(m.nome), m]));
    const eb = porNome(base.equipa);
    const em = porNome(meu.equipa);
    const ed = porNome(deles.equipa);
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
      checks.push(['Patrocinador', !!String(e.patrocinador || '').trim()]);
      checks.push(['Conflitos de interesse', !!e.declaracaoConflitos]);
    }
  }
  const feitos = checks.filter(([, ok]) => ok).length;
  const total = checks.length;
  const emFalta = checks.filter(([, ok]) => !ok).map(([rot]) => rot);
  return { feitos, total, pct: total ? Math.round((100 * feitos) / total) : 0, emFalta };
}

// --- Rotação equilibrada de sectores (Sessão Clínica) -----------------------
export function distribuirRotacao(eventos, ano, ordem = ['1-D', '2-A', '2-C', 'UCIMI'], aPartirDe = '') {
  const carga = new Map(ordem.map((s) => [s, 0]));
  const anoStr = String(ano);
  for (const e of eventos) {
    if (e.tipo === 'clinica' && e.estado !== 'cancelada' && e.data.startsWith(`${anoStr}-`) && carga.has(e.setorResponsavel)) {
      carga.set(e.setorResponsavel, carga.get(e.setorResponsavel) + 1);
    }
  }
  const atribuicoes = [];
  const lista = eventos.map((e) => {
    if (e.tipo !== 'clinica' || e.estado === 'cancelada' || !e.data.startsWith(`${anoStr}-`)) return e;
    if (aPartirDe && e.data < aPartirDe) return e;
    if (e.setorResponsavel) return e;
    // Escolhe o sector com menor carga; desempata pela ordem configurada.
    let escolhido = ordem[0];
    let menor = carga.get(escolhido) ?? 0;
    for (const s of ordem) {
      const c = carga.get(s) ?? 0;
      if (c < menor) {
        menor = c;
        escolhido = s;
      }
    }
    carga.set(escolhido, menor + 1);
    atribuicoes.push({ id: e.id, data: e.data, setor: escolhido });
    return { ...e, setorResponsavel: escolhido, setorOutro: '' };
  });
  return { eventos: lista.sort(ordenar), atribuicoes };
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
  setorResponsavel: 'Sector responsável',
  setorOutro: 'Outro sector',
  areaResponsavel: 'Área responsável',
  areaOutra: 'Outra área',
  enfermaria: 'Enfermaria',
  responsavel: 'Médico responsável',
  tags: 'Áreas temáticas',
  resumo: 'Pontos-chave',
  notas: 'Notas',
  anexos: 'Anexos',
};

function valorCampoDiff(campo, val) {
  if (val === undefined || val === null || val === '') return '';
  if (campo === 'estado') return ESTADOS[val] || String(val);
  if (campo === 'declaracaoConflitos') return val ? 'Sim' : 'Não';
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
