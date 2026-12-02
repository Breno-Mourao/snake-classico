/**
 * @file Configuração do jogo: constantes, temas, modos e mapa de teclas.
 *
 * Este módulo não toca no DOM nem guarda estado. Tudo é congelado
 * (Object.freeze) para que nenhuma parte do código altere a configuração
 * por acidente.
 */

/* ------------------------------------------------------------------ */
/* Temas                                                              */
/* ------------------------------------------------------------------ */

/**
 * Paleta de um tema. Arrays seguem sempre a mesma ordem:
 * `body` [claro, médio, escuro] · `key` [degradê 1, degradê 2, número, letras]
 * · `soft` e `ok` [degradê 1, degradê 2, texto].
 *
 * @typedef {object} Theme
 * @property {string}   name  nome exibido no menu
 * @property {string}   lcd   fundo da tela
 * @property {string}   px    cor do pixel aceso
 * @property {string[]} body  degradê da carcaça
 * @property {string[]} key   teclas numéricas
 * @property {string[]} soft  teclas de função (Menu, Pausa)
 * @property {string[]} ok    tecla OK
 * @property {string}   icon  ícones sobre a carcaça
 * @property {string}   ring  aro em volta da moldura da tela
 */

/**
 * Temas disponíveis. O contraste da tela (lcd × px) é ≥ 6:1 em todos.
 * "Original" usa a paleta da Nokia 3310 Jam (itch.io).
 * O primeiro tema também está em `:root` no CSS, para a página já abrir pintada.
 * @type {readonly Theme[]}
 */
export const THEMES = Object.freeze([
  { name: 'Grafite',  lcd: '#9fbfa6', px: '#232d21', body: ['#3e474e', '#23292e', '#121518'], key: ['#59636a', '#373f45', '#e8eef0', '#b6c2c7'], soft: ['#2c3338', '#171b1f', '#c9d3d7'], ok: ['#6a757c', '#434c52', '#f2f5f6'], icon: '#d9e3df', ring: '#2a3136' },
  { name: 'Original', lcd: '#c7f0d8', px: '#43523d', body: ['#3e474e', '#23292e', '#121518'], key: ['#59636a', '#373f45', '#e8eef0', '#b6c2c7'], soft: ['#2c3338', '#171b1f', '#c9d3d7'], ok: ['#6a757c', '#434c52', '#f2f5f6'], icon: '#d9e3df', ring: '#2a3136' },
  { name: 'Oliva',    lcd: '#b3c08a', px: '#263015', body: ['#596040', '#393e28', '#1d2014'], key: ['#757b57', '#4f553b', '#f1f2e4', '#cdd0b4'], soft: ['#3a3f29', '#20231a', '#d5d8c2'], ok: ['#878d66', '#5e6446', '#fafbef'], icon: '#e3e6d0', ring: '#3a3f2b' },
  { name: 'Âmbar',    lcd: '#e9a23b', px: '#341a03', body: ['#4b3b2f', '#2e231b', '#17110c'], key: ['#6b5747', '#48392d', '#f6eadf', '#d4c1af'], soft: ['#33281f', '#1b1510', '#e0d0c0'], ok: ['#7d6754', '#56463a', '#fbf3ea'], icon: '#ecdccb', ring: '#3a2e25' },
  { name: 'Glacial',  lcd: '#94cce6', px: '#0d2a3d', body: ['#5b6871', '#3a444b', '#1e2429'], key: ['#7a8892', '#55626b', '#eff5f9', '#c6d3db'], soft: ['#3a444c', '#20272c', '#d5e0e7'], ok: ['#8b99a3', '#63717a', '#fafdff'], icon: '#e1ebf1', ring: '#3b464e' },
  { name: 'Marfim',   lcd: '#8f998f', px: '#171612', body: ['#ece8df', '#d2cdc1', '#aaa597'], key: ['#f7f5f0', '#d9d4c9', '#2a2723', '#6d675f'], soft: ['#c5bfb2', '#a9a397', '#2f2c27'], ok: ['#8c877c', '#6b665d', '#fbfaf7'], icon: '#3b3833', ring: '#b9b3a6' }
].map(Object.freeze));

/* ------------------------------------------------------------------ */
/* Modos e mapas                                                      */
/* ------------------------------------------------------------------ */

/**
 * Modos de jogo. `id` é usado no código; `recordKey` é o prefixo do
 * recorde salvo no navegador (não mude, ou os recordes antigos somem).
 * @type {readonly {id: 'classic'|'maze'|'accel'|'timed'|'portals', name: string, recordKey: string}[]}
 */
export const MODES = Object.freeze([
  { id: 'classic', name: 'Clássico',   recordKey: '' },
  { id: 'maze',    name: 'Labirinto',  recordKey: 'lab' },
  { id: 'accel',   name: 'Acelerando', recordKey: 'acc' },
  { id: 'timed',   name: 'Cronômetro', recordKey: 'time' },
  { id: 'portals', name: 'Portais',    recordKey: 'por' }
].map(Object.freeze));

/** Mapas do modo Labirinto (gerados a partir do tamanho da grade). */
export const MAPS = Object.freeze(['Caixa', 'Cruz', 'Corredores']);

/* ------------------------------------------------------------------ */
/* Ritmo e regras                                                     */
/* ------------------------------------------------------------------ */

/**
 * Milissegundos por passo em cada nível (índice 0 = nível 1).
 * Progressão geométrica: cada nível é ~17% mais rápido (4 → 14 casas/s).
 */
