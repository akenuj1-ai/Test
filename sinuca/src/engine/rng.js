/**
 * Gerador pseudoaleatório semeado (mulberry32). O estado é um objeto simples
 * `{ s }`, então dá para clonar uma partida com JSON e reproduzir tudo.
 * Usado para montar o triângulo, sortear quem sai e os multiplicadores do
 * Luck Shot. Em produção a semente vem do servidor (ver docs/ANTICHEAT.md).
 */

/** @param {number} seed */
export function criaRng(seed) {
  return { s: seed >>> 0 };
}

/** Número em [0, 1). Avança o estado. @param {{s:number}} r */
export function aleatorio(r) {
  r.s = (r.s + 0x6d2b79f5) >>> 0;
  let t = r.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Inteiro em [0, n). @param {{s:number}} r @param {number} n */
export function inteiro(r, n) {
  return Math.floor(aleatorio(r) * n);
}

/** Embaralha no lugar (Fisher–Yates). @template T @param {{s:number}} r @param {T[]} a */
export function embaralha(r, a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = inteiro(r, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Normal padrão (Box–Muller). @param {{s:number}} r */
export function gauss(r) {
  let u = 0;
  while (u === 0) u = aleatorio(r);
  const v = aleatorio(r);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Semente nova a partir do relógio e do Math.random — só para o servidor simulado. */
export function sementeNova() {
  return (Math.floor(Math.random() * 2 ** 32) ^ Date.now()) >>> 0;
}
