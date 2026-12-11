/** Sons sintetizados (sem arquivos). Só tocam depois do primeiro toque do jogador. */

/** @type {AudioContext|null} */
let ac = null;
let ultimo = 0;
let silencio = false;

/** Liga ou desliga o som. */
export function setMudo(/** @type {boolean} */ v) { silencio = v; }
export function estaMudo() { return silencio; }

export function acordaSom() {
  try {
    // @ts-ignore
    if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
  } catch { ac = null; }
}

const TIPOS = {
  bola: { f: 1900, d: 0.05, onda: 'triangle' },
  tabela: { f: 380, d: 0.07, onda: 'sine' },
  cacapa: { f: 110, d: 0.25, onda: 'sine' },
  taco: { f: 900, d: 0.06, onda: 'triangle' },
};

/** @param {string} tipo @param {number} forca 0..1 */
export function som(tipo, forca) {
  if (!ac || silencio) return;
  const t = ac.currentTime;
  if (t - ultimo < 0.012) return;
  ultimo = t;
  const s = TIPOS[/** @type {keyof typeof TIPOS} */ (tipo)];
  if (!s) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = /** @type {OscillatorType} */ (s.onda); o.frequency.value = s.f;
  g.gain.setValueAtTime(Math.max(0.0001, Math.min(0.45, forca * 0.5)), t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + s.d);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + s.d);
}
