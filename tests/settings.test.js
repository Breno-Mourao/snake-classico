import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultSettings, getRecord, parseSettings, recordKey, serializeSettings } from '../js/settings.js';

test('sem nada salvo: preferências de fábrica', () => {
  assert.deepEqual(parseSettings(null), defaultSettings());
  assert.equal(parseSettings({}, true).keypad, true); // toque: teclado visível
});

test('valores inválidos voltam ao padrão', () => {
  const cfg = parseSettings({ v: 2, lvl: 99, md: -1, mp: 7, pal: 'x', hi: { p: 'muito', w: 12 } });
  assert.equal(cfg.level, 5);
  assert.equal(cfg.modeIndex, 0);
  assert.equal(cfg.mapIndex, 0);
  assert.equal(cfg.themeIndex, 0);
  assert.deepEqual(cfg.records, { w: 12 });
});

test('migra o formato antigo (modo 1 = Clássico sem paredes)', () => {
  assert.deepEqual(
    [0, 1, 2, 5].map((md) => { const c = parseSettings({ md }); return [c.modeIndex, c.wrap]; }),
    [[0, false], [0, true], [1, false], [4, false]]
  );
  assert.equal(parseSettings({ wrap: true }).wrap, true); // formato mais antigo ainda
});

test('serializar e ler de volta preserva tudo', () => {
  const cfg = { ...defaultSettings(), level: 7, modeIndex: 3, wrap: true, staticFx: false, vibration: false, records: { 'time-w': 40 } };
  assert.deepEqual(parseSettings(JSON.parse(JSON.stringify(serializeSettings(cfg)))), cfg);
});

test('chaves de recorde compatíveis com versões anteriores', () => {
  const key = (modeIndex, wrap, mapIndex = 0) => recordKey({ ...defaultSettings(), modeIndex, wrap, mapIndex });
  assert.equal(key(0, false), 'p');
  assert.equal(key(0, true), 'w');
  assert.equal(key(1, false, 2), 'lab2');
  assert.equal(key(2, true), 'acc-w');
  assert.equal(key(3, false), 'time');
  assert.equal(key(4, true), 'por-w');
  assert.equal(getRecord({ ...defaultSettings(), records: { p: 30 } }), 30);
});
