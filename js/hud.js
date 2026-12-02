/**
 * @file Tudo o que o jogo mostra fora do canvas: placar, sobreposições
 * (menu, ajuda, pausa, fim de jogo), tema e teclado do aparelho.
 *
 * Regra de desempenho: o DOM só é alterado quando o conteúdo muda de fato
 * (ver `setText`), e navegar no menu só troca a classe da opção
 * selecionada, sem refazer a lista.
 */
import { KEYS, SOFT_KEYS } from './config.js';

/** Classes da sobreposição para cada tipo de tela. */
const OVERLAY_KIND = Object.freeze({
  status: 'sobreposicao--status', // poucas linhas, texto grande (fim de jogo)
  held: 'sobreposicao--pausa'     // fundo transparente, campo visível (pausa/pronto)
});

/** Escreve o texto só se ele mudou (evita recalcular o layout à toa). */
function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

/** Variáveis CSS de um tema (ver `:root` em css/styles.css). */
function themeVariables(theme) {
  return {
    '--lcd-fundo': theme.lcd,
    '--lcd-pixel': theme.px,
    '--corpo-1': theme.body[0], '--corpo-2': theme.body[1], '--corpo-3': theme.body[2],
    '--tecla-1': theme.key[0], '--tecla-2': theme.key[1], '--tecla-texto': theme.key[2], '--tecla-letras': theme.key[3],
    '--funcao-1': theme.soft[0], '--funcao-2': theme.soft[1], '--funcao-texto': theme.soft[2],
    '--ok-1': theme.ok[0], '--ok-2': theme.ok[1], '--ok-texto': theme.ok[2],
    '--icone': theme.icon,
    '--aro': theme.ring
  };
}

/**
 * @typedef {object} MenuItem
 * @property {string} id
 * @property {string} label
 * @property {string} value
 */

export class Hud {
  /**
   * @param {object} el
   * @param {HTMLElement} el.overlay
   * @param {HTMLElement} el.scoreLeft
   * @param {HTMLElement} el.scoreRight
   * @param {HTMLElement} el.lcd
   * @param {HTMLElement} el.phone  carcaça do aparelho (recebe classes de layout)
   * @param {HTMLElement} el.keypad
   * @param {HTMLMetaElement} el.themeMeta
   */
  constructor(el) {
    this.el = el;
    /** Botões do teclado por tecla, para acender sem buscar no DOM. */
    this.keyButtons = new Map();
  }

  /* ---------- Placar ---------- */

  setScore(left, right) {
    setText(this.el.scoreLeft, left);
    setText(this.el.scoreRight, right);
  }

  /* ---------- Sobreposição ---------- */

  /**
   * @param {string} html  conteúdo fixo do jogo (nunca texto do usuário)
   * @param {''|'status'|'held'} kind
   */
  showOverlay(html, kind = '') {
    const { overlay } = this.el;
    overlay.innerHTML = html;
    overlay.classList.toggle(OVERLAY_KIND.status, kind === 'status');
    overlay.classList.toggle(OVERLAY_KIND.held, kind === 'held');
    overlay.hidden = false;
  }

  hideOverlay() {
    this.el.overlay.hidden = true;
  }

  /** Pausa e "pronto": etiqueta no topo, dica no rodapé, campo visível. */
  showHeld(title, hint) {
    this.showOverlay(
      `<div class="etiqueta-lcd pausa__titulo">${title}</div>` +
      `<div class="etiqueta-lcd pausa__dica">${hint}</div>`,
      'held'
    );
  }

  /**
   * @param {object} result
   * @param {boolean} result.timeUp
   * @param {number} result.score
   * @param {boolean} result.newRecord
   * @param {number} result.record
   */
  showGameOver({ timeUp, score, newRecord, record }) {
    this.showOverlay(
      `<div class="sobreposicao__titulo">${timeUp ? 'TEMPO!' : 'FIM DE JOGO'}</div>` +
      `<div>Pontos ${score}</div>` +
      `<small class="sobreposicao__dica">${newRecord ? 'Novo recorde!' : 'Recorde ' + record}</small>` +
      '<small class="sobreposicao__dica">enter jogar de novo</small>' +
      '<small class="sobreposicao__dica">esc menu</small>',
      'status'
    );
  }

