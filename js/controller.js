/**
 * @file O que cada tecla do aparelho faz em cada estado do jogo.
 *
 * Toda entrada (tecla do aparelho, teclado físico ou toque) chega aqui já
 * traduzida para uma tecla do aparelho: '2' '4' '6' '8' direções,
 * '5' OK, '*' Menu e 'p' Pausa. Ver o mapa em config.js (KEYMAP).
 *
 * `press` devolve se a tecla teve efeito. O teclado do aparelho usa isso
 * para vibrar só quando o jogador realmente fez algo: teclas sem função
 * (1, 3, 7, 9, 0, #) ou sem efeito no momento (seta para a direção atual,
 * OK durante a animação de morte...) não vibram.
 */
import { KEY_DIR, State } from './config.js';

/**
 * @param {object} deps
 * @param {import('./game.js').Game} deps.game
 * @param {import('./menu.js').Menu} deps.menu
 * @param {import('./sound.js').Sfx} deps.sfx
 * @returns {(key: string) => boolean}
 */
export function createController({ game, menu, sfx }) {
  /** Executa uma ação e informa que a tecla teve efeito. */
  const did = (action) => { action(); return true; };

  return function press(key) {
    // tecla de função Pausa: alterna pausa/pronto; fora da partida age como Menu
    if (key === 'p') {
      if (game.state === State.PLAY || game.state === State.READY) return did(() => game.pause());
      if (game.state === State.PAUSE) return did(() => game.ready());
      key = '*';
    }

    const dir = KEY_DIR[key];
    const isDirection = dir !== undefined;
    // clique de tecla nos menus (jogando, ou mirando na pausa, fica em silêncio)
    if (game.state !== State.PLAY && !(isDirection && game.isHeld)) sfx.click();

    switch (game.state) {
      case State.MENU:
        if (key === '2') return menu.move(-1);
        if (key === '8') return menu.move(1);
        if (key === '4') return menu.activate(-1);
        if (key === '6') return menu.activate(1);
        if (key === '5') return menu.activate(0);
        return false;

      case State.HELP:
        if (key === '5' || key === '*') return did(() => menu.show());
        return false;

      case State.PLAY:
        if (isDirection) return game.turn(dir);
        if (key === '5' || key === '*') return did(() => game.pause());
        return false;

      case State.PAUSE:
        if (isDirection) return game.turn(dir);
        if (key === '5') return did(() => game.ready());
        if (key === '*') return did(() => menu.show());
        return false;

      case State.READY:
        if (isDirection) return game.steer(dir);
        if (key === '*') return did(() => game.pause());
        return false;

      case State.OVER:
        if (key === '5') return did(() => game.start());
        if (key === '*') return did(() => menu.show());
        return false;

      default: // DYING: a animação de morte ignora as teclas
        return false;
    }
  };
}
