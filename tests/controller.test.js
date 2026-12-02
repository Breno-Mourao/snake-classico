import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTestGame } from './helpers.js';
import { createController } from '../js/controller.js';
import { Menu } from '../js/menu.js';
import { Dir, MAX_LEVEL, State } from '../js/config.js';

/** Jogo + menu + controlador ligados como no main.js, sem DOM. */
function setup(settings) {
  const game = createTestGame(settings);
  const noop = () => {};
  const menu = new Menu({
    game,
    hud: game.hud,
    settings: game.settings,
    onLookChange: noop,
    fullscreen: { available: false, isActive: () => false, toggle: noop },
    haptics: { available: true, tap: noop, confirm: noop }
  });
  const press = createController({ game, menu, sfx: game.sfx });
  menu.show();
  return { game, menu, press };
}

const UNUSED_KEYS = ['1', '3', '7', '9', '0', '#'];

test('menu: teclas sem função não têm efeito; navegar e confirmar têm', () => {
  const { game, press } = setup();
  for (const k of UNUSED_KEYS) assert.equal(press(k), false, `tecla ${k}`);
  assert.equal(press('4'), false, '◄ em "Novo jogo" não faz nada');
  assert.equal(press('8'), true);
  assert.equal(press('2'), true);
  assert.equal(press('5'), true, 'OK em "Novo jogo" inicia');
  assert.equal(game.state, State.PLAY);
});

test('menu: nível no limite não muda e não conta como ação', () => {
  const { menu, press } = setup({ level: MAX_LEVEL });
  menu.selected = menu.items().findIndex((item) => item.id === 'level');
  assert.equal(press('6'), false);
  assert.equal(press('4'), true);
});

test('jogando: só curvas válidas, pausa e menu contam como ação', () => {
  const { game, press } = setup();
  game.start();
  game.dir = Dir.RIGHT;
  for (const k of UNUSED_KEYS) assert.equal(press(k), false, `tecla ${k}`);
  assert.equal(press('6'), false, 'seta na direção atual');
  assert.equal(press('4'), false, 'meia-volta');
  assert.equal(press('2'), true, 'curva para cima');
  assert.equal(press('p'), true, 'Pausa');
  assert.equal(game.state, State.PAUSE);
});

test('morrendo: nenhuma tecla tem efeito', () => {
  const { game, press } = setup();
  game.start();
  game.end();
  for (const k of ['2', '5', '*', 'p']) assert.equal(press(k), false, `tecla ${k}`);
});

test('pronto: meia-volta não despausa nem conta como ação', () => {
  const { game, press } = setup();
  game.start();
  game.dir = Dir.RIGHT;
  game.pause();
  game.ready();
  assert.equal(press('4'), false, 'meia-volta (esquerda indo para a direita)');
  assert.equal(game.state, State.READY);
  assert.equal(press('8'), true);
  assert.equal(game.state, State.PLAY);
});
