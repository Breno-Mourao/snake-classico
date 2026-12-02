/**
 * @file Tabuleiro: geometria da grade, blocos do Labirinto, largada e
 * sorteio de casas livres.
 *
 * Cada casa é um inteiro `i = y * cols + x`. Guardar casas como números
 * (e não objetos {x, y}) deixa a cobra, a ocupação e os blocos em arrays
 * tipados, que são rápidos de ler e não geram lixo.
 */
import { DX, DY, Dir } from './config.js';

/** Limites da grade (colunas × linhas). */
const MIN_COLS = 14, MAX_COLS = 48, MIN_ROWS = 10, MAX_ROWS = 36;
/** Tamanho-alvo da casa: 1/22 do menor lado da área, nunca abaixo de 16 px. */
const CELL_FRACTION = 22, MIN_CELL_PX = 16;
/** Tentativas de sorteio antes de varrer o campo inteiro. */
const RANDOM_TRIES = 200;

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

/**
 * Tamanho da grade para uma área em pixels CSS.
 * @param {number} width
 * @param {number} height
 * @returns {{cols: number, rows: number}}
 */
export function gridSizeFor(width, height) {
  const target = Math.max(MIN_CELL_PX, Math.min(width, height) / CELL_FRACTION);
  return {
    cols: clamp(Math.floor(width / target), MIN_COLS, MAX_COLS),
    rows: clamp(Math.floor(height / target), MIN_ROWS, MAX_ROWS)
  };
}

export class Board {
  /**
   * @param {number} cols
   * @param {number} rows
   */
  constructor(cols, rows) {
    this.cols = cols;
    this.rows = rows;
    this.size = cols * rows;
    /** 1 onde há bloco. */
    this.walls = new Uint8Array(this.size);
    /** Lista das casas com bloco (para desenhar sem varrer a grade). */
    this.wallCells = [];
  }

  /* ---------- Coordenadas ---------- */

  x(cell) { return cell % this.cols; }
  y(cell) { return (cell / this.cols) | 0; }
  index(x, y) { return y * this.cols + x; }
  contains(x, y) { return x >= 0 && y >= 0 && x < this.cols && y < this.rows; }

  /** Distância de Manhattan entre duas casas. */
  distance(a, b) {
    return Math.abs(this.x(a) - this.x(b)) + Math.abs(this.y(a) - this.y(b));
  }

  /**
   * Casa vizinha na direção `dir`, com ou sem atravessar a borda.
   * @returns {number} a casa, ou -1 se sair do campo sem `wrap`
   */
  neighbor(cell, dir, wrap) {
    let x = this.x(cell) + DX[dir];
    let y = this.y(cell) + DY[dir];
    if (!this.contains(x, y)) {
      if (!wrap) return -1;
      x = (x + this.cols) % this.cols;
      y = (y + this.rows) % this.rows;
    }
    return this.index(x, y);
  }

  /** Diz se o vizinho na direção `dir` fica do outro lado da borda. */
  isEdgeCrossing(cell, dir) {
    return !this.contains(this.x(cell) + DX[dir], this.y(cell) + DY[dir]);
  }

  /* ---------- Blocos do Labirinto ---------- */

  addWall(x, y) {
    if (!this.contains(x, y)) return;
    const i = this.index(x, y);
    if (!this.walls[i]) {
      this.walls[i] = 1;
      this.wallCells.push(i);
    }
  }

