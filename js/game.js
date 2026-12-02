/**
 * @file Regras e ciclo da partida: máquina de estados, passo da cobra,
 * comida, bônus, portais, cronômetro e laço de animação.
 *
 * O laço (`requestAnimationFrame`) só roda enquanto há algo animando no
 * campo (jogo, pausa, pronto, morte). Nos menus ele para sozinho, o que
 * economiza CPU e bateria.
 */
import {
  ACCEL_EVERY, BONUS_EVERY, DIE_MS, DX, DY, Dir, GRACE_MS, MAX_LEVEL, MAX_QUEUED_TURNS,
  MODES, SPEED_MS, START_CLEARANCE, START_LENGTH, State, TIME_BONUS_MS, TIME_LIMIT_MS,
  TIME_WARNING_MS, opposite
} from './config.js';
import { Board, gridSizeFor } from './board.js';
import { Snake } from './snake.js';
import { getRecord, recordKey, saveSettings } from './settings.js';

/** Portais: tentativas de sortear o segundo portal longe do primeiro. */
const PORTAL_TRIES = 300;
/** Portais e comida evitam esta margem junto das bordas. */
const PORTAL_MARGIN = 2;

export class Game {
  /**
   * @param {object} deps
   * @param {import('./settings.js').Settings} deps.settings
   * @param {import('./renderer.js').Renderer} deps.renderer
   * @param {import('./hud.js').Hud} deps.hud
   * @param {import('./sound.js').Sfx} deps.sfx
   */
  constructor({ settings, renderer, hud, sfx }) {
    this.settings = settings;
    this.renderer = renderer;
    this.hud = hud;
    this.sfx = sfx;

    /** @type {string} um dos valores de State */
    this.state = State.MENU;

    this.board = new Board(24, 16);
    this.snake = new Snake(this.board.size);
    this.dir = Dir.RIGHT;
    /** Curvas pedidas e ainda não aplicadas (até MAX_QUEUED_TURNS). */
    this.queue = [];

    /* itens no campo (-1 = não existe) */
    this.food = -1;
    this.bonus = -1;
    this.bonusTicks = 0;  // passos até o X sumir (também é o multiplicador)
    this.portalA = -1;
    this.portalB = -1;

    /* placar */
    this.score = 0;
    this.eaten = 0;
    this.speed = 1;       // velocidade do modo Acelerando
    this.timeLeft = 0;    // Cronômetro (ms)
    this.endReason = '';  // '' ou 'time'
    this.newRecord = false;

    /* tempo */
    this.steps = 0;       // passos dados (entra na assinatura do quadro)
    this.lastStep = 0;
    this.lastFrame = 0;
    this.dieAt = 0;
    this.grace = false;   // já usou a tolerância de último instante?
    this.rafId = 0;

    /* resultado da última consulta a nextCell() */
    this.moveViaPortal = false;
    this.moveCrossesEdge = false;

    /** Casa vazia: sem cobra, bloco, comida, bônus ou portal. */
    this.isFree = (i) => !this.snake.occupancy[i] && !this.board.walls[i]
      && i !== this.food && i !== this.bonus && i !== this.portalA && i !== this.portalB;

    this.loop = this.loop.bind(this);
  }

  /* ---------- Consultas ---------- */

  /** Id do modo atual ('classic', 'maze', ...). */
  get mode() { return MODES[this.settings.modeIndex].id; }

  /** Pausado ou esperando uma direção para voltar. */
  get isHeld() { return this.state === State.PAUSE || this.state === State.READY; }

  /** Estados em que o campo está visível e o laço precisa rodar. */
  get isRunning() {
    return this.state === State.PLAY || this.state === State.DYING || this.isHeld;
  }

  /** Direção do próximo passo (primeira curva pendente ou a atual). */
  get nextDir() { return this.queue.length ? this.queue[0] : this.dir; }

  /** Última direção pedida: base para validar a próxima curva. */
  get lastQueuedDir() { return this.queue.length ? this.queue[this.queue.length - 1] : this.dir; }

  /** Nível efetivo: define a velocidade e quanto vale cada comida. */
  get level() { return this.mode === 'accel' ? this.speed : this.settings.level; }

