import { EscalationPhase, PropKind, RoomCatalogEntry } from './types';

/**
 * Determines the psychological horror escalation phase for any room 1–100.
 */
export function getEscalationPhase(level: number): EscalationPhase {
  if (level >= 100) return 'memory_trial';
  if (level >= 81) return 'loss_of_control';
  if (level >= 61) return 'distortion_control';
  if (level >= 41) return 'memory_manipulation';
  if (level >= 31) return 'starts_playing';
  if (level >= 21) return 'starts_watching';
  if (level >= 11) return 'something_wrong';
  return 'false_comfort';
}

/**
 * Decides whether a room enforces a mandatory destruction sequence.
 * - Levels 1–20: NEVER mandatory (pure normal destruction in 1–10; eerie free-smash in 11–20).
 * - Levels 21–30: Only selected rooms (25, 28, 30) gently introduce sequence rules.
 * - Levels 31–99: Majority of rooms have sequences, while ~25% remain free-smash for unpredictability!
 * - Level 100: Handled by Room 100 Memory Trial.
 */
export function roomHasMandatorySequence(level: number): boolean {
  if (level <= 20) return false;
  if (level === 100) return false;
  if (level <= 30) {
    return level === 25 || level === 28 || level === 30;
  }
  // In 31–99, keep ~25% of rooms free-smash so the player can never predict the next room
  const freeSmashLate = new Set([33, 38, 43, 47, 52, 57, 63, 68, 73, 79, 84, 89, 93]);
  return !freeSmashLate.has(level);
}

/**
 * Cryptic psychological descriptions for every PropKind.
 * Never directly names the object — requires observation and interpretation.
 */
