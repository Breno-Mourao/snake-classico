/**
 * @file Desenho do campo no canvas, imitando um LCD monocromático.
 *
 * Estratégia de desempenho:
 * - Escala inteira: cada pixel lógico vira K×K pixels físicos, então tudo
 *   fica nítido (sem borrão) e `image-rendering: pixelated` não precisa
 *   interpolar nada.
 * - Camada fixa (`layer`): moldura e blocos são desenhados uma vez num
 *   canvas fora da tela; a cada quadro basta um `drawImage`.
 * - Um único caminho: comida, bônus, portais e cobra entram no mesmo
 *   `beginPath()` e saem num só `fill()`, em vez de centenas de fills.
 * - Redesenho sob demanda: cada quadro tem uma "assinatura" numérica do
 *   que está visível; se ela não mudou, o quadro não é redesenhado.
 */
import {
  BLINK_MS, BONUS_BLINK_AT, BONUS_BLINK_MS, CELL, DIE_BLINK_MS, DX, DY,
  GHOST_ALPHA, GHOST_MS, PORTAL_PULSE_MS, State
} from './config.js';

/** Margem da moldura: 1 px de borda + 1 px de respiro antes da 1ª casa. */
const INSET = 2;

export class Renderer {
  /**
   * @param {HTMLCanvasElement} canvas  canvas visível
   * @param {HTMLElement} area          elemento que define o espaço disponível
   */
  constructor(canvas, area) {
    this.canvas = canvas;
    this.area = area;
    // opaco: o navegador não precisa compor transparência
    this.ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d', { alpha: false }));
    this.layer = document.createElement('canvas');
    this.layerCtx = /** @type {CanvasRenderingContext2D} */ (this.layer.getContext('2d'));

    /** Tamanho lógico (pixels do LCD) e escala inteira atual. */
    this.width = 0;
    this.height = 0;
    this.scale = 1;
    this.dpr = 0;

    this.lcdColor = '#9fbfa6';
    this.pixelColor = '#232d21';

    this.lastSignature = -1;
    this.changedAt = 0;
  }

  /** Força o próximo `render` a redesenhar. */
  invalidate() {
    this.lastSignature = -1;
  }

  /** Troca as cores do tema. A camada fixa precisa ser refeita depois. */
  setColors(lcd, pixel) {
    this.lcdColor = lcd;
    this.pixelColor = pixel;
    this.invalidate();
  }

  /** Espaço disponível em pixels CSS. */
  areaSize() {
    return { width: this.area.clientWidth, height: this.area.clientHeight };
  }

  /**
   * Ajusta o canvas à área com a maior escala inteira que couber.
   * Só mexe no canvas quando algo mudou: redimensionar um canvas apaga o
   * conteúdo e realoca memória.
   *
   * @param {import('./board.js').Board} board
   * @returns {boolean} true se o canvas foi redimensionado (refaça a camada)
   */
  fit(board) {
    const { width: w, height: h } = this.areaSize();
    if (!w || !h) return false;

    const dpr = window.devicePixelRatio || 1;
    const W = board.cols * CELL + 3;
    const H = board.rows * CELL + 3;
    const K = Math.max(1, Math.floor(Math.min((w * dpr) / W, (h * dpr) / H)));
    if (W === this.width && H === this.height && K === this.scale && dpr === this.dpr) return false;

    this.width = W;
    this.height = H;
    this.scale = K;
    this.dpr = dpr;
    this.canvas.width = this.layer.width = W * K;
    this.canvas.height = this.layer.height = H * K;
    this.canvas.style.width = (W * K) / dpr + 'px';
    this.canvas.style.height = (H * K) / dpr + 'px';
    this.invalidate();
    return true;
  }