  stepMs() { return SPEED_MS[this.level - 1]; }

  /* ---------- Tamanho ---------- */

  /** Tamanho de grade para o espaço atual (ou o atual, se a área sumiu). */
  gridSize() {
    const { width, height } = this.renderer.areaSize();
    return width && height ? gridSizeFor(width, height) : { cols: this.board.cols, rows: this.board.rows };
  }

  /**
   * Reage a mudanças de tamanho da tela. A grade só muda fora da partida;
   * durante o jogo apenas a escala do canvas se ajusta.
   */
  handleResize() {
    if (this.state === State.MENU || this.state === State.HELP) {
      const { cols, rows } = this.gridSize();
      if (cols !== this.board.cols || rows !== this.board.rows) this.board = new Board(cols, rows);
    }
    if (this.renderer.fit(this.board)) this.redrawLayer();
    if (this.isRunning) this.requestFrame();
  }

  /** Refaz a camada fixa (moldura + blocos), por exemplo ao trocar o tema. */
  redrawLayer() {
    this.renderer.buildLayer(this.board, this.settings.wrap);
  }

  /* ---------- Transições de estado ---------- */

  /** Começa uma partida nova com as preferências atuais. */
  start() {
    const { cols, rows } = this.gridSize();
    const board = this.board = new Board(cols, rows);
    if (this.mode === 'maze') board.buildMaze(this.settings.mapIndex);
    this.renderer.fit(board);
    this.redrawLayer();

    // cobra reta a partir da largada, cabeça na frente
    const snake = this.snake = new Snake(board.size);
    const start = board.findStart(START_LENGTH, START_CLEARANCE);
    const back = -(DX[start.dir] + DY[start.dir] * board.cols);
    for (let k = 0; k < START_LENGTH; k++) snake.pushTail(start.cell + back * k);
    this.dir = start.dir;

    // reserva o caminho à frente: portal e comida não nascem na cara da cobra
    const ahead = [];
    for (let k = 0, c = start.cell; k < START_CLEARANCE; k++) {
      c = board.neighbor(c, start.dir, false);
      if (c < 0) break;
      ahead.push(c);
    }
    const isFreeAtStart = (i) => this.isFree(i) && !ahead.includes(i);
    this.food = this.bonus = -1;
    this.placePortals(isFreeAtStart);
    this.food = board.randomFreeCell(isFreeAtStart);

    this.queue.length = 0;
    this.score = 0;
    this.eaten = 0;
    this.speed = 1;
    this.timeLeft = TIME_LIMIT_MS;
    this.endReason = '';
    this.newRecord = false;
    this.grace = false;
    this.steps = 0;

    this.state = State.PLAY;
    this.lastStep = this.lastFrame = performance.now();
    this.renderer.invalidate();
    this.hud.hideOverlay();
    this.updateScoreboard();
    this.requestFrame();
  }

  /** Pausa: o campo continua visível, com a cabeça piscando. */
  pause() {
    this.state = State.PAUSE;
    this.renderer.invalidate();
    this.hud.showHeld('PAUSA', 'enter continua · esc menu');
    this.requestFrame();
  }

  /** Sai da pausa, mas a cobra só anda quando o jogador escolher uma direção. */
  ready() {
    this.state = State.READY;
    this.renderer.invalidate();
    this.hud.showHeld('PRONTO', 'aperte uma direção · esc volta');
    this.requestFrame();
  }

  /** Volta ao jogo de fato. */
  resume() {
    this.state = State.PLAY;
    this.lastStep = this.lastFrame = performance.now();
    this.renderer.invalidate();
    this.hud.hideOverlay();
    this.sfx.go();
    this.requestFrame();
  }

  /** Trocar de aba pausa a partida. */
  pauseIfActive() {
    if (this.state === State.PLAY || this.state === State.READY) this.pause();
  }

  /* ---------- Direção ---------- */

  /**
   * Pede uma curva. Ignora repetir a direção, dar meia-volta ou passar do
   * limite de curvas guardadas.
   * @returns {boolean} true se a curva foi aceita
   */
  turn(dir) {
    const last = this.lastQueuedDir;
    if (dir === last || dir === opposite(last) || this.queue.length >= MAX_QUEUED_TURNS) return false;
    this.queue.push(dir);
    return true;
  }

