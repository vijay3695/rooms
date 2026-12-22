import * as THREE from 'three';
import { AchievementDef, CollectibleKind, WallMessageStyle } from './types';

export interface LoreLogFragment {
  id: string;
  header: string;
  body: string;
  kind?: CollectibleKind;
  sector?: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_smash', title: 'First Impact', description: 'Smash your first object.' },
  { id: 'room_10', title: 'Warm-Up Complete', description: 'Clear the first 10 rooms.' },
  { id: 'room_30', title: 'Deep Clean', description: 'Reach Room 30.' },
  { id: 'room_50', title: 'Halfway Through', description: 'Reach Room 50.' },
  { id: 'room_80', title: 'Unstoppable', description: 'Reach Room 80.' },
  { id: 'observer_seen', title: 'Out of the Corner', description: 'Notice a figure watching from the shadows.' },
  { id: 'secret_finder', title: 'Behind the Furniture', description: 'Uncover something hidden behind a prop.' },
  { id: 'lore_collector', title: 'Archivist', description: 'Recover 5 hidden notes, tapes, or photographs.' },
  { id: 'room_remembers', title: 'We Missed You', description: 'Return to a room that still remembers you.' },
  { id: 'deception_broken', title: 'Read Between the Lines', description: 'See through a misleading room.' },
  { id: 'heavy_breaker', title: 'Wrecking Crew', description: 'Destroy 100 objects.' },
  { id: 'threshold_breaker', title: 'I Remember', description: 'Complete the Memory Trial of Room 100.' },
];

const MILESTONE_LOGS: Record<number, LoreLogFragment> = {
  // Levels 1-10: NO horror exposition! Pure destruction comfort.
  11: {
    id: 'LOG-011',
    header: 'STAGE 11 // OFFICE FLOOR',
    body: 'Gray office carpet stretches farther than expected. The fluorescents hum a little louder here.',
    sector: 'Floor II — Offices',
  },
  21: {
    id: 'LOG-021',
    header: 'STAGE 21 // HOTEL WING',
    body: 'Dimmer corridors. Some of the walls look stained—until you look directly at them.',
    sector: 'Floor III — Hotel',
  },
  31: {
    id: 'LOG-031',
    header: 'STAGE 31 // RESIDENCE',
    body: 'Something about the rooms has changed. Not every door opens just because everything is broken.',
    sector: 'Floor IV — Residence',
  },
  41: {
    id: 'LOG-041',
    header: 'STAGE 41 // LOWER LEVEL',
    body: 'Standing water reflects the ceiling tiles. The writing on the walls seems to know what you did earlier.',
    sector: 'Floor V — Underground',
  },
  51: {
    id: 'LOG-051',
    header: 'STAGE 51 // WARD',
    body: 'Sterile tiles and flickering tubes. Some rooms feel familiar, even if you are sure you never entered them.',
    sector: 'Floor VI — Hospital',
  },
  61: {
    id: 'LOG-061',
    header: 'STAGE 61 // MAINTENANCE',
    body: 'The architecture no longer lines up with the doorways. The sound of your own hammer echoes from rooms you already left.',
    sector: 'Floor VII — Maintenance',
  },
  71: {
    id: 'LOG-071',
    header: 'STAGE 71 // OBSERVATION',
    body: 'Monitors line the concrete. Every room you cleared is still logged somewhere.',
    sector: 'Floor VIII — Labs',
  },
  81: {
    id: 'LOG-081',
    header: 'STAGE 81 // DISTORTION',
    body: 'Beams tilt at impossible angles. You came here to break the rooms, yet the rooms are steering you.',
    sector: 'Floor IX — Distorted',
  },
  91: {
    id: 'LOG-091',
    header: 'STAGE 91 // DEEPEST FLOOR',
    body: 'Nine rooms left. Everything you chose to break—and everything you spared—is still waiting.',
    sector: 'Floor X — Deepest',
  },
};

