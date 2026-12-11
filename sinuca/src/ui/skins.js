/**
 * Skins (só visual) e progressão. Nada aqui muda a física nem o resultado:
 * em mesa paga o servidor continua forçando o taco "padrao" (atributos), e a
 * aparência vale para todos.
 *
 * Para criar uma skin nova, acrescente um item em SKINS.bolas / mesas / tacos.
 * Os estilos de bola ('resina', 'marfim', 'neon', 'marmore', 'royal') estão
 * implementados em ballfx.js.
 */

export const RARIDADE = {
  comum: { nome: 'Comum', cor: '#9fb0d0' },
  raro: { nome: 'Raro', cor: '#4cc9f0' },
  epico: { nome: 'Épico', cor: '#b983ff' },
  lendario: { nome: 'Lendário', cor: '#ffc94d' },
};

const POOL = ['#f4f1e6', '#f2c12e', '#1f4fb5', '#d42a2a', '#5b2a86', '#f07a1a', '#1c8a4a', '#7a1f1f', '#141414'];
const SINUCA = ['#f4f1e6', '#c8102e', '#f5c400', '#14804a', '#6b3a1f', '#1e4fc2', '#ef7fb0', '#121212'];

/** @typedef {{ id:string, nome:string, raridade:keyof typeof RARIDADE, nivel:number }} Item */