  /**
   * Pré-desenha a camada fixa: moldura (contínua com paredes, pontilhada
   * sem paredes) e blocos. Refeita só ao mudar grade, escala, tema ou bordas.
   *
   * @param {import('./board.js').Board} board
   * @param {boolean} wrap
   */
  buildLayer(board, wrap) {
    const c = this.layerCtx, W = this.width, H = this.height;
    c.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    c.clearRect(0, 0, W, H);
    c.fillStyle = this.pixelColor;
    c.beginPath();
    if (wrap) {
      for (let i = 0; i < W; i += 2) { c.rect(i, 0, 1, 1); c.rect(i, H - 1, 1, 1); }
      for (let i = 0; i < H; i += 2) { c.rect(0, i, 1, 1); c.rect(W - 1, i, 1, 1); }
    } else {
      c.rect(0, 0, W, 1);
      c.rect(0, H - 1, W, 1);
      c.rect(0, 0, 1, H);
      c.rect(W - 1, 0, 1, H);
    }
    // bloco: casa cheia de 4 px (inclui o espaço), para vizinhos formarem parede contínua
    for (const i of board.wallCells) {
      const x = board.x(i), y = board.y(i);
      c.rect(INSET + x * CELL - (x > 0), INSET + y * CELL - (y > 0), x > 0 ? 4 : 3, y > 0 ? 4 : 3);
    }
    c.fill();
    this.invalidate();
  }

  /**
   * Chamado a cada quadro do laço: redesenha só quando algo visível muda
   * (passo, piscada, curva escolhida na pausa) ou enquanto o rastro assenta.
   *
   * @param {number} t  tempo do quadro (ms)
   * @param {import('./game.js').Game} game
   * @param {boolean} ghosting  rastro do LCD lento (preferência "Estática")
   */
  render(t, game, ghosting) {
    const held = game.isHeld;
    // assinatura: cada parte numa faixa própria de bits, sem colisão
    const signature = game.steps * 4096
      + (held ? 1024 * game.queue.length + 256 * game.nextDir + 128 * (Math.floor(t / BLINK_MS) % 2) + 64 : 0)
      + (game.bonus >= 0 && game.bonusTicks <= BONUS_BLINK_AT ? Math.floor(t / BONUS_BLINK_MS) % 2 : 0) * 8
      + (game.portalA >= 0 ? Math.floor(t / PORTAL_PULSE_MS) % 2 : 0) * 4
      + (game.state === State.DYING ? 2 + (Math.floor((t - game.dieAt) / DIE_BLINK_MS) % 2) : 0);

    if (signature !== this.lastSignature) {
      this.lastSignature = signature;
      this.changedAt = t;
      this.draw(t, game, ghosting);
    } else if (ghosting && t - this.changedAt < GHOST_MS) {
      this.draw(t, game, ghosting);
    }
  }

  /** Desenha um quadro completo. */
  draw(t, game, ghosting) {
    const { ctx, canvas } = this;
    const live = game.state === State.PLAY || game.state === State.DYING;

    // fundo: com rastro ligado (e o jogo andando), apaga só em parte
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = ghosting && live ? GHOST_ALPHA : 1;
    ctx.fillStyle = this.lcdColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1;
    ctx.drawImage(this.layer, 0, 0);

    // tudo o que é escuro: um caminho, um fill
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.fillStyle = this.pixelColor;
    ctx.beginPath();

    const board = game.board;
    if (game.portalA >= 0) {
      const big = Math.floor(t / PORTAL_PULSE_MS) % 2 === 1;
      this.addPortal(board, game.portalA, big);
      this.addPortal(board, game.portalB, big);
    }
    if (game.food >= 0) this.addFood(board, game.food);
    if (game.bonus >= 0 && (game.bonusTicks > BONUS_BLINK_AT || Math.floor(t / BONUS_BLINK_MS) % 2)) {
      this.addBonus(board, game.bonus); // pisca perto de sumir
    }

    const snakeOff = game.state === State.DYING && Math.floor((t - game.dieAt) / DIE_BLINK_MS) % 2 === 1;
    const held = game.isHeld;
    const headOff = held && Math.floor(t / BLINK_MS) % 2 === 1; // na pausa a cabeça pisca
    if (!snakeOff) this.addSnake(board, game.snake, headOff);
    if (held) this.addNextMarks(game);
    ctx.fill();

    // olho: um pixel claro na cabeça, do lado para onde ela vai
    if (!snakeOff && !headOff) {
      const h = game.snake.headCell;
      ctx.fillStyle = this.lcdColor;
      ctx.fillRect(INSET + board.x(h) * CELL + 1 + DX[game.dir], INSET + board.y(h) * CELL + 1 + DY[game.dir], 1, 1);
    }
  }