  /**
   * Direção vinda de tecla ou deslize. No estado "pronto" ela também
   * despausa (meia-volta é ignorada e não despausa).
   * @returns {boolean} true se mudou algo (curva aceita ou jogo retomado)
   */
  steer(dir) {
    if (this.state !== State.READY) return this.turn(dir);
    if (dir === opposite(this.lastQueuedDir)) return false;
    this.turn(dir);
    this.resume();
    return true;
  }

  /* ---------- Passo ---------- */

  /**
   * Próxima casa da cabeça na direção `dir`, sem alterar nada.
   * Também preenche `moveViaPortal` e `moveCrossesEdge`.
   * @returns {number} a casa, ou -1 se o movimento for fatal
   */
  nextCell(dir) {
    const { board, snake } = this;
    const wrap = this.settings.wrap;
    const head = snake.headCell;
    this.moveViaPortal = false;
    this.moveCrossesEdge = wrap && board.isEdgeCrossing(head, dir);

    let cell = board.neighbor(head, dir, wrap);
    if (cell < 0) return -1;

    if (cell === this.portalA || cell === this.portalB) {
      // entra num portal e sai pelo outro, na mesma direção
      const exit = cell === this.portalA ? this.portalB : this.portalA;
      cell = board.neighbor(exit, dir, wrap);
      if (cell < 0) return -1;
      this.moveViaPortal = true;
    }

    if (board.walls[cell]) return -1;
    // pode entrar na casa da cauda: ela sai neste mesmo passo (desde que não coma)
    const occupied = snake.occupancy[cell];
    if (occupied && !(occupied === 1 && cell !== this.food && cell === snake.tailCell)) return -1;
    return cell;
  }

  /** Um passo da cobra. */
  step() {
    if (this.queue.length) this.dir = /** @type {number} */ (this.queue.shift());
    const next = this.nextCell(this.dir);

    if (next < 0 || this.moveCrossesEdge) {
      // Tolerância de último instante: antes de bater, ou de atravessar a
      // borda no modo Sem paredes, espera meio passo (base mín. GRACE_MS)
      // uma única vez. Uma curva nesse intervalo salva a cobra.
      if (!this.grace) {
        const ms = this.stepMs();
        this.grace = true;
        this.lastStep += Math.max(ms, GRACE_MS) / 2 - ms;
        return;
      }
      if (next < 0) return this.end();
      // travessia de borda: segue normalmente depois da espera
    }
    this.grace = false;

    if (this.moveViaPortal) this.sfx.portal();
    const eats = next === this.food;
    if (!eats) this.snake.popTail();
    this.snake.pushHead(next);
    if (eats && !this.eat()) return this.end(); // campo cheio
    this.updateBonus(next);

    this.steps++;
    this.updateScoreboard();
  }

  /**
   * Comeu: pontua, acelera (modo Acelerando), põe comida nova e,
   * a cada BONUS_EVERY comidas, um X.
   * @returns {boolean} false se não há mais casa livre para a comida
   */
  eat() {
    this.score += this.level;
    this.eaten++;
    this.sfx.eat();
    if (this.mode === 'accel' && this.eaten % ACCEL_EVERY === 0 && this.speed < MAX_LEVEL) {
      this.speed++;
      this.sfx.faster();
    }
    this.food = this.board.randomFreeCell(this.isFree);
    if (this.food < 0) return false;
    if (this.eaten % BONUS_EVERY === 0 && this.bonus < 0) {
      this.bonus = this.board.randomFreeCell(this.isFree);
      this.bonusTicks = Math.round((this.board.cols + this.board.rows) * 0.6);
    }
    return true;
  }

  /** O X vale mais quanto antes for pego e some quando o prazo acaba. */
  updateBonus(head) {
    if (this.bonus < 0) return;
    if (head === this.bonus) {
      this.score += this.level * Math.max(1, this.bonusTicks);
      this.bonus = -1;
      this.sfx.bonus();
      if (this.mode === 'timed') this.timeLeft += TIME_BONUS_MS;
    } else if (--this.bonusTicks <= 0) {
      this.bonus = -1;
    }
  }

