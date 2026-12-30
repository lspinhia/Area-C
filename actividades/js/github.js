// Integração com GitHub Git Data API (publicação atómica particionada v2, fusão a 3 vias, PRs e histórico/reversão).
import {
  duplicadas, validarDados, fundirDados, ordenar, migrarParaV2, particionarDadosV2,
  resumoAlteracoes, verificarDadosDoentes,
} from './regras.js';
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
  const dir = caminho.includes('/') ? caminho.slice(0, caminho.lastIndexOf('/')) : '';
  return {
    repo: g.repo,
    ramo,
    caminho,
    dir,
    caminhoEnc: caminho.split('/').map(encodeURIComponent).join('/'),
    token: String(g?.token || '').trim() || configGithub().token,
  };
}

function formatarNotaPr(base, actual, nota, versaoApp = '') {
  const diff = resumoAlteracoes(base, actual);
  const tagV = versaoApp ? ` (v${versaoApp})` : '';
  const linhas = [
    nota ? nota : 'Proposta de actualização das actividades da Área C.',
    '',
    '### Resumo das alterações',
    `- **+${diff.adicionadas.length}** actividade(s) nova(s)`,
    `- **~${diff.alteradas.length}** actividade(s) alterada(s)`,
    `- **-${diff.eliminadas.length}** actividade(s) eliminada(s)`,
    diff.configAlterada ? '- Configuração actualizada' : null,
    diff.equipaAlterada ? '- Directório de equipa actualizado' : null,
    '',
    `> Submetido automaticamente pela aplicação Área C — Actividades Formativas e Científicas${tagV}. Sem dados clínicos de doentes.`,
  ];
  return linhas.filter((l) => l !== null).join('\n');
}