const CRYPTIC_CLUE_BANK: Record<PropKind, string[]> = {
  tv: [
    'BREAK WHAT YOU WATCH.',
    'THE FLAT GLASS THAT SPEAKS TO NO ONE.',
    'KILL THE SILENT BROADCAST.',
  ],
  crt_tv: [
    'BREAK WHAT YOU WATCH.',
    'THE HEAVY BOX THAT HUMS WITH STATIC.',
    'SHATTER THE OLD GLOWING EYE.',
  ],
  fridge: [
    'THE COLD THING REMEMBERS.',
    'SILENCE WHAT BREATHES IN THE COLD.',
    'BREAK THE WHITE BOX THAT KEEPS THE CHILL.',
  ],
  table: [
    'WHERE FOUR ONCE SAT AND LEFT.',
    'BREAK THE FLAT WOOD BETWEEN THE CHAIRS.',
  ],
  coffee_table: [
    'THE LOW GLASS THAT HOLDS NOTHING.',
    'SHATTER WHAT SITS AT YOUR KNEES.',
  ],
  chair: [
    'BREAK WHAT WAITS FOR YOU TO SIT.',
    'FOUR LEGS THAT NEVER WALK.',
  ],
  armchair: [
    'THE SOFT SEAT FACING THE WRONG WAY.',
    'TEAR APART WHERE SOMEONE WAITED.',
  ],
  sofa: [
    'THE LONG SEAT THAT STILL HOLDS AN IMPRINT.',
    'BREAK WHERE THREE COULD SIT IN SILENCE.',
  ],
  lamp: [
    'PUT OUT THE SMALL SUN.',
    'BREAK THE TALL LIGHT IN THE CORNER.',
  ],
  bookshelf: [
    'BREAK THE WALL OF BLANK PAGES.',
    'TOO MANY SPINES, NO STORIES.',
  ],
  dresser: [
    'THE ONE THAT HOLDS YOUR SECRETS.',
    'OPEN THE CLOSED WOOD BY FORCE.',
  ],
  filing_cabinet: [
    'THE STEEL THAT KEEPS YOUR RECORD.',
    'THE ONE THAT HOLDS YOUR SECRETS.',
  ],
  microwave: [
    'THE SMALL BOX THAT WARMS NOTHING.',
    'BREAK THE GLASS DOOR THAT SPINS.',
  ],
  computer: [
    'IT LOGS EVERYTHING YOU DO.',
    'THE SCREEN THAT WAITS FOR INPUT.',
  ],
  printer: [
    'IT COPIES WHAT YOU ALREADY DID.',
    'SILENCE THE MACHINE THAT FEEDS PAPER.',
  ],
  washer: [
    'THE DRUM THAT TURNS WITHOUT WATER.',
    'BREAK WHAT SPINS IN PLACE.',
  ],
  vending_machine: [
    'IT SELLS NOTHING BEHIND THE GLASS.',
    'BREAK THE LIT CABINET OF EMPTY ROWS.',
  ],
  water_cooler: [
    'THE CLEAR BOTTLE THAT NEVER EMPTIES.',
    'SPILL THE STILL WATER.',
  ],
  standing_fan: [
    'STOP THE BLADES THAT MOVE DEAD AIR.',
    'SILENCE THE SPINNING HEAD.',
  ],
  stereo: [
    'IT SPEAKS WITHOUT A MOUTH.',
    'BREAK THE BOXES MADE FOR SOUND.',
  ],
  crate: [
    'THE NAILED WOOD THAT HIDES ITS WEIGHT.',
    'SPLINTER WHAT WAS NEVER UNPACKED.',
  ],
  plant: [
    'BREAK WHAT GROWS WITHOUT SUNLIGHT.',
    'SHATTER THE CLAY AROUND GREEN LEAVES.',
  ],
  wardrobe: [
    'THE TALL DOORS THAT SHOULD STAY SHUT.',
    'BREAK WHAT STANDS LIKE A CLOSET.',
  ],
  bed: [
    'WHERE NO ONE HAS SLEPT.',
    'BREAK THE FRAME MADE FOR REST.',
  ],
  office_desk: [
    'WHERE THE PAPERWORK STOPPED.',
    'BREAK THE WORKER’S BENCH.',
  ],
  mirror: [
    'BREAK WHAT WATCHES YOU.',
    'SHATTER THE ONE WHO MOVES WHEN YOU MOVE.',
    'THE GLASS THAT KNOWS YOUR FACE.',
  ],
  telephone: [
    'SOMEONE IS STILL ON THE LINE.',
    'IT RINGS WHEN NO ONE CALLS.',
  ],
  wall_clock: [
    'IT SHOWS YOU THE TIME YOU HAVE LOST.',
    'STOP THE HANDS THAT KEEP COUNTING.',
  ],
  arcade_machine: [
    'THE GAME THAT PLAYS ITSELF.',
    'BREAK THE CABINET WITH NO QUARTER.',
  ],
  medical_cart: [
    'THE STEEL TRAY ON WHEELS.',
    'BREAK WHAT CARRIES THE INSTRUMENTS.',
  ],
  hospital_bed: [
    'THE WHITE RAILS WHERE PATIENTS WAITED.',
    'BREAK THE IRON FRAME OF THE WARD.',
  ],
  lab_console: [
    'THE CONSOLE THAT MEASURES YOU.',
    'KILL THE INSTRUMENT PANEL.',
  ],
  glass_display: [
    'CLEAR WALLS PROTECTING NOTHING.',
    'SHATTER THE EXHIBITION CASE.',
  ],
  ceramic_vase: [
    'THE FRAGILE VESSEL THAT HOLDS DUST.',
    'SHATTER THE CLAY.',
  ],
  picture_frame: [
    'THE MEMORY HUNG ON WOOD.',
    'BREAK THE FRAMED STILLNESS.',
  ],
  radio: [
    'IT SPEAKS WITHOUT A MOUTH.',
    'SILENCE THE TUNER.',
  ],
};

const FORBIDDEN_CLUE_BANK: Partial<Record<PropKind, string>> = {
  mirror: 'DO NOT TOUCH WHAT WATCHES YOU.',
  wall_clock: 'LEAVE TIME ALONE.',
  telephone: 'DO NOT ANSWER IT.',
  fridge: 'LEAVE THE COLD THING SHUT.',
  tv: 'LET THE SCREEN STAY ON.',
  crt_tv: 'LET THE STATIC KEEP HUMMING.',
  radio: 'DO NOT SILENCE THE VOICE.',
  computer: 'DO NOT INTERRUPT THE RECORD.',
  lab_console: 'LEAVE THE MONITORS RUNNING.',
  picture_frame: 'DO NOT BREAK THE FRAME.',
  ceramic_vase: 'LEAVE THE CLAY INTACT.',
};

export function getCrypticClueForProp(kind: PropKind, seed: number): string {
  const options = CRYPTIC_CLUE_BANK[kind];
  if (!options || options.length === 0) return 'BREAK WHAT DOES NOT BELONG.';
  return options[Math.abs(seed) % options.length];
}

export function getForbiddenClueForProp(kind: PropKind, seed: number): string {
  if (FORBIDDEN_CLUE_BANK[kind]) return FORBIDDEN_CLUE_BANK[kind]!;
  return `SPARE THIS: ${getCrypticClueForProp(kind, seed + 3).replace(/^BREAK |^SHATTER |^KILL |^STOP |^SILENCE /i, '')}`;
}