export const SKINS = {
  /** @type {(Item & { estilo:'resina'|'marfim'|'neon'|'marmore'|'royal', pool:string[], sinuca:string[], brilho:number, branca:string, pontos:string })[]} */
  bolas: [
    { id: 'resina', nome: 'Resina', raridade: 'comum', nivel: 1, estilo: 'resina', pool: POOL, sinuca: SINUCA, brilho: 1, branca: '#f6f3ea', pontos: '#d42a2a' },
    { id: 'marfim', nome: 'Marfim', raridade: 'comum', nivel: 2, estilo: 'marfim', pool: ['#efe6cf', '#d9a93a', '#35569a', '#b2423a', '#6d4a85', '#cf7a35', '#3f7a58', '#6b3a32', '#2a2522'], sinuca: ['#efe6cf', '#a9322f', '#d8b13a', '#3d7a54', '#5e4030', '#34559a', '#cf8aa4', '#2a2522'], brilho: 0.45, branca: '#efe6cf', pontos: '#a9322f' },
    { id: 'neon', nome: 'Neon', raridade: 'raro', nivel: 3, estilo: 'neon', pool: ['#ffffff', '#ffe14d', '#4d86ff', '#ff3b5c', '#b57bff', '#ff8a2b', '#2be38f', '#ff5a7a', '#9aa4ff'], sinuca: ['#ffffff', '#ff3b5c', '#ffe14d', '#2be38f', '#c9894d', '#4d86ff', '#ff7bc0', '#9aa4ff'], brilho: 0.9, branca: '#e8f6ff', pontos: '#4cc9f0' },
    { id: 'marmore', nome: 'Mármore', raridade: 'raro', nivel: 5, estilo: 'marmore', pool: ['#f1efe9', '#e0b94a', '#3c63b8', '#c8403f', '#7a4aa0', '#e08a3a', '#2f8f5b', '#8a3a3a', '#23211f'], sinuca: ['#f1efe9', '#b8323a', '#e0b94a', '#2f8f5b', '#7a5236', '#3c63b8', '#e090b0', '#23211f'], brilho: 0.95, branca: '#f4f2ec', pontos: '#7c7a74' },
    { id: 'royal', nome: 'Real', raridade: 'lendario', nivel: 8, estilo: 'royal', pool: ['#fbf4dc', '#c9961f', '#1b3f9a', '#a3182f', '#4b1f7a', '#b5561a', '#0f6b3c', '#5c1426', '#0d0d12'], sinuca: ['#fbf4dc', '#a3182f', '#c9961f', '#0f6b3c', '#5a3418', '#1b3f9a', '#c46a98', '#0d0d12'], brilho: 1.15, branca: '#fbf4dc', pontos: '#c9961f' },
  ],
  /** pano null = cor do modo de jogo */
  mesas: [
    { id: 'modo', nome: 'Clássica', raridade: 'comum', nivel: 1, pano: null, madeira: ['#8a3d1d', '#552211', '#2f120a'], ferragem: '#b8913a', diamante: '#efe3c2' },
    { id: 'torneio', nome: 'Azul torneio', raridade: 'comum', nivel: 2, pano: '#1f6aa5', madeira: ['#6b4a2c', '#43301d', '#26190f'], ferragem: '#b9c3cf', diamante: '#f1ead2' },
    { id: 'cassino', nome: 'Vinho cassino', raridade: 'raro', nivel: 4, pano: '#8c1d3a', madeira: ['#3a2a22', '#241812', '#120b08'], ferragem: '#e0b94a', diamante: '#ffe9a8' },
    { id: 'noite', nome: 'Roxo noite', raridade: 'epico', nivel: 6, pano: '#4b2a8a', madeira: ['#2a2d3a', '#181a24', '#0b0c12'], ferragem: '#9ad8ff', diamante: '#dfe6ff' },
    { id: 'ouro', nome: 'Grafite e ouro', raridade: 'lendario', nivel: 9, pano: '#2b3138', madeira: ['#c9a24a', '#8a6420', '#4d3410'], ferragem: '#f3d27a', diamante: '#fff3cf' },
  ],
  /** `stats` liga ao TACOS do motor; só vale em mesa grátis. */
  tacos: [
    { id: 'madeira', nome: 'Pau-marfim', raridade: 'comum', nivel: 1, stats: 'padrao', look: { haste: ['#e8cf9a', '#c79a56'], cabo: ['#3a1c0e', '#1c0c05'], anel: '#d8b04a', ponta: '#4a9be0' } },
    { id: 'classico', nome: 'Mogno clássico', raridade: 'comum', nivel: 2, stats: 'classico', look: { haste: ['#d9b27a', '#a9763c'], cabo: ['#7a2a1a', '#3b120a'], anel: '#e8d9a8', ponta: '#3d8fd1' } },
    { id: 'ebano', nome: 'Ébano e ouro', raridade: 'raro', nivel: 4, stats: 'padrao', look: { haste: ['#e9d6a6', '#c9a566'], cabo: ['#23201f', '#0c0a0a'], anel: '#f3d27a', ponta: '#e9e4d6' } },
    { id: 'carbono', nome: 'Carbono', raridade: 'raro', nivel: 6, stats: 'carbono', look: { haste: ['#6c7480', '#3a4048'], cabo: ['#1c2026', '#0a0c0f'], anel: '#e5384f', ponta: '#e9e4d6', trama: true } },
    { id: 'neon', nome: 'Neon', raridade: 'epico', nivel: 7, stats: 'padrao', look: { haste: ['#1b2442', '#0e1530'], cabo: ['#10162c', '#070b18'], anel: '#4cc9f0', ponta: '#4cc9f0', neon: '#4cc9f0' } },
    { id: 'rubi', nome: 'Rubi real', raridade: 'lendario', nivel: 10, stats: 'padrao', look: { haste: ['#f0dfb4', '#d8b46a'], cabo: ['#a3102c', '#4a0612'], anel: '#ffd878', ponta: '#ffd878', brilho: true } },
  ],
};

/** @param {'bolas'|'mesas'|'tacos'} tipo @param {string} id */
export function acha(tipo, id) {
  const lista = /** @type {any[]} */ (SKINS[tipo]);
  return lista.find((s) => s.id === id) ?? lista[0];
}

// ---------- progressão (só cosmético; fica no aparelho) ----------
export const nivelDe = (/** @type {number} */ xp) => 1 + Math.floor(Math.sqrt(Math.max(0, xp) / 30));
export const xpDoNivel = (/** @type {number} */ n) => (n - 1) ** 2 * 30;
export function progresso(/** @type {number} */ xp) {
  const n = nivelDe(xp), a = xpDoNivel(n), b = xpDoNivel(n + 1);
  return { nivel: n, xp, fracao: (xp - a) / (b - a), falta: b - xp };
}
/** XP de uma partida: vitória rende mais, jogar já rende. */
export const xpDaPartida = (/** @type {boolean} */ ganhou, /** @type {number} */ aposta) => (ganhou ? 40 : 15) + (aposta > 0 ? 5 : 0);
