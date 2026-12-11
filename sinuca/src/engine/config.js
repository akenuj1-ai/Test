/**
 * Constantes do motor. Nada aqui sabe de cor, fonte ou pixel: unidades são
 * "unidades de mesa" (a área de jogo mede 1000 × 500) e segundos.
 * O visual vive em src/ui/theme.js.
 */

export const W = 1000;
export const H = 500;
export const R = 12;          // raio da bola
export const RAIL = 38;       // largura da borda de madeira (só desenho e limites)

// abertura das caçapas
const BOCA_CANTO = 34;
const BOCA_MEIO = 28;

/** Centro e raio de captura de cada caçapa. Ordem: sup-esq, sup-meio, sup-dir, inf-esq, inf-meio, inf-dir. */
export const CACAPAS = [
  { x: -4, y: -4, r: 24 }, { x: W / 2, y: -12, r: 21 }, { x: W + 4, y: -4, r: 24 },
  { x: -4, y: H + 4, r: 24 }, { x: W / 2, y: H + 12, r: 21 }, { x: W + 4, y: H + 4, r: 24 },
];

/** Ponto para onde mirar a bola-objeto em cada caçapa (usado pelo bot e pela cantada). */
export const MIRA_CACAPA = [
  { x: 2, y: 2 }, { x: W / 2, y: -6, meio: true }, { x: W - 2, y: 2 },
  { x: 2, y: H - 2 }, { x: W / 2, y: H + 6, meio: true }, { x: W - 2, y: H - 2 },
];

/** Tabelas (bordas de borracha) como segmentos [x1,y1,x2,y2]. As pontas funcionam como "bicos". */
export const TABELAS = [
  [BOCA_CANTO, 0, W / 2 - BOCA_MEIO, 0], [W / 2 + BOCA_MEIO, 0, W - BOCA_CANTO, 0],
  [BOCA_CANTO, H, W / 2 - BOCA_MEIO, H], [W / 2 + BOCA_MEIO, H, W - BOCA_CANTO, H],
  [0, BOCA_CANTO, 0, H - BOCA_CANTO], [W, BOCA_CANTO, W, H - BOCA_CANTO],
];

/**
 * Física. Passo fixo: a mesma tacada dá sempre o mesmo resultado, o que
 * permite ao servidor refazer a partida a partir das entradas (anti-cheat).
 */
export const FISICA = {
  DT: 1 / 600,        // passo fixo (s)
  MAXV: 2400,         // velocidade da branca com força 100% e taco padrão
  ROLAMENTO: 250,     // desaceleração rolando (u/s²)
  ARRASTO: 0.3,       // desaceleração extra proporcional à velocidade (1/s)
  DESLIZE: 750,       // atrito de deslizamento pano × bola (u/s²) — converte efeito em movimento
  E_BOLA: 0.95,       // restituição bola × bola
  E_TABELA: 0.75,     // restituição bola × tabela
  ATRITO_TABELA: 0.22,// quanto do escorregamento lateral a tabela corrige (efeito lateral)
  GIRO_LATERAL: 1.25, // efeito máximo (fração da velocidade) com a ponta no limite da bola
  DECAI_LATERAL: 1.2, // perda do efeito lateral por segundo
  PARADA: 3,          // abaixo disso a bola para
  TEMPO_MAX: 40,      // segundos simulados no máximo por tacada
};

/**
 * Tacos. Nas mesas pagas todos usam o PADRÃO (regra de igualdade).
 * forca: multiplica a velocidade máxima · efeito: multiplica o efeito máximo
 * mira: multiplica o comprimento da linha-guia depois do contato.
 */
export const TACOS = {
  padrao: { id: 'padrao', nome: 'Padrão', forca: 1, efeito: 1, mira: 1 },
  classico: { id: 'classico', nome: 'Clássico', forca: 0.96, efeito: 1.15, mira: 1.2 },
  carbono: { id: 'carbono', nome: 'Carbono', forca: 1.08, efeito: 1.1, mira: 1.35 },
};

/** Valores em centavos. 0 = mesa grátis. */
export const APOSTAS = [0, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000];
export const TAXA_CASA = 0.05;

export const LUCK = {
  ENTRADAS: [500, 1000, 2500, 5000, 10000],
  MULTIPLICADORES: [1.5, 2, 2, 3, 5, 10],
};

/** Níveis do bot: desvio da mira (graus), erro de força, candidatos simulados, joga posição? */
export const BOT = [
  null,
  { nome: 'Iniciante', erro: 2.2, forca: 0.10, cand: 4, posicao: false, efeito: false },
  { nome: 'Fácil', erro: 1.6, forca: 0.08, cand: 5, posicao: false, efeito: false },
  { nome: 'Médio', erro: 1.1, forca: 0.06, cand: 7, posicao: true, efeito: false },
  { nome: 'Difícil', erro: 0.75, forca: 0.045, cand: 9, posicao: true, efeito: true },
  { nome: 'Mestre', erro: 0.45, forca: 0.03, cand: 12, posicao: true, efeito: true },
];

export const RELOGIO_TACADA = 40; // segundos por tacada (jogador humano)
