import { AudioSettings, DEFAULT_AUDIO_SETTINGS, SaveData } from './types';

const SAVE_KEY = 'room_smash_100_save';

const DEFAULT_SAVE: SaveData = {
  schemaVersion: 3,
  currentLevel: 1,
  highestLevel: 1,
  lastCheckpoint: 1,
  totalSmashed: 0,
  score: 0,
  roomsCleared: 0,
  secretsFound: 0,
  rareEventsSeen: 0,
  totalDeaths: 0,
  roomDeaths: {},
  collectedLoreIds: [],
  achievements: [],
  audioSettings: { ...DEFAULT_AUDIO_SETTINGS },
};

const memFallback = new Map<string, string>();

function clamp01(val: unknown, fallback: number): number {
  return typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.min(1, val)) : fallback;
}

function sanitizeAudio(raw: unknown): AudioSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
  const o = raw as Record<string, unknown>;
  return {
    master: clamp01(o.master, DEFAULT_AUDIO_SETTINGS.master),
    music: clamp01(o.music, DEFAULT_AUDIO_SETTINGS.music),
    ambient: clamp01(o.ambient, DEFAULT_AUDIO_SETTINGS.ambient),
    effects: clamp01(o.effects, DEFAULT_AUDIO_SETTINGS.effects),
    spatial3d: clamp01(o.spatial3d, DEFAULT_AUDIO_SETTINGS.spatial3d),
    headphoneMode: typeof o.headphoneMode === 'boolean' ? o.headphoneMode : DEFAULT_AUDIO_SETTINGS.headphoneMode,
  };
}

function sanitizeRoomDeaths(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const lvl = Number(k);
    if (Number.isFinite(lvl) && lvl >= 1 && lvl <= 100 && typeof v === 'number' && Number.isFinite(v) && v > 0) {
      out[String(Math.floor(lvl))] = Math.floor(v);
    }
  }
  return out;
}

function sanitizeSave(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_SAVE,
      roomDeaths: {},
      collectedLoreIds: [],
      achievements: [],
      audioSettings: { ...DEFAULT_AUDIO_SETTINGS },
    };
  }
  const obj = raw as Record<string, unknown>;
  const currentLevel = Number.isFinite(obj.currentLevel)
    ? Math.max(1, Math.min(100, Math.floor(obj.currentLevel as number)))
    : 1;
  const highestLevel = Number.isFinite(obj.highestLevel)
    ? Math.max(currentLevel, Math.min(100, Math.floor(obj.highestLevel as number)))
    : currentLevel;
  const lastCheckpoint = Number.isFinite(obj.lastCheckpoint)
    ? Math.max(1, Math.min(100, Math.floor(obj.lastCheckpoint as number)))
    : currentLevel;
  const totalSmashed = Number.isFinite(obj.totalSmashed)
    ? Math.max(0, Math.floor(obj.totalSmashed as number))
    : 0;
  const score = Number.isFinite(obj.score)
    ? Math.max(0, Math.floor(obj.score as number))
    : 0;
  const roomsCleared = Number.isFinite(obj.roomsCleared)
    ? Math.max(0, Math.floor(obj.roomsCleared as number))
    : Math.max(0, highestLevel - 1);
  const secretsFound = Number.isFinite(obj.secretsFound)
    ? Math.max(0, Math.floor(obj.secretsFound as number))
    : 0;
  const rareEventsSeen = Number.isFinite(obj.rareEventsSeen)
    ? Math.max(0, Math.floor(obj.rareEventsSeen as number))
    : 0;
  const totalDeaths = Number.isFinite(obj.totalDeaths)
    ? Math.max(0, Math.floor(obj.totalDeaths as number))
    : 0;
  const collectedLoreIds = Array.isArray(obj.collectedLoreIds)
    ? obj.collectedLoreIds.filter((s): s is string => typeof s === 'string').slice(0, 120)
    : [];
  const achievements = Array.isArray(obj.achievements)
    ? obj.achievements.filter((s): s is string => typeof s === 'string').slice(0, 40)
    : [];

  return {
    schemaVersion: 3,
    currentLevel,
    highestLevel,
    lastCheckpoint,
    totalSmashed,
    score,
    roomsCleared,
    secretsFound,
    rareEventsSeen,
    totalDeaths,
    roomDeaths: sanitizeRoomDeaths(obj.roomDeaths),
    collectedLoreIds,
    achievements,
    audioSettings: sanitizeAudio(obj.audioSettings),
  };
}

export async function loadSaveData(): Promise<SaveData> {
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      const result = await Promise.race([
        storage.get<SaveData>(SAVE_KEY, undefined),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 600)),
      ]);
      return sanitizeSave(result);
    } catch {
      return sanitizeSave(null);
    }
  }
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (raw) return sanitizeSave(JSON.parse(raw));
  } catch {
    const raw = memFallback.get(SAVE_KEY);
    if (raw) return sanitizeSave(JSON.parse(raw));
  }
  return sanitizeSave(null);
}

export async function writeSaveData(data: SaveData): Promise<void> {
  const clean = sanitizeSave(data);
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      await storage.set(SAVE_KEY, clean);
      return;
    } catch {
      // Fall through
    }
  }
  const serialized = JSON.stringify(clean);
  try {
    window.localStorage.setItem(SAVE_KEY, serialized);
  } catch {
    memFallback.set(SAVE_KEY, serialized);
  }
}

export function registerAutoSave(getState: () => SaveData): () => void {
  const storage = window.pillowfort?.storage;
  if (storage?.onAutoSave) {
    return storage.onAutoSave(
      () => ({ [SAVE_KEY]: sanitizeSave(getState()) }),
      { intervalMs: 12000 },
    );
  }
  return () => {};
}

export function setTouchGamepadControls(
  active: boolean,
  onLook?: (dx: number, dy: number) => void,
): void {
  if (!active) {
    window.pillowfort?.gamepad?.setControls(null);
    return;
  }
  window.pillowfort?.gamepad?.setControls({
    dpad: 'wasd',
    a: { label: 'SMASH', key: 'F' },
    b: { label: 'SWAP', key: 'Q' },
    x: { label: 'JUMP', key: 'Space' },
    look: onLook,
  });
}
