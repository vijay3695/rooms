import {
  buildCrypticSequenceText,
  getEscalatedRoomStory,
  getEscalationPhase,
  pickAtmosphericWallMessage,
  pickReturnAtmosphereMessage,
  roomHasMandatorySequence,
} from './crypticClues';
import { PlayerHistoryLedger } from './historyLedger';
import { COLLECTIBLE_LORE_POOL } from './lore';
import { getRoomCatalogEntry } from './roomCatalog';
import {
  CollectibleSpawn,
  InteriorWallBox,
  PROP_CATALOG,
  PropKind,
  PropPlacement,
  RoomLayoutKind,
  RoomSpec,
  RoomThemeConfig,
  RoomThemeId,
  SpookySpawn,
  WallMessageSpec,
  WallSide,
} from './types';

export const ROOM_THEMES: Record<RoomThemeId, RoomThemeConfig> = {
  classic_backrooms: {
    id: 'classic_backrooms',
    sectorNumber: 1,
    displayName: 'SECTOR I • CLASSIC BACKROOMS',
    sectorCode: 'SEC-01',
    wallTexture: 'wall_backrooms',
    floorTexture: 'floor_carpet',
    ceilingTexture: 'ceiling_backrooms',
    wallTint: 0xd8cc8a,
    floorTint: 0xb2a672,
    ceilingTint: 0xc4be98,
    trimColor: 0x4a4226,
    ambientColor: 0xc2bc7e,
    groundAmbientColor: 0x3a3620,
    ambientIntensity: 1.15,
    lightColor: 0xebf0b2,
    lightIntensity: 1.45,
    fluorescentColor: 0xf0f6b2,
    fluorescentIntensity: 11.5,
    flickerChance: 0.34,
    fogColor: 0x1e1d10,
    fogDensity: 0.028,
    wetFloor: false,
    droneBaseHz: 48,
    ambienceStyle: 'fluorescent',
  },
  abandoned_office: {
    id: 'abandoned_office',
    sectorNumber: 2,
    displayName: 'SECTOR II • ABANDONED OFFICES',
    sectorCode: 'SEC-02',
    wallTexture: 'wall_living',
    floorTexture: 'floor_carpet',
    ceilingTexture: 'ceiling_backrooms',
    wallTint: 0xb8b294,
    floorTint: 0x7e827a,
    ceilingTint: 0xb0b0a0,
    trimColor: 0x2f302c,
    ambientColor: 0xb2b6a4,
    groundAmbientColor: 0x2a2c28,
    ambientIntensity: 1.08,
    lightColor: 0xdce4d0,
    lightIntensity: 1.35,
    fluorescentColor: 0xdff0d8,
    fluorescentIntensity: 10.5,
    flickerChance: 0.42,
    fogColor: 0x171a16,
    fogDensity: 0.032,
    wetFloor: false,
    droneBaseHz: 52,
    ambienceStyle: 'office',
  },
  endless_hotel: {
    id: 'endless_hotel',
    sectorNumber: 3,
    displayName: 'SECTOR III • ENDLESS HOTEL',
    sectorCode: 'SEC-03',
    wallTexture: 'wall_hotel',
    floorTexture: 'floor_hotel_carpet',
    ceilingTexture: 'ceiling_backrooms',
    wallTint: 0xc8b4a4,
    floorTint: 0xb49c8e,
    ceilingTint: 0x9e927e,
    trimColor: 0x361e16,
    ambientColor: 0xb89678,
    groundAmbientColor: 0x2e1e18,
    ambientIntensity: 0.98,
    lightColor: 0xf0cfa0,
    lightIntensity: 1.25,
    fluorescentColor: 0xffd79e,
    fluorescentIntensity: 9.8,
    flickerChance: 0.44,
    fogColor: 0x18110e,
    fogDensity: 0.035,
    wetFloor: false,
    droneBaseHz: 44,
    ambienceStyle: 'hotel',
  },
  residential_decay: {
    id: 'residential_decay',
    sectorNumber: 4,
    displayName: 'SECTOR IV • RESIDENTIAL DECAY',
    sectorCode: 'SEC-04',
    wallTexture: 'wall_kitchen',
    floorTexture: 'floor_wood',
    ceilingTexture: 'ceiling_backrooms',
    wallTint: 0xb4aa94,
    floorTint: 0x9c8268,
    ceilingTint: 0xa6a08e,
    trimColor: 0x3b2c1e,
    ambientColor: 0xa89f86,
    groundAmbientColor: 0x2b241c,
    ambientIntensity: 0.96,
    lightColor: 0xe6d8b4,
    lightIntensity: 1.22,
    fluorescentColor: 0xeadcb4,
    fluorescentIntensity: 9.5,
    flickerChance: 0.46,
    fogColor: 0x161410,
    fogDensity: 0.036,
    wetFloor: false,
    droneBaseHz: 42,
    ambienceStyle: 'residential',
  },
  flooded_underground: {
    id: 'flooded_underground',
    sectorNumber: 5,
    displayName: 'SECTOR V • FLOODED UNDERGROUND',
    sectorCode: 'SEC-05',
    wallTexture: 'wall_concrete_damp',
    floorTexture: 'floor_flooded',
    ceilingTexture: 'ceiling_backrooms',
    wallTint: 0x8ea09c,
    floorTint: 0x8ea8ab,
    ceilingTint: 0x7e8c8a,
    trimColor: 0x1f2828,
    ambientColor: 0x84a0a4,
    groundAmbientColor: 0x1d2a2d,
    ambientIntensity: 0.94,
    lightColor: 0xb6d8dc,
    lightIntensity: 1.2,
    fluorescentColor: 0xb0e0e6,
    fluorescentIntensity: 9.2,
    flickerChance: 0.50,
    fogColor: 0x0f1719,
    fogDensity: 0.038,
    wetFloor: true,
    emergencyLightColor: 0x3298a8,
    droneBaseHz: 39,
    ambienceStyle: 'flooded',
  },
  abandoned_hospital: {
    id: 'abandoned_hospital',
    sectorNumber: 6,
    displayName: 'SECTOR VI • ABANDONED HOSPITAL',
    sectorCode: 'SEC-06',
    wallTexture: 'wall_hospital',
    floorTexture: 'floor_tile',
    ceilingTexture: 'ceiling_backrooms',
    wallTint: 0xc2d4cc,
    floorTint: 0xa4b2ac,
    ceilingTint: 0xbecac4,
    trimColor: 0x2c3b36,
    ambientColor: 0xb4cec4,
    groundAmbientColor: 0x283530,
    ambientIntensity: 1.12,
    lightColor: 0xdcf4eb,
    lightIntensity: 1.42,
    fluorescentColor: 0xd8fff0,
    fluorescentIntensity: 11.2,
    flickerChance: 0.52,
    fogColor: 0x111917,
    fogDensity: 0.034,
    wetFloor: false,
    emergencyLightColor: 0xd63628,
    droneBaseHz: 55,
    ambienceStyle: 'hospital',
  },
  industrial_maintenance: {
    id: 'industrial_maintenance',
    sectorNumber: 7,
    displayName: 'SECTOR VII • INDUSTRIAL MAINTENANCE',
    sectorCode: 'SEC-07',
    wallTexture: 'wall_storage',
    floorTexture: 'floor_tile',
    ceilingTexture: 'ceiling_backrooms',
    wallTint: 0xa49a80,
    floorTint: 0x7e8076,
    ceilingTint: 0x828476,
    trimColor: 0x2c281e,
    ambientColor: 0x9ea078,
    groundAmbientColor: 0x26261a,
    ambientIntensity: 0.92,
    lightColor: 0xdcd498,
    lightIntensity: 1.18,
    fluorescentColor: 0xe6ca78,
    fluorescentIntensity: 9.0,
    flickerChance: 0.56,
    fogColor: 0x15150e,
    fogDensity: 0.039,
    wetFloor: false,
    emergencyLightColor: 0xe07a24,
    droneBaseHz: 41,
    ambienceStyle: 'industrial',
  },
  research_lab: {
    id: 'research_lab',
    sectorNumber: 8,
    displayName: 'SECTOR VIII • RESEARCH LABORATORIES',
    sectorCode: 'SEC-08',
    wallTexture: 'wall_lab',
    floorTexture: 'floor_tile',
    ceilingTexture: 'ceiling_backrooms',
    wallTint: 0xaeb8be,
    floorTint: 0x848d92,
    ceilingTint: 0x96a0a6,
    trimColor: 0x22282c,
    ambientColor: 0x9ab0bc,
    groundAmbientColor: 0x1f282e,
    ambientIntensity: 1.02,
    lightColor: 0xcce4f0,
    lightIntensity: 1.30,
    fluorescentColor: 0xc2e6f8,
    fluorescentIntensity: 10.2,
    flickerChance: 0.54,
    fogColor: 0x0e1418,
    fogDensity: 0.037,
    wetFloor: false,
    emergencyLightColor: 0xd93829,
    droneBaseHz: 50,
    ambienceStyle: 'lab',
  },
  distorted_architecture: {
    id: 'distorted_architecture',
    sectorNumber: 9,
    displayName: 'SECTOR IX • DISTORTED ARCHITECTURE',
    sectorCode: 'SEC-09',
    wallTexture: 'wall_backrooms',
    floorTexture: 'floor_hotel_carpet',
    ceilingTexture: 'ceiling_backrooms',
    wallTint: 0xa89a64,
    floorTint: 0x7e6d56,
    ceilingTint: 0x8a8262,
    trimColor: 0x282114,
    ambientColor: 0x9c9264,
    groundAmbientColor: 0x241e16,
    ambientIntensity: 0.90,
    lightColor: 0xd8ce8c,
    lightIntensity: 1.15,
    fluorescentColor: 0xdcd886,
    fluorescentIntensity: 8.8,
    flickerChance: 0.65,
    fogColor: 0x13120c,
    fogDensity: 0.042,
    wetFloor: false,
    emergencyLightColor: 0xc44828,
    droneBaseHz: 36,
    ambienceStyle: 'distorted',
  },
  deepest_sector: {
    id: 'deepest_sector',
    sectorNumber: 10,
    displayName: 'SECTOR X • THE DEEPEST SECTORS',
    sectorCode: 'SEC-10',
    wallTexture: 'wall_concrete_damp',
    floorTexture: 'floor_flooded',
    ceilingTexture: 'ceiling_backrooms',
    wallTint: 0x7c7458,
    floorTint: 0x625c4a,
    ceilingTint: 0x6e6a56,
    trimColor: 0x1e1a12,
    ambientColor: 0x8c8462,
    groundAmbientColor: 0x1c1a12,
    ambientIntensity: 0.86,
    lightColor: 0xc8c084,
    lightIntensity: 1.10,
    fluorescentColor: 0xcad07c,
    fluorescentIntensity: 8.4,
    flickerChance: 0.72,
    fogColor: 0x0e0e09,
    fogDensity: 0.045,
    wetFloor: true,
    emergencyLightColor: 0xcc2c22,
    droneBaseHz: 33,
    ambienceStyle: 'deep',
  },
  final_chamber: {
    id: 'final_chamber',
    sectorNumber: 10,
    displayName: 'CHAMBER 100 • FINAL OBSERVATION',
    sectorCode: 'OBS-100',
    wallTexture: 'wall_lab',
    floorTexture: 'floor_tile',
    ceilingTexture: 'ceiling_backrooms',
    wallTint: 0x908c78,
    floorTint: 0x6c6c64,
    ceilingTint: 0x767468,
    trimColor: 0x241a18,
    ambientColor: 0x968c78,
    groundAmbientColor: 0x221b18,
    ambientIntensity: 0.90,
    lightColor: 0xdccaa4,
    lightIntensity: 1.25,
    fluorescentColor: 0xded498,
    fluorescentIntensity: 9.8,
    flickerChance: 0.78,
    fogColor: 0x0d0c0a,
    fogDensity: 0.036,
    wetFloor: false,
    emergencyLightColor: 0xdc3224,
    droneBaseHz: 31,
    ambienceStyle: 'deep',
  },
};

