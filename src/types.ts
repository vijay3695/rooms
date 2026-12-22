export type WeaponId = 'bat' | 'hammer';

export type MaterialKind = 'wood' | 'metal' | 'glass' | 'electronic';

export type PropKind =
  | 'tv'
  | 'crt_tv'
  | 'fridge'
  | 'table'
  | 'coffee_table'
  | 'chair'
  | 'armchair'
  | 'sofa'
  | 'lamp'
  | 'bookshelf'
  | 'dresser'
  | 'filing_cabinet'
  | 'microwave'
  | 'computer'
  | 'printer'
  | 'washer'
  | 'vending_machine'
  | 'water_cooler'
  | 'standing_fan'
  | 'stereo'
  | 'crate'
  | 'plant'
  | 'wardrobe'
  | 'bed'
  | 'office_desk'
  | 'mirror'
  | 'telephone'
  | 'wall_clock'
  | 'arcade_machine'
  | 'medical_cart'
  | 'hospital_bed'
  | 'lab_console'
  | 'glass_display'
  | 'ceramic_vase'
  | 'picture_frame'
  | 'radio';

export type RoomThemeId =
  | 'classic_backrooms'
  | 'abandoned_office'
  | 'endless_hotel'
  | 'residential_decay'
  | 'flooded_underground'
  | 'abandoned_hospital'
  | 'industrial_maintenance'
  | 'research_lab'
  | 'distorted_architecture'
  | 'deepest_sector'
  | 'final_chamber';

export type RoomLayoutKind =
  | 'standard'
  | 'claustrophobic'
  | 'corridor'
  | 'l_shape'
  | 'split_chamber'
  | 'alcove_hall'
  | 'atrium'
  | 'cruciform';

export type WallMessageStyle =
  | 'handwritten'
  | 'scratched'
  | 'blood_red'
  | 'faded_paint'
  | 'wallpaper'
  | 'reversed'
  | 'memory_return';

export type MessageTruthKind = 'truthful' | 'riddle' | 'deceptive' | 'conflicting';

export type HiddenCluePlacement =
  | 'behind_furniture'
  | 'near_doorway'
  | 'on_screen'
  | 'reversed_mirror'
  | 'opposite_wall';

export type RoomAudioCue =
  | 'fridge_knock'
  | 'music_box'
  | 'heart_monitor'
  | 'phone_ring'
  | 'typewriter'
  | 'clock_tick'
  | 'pipe_groan'
  | 'radio_static'
  | 'water_drip'
  | 'distant_hum';

export type SpookyKind = 'zombie' | 'ghost' | 'observer';

export type WallSide = 'west' | 'east' | 'north' | 'south';

export type CollectibleKind = 'document' | 'photograph' | 'tape';

export type EscalationPhase =
  | 'false_comfort'
  | 'something_wrong'
  | 'starts_watching'
  | 'starts_playing'
  | 'memory_manipulation'
  | 'distortion_control'
  | 'loss_of_control'
  | 'memory_trial';

export type GazeBehavior =
  | 'fade_in'
  | 'brief_flash'
  | 'one_shot'
  | 'flicker_reveal'
  | 'stain_to_text'
  | 'behind_furniture'
  | 'always_subtle'
  | 'room_100_trial';

export interface WallMessageSpec {
  id: string;
  text: string;
  style: WallMessageStyle;
  wall: WallSide;
  offsetAlongWall?: number; // -0.6..0.6 fraction
  yPos?: number;
  isHidden?: boolean;
  hiddenBehindPropKind?: PropKind;
  isMemoryMessage?: boolean;
  isReversed?: boolean;
  label?: string;
  gazeBehavior?: GazeBehavior;
  gazeAngleDeg?: number;
  gazeDistance?: number;
}

export interface InteriorWallBox {
  x: number;
  z: number;
  w: number;
  d: number;
  h?: number;
}