export const COLLECTIBLE_LORE_POOL: LoreLogFragment[] = [
  {
    id: 'COL-01',
    kind: 'document',
    header: 'TORN NOTE // ROOM 14',
    body: 'Scrawled in pencil: "I thought this was just a stress-relief room. Then I saw my own footprints already in the dust."',
  },
  {
    id: 'COL-02',
    kind: 'photograph',
    header: 'FADED PHOTOGRAPH // ROOM 24',
    body: 'The back reads: "Don’t trust the first thing you read on the wall. Look closely at the stains."',
  },
  {
    id: 'COL-03',
    kind: 'tape',
    header: 'CASSETTE // ROOM 36',
    body: '"I broke the wrong thing and the ceiling folded sideways. When the lights came back, I was twelve rooms behind where I started."',
  },
  {
    id: 'COL-04',
    kind: 'document',
    header: 'CLIPBOARD // ROOM 48',
    body: 'A list of destroyed items—matching the exact order of a room you cleared hours ago.',
  },
  {
    id: 'COL-05',
    kind: 'photograph',
    header: 'STILL FRAME // ROOM 62',
    body: 'A grainy photograph of an empty room. Every unbroken object is circled in red ink.',
  },
  {
    id: 'COL-06',
    kind: 'tape',
    header: 'CASSETTE // ROOM 74',
    body: '"It never lies about what you did. It lies about everything else."',
  },
  {
    id: 'COL-07',
    kind: 'document',
    header: 'LEDGER PAGE // ROOM 88',
    body: 'Do not forget what you broke. Room 100 will ask.',
  },
];

export const CRYPTIC_TERMINAL_MESSAGES = [
  'LOGGED.',
  'WE REMEMBER THAT.',
  'YOU ALWAYS SWING AT THAT FIRST.',
  'STILL WATCHING.',
  'ARE YOU SURE YOU CHOSE THAT?',
  'RECORD UPDATED.',
];

const LURKER_WHISPERS = [
  'did something just move?',
  'someone was standing there...',
  'it was gone the moment you looked...',
  'the hallway felt longer a second ago...',
  'you heard that from behind the wall...',
  'something is still here...',
];

const WALL_MARKING_TEXTS = [
  'DON’T TRUST\nEVERY WALL',
  'IT MOVES WHEN\nYOU TURN',
  '||||  ||||  ||||\n||||  |||',
  'CHECK BEHIND\nTHE FURNITURE',
  'STILL HERE',
  'WE HEARD\nTHE HAMMER',
  'REMEMBER\nWHAT YOU BROKE',
];

export function getLoreForLevel(level: number): LoreLogFragment | null {
  return MILESTONE_LOGS[level] ?? null;
}

export function getAllKnownLore(collectedIds: string[], highestLevel: number): LoreLogFragment[] {
  const result: LoreLogFragment[] = [];
  for (const [lvlStr, frag] of Object.entries(MILESTONE_LOGS)) {
    const lvl = Number(lvlStr);
    if (lvl <= highestLevel || collectedIds.includes(frag.id)) {
      result.push(frag);
    }
  }
  for (const frag of COLLECTIBLE_LORE_POOL) {
    if (collectedIds.includes(frag.id)) {
      result.push(frag);
    }
  }
  return result;
}

export function pickWhisper(seed: number): string {
  return LURKER_WHISPERS[Math.abs(Math.floor(seed)) % LURKER_WHISPERS.length];
}

/**
 * Natural environmental wall-message texture (scratched wallpaper, faded handwriting,
 * faint stains, or chalky marks) — NO dark opaque rectangular box!
 */