  /**
   * Gera um mapa do Labirinto proporcional ao tamanho da grade.
   * @param {number} mapIndex 0 Caixa · 1 Cruz · 2 Corredores
   */
  buildMaze(mapIndex) {
    const { cols: C, rows: R } = this;
    const cx = C >> 1, cy = R >> 1;

    if (mapIndex === 0) {
      // Caixa: anel no meio, aberto no centro de cada lado
      const x0 = Math.floor(C * 0.24), x1 = C - 1 - x0;
      const y0 = Math.floor(R * 0.26), y1 = R - 1 - y0;
      const gapX = Math.max(2, Math.floor((x1 - x0) / 4));
      const gapY = Math.max(2, Math.floor((y1 - y0) / 4));
      for (let x = x0; x <= x1; x++) {
        if (Math.abs(x - cx) >= gapX / 2 + 0.5 || x === x0 || x === x1) {
          this.addWall(x, y0);
          this.addWall(x, y1);
        }
      }
      for (let y = y0; y <= y1; y++) {
        if (Math.abs(y - cy) >= gapY / 2 + 0.5 || y === y0 || y === y1) {
          this.addWall(x0, y);
          this.addWall(x1, y);
        }
      }
    } else if (mapIndex === 1) {
      // Cruz com o centro livre
      for (let y = 2; y < R - 2; y++) if (Math.abs(y - cy) > 1) this.addWall(cx, y);
      for (let x = 3; x < C - 3; x++) if (Math.abs(x - cx) > 2) this.addWall(x, cy);
    } else {
      // Corredores: barras alternadas, presas em cima e embaixo
      const spacing = Math.max(6, Math.floor(C / 5));
      const gap = Math.max(4, Math.floor(R / 4));
      for (let k = 1, x = spacing; x < C - 2; k++, x += spacing) {
        for (let y = 0; y < R; y++) {
          if (k % 2 ? y < R - gap : y >= gap) this.addWall(x, y);
        }
      }
    }
  }

  /* ---------- Largada ---------- */

  /**
   * Casa da cabeça mais perto do centro onde caiba a cobra inteira
   * (reta, atrás da cabeça) mais `clearance` casas livres à frente.
   * Tenta as direções na ordem direita, baixo, esquerda, cima.
   *
   * @param {number} length     tamanho da cobra
   * @param {number} clearance  casas livres exigidas à frente
   * @returns {{cell: number, dir: number}}
   */
  findStart(length, clearance) {
    const { cols: C, rows: R } = this;
    const dist = new Float32Array(this.size);
    const order = new Int32Array(this.size);
    for (let i = 0; i < this.size; i++) {
      order[i] = i;
      dist[i] = Math.abs(this.x(i) - C / 2) + Math.abs(this.y(i) - R / 2);
    }
    // ordenação estável: empates ficam na ordem de leitura (de cima para baixo)
    order.sort((a, b) => dist[a] - dist[b] || a - b);

    const directions = [Dir.RIGHT, Dir.DOWN, Dir.LEFT, Dir.UP];
    for (const cell of order) {
      const x = this.x(cell), y = this.y(cell);
      for (const d of directions) {
        let ok = true;
        for (let k = -(length - 1); k <= clearance && ok; k++) {
          const px = x + DX[d] * k, py = y + DY[d] * k;
          ok = this.contains(px, py) && !this.walls[this.index(px, py)];
        }
        if (ok) return { cell, dir: d };
      }
    }
    return { cell: (R >> 1) * C + 8, dir: Dir.RIGHT }; // reserva: na prática nunca acontece
  }

  /* ---------- Casas livres ---------- */

  /**
   * Casa livre aleatória, opcionalmente longe das bordas.
   * Sorteia algumas vezes (rápido quando o campo está vazio); se não
   * achar, varre a área e sorteia entre as livres (campo quase cheio).
   *
   * @param {(cell: number) => boolean} isFree
   * @param {number} margin casas a evitar junto de cada borda
   * @returns {number} a casa, ou -1 se não houver nenhuma livre
   */
  randomFreeCell(isFree, margin = 0) {
    const w = this.cols - 2 * margin, h = this.rows - 2 * margin;
    for (let n = 0; n < RANDOM_TRIES; n++) {
      const i = this.index(margin + Math.floor(Math.random() * w), margin + Math.floor(Math.random() * h));
      if (isFree(i)) return i;
    }
    const free = [];
    for (let y = margin; y < this.rows - margin; y++) {
      for (let x = margin; x < this.cols - margin; x++) {
        const i = this.index(x, y);
        if (isFree(i)) free.push(i);
      }
    }
    return free.length ? free[Math.floor(Math.random() * free.length)] : -1;
  }
}
