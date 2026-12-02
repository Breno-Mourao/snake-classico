import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Board, gridSizeFor } from '../js/board.js';
import { Dir, DX, DY, MAPS, START_CLEARANCE, START_LENGTH } from '../js/config.js';

test('gridSizeFor respeita os limites da grade', () => {
  assert.deepEqual(gridSizeFor(480, 320), { cols: 30, rows: 20 }); // casa mínima de 16 px
  assert.deepEqual(gridSizeFor(100, 100), { cols: 14, rows: 10 });   // mínimo
  assert.deepEqual(gridSizeFor(9000, 9000), { cols: 22, rows: 22 }); // casa cresce com a tela
  assert.equal(gridSizeFor(4000, 400).cols, 48);                       // máximo de colunas
});

test('neighbor atravessa a borda só com wrap', () => {
  const b = new Board(5, 4);
  const corner = b.index(4, 0);
  assert.equal(b.neighbor(corner, Dir.RIGHT, false), -1);
  assert.equal(b.neighbor(corner, Dir.RIGHT, true), b.index(0, 0));
  assert.equal(b.neighbor(corner, Dir.UP, true), b.index(4, 3));
  assert.ok(b.isEdgeCrossing(corner, Dir.UP));
  assert.ok(!b.isEdgeCrossing(corner, Dir.DOWN));
});

for (const [mapIndex, name] of MAPS.entries()) {
  test(`mapa "${name}": tem blocos e uma largada livre`, () => {
    for (const [cols, rows] of [[14, 10], [22, 14], [48, 36]]) {
      const b = new Board(cols, rows);
      b.buildMaze(mapIndex);
      assert.ok(b.wallCells.length > 0, `${cols}×${rows} sem blocos`);

      const { cell, dir } = b.findStart(START_LENGTH, START_CLEARANCE);
      for (let k = -(START_LENGTH - 1); k <= START_CLEARANCE; k++) {
        const x = b.x(cell) + DX[dir] * k, y = b.y(cell) + DY[dir] * k;
        assert.ok(b.contains(x, y), `largada sai do campo em ${cols}×${rows}`);
        assert.equal(b.walls[b.index(x, y)], 0, `largada sobre bloco em ${cols}×${rows}`);
      }
    }
  });
}

test('randomFreeCell respeita a margem e devolve -1 sem casa livre', () => {
  const b = new Board(10, 10);
  for (let n = 0; n < 50; n++) {
    const cell = b.randomFreeCell(() => true, 2);
    assert.ok(b.x(cell) >= 2 && b.x(cell) <= 7 && b.y(cell) >= 2 && b.y(cell) <= 7);
  }
  assert.equal(b.randomFreeCell(() => false), -1);
  const only = b.index(3, 3);
  assert.equal(b.randomFreeCell((i) => i === only), only); // acha pela varredura
});