export interface RoomCatalogEntry {
  level: number;
  name: string;
  layout: RoomLayoutKind;
  story: string;
  requiredSequence: PropKind[];
  forbiddenKinds: PropKind[];
  optionalKinds: PropKind[];
  messageType: MessageTruthKind;
  wallMessage: string;
  wallStyle: WallMessageStyle;
  hiddenClue?: {
    placement: HiddenCluePlacement;
    text: string;
    behindPropKind?: PropKind;
  };
  roomCue: RoomAudioCue;
  exitFlavor: string;
  storyBeat: string;
  isCheckpoint?: boolean;
  sequenceTimeoutSec?: number;
  tintHex?: number;
  fogScale?: number;
  droneOffsetHz?: number;
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  damage: number;
  range: number;
  cooldown: number;
  impactDelay: number;
  knockback: number;
  aoeRadius: number;
  shakeIntensity: number;
  hitStop: number;
}

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  bat: {
    id: 'bat',
    name: 'Baseball Bat',
    damage: 1,
    range: 3.15,
    cooldown: 0.27,
    impactDelay: 0.085,
    knockback: 9.2,
    aoeRadius: 0.0,
    shakeIntensity: 0.022,
    hitStop: 0.026,
  },
  hammer: {
    id: 'hammer',
    name: 'Sledgehammer',
    damage: 3,
    range: 3.5,
    cooldown: 0.58,
    impactDelay: 0.18,
    knockback: 16.0,
    aoeRadius: 2.65,
    shakeIntensity: 0.062,
    hitStop: 0.056,
  },
};

export interface PropMeta {
  kind: PropKind;
  label: string;
  shortName: string;
  material: MaterialKind;
  baseHp: number;
  halfExtents: [number, number, number];
  debrisColors: number[];
  debrisCount: number;
  score: number;
  wallPrefer?: boolean;
}

