/**
 * @file Preferências do jogador e recordes, salvos no localStorage.
 *
 * Em memória as preferências usam nomes descritivos; no armazenamento
 * mantêm os nomes curtos das versões anteriores, para não perder os
 * recordes de quem já jogou:
 *
 *   lvl nível · md modo · mp mapa · wr sem paredes · snd som
 *   vib vibração · kp teclado visível · pal tema · fx estática · hi recordes
 *
 * As funções de conversão (`parseSettings`/`serializeSettings`) são puras
 * e cobertas por testes em `tests/settings.test.js`.
 */
import { DEFAULT_LEVEL, MAPS, MAX_LEVEL, MODES, STORAGE_KEY, THEMES } from './config.js';

/**
 * @typedef {object} Settings
 * @property {number}  level       nível de 1 a MAX_LEVEL
 * @property {number}  modeIndex   índice em MODES
 * @property {number}  mapIndex    índice em MAPS (só no Labirinto)
 * @property {boolean} wrap        true = "Sem paredes" (atravessa a borda)
 * @property {boolean} sound       bipes ligados
 * @property {boolean} vibration   vibração ao tocar nas teclas do aparelho
 * @property {boolean} keypad      teclado do aparelho visível
 * @property {number}  themeIndex  índice em THEMES
 * @property {boolean} staticFx    efeito de estática e rastro do LCD
 * @property {Record<string, number>} records  recorde por modo/mapa/bordas
 */

/** Versão do formato salvo. */
const FORMAT_VERSION = 2;

/** Inteiro dentro de [min, max] ou o padrão. */
const intIn = (value, min, max, fallback) =>
  Number.isInteger(value) && value >= min && value <= max ? value : fallback;

/**
 * Preferências de fábrica.
 * @param {boolean} coarsePointer  aparelho de toque: o teclado já começa visível
 * @returns {Settings}
 */
export function defaultSettings(coarsePointer = false) {
  return {
    level: DEFAULT_LEVEL,
    modeIndex: 0,
    mapIndex: 0,
    wrap: false,
    sound: true,
    vibration: true,
    keypad: coarsePointer,
    themeIndex: 0,
    staticFx: true,
    records: {}
  };
}

/**
 * Converte o objeto salvo em preferências válidas. Valores ausentes ou
 * fora da faixa voltam ao padrão. Também migra formatos antigos:
 * - sem versão, com `md` de 0 a 5: o modo 1 era "Clássico sem paredes";
 * - sem versão e sem `md`: só existia o campo `wrap`.
 *
 * @param {unknown} saved
 * @param {boolean} coarsePointer
 * @returns {Settings}
 */
export function parseSettings(saved, coarsePointer = false) {
  const s = saved && typeof saved === 'object' ? /** @type {Record<string, any>} */ (saved) : {};
  const cfg = defaultSettings(coarsePointer);

  if (s.hi && typeof s.hi === 'object') {
    for (const [key, value] of Object.entries(s.hi)) {
      if (Number.isFinite(value) && value > 0) cfg.records[key] = value;
    }
  }

  cfg.level = intIn(s.lvl, 1, MAX_LEVEL, DEFAULT_LEVEL);

  if (s.v === FORMAT_VERSION) {
    cfg.modeIndex = intIn(s.md, 0, MODES.length - 1, 0);
    cfg.wrap = !!s.wr;
  } else if (Number.isInteger(s.md) && s.md >= 0 && s.md < 6) {
    cfg.modeIndex = s.md < 2 ? 0 : s.md - 1;
    cfg.wrap = s.md === 1;
  } else {
    cfg.wrap = !!s.wrap;
  }

  cfg.mapIndex = intIn(s.mp, 0, MAPS.length - 1, 0);
  cfg.themeIndex = intIn(s.pal, 0, THEMES.length - 1, 0);
  cfg.sound = s.snd !== false;
  cfg.vibration = s.vib !== false;
  cfg.staticFx = s.fx !== false;
  if (typeof s.kp === 'boolean') cfg.keypad = s.kp;

  return cfg;
}

/**
 * Converte as preferências para o formato salvo (nomes curtos).
 * @param {Settings} cfg
 */
export function serializeSettings(cfg) {
  return {
    v: FORMAT_VERSION,
    lvl: cfg.level,
    md: cfg.modeIndex,
    mp: cfg.mapIndex,
    wr: cfg.wrap,
    snd: cfg.sound,
    vib: cfg.vibration,
    kp: cfg.keypad,
    pal: cfg.themeIndex,
    fx: cfg.staticFx,
    hi: cfg.records
  };
}

/**
 * Lê as preferências. Se o armazenamento não existir ou falhar
 * (janela anônima, dados bloqueados), segue com o padrão.
 * @param {boolean} coarsePointer
 * @returns {Settings}
 */
export function loadSettings(coarsePointer) {
  try {
    return parseSettings(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'), coarsePointer);
  } catch {
    return defaultSettings(coarsePointer);
  }
}

/** Salva as preferências; falhas de armazenamento são ignoradas. */
export function saveSettings(cfg) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeSettings(cfg)));
  } catch {
    /* armazenamento indisponível: o jogo continua sem salvar */
  }
}

/**
 * Chave do recorde: modo + mapa + bordas.
 * O Clássico mantém as chaves antigas: "p" (paredes) e "w" (sem paredes).
 * @param {Settings} cfg
 */
export function recordKey(cfg) {
  const mode = MODES[cfg.modeIndex];
  if (mode.id === 'classic') return cfg.wrap ? 'w' : 'p';
  const base = mode.id === 'maze' ? mode.recordKey + cfg.mapIndex : mode.recordKey;
  return cfg.wrap ? base + '-w' : base;
}

/** Recorde da combinação atual de modo/mapa/bordas. */
export const getRecord = (cfg) => cfg.records[recordKey(cfg)] || 0;
