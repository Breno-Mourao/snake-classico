/**
 * Dublês para testar a lógica sem navegador: o Game recebe renderer,
 * hud e sons por injeção, então basta trocá-los por objetos vazios.
 */
import { Game } from '../js/game.js';
import { defaultSettings } from '../js/settings.js';

// o laço de animação não roda nos testes: os passos são chamados à mão
globalThis.requestAnimationFrame ??= () => 1;
// sem localStorage no Node: saveSettings já trata a falha

/** Área de 480×320 px → grade 30×20 (ver gridSizeFor). */
export function createTestGame(overrides = {}) {
  const settings = { ...defaultSettings(), ...overrides };
  const noop = () => {};
  const renderer = {
    areaSize: () => ({ width: 480, height: 320 }),
    fit: () => false,
    buildLayer: noop,
    invalidate: noop,
    render: noop
  };
  const hud = {
    setScore: noop, showOverlay: noop, hideOverlay: noop, showHeld: noop, showGameOver: noop,
    showMenu: noop, selectMenuItem: noop, showHelp: noop
  };
  const sfx = new Proxy({}, { get: () => noop });
  return new Game({ settings, renderer, hud, sfx });
}