export const PROP_CATALOG: Record<PropKind, PropMeta> = {
  tv: {
    kind: 'tv',
    label: 'Flat-Screen TV',
    shortName: 'FLAT-SCREEN TV',
    material: 'electronic',
    baseHp: 2,
    halfExtents: [0.74, 0.69, 0.25],
    debrisColors: [0x1c1d22, 0x385e88, 0x5c3c24, 0x8ad4ff],
    debrisCount: 14,
    score: 150,
  },
  crt_tv: {
    kind: 'crt_tv',
    label: 'CRT Television',
    shortName: 'CRT TELEVISION',
    material: 'electronic',
    baseHp: 2,
    halfExtents: [0.38, 0.72, 0.27],
    debrisColors: [0x2a2926, 0x4f7870, 0x18191a, 0x8fb8ae],
    debrisCount: 15,
    score: 165,
  },
  fridge: {
    kind: 'fridge',
    label: 'Refrigerator',
    shortName: 'REFRIGERATOR',
    material: 'metal',
    baseHp: 4,
    halfExtents: [0.46, 0.92, 0.46],
    debrisColors: [0xc8cfd6, 0x9aa4ae, 0xe8edf2, 0x32363d],
    debrisCount: 15,
    score: 250,
    wallPrefer: true,
  },
  table: {
    kind: 'table',
    label: 'Dining Table',
    shortName: 'DINING TABLE',
    material: 'wood',
    baseHp: 2,
    halfExtents: [0.72, 0.40, 0.44],
    debrisColors: [0x8c5a34, 0x694225, 0xa87246],
    debrisCount: 13,
    score: 120,
  },
  coffee_table: {
    kind: 'coffee_table',
    label: 'Glass Table',
    shortName: 'GLASS TABLE',
    material: 'glass',
    baseHp: 1,
    halfExtents: [0.58, 0.23, 0.32],
    debrisColors: [0x8cb8b2, 0xd8f2ee, 0x5c422c, 0x3d2b1c],
    debrisCount: 14,
    score: 110,
  },
  chair: {
    kind: 'chair',
    label: 'Wooden Chair',
    shortName: 'WOODEN CHAIR',
    material: 'wood',
    baseHp: 1,
    halfExtents: [0.26, 0.49, 0.26],
    debrisColors: [0x7c4e2e, 0x3b5972, 0x9a653d],
    debrisCount: 10,
    score: 80,
  },
  armchair: {
    kind: 'armchair',
    label: 'Worn Armchair',
    shortName: 'ARMCHAIR',
    material: 'wood',
    baseHp: 2,
    halfExtents: [0.44, 0.47, 0.40],
    debrisColors: [0x535e4a, 0x3c4536, 0x453122, 0x707864],
    debrisCount: 12,
    score: 135,
  },
  sofa: {
    kind: 'sofa',
    label: 'Decayed Sofa',
    shortName: 'SOFA',
    material: 'wood',
    baseHp: 3,
    halfExtents: [0.90, 0.45, 0.40],
    debrisColors: [0x5c503e, 0x453c2e, 0x3a281c, 0x7a6b54],
    debrisCount: 16,
    score: 195,
  },
  lamp: {
    kind: 'lamp',
    label: 'Floor Lamp',
    shortName: 'FLOOR LAMP',
    material: 'glass',
    baseHp: 1,
    halfExtents: [0.26, 0.85, 0.26],
    debrisColors: [0xf5e8c8, 0xc7a348, 0xfff4d2, 0x38332f],
    debrisCount: 11,
    score: 90,
  },
  bookshelf: {
    kind: 'bookshelf',
    label: 'Bookshelf',
    shortName: 'BOOKSHELF',
    material: 'wood',
    baseHp: 3,
    halfExtents: [0.52, 0.88, 0.21],
    debrisColors: [0x6b4528, 0xb5322c, 0x2f5494, 0x38784a, 0xc99130],
    debrisCount: 16,
    score: 200,
    wallPrefer: true,
  },
  dresser: {
    kind: 'dresser',
    label: 'Drawer Cabinet',
    shortName: 'DRAWER CABINET',
    material: 'wood',
    baseHp: 3,
    halfExtents: [0.55, 0.52, 0.28],
    debrisColors: [0x634128, 0x472d1b, 0xb59550, 0x7a5233],
    debrisCount: 14,
    score: 175,
    wallPrefer: true,
  },
  filing_cabinet: {
    kind: 'filing_cabinet',
    label: 'Filing Cabinet',
    shortName: 'FILING CABINET',
    material: 'metal',
    baseHp: 3,
    halfExtents: [0.25, 0.69, 0.33],
    debrisColors: [0x6c736a, 0x4e544d, 0xd4d0be, 0x9fa399],
    debrisCount: 14,
    score: 185,
    wallPrefer: true,
  },
  microwave: {
    kind: 'microwave',
    label: 'Microwave',
    shortName: 'MICROWAVE',
    material: 'electronic',
    baseHp: 2,
    halfExtents: [0.39, 0.59, 0.27],
    debrisColors: [0x44484d, 0xc2b8aa, 0x22262b, 0x4be37a],
    debrisCount: 12,
    score: 140,
  },
  computer: {
    kind: 'computer',
    label: 'Desktop Computer',
    shortName: 'COMPUTER',
    material: 'electronic',
    baseHp: 2,
    halfExtents: [0.59, 0.63, 0.33],
    debrisColors: [0x26282e, 0x3e78ba, 0xa2988c, 0x626873],
    debrisCount: 14,
    score: 180,
  },
  printer: {
    kind: 'printer',
    label: 'Office Photocopier',
    shortName: 'PHOTOCOPIER',
    material: 'electronic',
    baseHp: 3,
    halfExtents: [0.45, 0.49, 0.34],
    debrisColors: [0xa8a18b, 0x303336, 0xdcd9c8, 0x58c775],
    debrisCount: 15,
    score: 190,
  },
  washer: {
    kind: 'washer',
    label: 'Washing Machine',
    shortName: 'WASHING MACHINE',
    material: 'metal',
    baseHp: 4,
    halfExtents: [0.34, 0.45, 0.34],
    debrisColors: [0xc2c2b8, 0x4b4f54, 0x222c30, 0x8c9299],
    debrisCount: 15,
    score: 230,
    wallPrefer: true,
  },
  vending_machine: {
    kind: 'vending_machine',
    label: 'Vending Machine',
    shortName: 'VENDING MACHINE',
    material: 'electronic',
    baseHp: 4,
    halfExtents: [0.47, 0.94, 0.40],
    debrisColors: [0x5e2522, 0xc8d49c, 0x1e2024, 0x8ea86c],
    debrisCount: 16,
    score: 280,
    wallPrefer: true,
  },
  water_cooler: {
    kind: 'water_cooler',
    label: 'Water Cooler',
    shortName: 'WATER COOLER',
    material: 'glass',
    baseHp: 1,
    halfExtents: [0.19, 0.74, 0.20],
    debrisColors: [0x6ea8c2, 0xa8d8eb, 0xbab8aa, 0x32363a],
    debrisCount: 13,
    score: 115,
  },
  standing_fan: {
    kind: 'standing_fan',
    label: 'Standing Fan',
    shortName: 'STANDING FAN',
    material: 'metal',
    baseHp: 1,
    halfExtents: [0.26, 0.69, 0.24],
    debrisColors: [0x949994, 0x3a3d3f, 0xb8bdb8],
    debrisCount: 11,
    score: 95,
  },
  stereo: {
    kind: 'stereo',
    label: 'Hi-Fi Speakers',
    shortName: 'STEREO SPEAKERS',
    material: 'electronic',
    baseHp: 2,
    halfExtents: [0.26, 0.53, 0.22],
    debrisColors: [0x543a26, 0x242428, 0xd48e3b, 0x42444a],
    debrisCount: 13,
    score: 155,
  },
  crate: {
    kind: 'crate',
    label: 'Storage Crate',
    shortName: 'STORAGE CRATE',
    material: 'wood',
    baseHp: 3,
    halfExtents: [0.44, 0.43, 0.44],
    debrisColors: [0xa67c4a, 0x7d5932, 0xc4985e],
    debrisCount: 13,
    score: 130,
  },
  plant: {
    kind: 'plant',
    label: 'Flower Pot',
    shortName: 'FLOWER POT',
    material: 'glass',
    baseHp: 1,
    halfExtents: [0.34, 0.50, 0.30],
    debrisColors: [0xb25436, 0x347c3a, 0x499949, 0x3b2c22],
    debrisCount: 11,
    score: 85,
  },
  wardrobe: {
    kind: 'wardrobe',
    label: 'Wooden Wardrobe',
    shortName: 'WARDROBE',
    material: 'wood',
    baseHp: 4,
    halfExtents: [0.62, 1.0, 0.34],
    debrisColors: [0x523420, 0x3a2414, 0xb8963e, 0x6e472b],
    debrisCount: 17,
    score: 240,
    wallPrefer: true,
  },
  bed: {
    kind: 'bed',
    label: 'Abandoned Bed',
    shortName: 'BED',
    material: 'wood',
    baseHp: 3,
    halfExtents: [0.70, 0.48, 0.98],
    debrisColors: [0x47301e, 0xada690, 0x525c57, 0xc0baa8],
    debrisCount: 16,
    score: 210,
    wallPrefer: true,
  },
  office_desk: {
    kind: 'office_desk',
    label: 'Office Desk',
    shortName: 'OFFICE DESK',
    material: 'wood',
    baseHp: 3,
    halfExtents: [0.73, 0.40, 0.38],
    debrisColors: [0x755738, 0x3d403d, 0xd1ccb8, 0x5c422a],
    debrisCount: 15,
    score: 170,
  },
  mirror: {
    kind: 'mirror',
    label: 'Standing Mirror',
    shortName: 'MIRROR',
    material: 'glass',
    baseHp: 1,
    halfExtents: [0.38, 0.84, 0.24],
    debrisColors: [0xc7d8db, 0xeef8fa, 0x422e1c, 0x8ea8ad],
    debrisCount: 16,
    score: 160,
    wallPrefer: true,
  },
  telephone: {
    kind: 'telephone',
    label: 'Rotary Telephone',
    shortName: 'TELEPHONE',
    material: 'electronic',
    baseHp: 1,
    halfExtents: [0.24, 0.44, 0.22],
    debrisColors: [0x242426, 0x573d26, 0xc7c0a6, 0x424247],
    debrisCount: 11,
    score: 125,
  },
  wall_clock: {
    kind: 'wall_clock',
    label: 'Grandfather Clock',
    shortName: 'GRANDFATHER CLOCK',
    material: 'wood',
    baseHp: 2,
    halfExtents: [0.26, 0.97, 0.19],
    debrisColors: [0x3d2414, 0xdcd4b8, 0xc7a33d, 0x24160c],
    debrisCount: 14,
    score: 175,
    wallPrefer: true,
  },
  arcade_machine: {
    kind: 'arcade_machine',
    label: 'Arcade Cabinet',
    shortName: 'ARCADE CABINET',
    material: 'electronic',
    baseHp: 3,
    halfExtents: [0.36, 0.92, 0.38],
    debrisColors: [0x242233, 0xbf382e, 0x2ea0ad, 0xd9ad38],
    debrisCount: 16,
    score: 260,
    wallPrefer: true,
  },
  medical_cart: {
    kind: 'medical_cart',
    label: 'Medical Equipment Cart',
    shortName: 'MEDICAL CART',
    material: 'metal',
    baseHp: 2,
    halfExtents: [0.36, 0.88, 0.24],
    debrisColors: [0xb3bdba, 0x29302e, 0x26bf6b, 0x7d8a87],
    debrisCount: 14,
    score: 195,
  },
  hospital_bed: {
    kind: 'hospital_bed',
    label: 'Hospital Bed',
    shortName: 'HOSPITAL BED',
    material: 'metal',
    baseHp: 4,
    halfExtents: [0.50, 0.56, 1.01],
    debrisColors: [0xa3ada8, 0x94a39a, 0xc2c7c0, 0x626b67],
    debrisCount: 16,
    score: 235,
    wallPrefer: true,
  },
  lab_console: {
    kind: 'lab_console',
    label: 'Research Terminal',
    shortName: 'RESEARCH TERMINAL',
    material: 'electronic',
    baseHp: 4,
    halfExtents: [0.52, 0.81, 0.38],
    debrisColors: [0x383d42, 0x575c61, 0x33ad94, 0xd13824],
    debrisCount: 17,
    score: 290,
    wallPrefer: true,
  },
  glass_display: {
    kind: 'glass_display',
    label: 'Glass Display Case',
    shortName: 'GLASS DISPLAY',
    material: 'glass',
    baseHp: 2,
    halfExtents: [0.54, 0.80, 0.24],
    debrisColors: [0xb8d9db, 0xe8f9fa, 0x333336, 0xc7b89e],
    debrisCount: 17,
    score: 185,
  },
  ceramic_vase: {
    kind: 'ceramic_vase',
    label: 'Ceramics & Bottles',
    shortName: 'CERAMIC VASE',
    material: 'glass',
    baseHp: 1,
    halfExtents: [0.34, 0.60, 0.34],
    debrisColors: [0xad5c3d, 0xccd1c7, 0x2e6b42, 0x5c4029],
    debrisCount: 14,
    score: 105,
  },
  picture_frame: {
    kind: 'picture_frame',
    label: 'Framed Painting',
    shortName: 'FRAMED PAINTING',
    material: 'wood',
    baseHp: 1,
    halfExtents: [0.36, 0.82, 0.34],
    debrisColors: [0x614226, 0x947538, 0x383629, 0x4d341c],
    debrisCount: 12,
    score: 115,
  },
  radio: {
    kind: 'radio',
    label: 'Vintage Radio',
    shortName: 'VINTAGE RADIO',
    material: 'electronic',
    baseHp: 2,
    halfExtents: [0.27, 0.47, 0.19],
    debrisColors: [0x57361c, 0x242426, 0xd6a33d, 0x8a7a57],
    debrisCount: 13,
    score: 145,
  },
};

