// Integração com GitHub Contents/Commits API (publicação com fusão a 3 vias e histórico/reversão).
import { duplicadas, validarDados, fundirDados, ordenar } from './regras.js';
import {
  appState, CHAVE_GITHUB, CHAVE_TOKEN_SESSAO, CHAVE_RASCUNHO, CHAVE_BASE, confirmarDialogo,
} from './state.js';

export function configGithub() {
  let g = {};
  try { g = JSON.parse(localStorage.getItem(CHAVE_GITHUB) || '{}'); } catch { g = {}; }
  const lembrado = g.token || '';
  const { token: _t, lembrar: _l, ...resto } = g;
  return {
    repo: 'lspinhia/Area-C',
    ramo: 'main',
    caminho: 'actividades/data/actividades.json',
    ...resto,
    token: sessionStorage.getItem(CHAVE_TOKEN_SESSAO) || lembrado,
    lembrar: !!lembrado,
  };
}

function descodificarConteudoBase64(b64) {
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(String(b64).replace(/\n/g, '')), (c) => c.charCodeAt(0))));
}

function codificarConteudoBase64(texto) {
  const bytes = new TextEncoder().encode(texto);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function validarConfigGithub(g) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Sem ligação à Internet. Ligue-se para comunicar com o GitHub.');
  }
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(String(g?.repo || ''))) {
    throw new Error('Repositório inválido. Use o formato utilizador/repositorio.');
  }
  const ramo = String(g?.ramo || '');
  if (!ramo || ramo.includes('..') || !/^[A-Za-z0-9._/-]+$/.test(ramo)) {
    throw new Error('Nome de ramo inválido.');
  }
  const caminho = String(g?.caminho || '');
  if (!caminho || caminho.startsWith('/') || caminho.includes('..') || /[?#\\]/.test(caminho)) {
    throw new Error('Caminho do ficheiro inválido.');
  }
  return {
    repo: g.repo,
    ramo,
    caminhoEnc: caminho.split('/').map(encodeURIComponent).join('/'),
    token: String(g?.token || '').trim() || configGithub().token,
  };
}

export async function publicarGithub(g, notaCommit = '') {
  const { repo, ramo, caminhoEnc, token } = validarConfigGithub(g);
  if (!token) throw new Error('Indique o token de acesso pessoal.');
  const url = `https://api.github.com/repos/${repo}/contents/${caminhoEnc}`;
  const cab = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  const r1 = await fetch(`${url}?ref=${encodeURIComponent(ramo)}`, { headers: cab, cache: 'no-store' });
  if (!r1.ok && r1.status !== 404) throw new Error(`GitHub respondeu ${r1.status} ao ler o ficheiro. Verifique o token e o repositório.`);
  let sha;
  let remoto = null;
  if (r1.ok) {
    const j = await r1.json();
    sha = j.sha;
    try { remoto = descodificarConteudoBase64(j.content); } catch { remoto = null; }
  }
  if (remoto && validarDados(remoto).length === 0) {
    let base = null;
    try { base = JSON.parse(localStorage.getItem(CHAVE_BASE) || 'null'); } catch { base = null; }
    if (remoto.actualizado !== (base?.actualizado ?? appState.publicados?.actualizado)) {
      const quando = remoto.actualizado ? new Date(remoto.actualizado).toLocaleString('pt-PT') : 'data desconhecida';
      if (base) {
        const { dados: fundidos, conflitos } = fundirDados(base, appState.dados, remoto);
        const aviso = conflitos.length
          ? `Os dados publicados mudaram (${quando}) desde que começou a editar, e ${conflitos.length} item(ns) foram alterados dos dois lados (${conflitos.slice(0, 5).join(', ')}).\n\nAs alterações separadas são juntas; nesses itens prevalece a sua versão.\n\nDeseja publicar?`
          : `Os dados publicados mudaram (${quando}) desde que começou a editar.\n\nAs alterações de ambos os lados serão juntas automaticamente, sem perder nenhuma.\n\nDeseja publicar?`;
        if (!(await confirmarDialogo('Fusão de alterações', aviso, { confirmarTexto: 'Publicar' }))) {
          throw new Error('Publicação cancelada. Nada foi alterado no GitHub.');
        }
        appState.dados = fundidos;
      } else {
        const ok = await confirmarDialogo(
          'Substituir dados publicados?',
          `Os dados publicados mudaram (${quando}) desde que começou a editar e não é possível juntá-los automaticamente.\n\nPublicar vai SUBSTITUIR essas alterações pelo seu rascunho.`,
          { perigo: true, confirmarTexto: 'Substituir e publicar' },
        );
        if (!ok) throw new Error('Publicação cancelada. Nada foi alterado no GitHub.');
      }
    }
  }
  const repetidas = duplicadas(appState.dados.eventos);
  if (repetidas.length) {
    throw new Error(`Há sessões repetidas no mesmo dia (${repetidas.slice(0, 3).map((d) => d.chave.replaceAll('|', ' ').trim()).join('; ')}). Corrija ou cancele uma delas antes de publicar.`);
  }
  appState.dados.actualizado = new Date().toISOString();
  const texto = JSON.stringify(appState.dados, null, 2) + '\n';
  const msg = String(notaCommit || '').trim() || `Actualização das actividades (${new Date().toLocaleString('pt-PT')})`;
  const r2 = await fetch(url, {
    method: 'PUT',
    headers: { ...cab, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: msg, content: codificarConteudoBase64(texto), sha, branch: ramo }),
  });
  if (!r2.ok) throw new Error(`GitHub respondeu ${r2.status} ao gravar: ${(await r2.json().catch(() => ({}))).message || ''}`);
  appState.publicados = structuredClone(appState.dados);
  localStorage.removeItem(CHAVE_RASCUNHO);
  localStorage.removeItem(CHAVE_BASE);
}

export async function listarHistoricoGithub(g) {
  const { repo, ramo, caminhoEnc, token } = validarConfigGithub(g);
  const url = `https://api.github.com/repos/${repo}/commits?path=${encodeURIComponent(g.caminho)}&sha=${encodeURIComponent(ramo)}&per_page=10`;
  const cab = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (token) cab.Authorization = `Bearer ${token}`;
  const r = await fetch(url, { headers: cab, cache: 'no-store' });
  if (!r.ok) throw new Error(`Não foi possível obter o histórico (GitHub ${r.status}).`);
  const lista = await r.json();
  return lista.map((c) => ({
    sha: c.sha,
    curto: String(c.sha || '').slice(0, 7),
    mensagem: String(c.commit?.message || '').split('\n')[0],
    autor: c.commit?.author?.name || '',
    data: c.commit?.author?.date || '',
  }));
}

export async function carregarVersaoGithub(g, sha) {
  const { repo, caminhoEnc, token } = validarConfigGithub(g);
  const url = `https://api.github.com/repos/${repo}/contents/${caminhoEnc}?ref=${encodeURIComponent(sha)}`;
  const cab = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (token) cab.Authorization = `Bearer ${token}`;
  const r = await fetch(url, { headers: cab, cache: 'no-store' });
  if (!r.ok) throw new Error(`Não foi possível carregar essa versão (GitHub ${r.status}).`);
  const j = await r.json();
  const obj = descodificarConteudoBase64(j.content);
  const erros = validarDados(obj);
  if (erros.length) throw new Error(`A versão seleccionada tem erros de validação: ${erros[0]}`);
  obj.eventos = (obj.eventos || []).sort(ordenar);
  return obj;
}
