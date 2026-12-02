/**
 * @file Estática do LCD em rajadas aleatórias.
 *
 * Uma faixa granulada desce pela tela de tempos em tempos (2,2–9,5 s),
 * com espessura, velocidade e força sorteadas; 70% das vezes a tela treme
 * e 22% das vezes a faixa passa de novo logo em seguida (eco).
 *
 * Desempenho: a animação do grão da faixa (CSS) fica pausada e só roda
 * durante uma rajada, marcada pela classe `estatica__faixa--ativa`.
 * Fora das rajadas a faixa invisível não gera nenhuma pintura.
 */

const FIRST_BURST_MS = 1200;
const MIN_GAP_MS = 2200, MAX_GAP_MS = 9500;
const SHAKE_CHANCE = 0.7, ECHO_CHANCE = 0.22;
const ACTIVE_CLASS = 'estatica__faixa--ativa';

const rnd = (a, b) => a + Math.random() * (b - a);

/**
 * @param {object} deps
 * @param {HTMLElement} deps.band             faixa de estática
 * @param {HTMLElement[]} deps.shakeTargets   elementos que tremem
 * @param {() => boolean} deps.isEnabled      preferência "Estática"
 */
export function startStaticBursts({ band, shakeTargets, isEnabled }) {
  if (!band.animate) return; // sem Web Animations API: fica só o ruído fino do CSS
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let running = 0; // rajadas em andamento (o eco pode sobrepor a anterior)

  function burst() {
    if (!isEnabled() || reducedMotion.matches || document.hidden) return;
    const heightPct = rnd(22, 42), duration = rnd(700, 1900), opacity = rnd(0.45, 1);

    band.style.height = heightPct + '%';
    band.classList.add(ACTIVE_CLASS);
    running++;
    const pass = band.animate(
      [
        { transform: 'translateY(-100%)', opacity },
        { transform: `translateY(${Math.round((100 / heightPct) * 100)}%)`, opacity: opacity * rnd(0.6, 1) }
      ],
      { duration, easing: 'cubic-bezier(.4,.1,.6,.9)' }
    );
    pass.finished.catch(() => {}).finally(() => {
      if (--running === 0) band.classList.remove(ACTIVE_CLASS);
    });

    if (Math.random() < SHAKE_CHANCE) {
      const shake = [{ transform: 'none' }];
      for (let k = 0; k < 4; k++) shake.push({ transform: `translateX(${rnd(-1.6, 1.6).toFixed(1)}px)` });
      shake.push({ transform: 'none' });
      for (const el of shakeTargets) {
        el.animate(shake, { duration: duration * rnd(0.25, 0.5), delay: duration * rnd(0.1, 0.5), easing: 'steps(4)' });
      }
    }

    if (Math.random() < ECHO_CHANCE) setTimeout(burst, duration + rnd(80, 400));
  }

  (function schedule() {
    setTimeout(() => { burst(); schedule(); }, rnd(MIN_GAP_MS, MAX_GAP_MS));
  })();
  setTimeout(burst, FIRST_BURST_MS);
}