export function createWallMessageTexture(
  text: string,
  style: WallMessageStyle,
  isReversed = false,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 1024, 512);

  // Subtle organic water-stain / plaster smudge (NOT a dark UI panel)
  const stainGrad = ctx.createRadialGradient(512, 256, 30, 512, 256, 440);
  if (style === 'memory_return' || style === 'blood_red') {
    stainGrad.addColorStop(0, 'rgba(36, 10, 8, 0.24)');
    stainGrad.addColorStop(0.55, 'rgba(24, 8, 6, 0.09)');
    stainGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  } else {
    stainGrad.addColorStop(0, 'rgba(18, 16, 10, 0.16)');
    stainGrad.addColorStop(0.6, 'rgba(16, 15, 10, 0.06)');
    stainGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  }
  ctx.fillStyle = stainGrad;
  ctx.fillRect(0, 0, 1024, 512);

  // Faint plaster/wallpaper scratches
  ctx.strokeStyle =
    style === 'blood_red' || style === 'memory_return'
      ? 'rgba(115, 22, 16, 0.22)'
      : 'rgba(30, 26, 18, 0.22)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 10; i++) {
    const sx = 90 + ((i * 137) % 820);
    const sy = 60 + ((i * 89) % 380);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (i % 2 === 0 ? 48 : -42), sy + 18);
    ctx.stroke();
  }

  const lines = text.split('\n');
  const maxLines = Math.max(1, lines.length);
  const fontSize = maxLines >= 6 ? 34 : maxLines >= 4 ? 40 : 48;
  const lineHeight = fontSize * 1.34;

  // Natural in-world pigments: charcoal/ink, dried rust-red, chalky scratch, faded paint
  let textColor = 'rgba(26, 22, 16, 0.88)';
  let shadowColor = 'rgba(235, 226, 196, 0.32)';
  if (style === 'blood_red') {
    textColor = 'rgba(138, 22, 16, 0.90)';
    shadowColor = 'rgba(12, 2, 2, 0.65)';
  } else if (style === 'memory_return') {
    textColor = 'rgba(196, 38, 28, 0.94)';
    shadowColor = 'rgba(8, 2, 2, 0.82)';
  } else if (style === 'scratched') {
    textColor = 'rgba(236, 230, 206, 0.86)';
    shadowColor = 'rgba(10, 10, 6, 0.88)';
  } else if (style === 'faded_paint') {
    textColor = 'rgba(42, 38, 28, 0.82)';
    shadowColor = 'rgba(220, 212, 178, 0.26)';
  } else if (style === 'wallpaper') {
    textColor = 'rgba(54, 46, 24, 0.78)';
    shadowColor = 'rgba(218, 206, 146, 0.22)';
  } else if (style === 'reversed') {
    textColor = 'rgba(180, 220, 228, 0.86)';
    shadowColor = 'rgba(6, 12, 14, 0.82)';
  }

  ctx.save();
  if (isReversed) {
    ctx.translate(1024, 0);
    ctx.scale(-1, 1);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = shadowColor;
  ctx.shadowBlur = 4;
  ctx.shadowOffsetX = 1;
  ctx.shadowOffsetY = 2;

  lines.forEach((line, i) => {
    const y = 256 + (i - (lines.length - 1) * 0.5) * lineHeight;
    ctx.font = `bold ${fontSize}px "Chakra Petch", monospace`;
    ctx.fillStyle = textColor;

    ctx.save();
    ctx.translate(512, y);
    ctx.rotate(((i % 3) - 1) * 0.014);
    ctx.fillText(line, 0, 0, 920);
    ctx.restore();
  });

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates decorative scratched Backrooms wall markings & observation eye symbols.
 */
export function createWallMarkingTexture(seed: number, level: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 256);

  const grad = ctx.createRadialGradient(256, 128, 12, 256, 128, 220);
  grad.addColorStop(0, 'rgba(14, 14, 10, 0.40)');
  grad.addColorStop(0.65, 'rgba(18, 18, 12, 0.14)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  const isSymbol = seed % 4 === 0;
  const isRust = level >= 55 || seed % 3 === 0;

  if (isSymbol) {
    ctx.strokeStyle = isRust ? 'rgba(98, 28, 22, 0.78)' : 'rgba(20, 20, 16, 0.78)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(116, 128);
    ctx.quadraticCurveTo(256, 46, 396, 128);
    ctx.quadraticCurveTo(256, 210, 116, 128);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(256, 128, 34, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.arc(256, 128, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = 'bold 20px "Chakra Petch", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`OBS-${String(level).padStart(3, '0')}`, 256, 224);
  } else {
    const idx = Math.abs(seed + level * 3) % WALL_MARKING_TEXTS.length;
    const text = level >= 95 ? 'CHAMBER 100\nTHEY ARE SOLID' : WALL_MARKING_TEXTS[idx];
    const lines = text.split('\n');

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    lines.forEach((line, li) => {
      const y = 128 + (li - (lines.length - 1) * 0.5) * 56;
      ctx.font = 'bold 34px "Chakra Petch", monospace';
      ctx.fillStyle = isRust ? 'rgba(88, 24, 18, 0.78)' : 'rgba(20, 18, 14, 0.78)';
      ctx.save();
      ctx.translate(256, y);
      ctx.rotate(((seed % 7) - 3) * 0.018);
      ctx.fillText(line, 0, 0);
      ctx.restore();
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a creepy surveillance monitor screen texture.
 * If `clueText` is provided, renders the hidden override sequence clearly on the terminal screen!
 */
export function createSurveillanceTexture(
  level: number,
  showObserver: boolean,
  clueText?: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#08120f';
  ctx.fillRect(0, 0, 512, 320);

  ctx.fillStyle = 'rgba(70, 160, 130, 0.08)';
  for (let y = 0; y < 320; y += 4) {
    ctx.fillRect(0, y, 512, 2);
  }

  if (clueText) {
    ctx.strokeStyle = 'rgba(110, 230, 190, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, 484, 292);

    ctx.fillStyle = '#d9483b';
    ctx.beginPath();
    ctx.arc(34, 34, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#8ef0ce';
    ctx.font = 'bold 17px "Chakra Petch", monospace';
    ctx.fillText(`OVERRIDE // CAM-${String(level).padStart(3, '0')}`, 50, 40);

    const lines = clueText.split('\n');
    ctx.fillStyle = '#e8fff6';
    ctx.font = 'bold 21px "Chakra Petch", monospace';
    lines.forEach((line, idx) => {
      ctx.fillText(line, 28, 86 + idx * 34, 456);
    });
  } else {
    ctx.strokeStyle = 'rgba(110, 210, 175, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(140, 68, 232, 165);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(140, 68);
    ctx.moveTo(512, 0); ctx.lineTo(372, 68);
    ctx.moveTo(0, 320); ctx.lineTo(140, 233);
    ctx.moveTo(512, 320); ctx.lineTo(372, 233);
    ctx.stroke();

    if (showObserver) {
      ctx.fillStyle = 'rgba(6, 10, 9, 0.92)';
      ctx.fillRect(238, 118, 36, 115);
      ctx.beginPath();
      ctx.arc(256, 104, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d8f5e8';
      ctx.fillRect(250, 101, 3, 3);
      ctx.fillRect(259, 101, 3, 3);
    }

    ctx.fillStyle = '#d9483b';
    ctx.beginPath();
    ctx.arc(30, 30, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#9be8cc';
    ctx.font = 'bold 18px "Chakra Petch", monospace';
    ctx.fillText(`REC // CAM-${String(level).padStart(3, '0')}`, 48, 36);
    ctx.font = '14px "Chakra Petch", monospace';
    ctx.fillStyle = 'rgba(155, 232, 204, 0.78)';
    ctx.fillText(`SUBJECT #09 — ROOM ${level}/100`, 24, 296);
    ctx.fillText(showObserver ? 'ANOMALY: OBSERVER PRESENT' : 'STATUS: OBSERVING', 284, 296);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
