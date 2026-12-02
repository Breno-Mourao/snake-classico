import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHaptics } from '../js/haptics.js';
import { HAPTIC_CONFIRM_MS, HAPTIC_TAP_MS } from '../js/config.js';

/** Navegador falso que registra as vibrações pedidas. */
const fakeNavigator = (maxTouchPoints = 5) => {
  const calls = [];
  return { calls, maxTouchPoints, vibrate: (ms) => { calls.push(ms); return true; } };
};

/** Relógio controlado pelo teste. */
const fakeClock = () => {
  const clock = { t: 1000, now: () => clock.t };
  return clock;
};

test('vibra o tempo de tecla e o de confirmação', () => {
  const nav = fakeNavigator(), clock = fakeClock();
  const haptics = createHaptics(() => true, nav, clock.now);
  assert.equal(haptics.available, true);
  haptics.tap();
  clock.t += 1000;
  haptics.confirm();
  assert.deepEqual(nav.calls, [HAPTIC_TAP_MS, HAPTIC_CONFIRM_MS]);
  assert.ok(HAPTIC_TAP_MS >= 30, 'abaixo de ~30 ms motores simples não chegam a vibrar');
});

test('não corta uma vibração em andamento (confirmação seguida da tecla)', () => {
  const nav = fakeNavigator(), clock = fakeClock();
  const haptics = createHaptics(() => true, nav, clock.now);
  haptics.confirm();
  clock.t += 10;
  haptics.tap();                       // ainda vibrando: ignorado
  clock.t += HAPTIC_CONFIRM_MS;
  haptics.tap();                       // terminou: vibra de novo
  assert.deepEqual(nav.calls, [HAPTIC_CONFIRM_MS, HAPTIC_TAP_MS]);
});

test('não vibra com a preferência desligada', () => {
  const nav = fakeNavigator();
  createHaptics(() => false, nav).tap();
  assert.deepEqual(nav.calls, []);
});

test('indisponível sem tela de toque ou sem Vibration API (iPhone, Firefox)', () => {
  assert.equal(createHaptics(() => true, fakeNavigator(0)).available, false);
  assert.equal(createHaptics(() => true, { maxTouchPoints: 5 }).available, false);
  assert.equal(createHaptics(() => true, undefined).available, false);
});

test('navegador que recusa a vibração não quebra o jogo', () => {
  const nav = { maxTouchPoints: 5, vibrate: () => { throw new Error('bloqueado'); } };
  assert.doesNotThrow(() => createHaptics(() => true, nav).tap());
});
