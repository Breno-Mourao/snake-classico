/**
 * @file Fontes de entrada: teclado do aparelho (toque/clique), teclado
 * físico e deslize na tela. Todas viram chamadas a `press(tecla)`.
 */
import { KEYMAP, State, SWIPE_PX } from './config.js';

/**
 * @param {object} deps
 * @param {(key: string) => void} deps.press
 * @param {import('./game.js').Game} deps.game
 * @param {import('./hud.js').Hud} deps.hud
 * @param {HTMLElement} deps.keypad
 * @param {HTMLElement} deps.playArea
 * @param {import('./haptics.js').Haptics} deps.haptics
 * @param {() => void} deps.toggleFullscreen  null se indisponível
 */
export function bindInput({ press, game, hud, keypad, playArea, haptics, toggleFullscreen }) {
  bindKeypad(keypad, press, game, haptics);
  bindKeyboard(press, game, hud, toggleFullscreen);
  bindSwipe(playArea, game);
}

/**
 * Teclado do aparelho. Durante o jogo responde já no `pointerdown` (sem
 * esperar o click, que chega ~100 ms depois); nos menus usa o `click`,
 * que é o gesto que o navegador aceita para pedir tela cheia.
 *
 * A vibração sai sempre no `pointerdown`, em qualquer estado: o dedo sente
 * a tecla no instante em que encosta, como num teclado físico.
 */
function bindKeypad(keypad, press, game, haptics) {
  /** Botão já tratado no pointerdown; o click seguinte é ignorado. */
  let handled = null;

  keypad.addEventListener('pointerdown', (e) => {
    const button = e.target.closest('.tecla');
    if (button) haptics.tap();
    if (button && game.state === State.PLAY) {
      e.preventDefault();
      handled = button;
      press(button.dataset.k);
    }
  });

  keypad.addEventListener('click', (e) => {
    const button = e.target.closest('.tecla');
    if (!button) return;
    if (handled === button) {
      handled = null;
      return;
    }
    handled = null;
    press(button.dataset.k);
    if (e.detail) button.blur(); // clique de mouse/toque: não deixa o foco preso na tecla
  });
}

/** Teclado físico: traduz pelo KEYMAP e acende a tecla do aparelho. */
function bindKeyboard(press, game, hud, toggleFullscreen) {
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // botão com foco: Enter/Espaço já disparam o click dele
    if (e.target instanceof Element && e.target.closest('button') && (e.code === 'Enter' || e.code === 'Space')) return;

    if (e.code === 'KeyF') {
      e.preventDefault();
      toggleFullscreen?.();
      return;
    }

    const key = KEYMAP[e.code];
    if (!key) return;
    e.preventDefault();
    if (e.repeat && game.state !== State.PLAY) return; // segurar a tecla só repete durante o jogo
    press(key);
    hud.flashKey(key);
  });
}

/** Deslize na tela: cada SWIPE_PX numa direção vira uma curva. */
function bindSwipe(playArea, game) {
  let startX = 0, startY = 0, swiping = false;
  const stop = () => { swiping = false; };

  playArea.addEventListener('pointerdown', (e) => {
    startX = e.clientX;
    startY = e.clientY;
    swiping = true;
  }, { passive: true });

  playArea.addEventListener('pointermove', (e) => {
    if (!swiping || !(game.state === State.PLAY || game.isHeld)) return;
    const dx = e.clientX - startX, dy = e.clientY - startY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_PX) return;
    game.steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0));
    startX = e.clientX;
    startY = e.clientY;
  }, { passive: true });

  addEventListener('pointerup', stop, { passive: true });
  addEventListener('pointercancel', stop, { passive: true });
}
