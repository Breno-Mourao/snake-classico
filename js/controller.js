/**
 * @file O que cada tecla do aparelho faz em cada estado do jogo.
 *
 * Toda entrada (tecla do aparelho, teclado físico ou toque) chega aqui já
 * traduzida para uma tecla do aparelho: '2' '4' '6' '8' direções,
 * '5' OK, '*' Menu e 'p' Pausa. Ver o mapa em config.js (KEYMAP).
 */
import { KEY_DIR, State } from './config.js';

/**
 * @param {object} deps
 * @param {import('./game.js').Game} deps.game
 * @param {import('./menu.js').Menu} deps.menu
 * @param {import('./sound.js').Sfx} deps.sfx
 * @returns {(key: string) => void}
 */
export function createController({ game, menu, sfx }) {
  return function press(key) {
    // tecla de função Pausa: alterna pausa/pronto; fora da partida age como Menu
    if (key === 'p') {
      if (game.state === State.PLAY || game.state === State.READY) return game.pause();
      if (game.state === State.PAUSE) return game.ready();
      key = '*';
    }

    const dir = KEY_DIR[key];
    const isDirection = dir !== undefined;
    // clique de tecla nos menus (jogando, ou mirando na pausa, fica em silêncio)
    if (game.state !== State.PLAY && !(isDirection && game.isHeld)) sfx.click();

    switch (game.state) {
      case State.MENU:
        if (key === '2') menu.move(-1);
        else if (key === '8') menu.move(1);
        else if (key === '4') menu.activate(-1);
        else if (key === '6') menu.activate(1);
        else if (key === '5') menu.activate(0);
        break;

      case State.HELP:
        if (key === '5' || key === '*') menu.show();
        break;

      case State.PLAY:
        if (isDirection) game.turn(dir);
        else if (key === '5' || key === '*') game.pause();
        break;

      case State.PAUSE:
        if (isDirection) game.turn(dir);
        else if (key === '5') game.ready();
        else if (key === '*') menu.show();
        break;

      case State.READY:
        if (isDirection) game.steer(dir);
        else if (key === '*') game.pause();
        break;

      case State.OVER:
        if (key === '5') game.start();
        else if (key === '*') menu.show();
        break;
    }
  };
}
