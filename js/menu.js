/**
 * @file Menu principal e tela de ajuda.
 *
 * Cada opção tem um `id`; `activate(delta)` muda o valor da selecionada
 * (delta -1/+1) ou a confirma (delta 0). Depois de mudar uma preferência,
 * ela é salva e a aparência é reaplicada.
 */
import { MAPS, MAX_LEVEL, MODES, State, THEMES } from './config.js';
import { saveSettings } from './settings.js';

export class Menu {
  /**
   * @param {object} deps
   * @param {import('./game.js').Game} deps.game
   * @param {import('./hud.js').Hud} deps.hud
   * @param {import('./settings.js').Settings} deps.settings
   * @param {() => void} deps.onLookChange  reaplica tema/estática/teclado
   * @param {{available: boolean, isActive: () => boolean, toggle: () => void}} deps.fullscreen
   * @param {import('./haptics.js').Haptics} deps.haptics
   */
  constructor({ game, hud, settings, onLookChange, fullscreen, haptics }) {
    this.game = game;
    this.hud = hud;
    this.settings = settings;
    this.onLookChange = onLookChange;
    this.fullscreen = fullscreen;
    this.haptics = haptics;
    /** Opção selecionada. */
    this.selected = 0;
  }

  /**
   * Opções visíveis agora. "Mapa" só aparece no Labirinto; "Vibração" só
   * em aparelhos que vibram; "Tela cheia" só se o navegador permitir.
   * @returns {import('./hud.js').MenuItem[]}
   */
  items() {
    const cfg = this.settings;
    const mode = MODES[cfg.modeIndex].id;
    const items = [
      { id: 'start', label: 'Novo jogo', value: '' },
      { id: 'mode', label: 'Modo', value: MODES[cfg.modeIndex].name },
      { id: 'wrap', label: 'Bordas', value: cfg.wrap ? 'Sem paredes' : 'Paredes' }
    ];
    if (mode === 'maze') items.push({ id: 'map', label: 'Mapa', value: `◄ ${MAPS[cfg.mapIndex]} ►` });
    items.push(
      { id: 'level', label: 'Nível', value: mode === 'accel' ? 'Auto' : `◄ ${cfg.level} ►` },
      { id: 'theme', label: 'Tema', value: THEMES[cfg.themeIndex].name },
      { id: 'staticFx', label: 'Estática', value: cfg.staticFx ? 'Ligada' : 'Desligada' },
      { id: 'sound', label: 'Som', value: cfg.sound ? 'Ligado' : 'Desligado' }
    );
    if (this.haptics.available) {
      items.push({ id: 'vibration', label: 'Vibração', value: cfg.vibration ? 'Ligada' : 'Desligada' });
    }
    items.push({ id: 'keypad', label: 'Teclado', value: cfg.keypad ? 'Visível' : 'Oculto' });
    if (this.fullscreen.available) {
      items.push({ id: 'fullscreen', label: 'Tela cheia', value: this.fullscreen.isActive() ? 'Sim' : 'Não' });
    }
    items.push({ id: 'help', label: 'Ajuda', value: '' });
    return items;
  }

  /** Abre (ou redesenha) o menu. */
  show() {
    const items = this.items();
    this.game.state = State.MENU;
    this.selected = Math.min(this.selected, items.length - 1);
    this.hud.showMenu(items, this.selected);
    this.game.updateScoreboard();
  }

  /**
   * Sobe (-1) ou desce (+1) na lista, dando a volta nas pontas.
   * @returns {boolean} sempre true (a seleção sempre muda)
   */
  move(delta) {
    const n = this.items().length;
    this.selected = (this.selected + delta + n) % n;
    this.hud.selectMenuItem(this.selected);
    return true;
  }

  /** Seleciona uma opção pelo índice e a confirma (toque/clique). */
  choose(index) {
    this.selected = index;
    this.activate(0);
  }

  /**
   * Muda o valor da opção selecionada (-1/+1) ou confirma (0).
   * Em opções de lista, confirmar avança para o próximo valor.
   * @returns {boolean} false se nada mudou (ex.: ◄/► em "Novo jogo",
   *          nível já no limite, nível automático do Acelerando)
   */
  activate(delta) {
    const cfg = this.settings;
    const cycle = (value, count) => (value + (delta < 0 ? count - 1 : 1)) % count;

    switch (this.items()[this.selected].id) {
      case 'start':
        if (delta !== 0) return false;
        this.game.start();
        return true;
      case 'help':
        if (delta !== 0) return false;
        this.showHelp();
        return true;
      case 'level': {
        if (MODES[cfg.modeIndex].id === 'accel') return false; // nível automático
        const level = delta ? Math.min(MAX_LEVEL, Math.max(1, cfg.level + delta)) : (cfg.level % MAX_LEVEL) + 1;
        if (level === cfg.level) return false;
        cfg.level = level;
        break;
      }
      case 'mode': cfg.modeIndex = cycle(cfg.modeIndex, MODES.length); break;
      case 'wrap': cfg.wrap = !cfg.wrap; break;
      case 'map': cfg.mapIndex = cycle(cfg.mapIndex, MAPS.length); break;
      case 'theme': cfg.themeIndex = cycle(cfg.themeIndex, THEMES.length); break;
      case 'staticFx': cfg.staticFx = !cfg.staticFx; break;
      case 'sound': cfg.sound = !cfg.sound; break;
      case 'vibration':
        cfg.vibration = !cfg.vibration;
        this.haptics.confirm(); // ao ligar, vibra na hora como confirmação
        break;
      case 'keypad': cfg.keypad = !cfg.keypad; break;
      case 'fullscreen': this.fullscreen.toggle(); break;
    }
    saveSettings(cfg);
    this.onLookChange();
    this.show();
    return true;
  }

  showHelp() {
    this.game.state = State.HELP;
    this.hud.showHelp();
    this.game.updateScoreboard();
  }
}