function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getThemeForLevel(level: number): RoomThemeId {
  if (level >= 100) return 'final_chamber';
  if (level >= 91) return 'deepest_sector';
  if (level >= 81) return 'distorted_architecture';
  if (level >= 71) return 'research_lab';
  if (level >= 61) return 'industrial_maintenance';
  if (level >= 51) return 'abandoned_hospital';
  if (level >= 41) return 'flooded_underground';
  if (level >= 31) return 'residential_decay';
  if (level >= 21) return 'endless_hotel';
  if (level >= 11) return 'abandoned_office';
  return 'classic_backrooms';
}

function buildLayoutGeometry(
  layout: RoomLayoutKind,
  level: number,
  rng: () => number,
): { width: number; depth: number; height: number; interiorWalls: InteriorWallBox[]; hasPillars: boolean } {
  const interiorWalls: InteriorWallBox[] = [];
  if (level === 100) {
    return { width: 16.0, depth: 17.5, height: 4.2, interiorWalls, hasPillars: true };
  }

  let width = 10.6;
  let depth = 11.4;
  let height = 3.2;
  let hasPillars = false;

  switch (layout) {
    case 'claustrophobic':
      width = 7.4 + rng() * 0.8;
      depth = 8.4 + rng() * 1.0;
      height = 2.95;
      break;
    case 'corridor':
      width = 6.8 + rng() * 0.8;
      depth = 14.8 + rng() * 2.0;
      height = 3.08;
      break;
    case 'l_shape': {
      width = 12.4 + rng() * 1.0;
      depth = 12.6 + rng() * 1.0;
      height = 3.25;
      // Solid architectural block in one front-side corner creating an L-shaped hall
      const side = level % 2 === 0 ? 1 : -1;
      const bw = width * 0.34;
      const bd = depth * 0.36;
      interiorWalls.push({
        x: side * (width * 0.5 - bw * 0.5),
        z: -(depth * 0.5 - bd * 0.5 - 1.6),
        w: bw,
        d: bd,
      });
      break;
    }
    case 'split_chamber': {
      width = 12.4 + rng() * 0.8;
      depth = 12.2 + rng() * 1.0;
      height = 3.25;
      // Central partition wall with generous 2.8m walkways on both sides
      interiorWalls.push({
        x: 0,
        z: 0,
        w: Math.max(3.6, width - 6.2),
        d: 0.38,
      });
      break;
    }
    case 'alcove_hall': {
      width = 11.8 + rng() * 1.0;
      depth = 11.6 + rng() * 1.0;
      height = 3.22;
      // Two side nib walls creating recessed alcoves on east & west
      const nibW = 2.2;
      interiorWalls.push({ x: -width * 0.5 + nibW * 0.5, z: -0.4, w: nibW, d: 0.34 });
      interiorWalls.push({ x: width * 0.5 - nibW * 0.5, z: 0.8, w: nibW, d: 0.34 });
      break;
    }
    case 'atrium':
      width = 13.4 + rng() * 1.2;
      depth = 13.8 + rng() * 1.2;
      height = 3.68;
      hasPillars = true;
      break;
    case 'cruciform': {
      width = 13.0 + rng() * 0.8;
      depth = 13.0 + rng() * 0.8;
      height = 3.35;
      // Four corner architectural piers forming a cross-shaped chamber
      const cw = 2.2;
      const cd = 2.2;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          interiorWalls.push({
            x: sx * (width * 0.5 - cw * 0.5),
            z: sz * (depth * 0.5 - cd * 0.5),
            w: cw,
            d: cd,
          });
        }
      }
      break;
    }
    case 'standard':
    default:
      width = 10.2 + rng() * 1.4;
      depth = 10.8 + rng() * 1.4;
      height = 3.18;
      break;
  }

  return {
    width: Math.round(width * 10) / 10,
    depth: Math.round(depth * 10) / 10,
    height: Math.round(height * 100) / 100,
    interiorWalls,
    hasPillars,
  };
}

