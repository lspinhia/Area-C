// Exportação iCalendar (RFC 5545). Módulo partilhado pelo navegador e pelo Node.
import { TIPOS, ESTADOS, responsavel, urlSegura } from './regras.js';

const escapar = (t = '') =>
  String(t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

// Dobra linhas a 75 octetos, conforme a norma.
function dobrar(linha) {
  const enc = new TextEncoder();
  if (enc.encode(linha).length <= 75) return linha;
  const partes = [];
  let actual = '';
  for (const ch of linha) {
    const limite = partes.length ? 74 : 75;
    if (enc.encode(actual + ch).length > limite) {
      partes.push(actual);
      actual = ch;
    } else actual += ch;
  }
  partes.push(actual);
  return partes.join('\r\n ');
}

const dt = (data, hora) => `${data.replace(/-/g, '')}T${hora.replace(':', '')}00`;

const FUSO = [
  'BEGIN:VTIMEZONE',
  'TZID:Europe/Lisbon',
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:+0000',
  'TZOFFSETTO:+0100',
  'TZNAME:WEST',
  'DTSTART:19700329T010000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0000',
  'TZNAME:WET',
  'DTSTART:19701025T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
];

export function tituloEvento(e) {
  const t = TIPOS[e.tipo]?.curto || e.tipo;
  const r = responsavel(e);
  const area = r?.valor ? ` · ${r.valor}` : '';
  return `${t}${area}${e.titulo ? ': ' + e.titulo : ''}`;
}

export function gerarIcs(eventos, nomeCalendario = 'Actividades formativas e científicas — Medicina Interna, Área C') {
  const agora = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const linhas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Medicina Interna Area C//Actividades formativas//PT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapar(nomeCalendario)}`,
    'X-WR-TIMEZONE:Europe/Lisbon',
    'REFRESH-INTERVAL;VALUE=DURATION:PT12H',
    ...FUSO,
  ];
  for (const e of eventos) {
    const oradores = (e.oradores || []).map((o) => (o.grau ? `${o.nome} (${o.grau})` : o.nome)).join('; ');
    const desc = [
      TIPOS[e.tipo]?.nome,
      e.titulo && `Tema: ${e.titulo}`,
      oradores && `Orador(es): ${oradores}`,
      e.moderador && `Moderador: ${e.moderador}`,
      responsavel(e)?.valor && `${responsavel(e).rotulo}: ${responsavel(e).valor}`,
      e.patrocinador && `Patrocinador: ${e.patrocinador}`,
      e.enfermaria && `Enfermaria: ${e.enfermaria}`,
      e.responsavel && `Responsável: ${e.responsavel}`,
      e.ligacao && `Ligação: ${e.ligacao}`,
      `Estado: ${ESTADOS[e.estado] || e.estado}`,
      e.notas,
    ]
      .filter(Boolean)
      .join('\n');
    linhas.push(
      'BEGIN:VEVENT',
      `UID:${e.id}@area-c-medicina`,
      `DTSTAMP:${agora}`,
      `DTSTART;TZID=Europe/Lisbon:${dt(e.data, e.inicio)}`,
      `DTEND;TZID=Europe/Lisbon:${dt(e.data, e.fim)}`,
      `SUMMARY:${escapar(tituloEvento(e))}`,
      `DESCRIPTION:${escapar(desc)}`,
      `CATEGORIES:${escapar(TIPOS[e.tipo]?.curto || e.tipo)}`,
      `STATUS:${e.estado === 'cancelada' ? 'CANCELLED' : 'CONFIRMED'}`,
      ...(e.local ? [`LOCATION:${escapar(e.local)}`] : []),
      ...(e.ligacao && urlSegura(e.ligacao) ? [`URL:${e.ligacao}`] : []),
      ...(e.estado !== 'cancelada'
        ? [
            'BEGIN:VALARM',
            'ACTION:DISPLAY',
            'TRIGGER:-PT30M',
            `DESCRIPTION:${escapar('Lembrete: ' + tituloEvento(e))}`,
            'END:VALARM',
          ]
        : []),
      'END:VEVENT',
    );
  }
  linhas.push('END:VCALENDAR');
  return linhas.map(dobrar).join('\r\n') + '\r\n';
}
