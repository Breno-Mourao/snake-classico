import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTestGame } from './helpers.js';
import { Dir, START_LENGTH, State } from '../js/config.js';

/** Dá um passo sem tolerância de último instante pendente. */
const step = (game) => game.step();

test('start: cobra no tamanho inicial, comida numa casa livre', () => {
  const game = createTestGame();
  game.start();
  assert.equal(game.state, State.PLAY);
  assert.equal(game.snake.length, START_LENGTH);
  assert.ok(game.food >= 0);
  assert.equal(game.snake.occupancy[game.food], 0);
  assert.equal(game.board.cols, 30);
});

test('turn ignora meia-volta, repetição e mais de 3 curvas', () => {
  const game = createTestGame();
  game.start();
  game.dir = Dir.RIGHT;
  game.turn(Dir.LEFT);
  game.turn(Dir.RIGHT);
  assert.equal(game.queue.length, 0);
  const accepted = [Dir.UP, Dir.LEFT, Dir.DOWN, Dir.RIGHT].map((d) => game.turn(d));
  assert.deepEqual(game.queue, [Dir.UP, Dir.LEFT, Dir.DOWN]);
  assert.deepEqual(accepted, [true, true, true, false]); // o deslize só vibra quando aceita
});

test('comer faz crescer e pontua o nível', () => {
  const game = createTestGame({ level: 3 });
  game.start();
  const ahead = game.board.neighbor(game.snake.headCell, game.dir, false);
  game.food = ahead;
  step(game);
  assert.equal(game.snake.headCell, ahead);
  assert.equal(game.snake.length, START_LENGTH + 1);
  assert.equal(game.score, 3);
  assert.notEqual(game.food, ahead);
});

test('com paredes: espera meio passo antes de bater, depois termina', () => {
  const game = createTestGame();
  game.start();
  game.food = -1;
  const cols = game.board.cols;
  let guard = cols * 2;
  while (game.state === State.PLAY && guard--) step(game);
  assert.equal(game.state, State.DYING);
  assert.equal(game.board.x(game.snake.headCell), cols - 1); // parou na última coluna
});

test('a curva durante a tolerância salva a cobra', () => {
  const game = createTestGame();
  game.start();
  game.food = -1;
  while (game.board.x(game.snake.headCell) < game.board.cols - 1) step(game);
  step(game); // bateria: entra na tolerância
  assert.equal(game.grace, true);
  game.turn(Dir.DOWN);
  step(game);
  assert.equal(game.state, State.PLAY);
  assert.equal(game.dir, Dir.DOWN);
});

test('sem paredes: atravessa a borda e volta pelo outro lado', () => {
  const game = createTestGame({ wrap: true });
  game.start();
  game.food = -1;
  const row = game.board.y(game.snake.headCell);
  while (game.board.x(game.snake.headCell) < game.board.cols - 1) step(game);
  step(game); // pausa curta antes de atravessar
  step(game);
  assert.equal(game.state, State.PLAY);
  assert.equal(game.snake.headCell, game.board.index(0, row));
});

test('portais: entra num e sai pelo outro, na mesma direção', () => {
  const game = createTestGame({ modeIndex: 4 });
  game.start();
  assert.ok(game.portalA >= 0 && game.portalB >= 0);
  const b = game.board;
  // força um portal logo à frente e outro numa área vazia
  game.food = -1;
  game.portalA = b.neighbor(game.snake.headCell, game.dir, false);
  game.portalB = b.index(2, 2);
  step(game);
  assert.equal(game.snake.headCell, b.index(3, 2));
});

test('Cronômetro: o tempo acabando encerra a partida', () => {
  const game = createTestGame({ modeIndex: 3 });
  game.start();
  game.lastFrame = 0;
  game.tickClock(61000);
  assert.equal(game.state, State.DYING);
  assert.equal(game.endReason, 'time');
});

test('pausa → pronto → direção volta a jogar; meia-volta não despausa', () => {
  const game = createTestGame();
  game.start();
  game.pause();
  game.ready();
  assert.equal(game.steer((game.dir + 2) % 4), false);
  assert.equal(game.state, State.READY);
  assert.equal(game.steer(Dir.UP === game.dir ? Dir.RIGHT : Dir.UP), true);
  assert.equal(game.state, State.PLAY);
});
