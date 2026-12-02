/**
 * @file Fontes de entrada: teclado do aparelho (toque/clique), teclado
 * físico e deslize na tela. Todas viram chamadas a `press(tecla)`.
 */
import { KEYMAP, State, SWIPE_PX } from './config.js';

/**
 * @param {object} deps
 * @param {(key: string) => boolean} deps.press  devolve se a tecla teve efeito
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
  bindSwipe(playArea, game, haptics);
}

/**
 * Teclado do aparelho. Durante o jogo responde já no `pointerdown` (sem
 * esperar o click, que chega ~100 ms depois); nos menus usa o `click`,
 * que é o gesto que o navegador aceita para pedir tela cheia.
 *
 * A vibração só sai quando a tecla teve efeito (ver controller.js), no
 * mesmo instante em que a ação acontece.
 */
function bindKeypad(keypad, press, game, haptics) {
  /** Botão já tratado no pointerdown; o click seguinte é ignorado. */
  let handled = null;
  const pressKey = (button) => {
    if (press(button.dataset.k)) haptics.tap();
  };

  keypad.addEventListener('pointerdown', (e) => {
    const button = e.target.closest('.tecla');
    if (button && game.state === State.PLAY) {
      e.preventDefault();
      handled = button;
      pressKey(button);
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
    pressKey(button);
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

/**
 * Deslize na tela: cada SWIPE_PX numa direção vira uma curva.
 * Vibra só quando a curva é aceita: continuar deslizando na mesma direção
 * (ou tentar meia-volta) não vibra.
 */
function bindSwipe(playArea, game, haptics) {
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
    if (game.steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0))) haptics.tap();
    startX = e.clientX;
    startY = e.clientY;
  }, { passive: true });

  addEventListener('pointerup', stop, { passive: true });
  addEventListener('pointercancel', stop, { passive: true });
}