export async function publicarGithub(g, notaCommit = '', { modo = 'direto', versaoApp = '' } = {}) {
  const { repo, ramo, dir, caminhoEnc, token } = validarConfigGithub(g);
  if (!token) throw new Error('Indique o token de acesso pessoal.');
  const cab = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  const ghJson = async (endpoint, opts = {}) => {
    const r = await fetch(`https://api.github.com/repos/${repo}/${endpoint}`, {
      ...opts,
      headers: { ...cab, ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(opts.headers || {}) },
      cache: 'no-store',
    });
    if (!r.ok) {
      const msg = (await r.json().catch(() => ({}))).message || '';
      throw new Error(`GitHub respondeu ${r.status}${msg ? `: ${msg}` : ''}`);
    }
    return r.json();
  };

  // Ler ref e commit base
  const refData = await ghJson(`git/ref/heads/${encodeURIComponent(ramo)}`);
  const headSha = refData.object.sha;
  const commitBase = await ghJson(`git/commits/${headSha}`);
  const baseTreeSha = commitBase.tree.sha;

  // Ler actividades.json remoto para fusão a 3 vias
  let base = null;
  try { base = JSON.parse(localStorage.getItem(CHAVE_BASE) || 'null'); } catch { base = null; }
  const r1 = await fetch(`https://api.github.com/repos/${repo}/contents/${caminhoEnc}?ref=${encodeURIComponent(ramo)}`, { headers: cab, cache: 'no-store' });
  let remoto = null;
  if (r1.ok) {
    const j = await r1.json();
    try { remoto = descodificarConteudoBase64(j.content); } catch { remoto = null; }
  }
  let dadosProntos = migrarParaV2(appState.dados);
  if (remoto && validarDados(remoto).length === 0) {
    const remotoV2 = migrarParaV2(remoto);
    if (remotoV2.actualizado !== (base?.actualizado ?? appState.publicados?.actualizado)) {
      const quando = remotoV2.actualizado ? new Date(remotoV2.actualizado).toLocaleString('pt-PT') : 'data desconhecida';
      if (base) {
        const { dados: fundidos, conflitos } = fundirDados(migrarParaV2(base), dadosProntos, remotoV2);
        const aviso = conflitos.length
          ? `Os dados publicados mudaram (${quando}) desde que começou a editar, e ${conflitos.length} item(ns) foram alterados dos dois lados (${conflitos.slice(0, 5).join(', ')}).\n\nAs alterações separadas são juntas; nesses itens prevalece a sua versão.\n\nDeseja continuar?`
          : `Os dados publicados mudaram (${quando}) desde que começou a editar.\n\nAs alterações de ambos os lados serão juntas automaticamente, sem perder nenhuma.\n\nDeseja continuar?`;
        if (!(await confirmarDialogo('Fusão de alterações', aviso, { confirmarTexto: modo === 'pr' ? 'Criar proposta' : 'Publicar' }))) {
          throw new Error('Operação cancelada. Nada foi alterado no GitHub.');
        }
        dadosProntos = migrarParaV2(fundidos);
      } else {
        const ok = await confirmarDialogo(
          'Substituir dados publicados?',
          `Os dados publicados mudaram (${quando}) desde que começou a editar e não é possível juntá-los automaticamente.\n\nContinuar vai SUBSTITUIR essas alterações pelo seu rascunho.`,
          { perigo: true, confirmarTexto: 'Substituir e continuar' },
        );
        if (!ok) throw new Error('Operação cancelada. Nada foi alterado no GitHub.');
      }
    }
  }

  const repetidas = duplicadas(dadosProntos.eventos);
  if (repetidas.length) {
    throw new Error(`Há sessões repetidas no mesmo dia (${repetidas.slice(0, 3).map((d) => d.chave.replaceAll('|', ' ').trim()).join('; ')}). Corrija ou cancele uma delas antes de publicar.`);
  }

  // Alerta anti-dados de doentes nas actividades novas/alteradas
  const diff = resumoAlteracoes(base || appState.publicados, dadosProntos);
  const achadosPii = [...diff.adicionadas, ...diff.alteradas].flatMap((ev) => verificarDadosDoentes(ev).map((a) => `${ev.data}: ${a.motivo} («${a.trecho}»)`));
  if (achadosPii.length) {
    const ok = await confirmarDialogo(
      'Possível dado identificável detectado',
      `O verificador automático encontrou ${achadosPii.length} padrão(ões) semelhantes a dados de doentes:\n\n• ${achadosPii.slice(0, 6).join('\n• ')}\n\nO repositório é público. Confirma que NÃO se trata de informação identificável de doentes?`,
      { perigo: true, confirmarTexto: 'Confirmo — continuar' },
    );
    if (!ok) throw new Error('Publicação cancelada para revisão de privacidade.');
  }

  // Ler index.json remoto para limpar ficheiros anos/YYYY.json que deixaram de existir
  const prefixo = dir ? `${dir}/` : '';
  const indexEnc = `${prefixo}index.json`.split('/').map(encodeURIComponent).join('/');
  let anosRemotos = [];
  try {
    const rIdx = await fetch(`https://api.github.com/repos/${repo}/contents/${indexEnc}?ref=${encodeURIComponent(ramo)}`, { headers: cab, cache: 'no-store' });
    if (rIdx.ok) {
      const idxJson = descodificarConteudoBase64((await rIdx.json()).content);
      anosRemotos = Object.keys(idxJson?.ficheiros?.anos || {});
    }
  } catch { /* ignora se ainda não existir index.json */ }

  dadosProntos.actualizado = new Date().toISOString();
  const part = particionarDadosV2(dadosProntos);
  const ficheiros = [
    [`${prefixo}index.json`, JSON.stringify(part.index, null, 2) + '\n'],
    [`${prefixo}config.json`, JSON.stringify(part.config, null, 2) + '\n'],
    [`${prefixo}equipa.json`, JSON.stringify(part.equipa, null, 2) + '\n'],
    [`${prefixo}actividades.json`, JSON.stringify(part.combinado, null, 2) + '\n'],
  ];
  for (const [ano, obj] of part.anos) {
    ficheiros.push([`${prefixo}anos/${ano}.json`, JSON.stringify(obj, null, 2) + '\n']);
  }

  const treeEntries = [];
  for (const [p, conteudo] of ficheiros) {
    const blob = await ghJson('git/blobs', {
      method: 'POST',
      body: JSON.stringify({ content: codificarConteudoBase64(conteudo), encoding: 'base64' }),
    });
    treeEntries.push({ path: p, mode: '100644', type: 'blob', sha: blob.sha });
  }
  for (const anoRem of anosRemotos) {
    if (/^\d{4}$/.test(anoRem) && !part.anos.has(anoRem)) {
      treeEntries.push({ path: `${prefixo}anos/${anoRem}.json`, mode: '100644', type: 'blob', sha: null });
    }
  }
  const newTree = await ghJson('git/trees', {
    method: 'POST',
    body: JSON.stringify({ base_tree: baseTreeSha, tree: treeEntries }),
  });
  const msg = String(notaCommit || '').trim() || `Actualização das actividades (${new Date().toLocaleString('pt-PT')})`;
  const newCommit = await ghJson('git/commits', {
    method: 'POST',
    body: JSON.stringify({ message: msg, tree: newTree.sha, parents: [headSha] }),
  });

  if (modo === 'pr') {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 13);
    const branch = `proposta/${stamp}-${Math.random().toString(36).slice(2, 5)}`;
    await ghJson('git/refs', {
      method: 'POST',
      body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: newCommit.sha }),
    });
    const pr = await ghJson('pulls', {
      method: 'POST',
      body: JSON.stringify({
        title: msg,
        body: formatarNotaPr(base || appState.publicados, dadosProntos, notaCommit, versaoApp),
        head: branch,
        base: ramo,
      }),
    });
    return { modo: 'pr', sha: newCommit.sha, branch, prUrl: pr.html_url, prNumero: pr.number };
  }

  await ghJson(`git/refs/heads/${encodeURIComponent(ramo)}`, {
    method: 'PATCH',
    body: JSON.stringify({ sha: newCommit.sha, force: false }),
  });
  appState.dados = dadosProntos;
  appState.publicados = structuredClone(dadosProntos);
  localStorage.removeItem(CHAVE_RASCUNHO);
  localStorage.removeItem(CHAVE_BASE);
  return { modo: 'direto', sha: newCommit.sha, url: `https://github.com/${repo}/commit/${newCommit.sha}` };
}

export async function listarHistoricoGithub(g) {
  const { repo, ramo, caminho, token } = validarConfigGithub(g);
  const url = `https://api.github.com/repos/${repo}/commits?path=${encodeURIComponent(caminho)}&sha=${encodeURIComponent(ramo)}&per_page=10`;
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
  const v2 = migrarParaV2(obj);
  v2.eventos = (v2.eventos || []).sort(ordenar);
  return v2;
}
