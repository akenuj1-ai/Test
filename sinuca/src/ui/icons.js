/**
 * Ícones em SVG desenhados à mão (traço de 2px, grade 24×24) e as fichas de
 * cassino. Tudo em código: nítido em qualquer tela, sem arquivos de imagem.
 * Os ícones usam `currentColor`, então mudam de cor pelo CSS.
 */

const TRACO = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

/** @type {Record<string,string>} */
const CAMINHOS = {
  jogar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.2"/><path d="M12 3v5.8M12 15.2V21M3 12h5.8M15.2 12H21" opacity=".55"/>',
  luck: '<path d="M12 21c-1-3.6-1-6.6 0-9M12 12c-4.2-.3-6.4-2.6-6.4-6 3.6 0 6 2.2 6.4 6zM12 12c.2-3.8 2.4-6 6.4-6 0 3.6-2.2 5.8-6.4 6zM12 12c-3 3.6-3.4 6.8-.4 8.8M12 12c3 3.6 3.4 6.8.4 8.8"/>',
  skins: '<path d="M12 3c5 0 9 3.6 9 8 0 2.7-2.2 4-4.3 4H15c-1.2 0-1.8 1-1.4 2 .5 1.4-.2 3-2 3C6.6 20 3 16 3 11.5 3 6.6 7 3 12 3z"/><circle cx="7.8" cy="11" r="1.1"/><circle cx="11" cy="7.4" r="1.1"/><circle cx="15.6" cy="8.4" r="1.1"/>',
  carteira: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><path d="M4 7.5V17a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H6.5A2.5 2.5 0 0 1 4 7.5z"/><circle cx="16" cy="13.5" r="1.2"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  voltar: '<path d="M15 5l-7 7 7 7"/>',
  som: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  mudo: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  um: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.6-3.8 3.4-6 7-6s6.4 2.2 7 6"/>',
  dois: '<circle cx="8" cy="8.5" r="3"/><circle cx="16.5" cy="9.5" r="2.5"/><path d="M2.6 19c.4-3.2 2.6-5 5.4-5s5 1.8 5.4 5M15 14.2c2.8-.4 5.2 1 5.9 4.2"/>',
  bot: '<rect x="4.5" y="8" width="15" height="11" rx="3"/><path d="M12 8V4.5"/><circle cx="12" cy="3.8" r="1"/><circle cx="9" cy="13" r="1.3"/><circle cx="15" cy="13" r="1.3"/><path d="M9.5 16.5h5M2.5 13v2M21.5 13v2"/>',
  trofeu: '<path d="M7.5 4h9v4.5a4.5 4.5 0 0 1-9 0V4zM7.5 6H4.5c0 3 1.3 4.5 3.2 4.7M16.5 6h3c0 3-1.3 4.5-3.2 4.7M12 13v4M8.5 20.5h7M9.5 17h5l.7 3.5H8.8z"/>',
  relogio: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4.4l2.6 1.6M9.5 3h5"/>',
  estrela: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/>',
  cadeado: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  raio: '<path d="M13.5 3L5.5 13.5h5.5L10 21l8.5-10.8h-5.8z"/>',
  efeito: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="1.2"/><path d="M12 3.5v4M12 16.5v4M3.5 12h4M16.5 12h4" opacity=".55"/>',
  alvo: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6"/>',
  copiar: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>',
  check: '<path d="M5 12.8l4.4 4.4L19 7.5"/>',
  esq: '<path d="M4.5 9.5A8 8 0 1 1 5 15M4.5 4.5v5h5"/>',
  dir: '<path d="M19.5 9.5A8 8 0 1 0 19 15M19.5 4.5v5h-5"/>',
};

/** SVG pronto para inserir no HTML. @param {string} nome @param {number} [tam] */
export function icone(nome, tam = 22) {
  const d = CAMINHOS[nome] ?? '';
  return `<svg class="ico" viewBox="0 0 24 24" width="${tam}" height="${tam}" ${TRACO} aria-hidden="true" focusable="false">${d}</svg>`;
}

