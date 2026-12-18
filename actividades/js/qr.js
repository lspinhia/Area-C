// Gerador de código QR (ISO/IEC 18004, modo byte, correcção L, versões 1–5, até 106 bytes UTF-8).
// Sem dependências externas. Módulo partilhado pelo navegador e pelos scripts Node.

export function qrMatriz(texto) {
  const bytes = new TextEncoder().encode(String(texto ?? ''));
  // [versão, tamanho, bytesDados, bytesEC, maxBytes, centroAlinhamento]
  const tabela = [
    [1, 21, 19, 7, 17, 0],
    [2, 25, 34, 10, 32, 18],
    [3, 29, 55, 15, 53, 22],
    [4, 33, 80, 20, 78, 26],
    [5, 37, 108, 26, 106, 30],
  ];
  const cfg = tabela.find((c) => bytes.length <= c[4]);
  if (!cfg) throw new Error(`Texto demasiado longo para QR (máx. 106 bytes, recebeu ${bytes.length}).`);
  const [versao, tamanho, nDados, nEc, , align] = cfg;

  // GF(256) com polinómio primitivo 0x11d
  const exp = new Uint8Array(512);
  const log = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    exp[i] = x;
    log[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) exp[i] = exp[i - 255];
  const gfMul = (a, b) => (a && b ? exp[log[a] + log[b]] : 0);

  const poliGerador = (grau) => {
    let p = [1];
    for (let i = 0; i < grau; i++) {
      const r = new Array(p.length + 1).fill(0);
      const raiz = exp[i];
      for (let j = 0; j < p.length; j++) {
        r[j] ^= p[j];
        r[j + 1] ^= gfMul(p[j], raiz);
      }
      p = r;
    }
    return p;
  };

  const reedSolomon = (dados, grau) => {
    const gen = poliGerador(grau);
    const resto = new Uint8Array(grau);
    for (const b of dados) {
      const fator = b ^ resto[0];
      for (let i = 0; i < grau - 1; i++) resto[i] = resto[i + 1] ^ gfMul(gen[i + 1], fator);
      resto[grau - 1] = gfMul(gen[grau], fator);
    }
    return resto;
  };

  // Sequência de bits (modo byte 0100 + comprimento 8 bits + dados + terminador + padding)
  const bits = [];
  const porBits = (val, n) => {
    for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  porBits(0b0100, 4);
  porBits(bytes.length, 8);
  for (const b of bytes) porBits(b, 8);
  const capBits = nDados * 8;
  porBits(0, Math.min(4, capBits - bits.length));
  while (bits.length % 8) bits.push(0);
  const padBytes = [0xec, 0x11];
  let pi = 0;
  while (bits.length < capBits) {
    porBits(padBytes[pi % 2], 8);
    pi++;
  }
  const dados = new Uint8Array(nDados);
  for (let i = 0; i < nDados; i++) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j];
    dados[i] = b;
  }
  const ec = reedSolomon(dados, nEc);
  const stream = [];
  for (const b of dados) for (let i = 7; i >= 0; i--) stream.push((b >>> i) & 1);
  for (const b of ec) for (let i = 7; i >= 0; i--) stream.push((b >>> i) & 1);

  // Construção da matriz base e marcação das zonas fixas
  const base = Array.from({ length: tamanho }, () => new Uint8Array(tamanho));
  const fixo = Array.from({ length: tamanho }, () => new Uint8Array(tamanho));
  const definir = (r, c, v) => {
    if (r < 0 || c < 0 || r >= tamanho || c >= tamanho) return;
    base[r][c] = v ? 1 : 0;
    fixo[r][c] = 1;
  };

  const finder = (r0, c0) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const fora = r < 0 || r > 6 || c < 0 || c > 6;
        const escuro = !fora && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        definir(r0 + r, c0 + c, escuro);
      }
    }
  };
  finder(0, 0);
  finder(0, tamanho - 7);
  finder(tamanho - 7, 0);

  for (let i = 8; i < tamanho - 8; i++) {
    definir(6, i, i % 2 === 0);
    definir(i, 6, i % 2 === 0);
  }

  if (align) {
    for (let r = -2; r <= 2; r++) {
      for (let c = -2; c <= 2; c++) {
        const escuro = Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0);
        definir(align + r, align + c, escuro);
      }
    }
  }

  // Reservar áreas de informação de formato + módulo escuro obrigatório
  for (let i = 0; i <= 8; i++) {
    if (!fixo[8][i]) fixo[8][i] = 1;
    if (!fixo[i][8]) fixo[i][8] = 1;
  }
  for (let i = 0; i < 8; i++) {
    if (!fixo[8][tamanho - 1 - i]) fixo[8][tamanho - 1 - i] = 1;
    if (!fixo[tamanho - 1 - i][8]) fixo[tamanho - 1 - i][8] = 1;
  }
  definir(4 * versao + 9, 8, 1);

  // Colocação dos bits em ziguezague (da direita para a esquerda, saltando a coluna 6)
  let si = 0;
  let subir = true;
  for (let c = tamanho - 1; c > 0; c -= 2) {
    if (c === 6) c--;
    for (let passo = 0; passo < tamanho; passo++) {
      const r = subir ? tamanho - 1 - passo : passo;
      for (let dx = 0; dx < 2; dx++) {
        const col = c - dx;
        if (!fixo[r][col]) base[r][col] = si < stream.length ? stream[si++] : 0;
      }
    }
    subir = !subir;
  }

  // Funções de máscara ISO/IEC 18004
  const mascaras = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (_r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
  ];

  // BCH(15,5) para informação de formato (nível L = 01)
  const bitsFormato = (mask) => {
    const data = (0b01 << 3) | mask;
    let d = data << 10;
    for (let i = 14; i >= 10; i--) {
      if ((d >>> i) & 1) d ^= 0x537 << (i - 10);
    }
    return ((data << 10) | d) ^ 0x5412;
  };

  const aplicarFormato = (m, mask) => {
    const fmt = bitsFormato(mask);
    const bit = (i) => (fmt >>> i) & 1;
    for (let i = 0; i <= 5; i++) m[8][i] = bit(14 - i);
    m[8][7] = bit(8);
    m[8][8] = bit(7);
    m[7][8] = bit(6);
    for (let i = 0; i <= 5; i++) m[5 - i][8] = bit(5 - i);
    for (let i = 0; i < 7; i++) m[tamanho - 1 - i][8] = bit(14 - i);
    for (let i = 0; i < 8; i++) m[8][tamanho - 8 + i] = bit(7 - i);
  };

  const penalidade = (m) => {
    let p = 0;
    // Regra 1: corridas horizontais e verticais >= 5
    for (let r = 0; r < tamanho; r++) {
      let runH = 1;
      let runV = 1;
      for (let c = 1; c < tamanho; c++) {
        if (m[r][c] === m[r][c - 1]) runH++;
        else {
          if (runH >= 5) p += 3 + (runH - 5);
          runH = 1;
        }
        if (m[c][r] === m[c - 1][r]) runV++;
        else {
          if (runV >= 5) p += 3 + (runV - 5);
          runV = 1;
        }
      }
      if (runH >= 5) p += 3 + (runH - 5);
      if (runV >= 5) p += 3 + (runV - 5);
    }
    // Regra 2: blocos 2×2 da mesma cor
    for (let r = 0; r < tamanho - 1; r++) {
      for (let c = 0; c < tamanho - 1; c++) {
        const v = m[r][c];
        if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) p += 3;
      }
    }
    // Regra 3: padrões semelhantes ao finder (1:1:3:1:1 com 4 brancos)
    const p1 = '10111010000';
    const p2 = '00001011101';
    for (let r = 0; r < tamanho; r++) {
      let sH = '';
      let sV = '';
      for (let c = 0; c < tamanho; c++) {
        sH += m[r][c];
        sV += m[c][r];
      }
      for (let i = 0; i <= tamanho - 11; i++) {
        const a = sH.slice(i, i + 11);
        const b = sV.slice(i, i + 11);
        if (a === p1 || a === p2) p += 40;
        if (b === p1 || b === p2) p += 40;
      }
    }
    // Regra 4: proporção de módulos escuros
    let escuros = 0;
    for (let r = 0; r < tamanho; r++) for (let c = 0; c < tamanho; c++) if (m[r][c]) escuros++;
    const pct = (escuros * 100) / (tamanho * tamanho);
    p += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return p;
  };

  let melhor = null;
  let melhorPen = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const m = base.map((linha) => new Uint8Array(linha));
    const fn = mascaras[mask];
    for (let r = 0; r < tamanho; r++) {
      for (let c = 0; c < tamanho; c++) {
        if (!fixo[r][c] && fn(r, c)) m[r][c] ^= 1;
      }
    }
    aplicarFormato(m, mask);
    const pen = penalidade(m);
    if (pen < melhorPen) {
      melhorPen = pen;
      melhor = m;
    }
  }
  return { versao, tamanho, modulos: melhor.map((linha) => Array.from(linha)) };
}

export function qrSvg(texto, { tamanhoPx = 128, rotulo = 'Código QR' } = {}) {
  try {
    const { tamanho, modulos } = qrMatriz(texto);
    const margem = 4;
    const total = tamanho + margem * 2;
    let d = '';
    for (let r = 0; r < tamanho; r++) {
      for (let c = 0; c < tamanho; c++) {
        if (modulos[r][c]) d += `M${c + margem},${r + margem}h1v1h-1z`;
      }
    }
    const rotEsc = String(rotulo).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
    return `<svg class="qr-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${tamanhoPx}" height="${tamanhoPx}" shape-rendering="crispEdges" role="img" aria-label="${rotEsc}"><rect width="${total}" height="${total}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  } catch {
    return '';
  }
}