export const SPEED_MS = Object.freeze([250, 214, 183, 156, 134, 114, 98, 84, 71]);
export const MAX_LEVEL = SPEED_MS.length;
export const DEFAULT_LEVEL = 5;

export const CELL = 4;              // pixels lógicos por casa: segmento 3×3 + 1 px de espaço
export const START_LENGTH = 5;      // tamanho inicial da cobra
export const START_CLEARANCE = 4;   // casas livres exigidas à frente da largada
export const MAX_QUEUED_TURNS = 3;  // curvas rápidas guardadas entre dois passos

export const ACCEL_EVERY = 3;       // Acelerando: sobe a velocidade a cada N comidas
export const BONUS_EVERY = 5;       // o X (bônus) aparece a cada N comidas
export const BONUS_BLINK_AT = 6;    // o X pisca quando restam N passos

export const TIME_LIMIT_MS = 60000; // Cronômetro: duração da partida
export const TIME_BONUS_MS = 5000;  // Cronômetro: tempo extra ao pegar o X
export const TIME_WARNING_MS = 5000;// Cronômetro: bipe a cada segundo abaixo disto

export const DIE_MS = 1300;         // animação de morte antes da tela de fim
export const DIE_BLINK_MS = 160;    // ritmo da piscada da cobra morrendo
export const BLINK_MS = 350;        // pausa: ritmo da piscada da cabeça
export const PORTAL_PULSE_MS = 300; // ritmo do pulso dos portais
export const BONUS_BLINK_MS = 120;  // ritmo da piscada do X perto de sumir
export const GHOST_ALPHA = 0.42;    // rastro do LCD lento: opacidade do apagamento por quadro
export const GHOST_MS = 400;        // quanto tempo seguir redesenhando para o rastro sumir
export const GRACE_MS = 200;        // tolerância de último instante (base mínima; usa-se a metade)

export const SWIPE_PX = 14;         // distância do deslize que vira uma curva
// Vibração. A Vibration API não controla a força do motor, só a duração: vibrar
// por mais tempo é o que se sente como "mais forte". Motores simples (ERM) mal
// giram abaixo de ~30 ms; num Galaxy M53, 35 ms foi sentido mas fraco, daí +50%.
export const HAPTIC_TAP_MS = 52;      // ao tocar numa tecla ou virar com um deslize
export const HAPTIC_CONFIRM_MS = 120; // ao ligar a opção "Vibração" no menu

/** Chave do localStorage. O formato é compatível com versões anteriores. */
export const STORAGE_KEY = 'snake-cfg2';

/* ------------------------------------------------------------------ */
/* Estados do jogo                                                    */
/* ------------------------------------------------------------------ */

/**
 * Máquina de estados:
 *
 *   MENU ⇄ HELP
 *   MENU → PLAY ⇄ PAUSE → READY → PLAY      (READY espera uma direção)
 *          PLAY → DYING → OVER → PLAY | MENU
 */
export const State = Object.freeze({
  MENU: 'menu',
  HELP: 'help',
  PLAY: 'play',
  PAUSE: 'pause',
  READY: 'ready',
  DYING: 'dying',
  OVER: 'over'
});

/* ------------------------------------------------------------------ */
/* Direções e teclas                                                  */
/* ------------------------------------------------------------------ */

/** Direções: 0 cima · 1 direita · 2 baixo · 3 esquerda. */
export const Dir = Object.freeze({ UP: 0, RIGHT: 1, DOWN: 2, LEFT: 3 });
export const DX = Object.freeze([0, 1, 0, -1]);
export const DY = Object.freeze([-1, 0, 1, 0]);

/** Direção oposta (meia-volta). */
export const opposite = (dir) => (dir + 2) % 4;

/** Teclas do aparelho que são direções. */
export const KEY_DIR = Object.freeze({ 2: Dir.UP, 6: Dir.RIGHT, 8: Dir.DOWN, 4: Dir.LEFT });

/**
 * Teclas físicas (KeyboardEvent.code) → teclas do aparelho.
 * O teclado numérico do PC segue a posição física (8 sobe, 2 desce).
 */
export const KEYMAP = Object.freeze({
  ArrowUp: '2', KeyW: '2', Digit2: '2', Numpad8: '2',
  ArrowDown: '8', KeyS: '8', Digit8: '8', Numpad2: '8',
  ArrowLeft: '4', KeyA: '4', Digit4: '4', Numpad4: '4',
  ArrowRight: '6', KeyD: '6', Digit6: '6', Numpad6: '6',
  Enter: '5', NumpadEnter: '5', Space: '5', KeyP: '5', Digit5: '5', Numpad5: '5',
  Escape: '*', NumpadMultiply: '*'
});

/** Teclas de função do aparelho: [tecla, rótulo]. "p" é a tecla Pausa. */
export const SOFT_KEYS = Object.freeze([['*', 'Menu'], ['5', 'OK'], ['p', 'Pausa']]);

/** Teclado numérico do aparelho: [tecla, letras, seta opcional]. */
export const KEYS = Object.freeze([
  ['1', '.,?!'], ['2', 'abc', '▲'], ['3', 'def'],
  ['4', 'ghi', '◄'], ['5', 'jkl'], ['6', 'mno', '►'],
  ['7', 'pqrs'], ['8', 'tuv', '▼'], ['9', 'wxyz'],
  ['*', 'menu'], ['0', '+'], ['#', '⇧']
]);