/**
 * Generates a cryptic, interpretable wall clue for a sequence room — NEVER direct object names.
 */
export function buildCrypticSequenceText(
  requiredSequence: PropKind[],
  forbiddenKinds: PropKind[],
  level: number,
  deceptive = false,
): string {
  const seq = deceptive ? [...requiredSequence].reverse() : requiredSequence;
  const lines: string[] = [];

  if (seq.length === 1) {
    lines.push(getCrypticClueForProp(seq[0], level));
  } else {
    const ordinals = ['FIRST:', 'THEN:', 'NEXT:', 'AFTER:', 'LAST:'];
    seq.forEach((kind, idx) => {
      const prefix = idx === seq.length - 1 && seq.length > 2 ? 'LAST:' : ordinals[idx] ?? 'THEN:';
      lines.push(`${prefix} ${getCrypticClueForProp(kind, level + idx * 7)}`);
    });
  }

  if (forbiddenKinds.length > 0 && !deceptive) {
    lines.push(getForbiddenClueForProp(forbiddenKinds[0], level + 13));
  }

  return lines.join('\n');
}

/**
 * Subtle atmospheric wall messages for Levels 11–30 (non-sequence or eerie observation).
 */
const ATMOSPHERIC_WALL_WHISPERS: string[] = [
  'YOU ALREADY PASSED THIS DOOR.',
  'WHY DO YOU KEEP SWINGING?',
  'WE COUNT EVERY PIECE.',
  'IT WAS HERE BEFORE YOU.',
  'DON’T TURN AROUND TOO FAST.',
  'YOU DIDN’T NEED TO BREAK THAT.',
  'ARE YOU SURE THIS IS THE NEXT ROOM?',
  'LISTEN TO THE OTHER SIDE OF THE WALL.',
  'THE DOOR OPENS WHEN WE SAY SO.',
  'YOU THINK YOU ARE PLAYING.',
];

export function pickAtmosphericWallMessage(level: number): string {
  return ATMOSPHERIC_WALL_WHISPERS[Math.abs(level * 3 + 1) % ATMOSPHERIC_WALL_WHISPERS.length];
}

/**
 * Atmospheric return messages after failure or displacement.
 * CRITICAL RULE: NEVER reveal the correct destruction sequence!
 */
const RETURN_ATMOSPHERE_MESSAGES: string[] = [
  'WE MISSED YOU.',
  'YOU TOOK YOUR TIME.',
  'STILL HERE.',
  'YOU KNOW WHAT TO DO.',
  'WE REMEMBER.',
  'AGAIN.',
];

export function pickReturnAtmosphereMessage(level: number, returnCount: number): string {
  return RETURN_ATMOSPHERE_MESSAGES[Math.abs(level + returnCount * 5) % RETURN_ATMOSPHERE_MESSAGES.length];
}

/**
 * Normalizes a room catalog entry according to the gradual escalation curve
 * so Levels 1–10 are 100% pure stress-relief destruction with zero horror exposition.
 */
export function getEscalatedRoomStory(entry: RoomCatalogEntry): string {
  const phase = getEscalationPhase(entry.level);
  if (phase === 'false_comfort') {
    const normalDescriptions: Record<number, string> = {
      1: 'A bright waiting room packed with furniture and electronics. Grab your bat and smash everything in sight.',
      2: 'A quiet parlor with a vintage radio, armchair, and tall standing mirror. Break it all to unlock the door.',
      3: 'An office breakroom with a humming fridge, vending machine, and microwave. Time to test the sledgehammer.',
      4: 'A cozy study with a tall grandfather clock and antique telephone. Clear the room at your own pace.',
      5: 'A wide pillared foyer with a sofa, lamps, and an old CRT television. Everything here is fair game.',
      6: 'A split study with bookshelves, a desk, and a standing fan. Smash through both sides.',
      7: 'A long hallway lined with mismatched household appliances. Tear down the corridor.',
      8: 'A paneled alcove room with a heavy wardrobe, dresser, and TV. Leave nothing standing.',
      9: 'A spacious game room with an arcade cabinet, stereo speakers, and vending machine.',
      10: 'A grand hall filled with appliances and furniture. Smash every last piece to move on.',
    };
    return normalDescriptions[entry.level] ?? entry.story;
  }
  if (entry.level === 99) {
    return 'The last ordinary room. Everything behind you feels strangely close.';
  }
  if (entry.level === 100) {
    return 'An empty, distorted chamber. No noise. No shadows. Only what you brought with you.';
  }
  return entry.story;
}
