/**
 * @file A cobra como buffer circular de casas.
 *
 * Por que um buffer circular: andar = tirar a cauda + pôr uma cabeça, e
 * crescer = só pôr a cabeça. Com um Int32Array de tamanho fixo (o total
 * de casas da grade) as duas operações são O(1) e não criam objetos
 * durante a partida, então o coletor de lixo não interrompe o jogo.
 *
 * A ocupação (`occupancy`) conta quantos segmentos estão em cada casa,
 * para checar colisão com uma única leitura.
 */
export class Snake {
  /** @param {number} capacity total de casas da grade */
  constructor(capacity) {
    this.capacity = capacity;
    /** Casas da cobra, a partir de `head` e dando a volta no fim do array. */
    this.cells = new Int32Array(capacity);
    /** Quantos segmentos ocupam cada casa (0 = livre). */
    this.occupancy = new Uint8Array(capacity);
    /** Posição da cabeça dentro de `cells`. */
    this.head = 0;
    this.length = 0;
  }

  /**
   * Casa do k-ésimo segmento (0 = cabeça, length-1 = cauda).
   * @param {number} k
   */
  segment(k) {
    return this.cells[(this.head + k) % this.capacity];
  }

  get headCell() {
    return this.cells[this.head];
  }

  get tailCell() {
    return this.segment(this.length - 1);
  }

  /** Põe uma casa na frente: vira a nova cabeça. */
  pushHead(cell) {
    this.head = (this.head - 1 + this.capacity) % this.capacity;
    this.cells[this.head] = cell;
    this.length++;
    this.occupancy[cell]++;
  }

  /** Põe uma casa atrás da cauda (usado para montar a cobra inicial). */
  pushTail(cell) {
    this.cells[(this.head + this.length) % this.capacity] = cell;
    this.length++;
    this.occupancy[cell]++;
  }

  /** Remove a cauda. */
  popTail() {
    this.length--;
    this.occupancy[this.cells[(this.head + this.length) % this.capacity]]--;
  }
}
