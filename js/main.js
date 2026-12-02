/**
 * @file Ponto de entrada: encontra os elementos da página, cria as peças
 * do jogo e liga uma à outra.
 *
 * Mapa dos módulos:
 *
 *   config.js      constantes, temas, modos, teclas, estados
 *   settings.js    preferências e recordes (localStorage)
 *   board.js       grade, blocos do Labirinto, largada, casas livres
 *   snake.js       a cobra (buffer circular)
 *   game.js        regras, máquina de estados e laço de animação
 *   renderer.js    desenho no canvas
 *   hud.js         placar, sobreposições, tema e teclado (DOM)
 *   menu.js        menu e ajuda
 *   controller.js  o que cada tecla faz em cada estado
 *   input.js       teclado físico, teclado do aparelho e deslize
 *   sound.js       bipes
 *   haptics.js     vibração das teclas
 *   fullscreen.js  tela cheia
 *   effects.js     estática em rajadas
 */
import { State, THEMES } from './config.js';
import { loadSettings } from './settings.js';
import { createSfx } from './sound.js';
import { createHaptics } from './haptics.js';
import { Renderer } from './renderer.js';
import { Hud } from './hud.js';
import { Game } from './game.js';
import { Menu } from './menu.js';
import { createController } from './controller.js';
import { bindInput } from './input.js';
import { createFullscreen } from './fullscreen.js';
import { startStaticBursts } from './effects.js';

/** @param {string} id */
const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

const phone = $('aparelho');
const playArea = $('area-jogo');
const overlay = $('sobreposicao');
const keypad = $('teclado');
const fsButton = $('botao-tela-cheia');

const settings = loadSettings(matchMedia('(pointer: coarse)').matches);
const sfx = createSfx(() => settings.sound);
const haptics = createHaptics(() => settings.vibration);
const fullscreen = createFullscreen(phone);
const renderer = new Renderer(/** @type {HTMLCanvasElement} */ ($('campo')), playArea);
const hud = new Hud({
  phone,
  overlay,
  scoreLeft: $('placar-esquerda'),
  scoreRight: $('placar-direita'),
  lcd: $('tela-lcd'),
  keypad,
  themeMeta: /** @type {HTMLMetaElement} */ ($('meta-cor-tema'))
});
const game = new Game({ settings, renderer, hud, sfx });

/** Reaplica tema, estática e teclado; refaz a camada com as cores novas. */
function applyLook() {
  const theme = THEMES[settings.themeIndex];
  hud.applyLook(theme, settings);
  renderer.setColors(theme.lcd, theme.px);
  game.redrawLayer();
}

const menu = new Menu({ game, hud, settings, onLookChange: applyLook, fullscreen, haptics });
const press = createController({ game, menu, sfx });

/* ---------- Ligações ---------- */

hud.renderKeypad();
bindInput({
  press,
  game,
  hud,
  keypad,
  playArea,
  haptics,
  toggleFullscreen: fullscreen.available ? fullscreen.toggle : null
});

// toque na sobreposição: escolhe opção do menu, fecha a ajuda ou sai da pausa
overlay.addEventListener('click', (e) => {
  if (game.state === State.HELP) return menu.show();
  if (game.state === State.PAUSE) return game.ready();
  const item = game.state === State.MENU && e.target instanceof Element && e.target.closest('li');
  if (item) menu.choose(Number(item.dataset.i));
});

// botão de tela cheia na carcaça
fsButton.hidden = !fullscreen.available;
fsButton.addEventListener('click', () => {
  fullscreen.toggle();
  fsButton.blur();
});
document.addEventListener('fullscreenchange', () => {
  if (game.state === State.MENU) menu.show(); // atualiza "Tela cheia: Sim/Não"
});

// trocar de aba pausa o jogo
document.addEventListener('visibilitychange', () => {
  if (document.hidden) game.pauseIfActive();
});

// a área do jogo muda de tamanho com a janela, a rotação e a tela cheia
new ResizeObserver(() => game.handleResize()).observe(playArea);

startStaticBursts({
  band: $('faixa-estatica'),
  shakeTargets: [playArea, $('placar')],
  isEnabled: () => settings.staticFx
});

/* ---------- Início ---------- */

game.handleResize();
applyLook();
menu.show();
