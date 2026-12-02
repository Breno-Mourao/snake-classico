import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Snake } from '../js/snake.js';

test('monta a cobra pela cauda e lê os segmentos a partir da cabeça', () => {
  const s = new Snake(10);
  for (const cell of [5, 4, 3]) s.pushTail(cell);
  assert.equal(s.length, 3);
  assert.equal(s.headCell, 5);
  assert.equal(s.tailCell, 3);
  assert.deepEqual([0, 1, 2].map((k) => s.segment(k)), [5, 4, 3]);
});

test('andar (pushHead + popTail) mantém o tamanho e atualiza a ocupação', () => {
  const s = new Snake(10);
  for (const cell of [5, 4, 3]) s.pushTail(cell);
  s.popTail();
  s.pushHead(6);
  assert.equal(s.length, 3);
  assert.deepEqual([0, 1, 2].map((k) => s.segment(k)), [6, 5, 4]);
  assert.equal(s.occupancy[3], 0);
  assert.equal(s.occupancy[6], 1);
});

test('o buffer circular dá a volta sem perder segmentos', () => {
  const s = new Snake(4);
  s.pushTail(0);
  for (let cell = 1; cell <= 9; cell++) {
    s.popTail();
    s.pushHead(cell);
  }
  assert.equal(s.length, 1);
  assert.equal(s.headCell, 9);
  s.pushHead(10); s.pushHead(11); s.pushHead(12); // cresce até a capacidade
  assert.deepEqual([0, 1, 2, 3].map((k) => s.segment(k)), [12, 11, 10, 9]);
});
