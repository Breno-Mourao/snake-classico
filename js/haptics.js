/**
 * @file Retorno tátil (vibração curta) ao tocar nas teclas do aparelho.
 *
 * Usa a Vibration API (`navigator.vibrate`). Limitações do navegador:
 * - Android (Chrome, Firefox, Samsung Internet): funciona.
 * - iPhone/iPad (Safari e qualquer navegador no iOS): a API não existe,
 *   então a opção nem aparece no menu.
 * - O navegador só deixa vibrar depois do primeiro toque do usuário na
 *   página; antes disso a chamada é ignorada sem erro.
 *
 * A opção só é oferecida em aparelhos com tela de toque: no computador o
 * navegador até tem `navigator.vibrate`, mas não há motor para vibrar.
 */
import { HAPTIC_CONFIRM_MS, HAPTIC_TAP_MS } from './config.js';

/**
 * @param {() => boolean} isEnabled consultado a cada toque (preferência "Vibração")
 * @param {Pick<Navigator, 'vibrate' | 'maxTouchPoints'> | undefined} nav
 *        navegador a usar (trocável nos testes)
 */
export function createHaptics(isEnabled, nav = globalThis.navigator) {
  const available = !!nav && typeof nav.vibrate === 'function' && nav.maxTouchPoints > 0;

  return Object.freeze({
    /** O aparelho consegue vibrar (mostra a opção no menu). */
    available,

    /** Vibração curta de tecla. */
    tap: () => vibrate(HAPTIC_TAP_MS),

    /** Vibração mais longa, para confirmar que a opção foi ligada. */
    confirm: () => vibrate(HAPTIC_CONFIRM_MS)
  });

  function vibrate(ms) {
    if (!available || !isEnabled()) return;
    try {
      nav.vibrate(ms);
    } catch {
      /* bloqueado pelo navegador: segue sem vibrar */
    }
  }
}

/** @typedef {ReturnType<typeof createHaptics>} Haptics */
