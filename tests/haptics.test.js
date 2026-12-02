import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHaptics } from '../js/haptics.js';
import { HAPTIC_CONFIRM_MS, HAPTIC_TAP_MS } from '../js/config.js';

/** Navegador falso que registra as vibrações pedidas. */
const fakeNavigator = (maxTouchPoints = 5) => {
  const calls = [];
  return { calls, maxTouchPoints, vibrate: (ms) => { calls.push(ms); return true; } };
};

test('vibra o tempo de tecla quando a preferência está ligada', () => {
  const nav = fakeNavigator();
  const haptics = createHaptics(() => true, nav);
  assert.equal(haptics.available, true);
  haptics.tap();
  haptics.confirm();
  assert.deepEqual(nav.calls, [HAPTIC_TAP_MS, HAPTIC_CONFIRM_MS]);
  assert.ok(HAPTIC_TAP_MS >= 30, 'abaixo de ~30 ms motores simples não chegam a vibrar');
});

test('não vibra com a preferência desligada', () => {
  const nav = fakeNavigator();
  createHaptics(() => false, nav).tap();
  assert.deepEqual(nav.calls, []);
});

test('indisponível sem tela de toque ou sem Vibration API (iPhone)', () => {
  assert.equal(createHaptics(() => true, fakeNavigator(0)).available, false);
  assert.equal(createHaptics(() => true, { maxTouchPoints: 5 }).available, false);
  assert.equal(createHaptics(() => true, undefined).available, false);
});

test('navegador que recusa a vibração não quebra o jogo', () => {
  const nav = { maxTouchPoints: 5, vibrate: () => { throw new Error('bloqueado'); } };
  assert.doesNotThrow(() => createHaptics(() => true, nav).tap());
});