  /**
   * Portais: dois quadrados longe das bordas e longe um do outro
   * (pelo menos um terço de colunas + linhas, ou o mais longe encontrado).
   * @param {(cell: number) => boolean} isFree
   */
  placePortals(isFree) {
    this.portalA = this.portalB = -1;
    if (this.mode !== 'portals') return;

    const board = this.board;
    const a = board.randomFreeCell(isFree, PORTAL_MARGIN);
    if (a < 0) return;
    const minDistance = (board.cols + board.rows) / 3;
    let best = -1, bestDistance = -1;
    for (let n = 0; n < PORTAL_TRIES && bestDistance < minDistance; n++) {
      const b = board.randomFreeCell(isFree, PORTAL_MARGIN);
      if (b < 0) break;
      const d = board.distance(a, b);
      if (d > bestDistance) { best = b; bestDistance = d; }
    }
    if (best >= 0 && best !== a) {
      this.portalA = a;
      this.portalB = best;
    }
  }

  /** Cronômetro: desconta o tempo real entre quadros. */
  tickClock(t) {
    const secondsBefore = Math.ceil(this.timeLeft / 1000);
    this.timeLeft -= t - this.lastFrame;
    this.lastFrame = t;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.updateScoreboard();
      this.end('time');
      return;
    }
    if (Math.ceil(this.timeLeft / 1000) !== secondsBefore) {
      this.updateScoreboard();
      if (this.timeLeft <= TIME_WARNING_MS) this.sfx.tick();
    }
  }

  /* ---------- Fim ---------- */

  /**
   * Encerra a partida: toca a animação de morte e salva o recorde.
   * @param {''|'time'} reason
   */
  end(reason = '') {
    this.state = State.DYING;
    this.dieAt = performance.now();
    this.endReason = reason;
    (reason === 'time' ? this.sfx.timeUp : this.sfx.die)();
    this.newRecord = this.score > getRecord(this.settings);
    if (this.newRecord) {
      this.settings.records[recordKey(this.settings)] = this.score;
      saveSettings(this.settings);
    }
    this.updateScoreboard();
  }

  showGameOver() {
    this.state = State.OVER;
    this.hud.showGameOver({
      timeUp: this.endReason === 'time',
      score: this.score,
      newRecord: this.newRecord,
      record: getRecord(this.settings)
    });
  }

  /* ---------- Laço ---------- */

  requestFrame() {
    if (!this.rafId) this.rafId = requestAnimationFrame(this.loop);
  }

  /** @param {number} t tempo do quadro (ms, mesma base de performance.now) */
  loop(t) {
    this.rafId = 0;
    if (this.state === State.PLAY) {
      if (this.mode === 'timed') this.tickClock(t);
      const ms = this.stepMs();
      // o relógio pode ter encerrado a partida neste mesmo quadro
      if (this.state === State.PLAY && t - this.lastStep >= ms) {
        this.lastStep += ms;                          // ritmo estável: não acumula atraso de quadro
        if (t - this.lastStep > ms) this.lastStep = t; // depois de uma travada, não tenta "alcançar"
        this.step();
      }
    } else if (this.state === State.DYING && t - this.dieAt > DIE_MS) {
      this.showGameOver();
      return;
    }
    if (this.isRunning) {
      this.renderer.render(t, this, this.settings.staticFx);
      this.rafId = requestAnimationFrame(this.loop);
    }
  }

  /* ---------- Placar ---------- */

  updateScoreboard() {
    const { hud, settings } = this;
    if (this.state === State.MENU || this.state === State.HELP) {
      hud.setScore('SNAKE', 'Recorde ' + getRecord(settings));
      return;
    }
    let right;
    if (this.mode === 'timed') right = 'T ' + Math.ceil(this.timeLeft / 1000);
    else if (this.bonus >= 0) right = 'X ' + String(this.bonusTicks).padStart(2, '0');
    else right = this.mode === 'accel' ? 'Vel ' + this.speed : 'Nível ' + settings.level;
    hud.setScore(String(this.score).padStart(4, '0'), right);
  }
}