export interface PropPlacement {
  kind: PropKind;
  x: number;
  z: number;
  rotY: number;
  hp: number;
  role: 'required' | 'optional' | 'forbidden';
  sequenceIndex?: number; // 0-based order if required
  hidesSecret?: boolean;
  hidesClueId?: string;
}

export interface SpookySpawn {
  kind: SpookyKind;
  wallSide: WallSide;
  x: number;
  z: number;
  inwardX: number;
  inwardZ: number;
  tangible: boolean;
  hp: number;
}

export interface CollectibleSpawn {
  id: string;
  kind: CollectibleKind;
  title: string;
  body: string;
  x: number;
  z: number;
  hiddenBehindWardrobe?: boolean;
}

export interface RoomThemeConfig {
  id: RoomThemeId;
  sectorNumber: number;
  displayName: string;
  sectorCode: string;
  wallTexture: string;
  floorTexture: string;
  ceilingTexture: string;
  wallTint: number;
  floorTint: number;
  ceilingTint: number;
  trimColor: number;
  ambientColor: number;
  groundAmbientColor: number;
  ambientIntensity: number;
  lightColor: number;
  lightIntensity: number;
  fluorescentColor: number;
  fluorescentIntensity: number;
  flickerChance: number;
  fogColor: number;
  fogDensity: number;
  wetFloor: boolean;
  emergencyLightColor?: number;
  droneBaseHz: number;
  ambienceStyle: 'fluorescent' | 'office' | 'hotel' | 'residential' | 'flooded' | 'hospital' | 'industrial' | 'lab' | 'distorted' | 'deep';
}

