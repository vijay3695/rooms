import { ROOMS_1_TO_50 } from './roomCatalogPart1';
import { ROOMS_51_TO_100 } from './roomCatalogPart2';
import { RoomCatalogEntry } from './types';

export const ROOM_CATALOG: RoomCatalogEntry[] = [
  ...ROOMS_1_TO_50,
  ...ROOMS_51_TO_100,
];

export function getRoomCatalogEntry(level: number): RoomCatalogEntry {
  const idx = Math.max(0, Math.min(ROOM_CATALOG.length - 1, Math.floor(level) - 1));
  return ROOM_CATALOG[idx];
}

export function getNearestCheckpoint(level: number): number {
  const clamped = Math.max(1, Math.min(100, Math.floor(level)));
  for (let i = clamped - 1; i >= 0; i--) {
    if (ROOM_CATALOG[i]?.isCheckpoint) {
      return ROOM_CATALOG[i].level;
    }
  }
  return 1;
}