export function generateRoomSpec(
  level: number,
  returnCount = 0,
  ledger?: PlayerHistoryLedger | null,
  collectedLoreIds?: ReadonlySet<string>,
): RoomSpec {
  const clamped = Math.max(1, Math.min(100, Math.floor(level)));
  const entry = getRoomCatalogEntry(clamped);
  const phase = getEscalationPhase(clamped);
  const hasSeq = roomHasMandatorySequence(clamped);
  const isFreeSmash = !hasSeq && clamped !== 100;
  const rng = createRng(clamped * 7919 + 4219 + returnCount * 97);
  const themeId = getThemeForLevel(clamped);
  const baseTheme = ROOM_THEMES[themeId];
  const progress = (clamped - 1) / 99;

  // Levels 1-10: clean, bright, normal lighting with zero eerie flicker
  const isComfort = phase === 'false_comfort';
  const theme: RoomThemeConfig = {
    ...baseTheme,
    wallTint: returnCount > 0 ? 0xa68c7a : (entry.tintHex ?? baseTheme.wallTint),
    ambientIntensity: isComfort
      ? baseTheme.ambientIntensity * 1.12
      : returnCount > 0
        ? baseTheme.ambientIntensity * 0.86
        : baseTheme.ambientIntensity,
    fogDensity: isComfort
      ? 0.012
      : Math.min(
          0.052,
          baseTheme.fogDensity * (entry.fogScale ?? 1.0) + (clamped % 10) * 0.0006 + (returnCount > 0 ? 0.005 : 0),
        ),
    flickerChance: isComfort
      ? 0.0
      : phase === 'something_wrong'
        ? 0.14
        : Math.min(0.88, baseTheme.flickerChance + progress * 0.14 + (returnCount > 0 ? 0.16 : 0)),
    droneBaseHz: Math.max(26, baseTheme.droneBaseHz + (entry.droneOffsetHz ?? 0) - (returnCount > 0 ? 4 : 0)),
  };

  const { width, depth, height, interiorWalls, hasPillars } = buildLayoutGeometry(entry.layout, clamped, rng);
  const halfW = width * 0.5;
  const halfD = depth * 0.5;
  const spawnX = 0;
  const spawnZ = halfD - 1.55;

  const hpBonus = clamped >= 70 ? 2 : clamped >= 30 ? 1 : 0;

  // Effective required & forbidden sets: empty in free-smash rooms and Room 100
  const effectiveRequired: PropKind[] = hasSeq ? [...entry.requiredSequence] : [];
  const effectiveForbidden: PropKind[] = hasSeq ? [...entry.forbiddenKinds] : [];

  const usedKinds = new Set<PropKind>();
  const toPlace: { kind: PropKind; role: 'required' | 'forbidden' | 'optional'; seqIdx?: number; hidesClue?: boolean }[] = [];

  if (clamped !== 100) {
    if (hasSeq) {
      effectiveRequired.forEach((k, idx) => {
        if (!usedKinds.has(k)) {
          usedKinds.add(k);
          toPlace.push({ kind: k, role: 'required', seqIdx: idx });
        }
      });
      effectiveForbidden.forEach((k) => {
        if (!usedKinds.has(k)) {
          usedKinds.add(k);
          toPlace.push({ kind: k, role: 'forbidden' });
        }
      });
    } else {
      // Free-smash room: include all room props as smashable optional props!
      [...entry.requiredSequence, ...entry.forbiddenKinds].forEach((k) => {
        if (!usedKinds.has(k)) {
          usedKinds.add(k);
          toPlace.push({ kind: k, role: 'optional' });
        }
      });
    }

    const allowBehindFurnitureClue =
      clamped >= 11 && entry.hiddenClue?.placement === 'behind_furniture';

    entry.optionalKinds.forEach((k) => {
      if (!usedKinds.has(k)) {
        usedKinds.add(k);
        const hidesClue =
          allowBehindFurnitureClue &&
          entry.hiddenClue?.behindPropKind === k;
        toPlace.push({ kind: k, role: 'optional', hidesClue });
      }
    });

    if (
      allowBehindFurnitureClue &&
      entry.hiddenClue?.behindPropKind &&
      !usedKinds.has(entry.hiddenClue.behindPropKind)
    ) {
      usedKinds.add(entry.hiddenClue.behindPropKind);
      toPlace.push({ kind: entry.hiddenClue.behindPropKind, role: 'optional', hidesClue: true });
    }

    // Physical memory: Rooms 41+ occasionally echo an object you spared earlier (as an optional prop)
    if (clamped >= 41 && clamped < 100 && ledger && (clamped % 2 === 0 || returnCount > 0)) {
      const priorRooms = ledger.getRoomsWithDestructionHistory(clamped - 1);
      const sparedPool: PropKind[] = [];
      for (const r of priorRooms) {
        for (const u of r.untouchedKinds) {
          if (!usedKinds.has(u)) sparedPool.push(u);
        }
      }
      if (sparedPool.length > 0) {
        const echoKind = sparedPool[(clamped * 3 + returnCount) % sparedPool.length];
        usedKinds.add(echoKind);
        toPlace.push({ kind: echoKind, role: 'optional' });
      }
    }
  }

  const props: PropPlacement[] = [];

  const isValidSpot = (x: number, z: number, radius: number, strict = true): boolean => {
    const wallMargin = strict ? 0.45 : 0.25;
    if (Math.abs(x) > halfW - radius - wallMargin) return false;
    if (z > halfD - radius - 0.55 || z < -halfD + radius + 0.65) return false;
    if (Math.hypot(x - spawnX, z - spawnZ) < radius + (strict ? 2.0 : 1.5)) return false;
    if (Math.abs(x) < 1.5 + radius && z < -halfD + 1.65 + radius) return false;
    for (const iw of interiorWalls) {
      const pad = radius + (strict ? 0.35 : 0.18);
      if (Math.abs(x - iw.x) < iw.w * 0.5 + pad && Math.abs(z - iw.z) < iw.d * 0.5 + pad) {
        return false;
      }
    }
    if (hasPillars) {
      const px = halfW * 0.48;
      const pz = halfD * 0.25;
      for (const sx of [-px, px]) {
        for (const sz of [-pz, pz]) {
          if (Math.hypot(x - sx, z - sz) < radius + 0.62) return false;
        }
      }
    }
    for (const p of props) {
      const pMeta = PROP_CATALOG[p.kind];
      const pRad = Math.max(pMeta.halfExtents[0], pMeta.halfExtents[2]) + (strict ? 0.28 : 0.14);
      if (Math.hypot(x - p.x, z - p.z) < radius + pRad) return false;
    }
    return true;
  };

  let hiddenClueWallPos: { wall: WallSide; offsetAlongWall: number } | null = null;

  for (const item of toPlace) {
    const meta = PROP_CATALOG[item.kind];
    const radius = Math.max(meta.halfExtents[0], meta.halfExtents[2]) + 0.12;
    let placed = false;

    if (item.hidesClue) {
      const wallCandidates: Array<{ wall: WallSide; x: number; rotY: number }> = [
        { wall: 'east', x: halfW - radius - 0.28, rotY: -Math.PI * 0.5 },
        { wall: 'west', x: -halfW + radius + 0.28, rotY: Math.PI * 0.5 },
      ];
      const usableSpan = Math.max(1, depth - 3.2);
      for (const wc of wallCandidates) {
        if (placed) break;
        for (const zTry of [1.2, -1.6, 2.4, -2.6, 0.2]) {
          if (isValidSpot(wc.x, zTry, radius, false)) {
            props.push({
              kind: item.kind,
              x: Math.round(wc.x * 100) / 100,
              z: Math.round(zTry * 100) / 100,
              rotY: wc.rotY,
              hp: meta.baseHp + (meta.baseHp >= 2 ? hpBonus : 0),
              role: item.role,
              sequenceIndex: item.seqIdx,
              hidesClueId: 'hidden_clue',
            });
            hiddenClueWallPos = {
              wall: wc.wall,
              offsetAlongWall: Math.max(-0.5, Math.min(0.5, zTry / usableSpan)),
            };
            placed = true;
            break;
          }
        }
      }
    }

    if (!placed) {
      for (let attempt = 0; attempt < 72; attempt++) {
        const strict = attempt < 48;
        const preferWall = Boolean(meta.wallPrefer) && attempt < 26;
        let x: number;
        let z: number;
        let rotY: number;

        if (preferWall) {
          const side = rng() < 0.5 ? -1 : 1;
          x = side * (halfW - radius - 0.42);
          z = (rng() * 2 - 1) * (halfD - 2.0);
          rotY = side < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        } else {
          x = (rng() * 2 - 1) * (halfW - radius - 0.50);
          z = (rng() * 2 - 1) * (halfD - radius - 0.85);
          rotY = Math.floor(rng() * 4) * (Math.PI * 0.5) + (rng() - 0.5) * 0.34;
        }

        if (isValidSpot(x, z, radius, strict)) {
          props.push({
            kind: item.kind,
            x: Math.round(x * 100) / 100,
            z: Math.round(z * 100) / 100,
            rotY,
            hp: meta.baseHp + (meta.baseHp >= 2 ? hpBonus : 0),
            role: item.role,
            sequenceIndex: item.seqIdx,
            hidesClueId: item.hidesClue && hiddenClueWallPos ? 'hidden_clue' : undefined,
          });
          placed = true;
          break;
        }
      }
    }

    if (!placed && (item.role === 'required' || item.role === 'forbidden')) {
      const fx = (props.length % 2 === 0 ? -1 : 1) * Math.min(halfW - 1.2, 1.8 + (props.length % 3) * 0.7);
      const fz = Math.max(-halfD + 2.2, Math.min(halfD - 3.2, -1.8 + props.length * 0.65));
      props.push({
        kind: item.kind,
        x: Math.round(fx * 100) / 100,
        z: Math.round(fz * 100) / 100,
        rotY: 0,
        hp: meta.baseHp + (meta.baseHp >= 2 ? hpBonus : 0),
        role: item.role,
        sequenceIndex: item.seqIdx,
      });
    }
  }

  // Physical memory: when returning to a room after death/displacement, seating & displays silently face the doorway you enter from
  if (returnCount > 0 && clamped >= 15 && clamped < 100) {
    const watchingKinds = new Set<PropKind>([
      'chair',
      'armchair',
      'sofa',
      'crt_tv',
      'tv',
      'mirror',
      'lamp',
      'telephone',
      'radio',
    ]);
    for (const p of props) {
      if (!p.hidesClueId && watchingKinds.has(p.kind)) {
        p.rotY = Math.atan2(spawnX - p.x, spawnZ - p.z);
      }
    }
  }

  // Gaze-Triggered Hidden Wall Messages
  const wallMessages: WallMessageSpec[] = [];
  let screenClueText: string | undefined;

  if (clamped >= 11 && clamped < 100) {
    // 1. Atmospheric return message (NEVER reveals the sequence!)
    if (returnCount > 0 && (clamped + returnCount) % 3 !== 0) {
      const returnWall: WallSide = returnCount % 2 === 1 ? 'north' : 'east';
      const returnText = pickReturnAtmosphereMessage(clamped, returnCount);
      wallMessages.push({
        id: 'memory_return',
        text: returnText,
        style: 'memory_return',
        wall: returnWall,
        offsetAlongWall: returnWall === 'north' ? -0.32 : 0.15,
        yPos: 1.75,
        isHidden: true,
        isMemoryMessage: true,
        gazeBehavior: 'one_shot',
        gazeAngleDeg: 32,
        gazeDistance: 8.5,
        label: 'SCRATCHED INTO PLASTER',
      });
    }

    // 2. Cryptic sequence clue (only in rooms with mandatory sequences)
    if (hasSeq && effectiveRequired.length > 0) {
      const isDeceptive =
        clamped >= 25 && (entry.messageType === 'deceptive' || entry.messageType === 'conflicting');
      const primaryText = buildCrypticSequenceText(
        effectiveRequired,
        effectiveForbidden,
        clamped,
        isDeceptive,
      );
      const primaryBehaviors = ['fade_in', 'stain_to_text', 'flicker_reveal', 'fade_in'] as const;
      wallMessages.push({
        id: 'primary_msg',
        text: primaryText,
        style: entry.wallStyle === 'memory_return' ? 'handwritten' : entry.wallStyle,
        wall: 'west',
        offsetAlongWall: 0.0,
        yPos: 1.70,
        isHidden: true,
        gazeBehavior: primaryBehaviors[clamped % primaryBehaviors.length],
        gazeAngleDeg: 34,
        gazeDistance: 8.2,
        label: 'FAINT INSCRIPTION',
      });

      if (isDeceptive || entry.hiddenClue) {
        const truthText = buildCrypticSequenceText(effectiveRequired, effectiveForbidden, clamped + 19, false);
        const placement = entry.hiddenClue?.placement ?? 'opposite_wall';
        if (placement === 'on_screen') {
          screenClueText = truthText;
        } else if (placement === 'behind_furniture' && hiddenClueWallPos) {
          wallMessages.push({
            id: 'hidden_clue',
            text: truthText,
            style: 'scratched',
            wall: hiddenClueWallPos.wall,
            offsetAlongWall: hiddenClueWallPos.offsetAlongWall,
            yPos: 1.58,
            isHidden: true,
            hiddenBehindPropKind: entry.hiddenClue?.behindPropKind,
            gazeBehavior: 'behind_furniture',
            gazeAngleDeg: 36,
            gazeDistance: 7.5,
            label: 'SCRATCHED BEHIND FURNITURE',
          });
        } else if (placement === 'near_doorway') {
          wallMessages.push({
            id: 'hidden_clue',
            text: truthText,
            style: 'blood_red',
            wall: 'north',
            offsetAlongWall: 0.34,
            yPos: 1.62,
            isHidden: true,
            gazeBehavior: 'fade_in',
            gazeAngleDeg: 30,
            gazeDistance: 7.2,
            label: 'NEAR THE DOORWAY',
          });
        } else if (placement === 'reversed_mirror') {
          wallMessages.push({
            id: 'hidden_clue',
            text: truthText,
            style: 'reversed',
            wall: 'east',
            offsetAlongWall: -0.05,
            yPos: 1.68,
            isHidden: true,
            isReversed: true,
            gazeBehavior: 'fade_in',
            gazeAngleDeg: 30,
            gazeDistance: 7.2,
            label: 'REVERSED WRITING',
          });
        } else {
          wallMessages.push({
            id: 'hidden_clue',
            text: truthText,
            style: 'scratched',
            wall: 'east',
            offsetAlongWall: 0.0,
            yPos: 1.68,
            isHidden: true,
            gazeBehavior: 'stain_to_text',
            gazeAngleDeg: 32,
            gazeDistance: 7.5,
            label: 'FAINT SCRATCHES',
          });
        }
      }
    } else {
      const showEerieMsg =
        phase === 'something_wrong' ? clamped % 2 === 0 : clamped % 3 !== 0;
      if (showEerieMsg) {
        const realHistoryLine =
          clamped >= 21 && ledger ? ledger.buildRealHistoryWallLine(clamped, clamped * 7 + returnCount) : null;
        const msgText = realHistoryLine ?? pickAtmosphericWallMessage(clamped);
        const wallChoices: WallSide[] = ['west', 'east', 'north'];
        const chosenWall = wallChoices[clamped % wallChoices.length];
        wallMessages.push({
          id: 'atmospheric_msg',
          text: msgText,
          style: realHistoryLine ? 'scratched' : 'faded_paint',
          wall: chosenWall,
          offsetAlongWall: chosenWall === 'north' ? -0.35 : ((clamped % 5) - 2) * 0.12,
          yPos: 1.66,
          isHidden: true,
          gazeBehavior: clamped % 4 === 0 ? 'one_shot' : clamped % 3 === 0 ? 'brief_flash' : 'fade_in',
          gazeAngleDeg: clamped <= 25 ? 34 : 28,
          gazeDistance: 8.2,
          label: 'WALL MARKING',
        });
      }

      // Preserve non-puzzle behind-furniture lore clues (e.g. Room 14 wardrobe) even in free-smash rooms
      if (entry.hiddenClue?.placement === 'behind_furniture' && hiddenClueWallPos) {
        const rawText = entry.hiddenClue.text.replace(/^[^\n]*:\n/, '').trim();
        const isOldSequenceText = /^(1\.|JAM |IT LIED|BEHIND)/i.test(rawText) || /\n(1\.|2\.|3\.)/.test(rawText);
        const clueText = isOldSequenceText
          ? pickAtmosphericWallMessage(clamped + 5)
          : rawText;
        wallMessages.push({
          id: 'hidden_clue',
          text: clueText,
          style: 'scratched',
          wall: hiddenClueWallPos.wall,
          offsetAlongWall: hiddenClueWallPos.offsetAlongWall,
          yPos: 1.58,
          isHidden: true,
          hiddenBehindPropKind: entry.hiddenClue.behindPropKind,
          gazeBehavior: 'behind_furniture',
          gazeAngleDeg: 38,
          gazeDistance: 8.0,
          label: 'SCRATCHED BEHIND FURNITURE',
        });
      }
    }

    if (clamped >= 41 && ledger && clamped % 2 === 1) {
      const memLine = ledger.buildRealHistoryWallLine(clamped, clamped * 13 + 3);
      if (memLine && !wallMessages.some((m) => m.text === memLine)) {
        wallMessages.push({
          id: 'personal_history_msg',
          text: memLine,
          style: 'faded_paint',
          wall: 'south',
          offsetAlongWall: 0.0,
          yPos: 1.65,
          isHidden: true,
          gazeBehavior: 'one_shot',
          gazeAngleDeg: 28,
          gazeDistance: 7.2,
          label: 'FADED HANDWRITING',
        });
      }
    }
  }

  // Hidden Lore Collectibles starting Level 14 (none in Levels 1-10)
  let collectible: CollectibleSpawn | null = null;
  const collectibleLevels = [14, 24, 36, 48, 62, 74, 88];
  const colIdx = collectibleLevels.indexOf(clamped);
  if (colIdx !== -1 && colIdx < COLLECTIBLE_LORE_POOL.length) {
    const frag = COLLECTIBLE_LORE_POOL[colIdx];
    if (!collectedLoreIds?.has(frag.id)) {
      const wardrobe = props.find((p) => p.kind === 'wardrobe' && !p.hidesClueId);
      if (wardrobe) {
        wardrobe.hidesSecret = true;
        collectible = {
          id: frag.id,
          kind: frag.kind || 'document',
          title: frag.header,
          body: frag.body,
          x: wardrobe.x,
          z: wardrobe.z,
          hiddenBehindWardrobe: true,
        };
      } else {
        const side = rng() < 0.5 ? -1 : 1;
        collectible = {
          id: frag.id,
          kind: frag.kind || 'document',
          title: frag.header,
          body: frag.body,
          x: Math.round(side * (halfW - 1.15) * 100) / 100,
          z: Math.round((-halfD * 0.3 + rng() * halfD * 0.45) * 100) / 100,
        };
      }
    }
  }

  // Psychological Entities:
  // - Levels 1-10: NONE
  // - Levels 11-20: Rare distant Observer (rooms 15, 19)
  // - Levels 21-99: Unpredictable atmospheric lurkers
  // - Level 100: STRICTLY NONE! No Ghost, no Zombie, no Observer!
  const spookies: SpookySpawn[] = [];
  if (clamped >= 11 && clamped < 100) {
    if (phase === 'something_wrong') {
      if (clamped === 15 || clamped === 19) {
        spookies.push({
          kind: 'observer',
          wallSide: 'north',
          x: clamped === 15 ? -halfW + 1.2 : halfW - 1.2,
          z: -halfD + 1.35,
          inwardX: 0,
          inwardZ: 1,
          tangible: false,
          hp: 0,
        });
      }
    } else {
      const spawnChance = phase === 'starts_watching' ? 0.28 : 0.42 + progress * 0.25;
      const shouldSpawn = returnCount > 0 || rng() < spawnChance;
      if (shouldSpawn) {
        const kind = rng() < 0.5 ? 'ghost' : 'zombie';
        const sidePick = rng();
        let wallSide: WallSide;
        let sx: number;
        let sz: number;
        let inwardX: number;
        let inwardZ: number;

        if (sidePick < 0.45) {
          wallSide = 'west';
          sx = -halfW;
          sz = -halfD * 0.4 + rng() * (halfD * 0.55);
          inwardX = 1;
          inwardZ = 0;
        } else if (sidePick < 0.90) {
          wallSide = 'east';
          sx = halfW;
          sz = -halfD * 0.4 + rng() * (halfD * 0.55);
          inwardX = -1;
          inwardZ = 0;
        } else {
          wallSide = 'north';
          const flank = rng() < 0.5 ? -1 : 1;
          sx = flank * Math.max(2.1, halfW * 0.58);
          sz = -halfD;
          inwardX = 0;
          inwardZ = 1;
        }

        spookies.push({
          kind,
          wallSide,
          x: Math.round(sx * 100) / 100,
          z: Math.round(sz * 100) / 100,
          inwardX,
          inwardZ,
          tangible: false,
          hp: 0,
        });
      }

      if (clamped >= 22 && clamped % 7 === 0) {
        const flank = clamped % 2 === 0 ? 1 : -1;
        spookies.push({
          kind: 'observer',
          wallSide: 'north',
          x: Math.round(flank * Math.min(halfW - 1.15, 2.6) * 100) / 100,
          z: Math.round((-halfD + 0.95) * 100) / 100,
          inwardX: 0,
          inwardZ: 1,
          tangible: false,
          hp: 0,
        });
      }
    }
  }

  const markingSeeds: number[] = [];
  if (clamped >= 13 && clamped < 100 && (clamped % 2 === 0 || clamped === 13)) {
    markingSeeds.push(clamped * 3 + 1);
  }

  return {
    level: clamped,
    roomName: clamped === 100 ? 'ROOM 100' : entry.name,
    layout: entry.layout,
    story: getEscalatedRoomStory(entry),
    storyBeat: entry.storyBeat,
    exitFlavor: isComfort ? 'Door unlocked! Step through to the next room.' : entry.exitFlavor,
    theme,
    width,
    depth,
    height,
    interiorWalls,
    props,
    requiredSequence: effectiveRequired,
    forbiddenKinds: effectiveForbidden,
    messageType: entry.messageType,
    wallMessages,
    screenClueText,
    roomCue: isComfort ? 'distant_hum' : entry.roomCue,
    sequenceTimeoutSec: entry.sequenceTimeoutSec,
    isCheckpoint: Boolean(entry.isCheckpoint) || clamped % 5 === 0 || clamped === 1,
    returnCount,
    spookies,
    collectible,
    markingSeeds,
    hasPillars: hasPillars || clamped === 100,
    hasDistortedBeams: clamped >= 55 || clamped === 100,
    hasFalseExit: clamped >= 24 && clamped < 100 && clamped % 4 === 0,
    hasSurveillanceScreen:
      clamped >= 25 &&
      clamped < 100 &&
      (Boolean(screenClueText) || (clamped >= 50 && clamped % 3 === 0)),
    hasCeilingFan: clamped >= 8 && clamped < 100 && clamped % 5 === 2,
    escalationPhase: phase,
    isFreeSmash,
  };
}