export interface RoomSpec {
  level: number;
  roomName: string;
  layout: RoomLayoutKind;
  story: string;
  storyBeat: string;
  exitFlavor: string;
  theme: RoomThemeConfig;
  width: number;
  depth: number;
  height: number;
  interiorWalls: InteriorWallBox[];
  props: PropPlacement[];
  requiredSequence: PropKind[];
  forbiddenKinds: PropKind[];
  messageType: MessageTruthKind;
  wallMessages: WallMessageSpec[];
  screenClueText?: string;
  roomCue: RoomAudioCue;
  sequenceTimeoutSec?: number;
  isCheckpoint: boolean;
  returnCount: number; // > 0 when player died here and returned ("WE MISSED YOU")
  spookies: SpookySpawn[];
  collectible: CollectibleSpawn | null;
  markingSeeds: number[];
  hasPillars: boolean;
  hasDistortedBeams: boolean;
  hasFalseExit: boolean;
  hasSurveillanceScreen: boolean;
  hasCeilingFan: boolean;
  escalationPhase: EscalationPhase;
  isFreeSmash: boolean;
}

export interface AudioSettings {
  master: number;       // 0..1
  music: number;        // 0..1
  ambient: number;      // 0..1
  effects: number;      // 0..1
  spatial3d: number;    // 0..1
  headphoneMode: boolean;
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  master: 0.85,
  music: 0.55,
  ambient: 0.78,
  effects: 0.90,
  spatial3d: 0.95,
  headphoneMode: true,
};

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
}