  /**
   * @param {MenuItem[]} items
   * @param {number} selected
   */
  showMenu(items, selected) {
    const rows = items.map((item, k) =>
      `<li data-i="${k}"${k === selected ? ' class="selecionada"' : ''}>` +
      `<span>${item.label}</span><span>${item.value}</span></li>`
    ).join('');
    this.showOverlay(`<div class="sobreposicao__titulo">SNAKE</div><ul class="menu-opcoes">${rows}</ul>`);
  }

  /** Move o destaque do menu sem refazer a lista. */
  selectMenuItem(index) {
    const list = this.el.overlay.querySelector('.menu-opcoes');
    if (!list) return;
    list.querySelector('.selecionada')?.classList.remove('selecionada');
    list.children[index]?.classList.add('selecionada');
  }

  showHelp() {
    this.showOverlay(`<div class="sobreposicao__titulo">AJUDA</div><div class="ajuda">
      <div><b>Mover</b>: deslize, setas, WASD ou 2 4 6 8</div>
      <div><b>Pausa</b>: Enter; para voltar, Enter e uma direção · <b>Menu</b>: Esc · <b>Tela cheia</b>: F</div>
      <div><b>Pontos</b>: comida vale o nível; o X vale mais quanto antes pegar</div>
      <div><b>Bordas</b>: Paredes matam; Sem paredes atravessa (com pausa curta na borda)</div>
      <div><b>Labirinto</b>: desvie dos blocos · <b>Acelerando</b>: fica mais rápido a cada 3 comidas</div>
      <div><b>Cronômetro</b>: 60 s; o X dá +5 s · <b>Portais</b>: entre num □ e saia no outro</div></div>
      <small class="sobreposicao__dica">enter ou toque para voltar</small>`);
  }

  /* ---------- Aparência ---------- */

  /**
   * Aplica tema, efeito de estática e visibilidade do teclado.
   * "Teclado oculto" esconde só as teclas numéricas: Menu, OK e Pausa ficam
   * sempre visíveis, para quem joga deslizando conseguir pausar e voltar
   * ao menu.
   * @param {import('./config.js').Theme} theme
   * @param {{staticFx: boolean, keypad: boolean}} options
   */
  applyLook(theme, { staticFx, keypad }) {
    const style = document.documentElement.style;
    const vars = themeVariables(theme);
    for (const name in vars) style.setProperty(name, vars[name]);
    this.el.themeMeta.content = theme.body[1];
    this.el.lcd.classList.toggle('tela-lcd--sem-estatica', !staticFx);
    this.el.phone.classList.toggle('aparelho--sem-numeros', !keypad);
  }

  /* ---------- Teclado do aparelho ---------- */

  /** Monta as teclas a partir de SOFT_KEYS e KEYS. */
  renderKeypad() {
    const soft = SOFT_KEYS.map(([k, label]) =>
      `<button type="button" class="tecla tecla--funcao${k === '5' ? ' tecla--ok' : ''}" data-k="${k}" aria-label="${label}">${label}</button>`
    ).join('');
    const numbers = KEYS.map(([k, letters, arrow]) =>
      `<button type="button" class="tecla${arrow ? ' tecla--direcao' : ''}" data-k="${k}" aria-label="Tecla ${k}">` +
      `<b class="tecla__numero">${k}${arrow ? `<i class="tecla__seta">${arrow}</i>` : ''}</b>` +
      `<span class="tecla__letras">${letters}</span></button>`
    ).join('');
    this.el.keypad.innerHTML =
      `<div class="teclado__funcao">${soft}</div><div class="teclado__numeros">${numbers}</div>`;

    // a primeira tecla com cada valor é a que acende pelo teclado físico
    this.keyButtons.clear();
    for (const b of this.el.keypad.querySelectorAll('.tecla')) {
      if (!this.keyButtons.has(b.dataset.k)) this.keyButtons.set(b.dataset.k, b);
    }
  }

  /** Acende brevemente a tecla do aparelho correspondente à tecla física. */
  flashKey(k) {
    const b = this.keyButtons.get(k);
    if (!b) return;
    b.classList.add('tecla--pressionada');
    setTimeout(() => b.classList.remove('tecla--pressionada'), 110);
  }
}
