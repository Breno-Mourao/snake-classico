/**
 * @file Efeitos sonoros: bipes de onda quadrada, como os de celular antigo.
 *
 * Nenhum arquivo de áudio: cada som é um oscilador curto. O AudioContext
 * só é criado no primeiro bipe, que sempre vem de um gesto do jogador
 * (exigência dos navegadores para tocar som).
 */

const VOLUME = 0.035;

/**
 * Cria o conjunto de efeitos.
 * @param {() => boolean} isEnabled consultado a cada bipe (preferência "Som")
 */
export function createSfx(isEnabled) {
  /** @type {AudioContext | null} */
  let audio = null;

  /**
   * Toca um bipe.
   * @param {number} freq   frequência em Hz
   * @param {number} dur    duração em segundos
   * @param {number} delay  atraso em segundos
   */
  function beep(freq, dur, delay = 0) {
    if (!isEnabled()) return;
    try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const t0 = audio.currentTime + delay;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'square';
      osc.frequency.value = freq;
      gain.gain.value = VOLUME;
      osc.connect(gain).connect(audio.destination);
      osc.start(t0);
      osc.stop(t0 + dur);
    } catch {
      /* áudio indisponível: o jogo segue em silêncio */
    }
  }

  /** Sequência de bipes: [frequência, duração, atraso]. */
  const tones = (list) => () => { for (const [f, d, w] of list) beep(f, d, w); };

  return Object.freeze({
    click: () => beep(1500, 0.015),
    eat: () => beep(900, 0.04),
    faster: () => beep(1300, 0.04, 0.05),
    tick: () => beep(1500, 0.02),
    bonus: tones([[1200, 0.05, 0], [1600, 0.07, 0.06]]),
    portal: tones([[600, 0.03, 0], [1100, 0.04, 0.04]]),
    go: tones([[1200, 0.05, 0], [1500, 0.06, 0.05]]),
    die: tones([[440, 0.12, 0], [330, 0.12, 0.13], [220, 0.25, 0.26]]),
    timeUp: tones([[880, 0.1, 0], [880, 0.1, 0.18], [660, 0.3, 0.36]])
  });
}

/** @typedef {ReturnType<typeof createSfx>} Sfx */