export interface SaveData {
  schemaVersion: number;
  currentLevel: number;
  highestLevel: number;
  lastCheckpoint: number;
  totalSmashed: number;
  score: number;
  roomsCleared: number;
  secretsFound: number;
  rareEventsSeen: number;
  totalDeaths: number;
  roomDeaths: Record<string, number>; // level string -> death count
  collectedLoreIds: string[];
  achievements: string[];
  audioSettings: AudioSettings;
}

export interface GameStateSnapshot {
  screen: 'title' | 'playing' | 'gameover' | 'victory';
  level: number;
  roomName: string;
  layout: RoomLayoutKind;
  maxLevel: number;
  theme: string;
  sectorName: string;
  escalationPhase: EscalationPhase;
  isFreeSmash: boolean;
  itemsRemaining: number;
  itemsTotal: number;
  sequenceStep: number;
  sequenceTotal: number;
  sequenceCompleted: boolean;
  punishmentActive: boolean;
  punishmentCountdown: number;
  displacementActive: boolean;
  displacementRemaining: number;
  displacementInterruptedLevel: number | null;
  blackoutActive: boolean;
  idleStage: number;
  returnCount: number;
  entitiesRemaining: number;
  room100TrialIndex: number;
  room100TrialTotal: number;
  room100Question: string | null;
  historyRoomsRecorded: number;
  doorOpen: boolean;
  weapon: WeaponId;
  score: number;
  totalSmashed: number;
  lives: number;
  spookyActive: boolean;
  observerActive: boolean;
  loreCollected: number;
  achievementsUnlocked: number;
  player: { x: number; y: number; z: number; yaw: number };
}

export interface GameHandle {
  state: GameStateSnapshot;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  startGame(level?: number): void;
  loadRoom(level: number): void;
  setWeapon(weapon: WeaponId): void;
  swing(): void;
  smashNext(): boolean;
  smashAll(): void;
  triggerWrongSequence(): boolean;
  triggerIdleStage(stage: 1 | 2 | 3): void;
  triggerDisplacement(): boolean;
  teleportToExit(): void;
}

declare global {
  interface Window {
    game?: GameHandle;
    pillowfort?: {
      storage?: {
        get<T = unknown>(key: string, defaultValue?: T): Promise<T | null>;
        set<T>(key: string, value: T): Promise<T>;
        delete(key: string): Promise<void>;
        onAutoSave?(
          cb: (reason: string) => Record<string, unknown> | void,
          options?: { intervalMs?: number; key?: string },
        ): () => void;
      };
      gamepad?: {
        setControls(controls: Record<string, unknown> | null): void;
      };
    };
  }
}