/** Marca do jogo: bola 8 com um taco dourado atravessando. */
export function logoSvg(/** @type {number} */ tam = 34) {
  return `<svg class="logoMarca" viewBox="0 0 40 40" width="${tam}" height="${tam}" aria-hidden="true">
<defs><radialGradient id="lg1" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#5a5f72"/><stop offset=".55" stop-color="#14161f"/><stop offset="1" stop-color="#05060a"/></radialGradient>
<linearGradient id="lg2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset=".5" stop-color="#f6c453"/><stop offset="1" stop-color="#b07a1c"/></linearGradient></defs>
<path d="M2.5 37.5L24 16" stroke="url(#lg2)" stroke-width="3" stroke-linecap="round"/><circle cx="23" cy="17" r="1.6" fill="#7fd0ff"/>
<circle cx="22" cy="18" r="14" fill="url(#lg1)" stroke="url(#lg2)" stroke-width="2"/>
<circle cx="22" cy="18" r="6.2" fill="#f5f2ea"/><text x="22" y="21.6" text-anchor="middle" font-family="'Lilita One',sans-serif" font-size="9.5" fill="#10121a">8</text>
<ellipse cx="16.5" cy="11" rx="4" ry="2.2" fill="#fff" opacity=".22" transform="rotate(-30 16.5 11)"/></svg>`;
}

/** Cor da ficha por valor da mesa (centavos). */
const CORES_FICHA = [
  [0, ['#2dd4a0', '#0b7a5a']], [500, ['#ef476f', '#8f1736']], [1000, ['#4cc9f0', '#17688a']], [2500, ['#2dd47a', '#0d6b3a']],
  [5000, ['#ff9a3c', '#a2500a']], [10000, ['#3a3f52', '#0e1018']], [25000, ['#b983ff', '#52239e']], [50000, ['#ff6fb5', '#9a1f62']], [100000, ['#ffd66b', '#a8741a']],
];
export const corDaFicha = (/** @type {number} */ valor) => (CORES_FICHA.find(([v]) => v === valor) ?? CORES_FICHA[0])[1];

/**
 * Ficha de cassino: aro tracejado, miolo colorido e o valor.
 * @param {number} valor centavos (0 = grátis) @param {string} rotulo texto no miolo @param {number} [tam]
 */
export function fichaSvg(valor, rotulo, tam = 64) {
  const [a, b] = corDaFicha(valor), id = `f${valor}x${tam}`;
  return `<svg class="fichaSvg" viewBox="0 0 64 64" width="${tam}" height="${tam}" aria-hidden="true">
<defs><radialGradient id="${id}" cx=".38" cy=".3" r=".9"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs>
<circle cx="32" cy="32" r="30" fill="url(#${id})"/>
<circle cx="32" cy="32" r="30" fill="none" stroke="#fff" stroke-width="7" stroke-dasharray="9.4 9.4" opacity=".95" transform="rotate(8 32 32)"/>
<circle cx="32" cy="32" r="30" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="1.5"/>
<circle cx="32" cy="32" r="21.5" fill="url(#${id})" stroke="rgba(255,255,255,.8)" stroke-width="1.6"/>
<circle cx="32" cy="32" r="18" fill="none" stroke="rgba(0,0,0,.18)" stroke-width="1"/>
<text x="32" y="${rotulo.length > 4 ? 37 : 38}" text-anchor="middle" font-family="'Lilita One',sans-serif" font-size="${rotulo.length > 4 ? 12.5 : rotulo.length > 3 ? 15 : 18}" fill="#fff" stroke="rgba(0,0,0,.35)" stroke-width=".6" paint-order="stroke">${rotulo}</text>
<ellipse cx="22" cy="17" rx="9" ry="4.5" fill="#fff" opacity=".22" transform="rotate(-28 22 17)"/></svg>`;
}
