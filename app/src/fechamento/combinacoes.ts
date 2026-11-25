// Combinações e bits. Usado pelo gerador; o verificador tem enumeração própria.

/** Quantidade de bits 1 de um inteiro de 32 bits. */
export function contarBits(x: number): number {
  let v = x | 0;
  v -= (v >>> 1) & 0x55555555;
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  v = (v + (v >>> 4)) & 0x0f0f0f0f;
  return Math.imul(v, 0x01010101) >>> 24;
}

/** C(n, k) exato (n pequeno). */
export function binomial(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  const m = Math.min(k, n - k);
  for (let i = 1; i <= m; i++) r = (r * (n - m + i)) / i;
  return Math.round(r);
}

/**
 * Todas as combinações de `k` posições entre 0..n-1, em ordem lexicográfica, como
 * máscaras de bits (bit p = posição p). Exige n <= 30.
 */
export function mascarasDeCombinacoes(n: number, k: number): Int32Array {
  const total = binomial(n, k);
  const saida = new Int32Array(total);
  if (total === 0) return saida;
  const idx = Array.from({ length: k }, (_, i) => i);
  for (let c = 0; c < total; c++) {
    let m = 0;
    for (let i = 0; i < k; i++) m |= 1 << (idx[i] as number);
    saida[c] = m;
    // Próxima combinação lexicográfica.
    let i = k - 1;
    while (i >= 0 && (idx[i] as number) === n - k + i) i--;
    if (i < 0) break;
    idx[i] = (idx[i] as number) + 1;
    for (let j = i + 1; j < k; j++) idx[j] = (idx[j - 1] as number) + 1;
  }
  return saida;
}

/**
 * Combinações de tamanho `a` entre `n` posições, planas: `a` índices por combinação,
 * em ordem lexicográfica. Serve para montar submáscaras de uma lista de posições.
 */
export function indicesDeCombinacoes(n: number, a: number): Uint8Array {
  const total = binomial(n, a);
  const saida = new Uint8Array(total * a);
  if (a === 0) return saida;
  const idx = Array.from({ length: a }, (_, i) => i);
  for (let c = 0; c < total; c++) {
    for (let i = 0; i < a; i++) saida[c * a + i] = idx[i] as number;
    let i = a - 1;
    while (i >= 0 && (idx[i] as number) === n - a + i) i--;
    if (i < 0) break;
    idx[i] = (idx[i] as number) + 1;
    for (let j = i + 1; j < a; j++) idx[j] = (idx[j - 1] as number) + 1;
  }
  return saida;
}
