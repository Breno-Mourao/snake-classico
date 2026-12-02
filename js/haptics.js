/**
 * @file Retorno tátil (vibração curta) quando uma tecla do aparelho ou um
 * deslize realiza uma ação.
 *
 * Usa a Vibration API (`navigator.vibrate`). Limitações do navegador:
 * - Android (Chrome, Samsung Internet): funciona.
 * - Firefox (todas as plataformas, desde a versão 129) e iPhone/iPad
 *   (qualquer navegador no iOS): a API não existe, então a opção nem
 *   aparece no menu.
 * - O navegador só deixa vibrar depois do primeiro toque do usuário na
 *   página; antes disso a chamada é ignorada sem erro.
 *
 * A opção só é oferecida em aparelhos com tela de toque: no computador o
 * navegador até tem `navigator.vibrate`, mas não há motor para vibrar.
 */
import { HAPTIC_CONFIRM_MS, HAPTIC_TAP_MS } from './config.js';

/**
 * @param {() => boolean} isEnabled consultado a cada vibração (preferência "Vibração")
 * @param {Pick<Navigator, 'vibrate' | 'maxTouchPoints'> | undefined} nav
 *        navegador a usar (trocável nos testes)
 * @param {() => number} now relógio em ms (trocável nos testes)
 */
export function createHaptics(isEnabled, nav = globalThis.navigator, now = () => performance.now()) {
  const available = !!nav && typeof nav.vibrate === 'function' && nav.maxTouchPoints > 0;
  /** Até quando o motor está vibrando: uma chamada nova substituiria a atual. */
  let busyUntil = 0;

  function vibrate(ms) {
    if (!available || !isEnabled()) return;
    const t = now();
    if (t < busyUntil) return; // não corta a vibração em andamento (ex.: a confirmação)
    try {
      nav.vibrate(ms);
      busyUntil = t + ms;
    } catch {
      /* bloqueado pelo navegador: segue sem vibrar */
    }
  }

  return Object.freeze({
    /** O aparelho consegue vibrar (mostra a opção no menu). */
    available,

    /** Vibração curta: a tecla ou o deslize fez algo. */
    tap: () => vibrate(HAPTIC_TAP_MS),

    /** Vibração mais longa, para confirmar que a opção foi ligada. */
    confirm: () => vibrate(HAPTIC_CONFIRM_MS)
  });
}

/** @typedef {ReturnType<typeof createHaptics>} Haptics */