  /* ---------- Sprites 3×3 (somados ao caminho atual) ---------- */

  addFood(board, i) {
    const x = INSET + board.x(i) * CELL, y = INSET + board.y(i) * CELL, c = this.ctx;
    c.rect(x + 1, y, 1, 1);
    c.rect(x, y + 1, 1, 1);
    c.rect(x + 2, y + 1, 1, 1);
    c.rect(x + 1, y + 2, 1, 1);
  }

  addBonus(board, i) {
    const x = INSET + board.x(i) * CELL, y = INSET + board.y(i) * CELL, c = this.ctx;
    c.rect(x, y, 1, 1);
    c.rect(x + 2, y, 1, 1);
    c.rect(x + 1, y + 1, 1, 1);
    c.rect(x, y + 2, 1, 1);
    c.rect(x + 2, y + 2, 1, 1);
  }

  /** Quadrado vazado que pulsa entre 3×3 e 5×5. */
  addPortal(board, i, big) {
    const x = INSET + board.x(i) * CELL, y = INSET + board.y(i) * CELL, c = this.ctx;
    if (big) {
      c.rect(x - 1, y - 1, 5, 1);
      c.rect(x - 1, y + 3, 5, 1);
      c.rect(x - 1, y, 1, 3);
      c.rect(x + 3, y, 1, 3);
    } else {
      c.rect(x, y, 3, 1);
      c.rect(x, y + 2, 3, 1);
      c.rect(x, y + 1, 1, 1);
      c.rect(x + 2, y + 1, 1, 1);
    }
  }

  /**
   * Segmentos 3×3, cada um ligado ao seguinte por uma ponte de 1 px quando
   * são vizinhos (não liga através da borda nem de portal).
   *
   * @param {import('./board.js').Board} board
   * @param {import('./snake.js').Snake} snake
   * @param {boolean} skipHead
   */
  addSnake(board, snake, skipHead) {
    const c = this.ctx, last = snake.length - 1;
    for (let k = skipHead ? 1 : 0; k <= last; k++) {
      const i = snake.segment(k), x = board.x(i), y = board.y(i);
      const px = INSET + x * CELL, py = INSET + y * CELL;
      c.rect(px, py, 3, 3);
      if (k === last) break;
      const n = snake.segment(k + 1), dx = board.x(n) - x, dy = board.y(n) - y;
      if (dy === 0 && dx === 1) c.rect(px + 3, py, 1, 3);
      else if (dy === 0 && dx === -1) c.rect(px - 1, py, 1, 3);
      else if (dx === 0 && dy === 1) c.rect(px, py + 3, 3, 1);
      else if (dx === 0 && dy === -1) c.rect(px, py - 1, 3, 1);
    }
  }

  /**
   * Pausa: pontos no centro das duas próximas casas, mostrando para onde a
   * cobra vai (considera a curva já escolhida e a travessia de borda; para
   * ao encontrar uma borda com paredes).
   */
  addNextMarks(game) {
    const board = game.board, wrap = game.settings.wrap, d = game.nextDir;
    let cell = game.snake.headCell;
    for (let k = 0; k < 2; k++) {
      cell = board.neighbor(cell, d, wrap);
      if (cell < 0) return;
      this.ctx.rect(INSET + board.x(cell) * CELL + 1, INSET + board.y(cell) * CELL + 1, 1, 1);
    }
  }
}
