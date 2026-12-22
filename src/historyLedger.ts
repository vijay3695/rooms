import { PROP_CATALOG, PropKind, WeaponId } from './types';

export interface DestroyedObjectRecord {
  objectId: string;
  kind: PropKind;
  label: string;
  orderIndex: number; // 1-based destruction order within the room
  weaponUsed: WeaponId;
  timestamp: number;
}

export interface RoomHistoryEntry {
  level: number;
  roomName: string;
  entryTimestamp: number;
  destroyed: DestroyedObjectRecord[];
  untouchedKinds: PropKind[];
  sequenceSuccess: boolean | null; // null if free-smash room
  attempts: number;
  deathsHere: number;
  displacedFromHere: number;
  completed: boolean;
}

export interface FailedAttemptRecord {
  level: number;
  timestamp: number;
  destroyed: DestroyedObjectRecord[];
  reason: string;
}

export interface DisplacementState {
  interruptedLevel: number;
  remainingRooms: number;
  visitedDisplacementRooms: number[];
  reason: 'random_displacement' | 'room100_memory_fail';
  targetHistoryLevel?: number;
  room100ResumeIndex?: number;
}

export interface PlayerHistoryLedgerData {
  schemaVersion: number;
  visitedLevels: number[];
  rooms: Record<string, RoomHistoryEntry>;
  failedAttempts: FailedAttemptRecord[];
  checkpoints: number[];
  totalDisplacements: number;
  weaponUsage: { bat: number; hammer: number };
  displacementState: DisplacementState | null;
}

const LEDGER_KEY = 'room_smash_100_history_ledger_v1';
const memLedgerFallback = new Map<string, string>();

function createEmptyLedger(): PlayerHistoryLedgerData {
  return {
    schemaVersion: 1,
    visitedLevels: [],
    rooms: {},
    failedAttempts: [],
    checkpoints: [1],
    totalDisplacements: 0,
    weaponUsage: { bat: 0, hammer: 0 },
    displacementState: null,
  };
}

function sanitizeLedger(raw: unknown): PlayerHistoryLedgerData {
  if (!raw || typeof raw !== 'object') return createEmptyLedger();
  const obj = raw as Record<string, unknown>;
  const empty = createEmptyLedger();

  const visitedLevels = Array.isArray(obj.visitedLevels)
    ? Array.from(
        new Set(
          obj.visitedLevels
            .filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 1 && n <= 100)
            .map((n) => Math.floor(n)),
        ),
      ).sort((a, b) => a - b)
    : [];

  const rooms: Record<string, RoomHistoryEntry> = {};
  if (obj.rooms && typeof obj.rooms === 'object') {
    for (const [k, v] of Object.entries(obj.rooms as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue;
      const r = v as Record<string, unknown>;
      const lvl = Number(k);
      if (!Number.isFinite(lvl) || lvl < 1 || lvl > 100) continue;
      const destroyed: DestroyedObjectRecord[] = Array.isArray(r.destroyed)
        ? r.destroyed
            .filter((d): d is DestroyedObjectRecord => {
              if (!d || typeof d !== 'object') return false;
              const rec = d as Record<string, unknown>;
              return (
                typeof rec.kind === 'string' &&
                rec.kind in PROP_CATALOG &&
                typeof rec.orderIndex === 'number'
              );
            })
            .slice(0, 40)
        : [];
      const untouchedKinds: PropKind[] = Array.isArray(r.untouchedKinds)
        ? r.untouchedKinds.filter((u): u is PropKind => typeof u === 'string' && u in PROP_CATALOG)
        : [];

      rooms[String(Math.floor(lvl))] = {
        level: Math.floor(lvl),
        roomName: typeof r.roomName === 'string' ? r.roomName : `ROOM ${Math.floor(lvl)}`,
        entryTimestamp: typeof r.entryTimestamp === 'number' ? r.entryTimestamp : Date.now(),
        destroyed,
        untouchedKinds,
        sequenceSuccess: typeof r.sequenceSuccess === 'boolean' ? r.sequenceSuccess : null,
        attempts: typeof r.attempts === 'number' && r.attempts > 0 ? Math.floor(r.attempts) : 1,
        deathsHere: typeof r.deathsHere === 'number' && r.deathsHere >= 0 ? Math.floor(r.deathsHere) : 0,
        displacedFromHere:
          typeof r.displacedFromHere === 'number' && r.displacedFromHere >= 0
            ? Math.floor(r.displacedFromHere)
            : 0,
        completed: Boolean(r.completed),
      };
    }
  }

  const failedAttempts: FailedAttemptRecord[] = Array.isArray(obj.failedAttempts)
    ? (obj.failedAttempts as FailedAttemptRecord[]).slice(-30)
    : [];

  const checkpoints = Array.isArray(obj.checkpoints)
    ? obj.checkpoints.filter((n): n is number => typeof n === 'number' && n >= 1 && n <= 100)
    : [1];

  const wu = obj.weaponUsage as Record<string, unknown> | undefined;
  const weaponUsage = {
    bat: typeof wu?.bat === 'number' && Number.isFinite(wu.bat) ? Math.max(0, Math.floor(wu.bat)) : 0,
    hammer:
      typeof wu?.hammer === 'number' && Number.isFinite(wu.hammer) ? Math.max(0, Math.floor(wu.hammer)) : 0,
  };

  let displacementState: DisplacementState | null = null;
  if (obj.displacementState && typeof obj.displacementState === 'object') {
    const ds = obj.displacementState as Record<string, unknown>;
    if (
      typeof ds.interruptedLevel === 'number' &&
      typeof ds.remainingRooms === 'number' &&
      ds.remainingRooms > 0
    ) {
      displacementState = {
        interruptedLevel: Math.max(1, Math.min(100, Math.floor(ds.interruptedLevel))),
        remainingRooms: Math.max(1, Math.min(5, Math.floor(ds.remainingRooms))),
        visitedDisplacementRooms: Array.isArray(ds.visitedDisplacementRooms)
          ? ds.visitedDisplacementRooms.filter((n): n is number => typeof n === 'number')
          : [],
        reason:
          ds.reason === 'room100_memory_fail' ? 'room100_memory_fail' : 'random_displacement',
        targetHistoryLevel:
          typeof ds.targetHistoryLevel === 'number' ? Math.floor(ds.targetHistoryLevel) : undefined,
        room100ResumeIndex:
          typeof ds.room100ResumeIndex === 'number' && Number.isFinite(ds.room100ResumeIndex)
            ? Math.max(0, Math.floor(ds.room100ResumeIndex))
            : undefined,
      };
    }
  }

  return {
    ...empty,
    visitedLevels,
    rooms,
    failedAttempts,
    checkpoints,
    totalDisplacements:
      typeof obj.totalDisplacements === 'number' ? Math.max(0, Math.floor(obj.totalDisplacements)) : 0,
    weaponUsage,
    displacementState,
  };
}

/**
 * Persistent player-history ledger.
 * Records real gameplay events (objects destroyed, exact order, weapon used,
 * untouched objects, failures, checkpoints, displacement) and never fabricates history.
 */
export class PlayerHistoryLedger {
  private data: PlayerHistoryLedgerData = createEmptyLedger();
  private currentAttemptDestroyed: DestroyedObjectRecord[] = [];
  private currentLevel = 1;
  private currentRoomName = '';
  private currentRoomPropKinds: PropKind[] = [];

  public async load(): Promise<void> {
    const storage = window.pillowfort?.storage;
    if (storage) {
      try {
        const res = await Promise.race([
          storage.get<PlayerHistoryLedgerData>(LEDGER_KEY, undefined),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 600)),
        ]);
        if (res) {
          this.data = sanitizeLedger(res);
          return;
        }
      } catch {
        // Fall through to localStorage
      }
    }
    try {
      const raw = window.localStorage.getItem(LEDGER_KEY);
      if (raw) {
        this.data = sanitizeLedger(JSON.parse(raw));
        return;
      }
    } catch {
      const raw = memLedgerFallback.get(LEDGER_KEY);
      if (raw) {
        this.data = sanitizeLedger(JSON.parse(raw));
        return;
      }
    }
    this.data = createEmptyLedger();
  }

  public async persist(): Promise<void> {
    const clean = sanitizeLedger(this.data);
    const storage = window.pillowfort?.storage;
    if (storage) {
      try {
        await storage.set(LEDGER_KEY, clean);
      } catch {
        // Continue to localStorage fallback
      }
    }
    const serialized = JSON.stringify(clean);
    try {
      window.localStorage.setItem(LEDGER_KEY, serialized);
    } catch {
      memLedgerFallback.set(LEDGER_KEY, serialized);
    }
  }

  public getData(): PlayerHistoryLedgerData {
    return this.data;
  }

  public resetForNewRun(): void {
    this.data = createEmptyLedger();
    this.currentAttemptDestroyed = [];
    void this.persist();
  }

  public recordRoomEntry(level: number, roomName: string, propKinds: PropKind[], isCheckpoint: boolean): void {
    this.currentLevel = level;
    this.currentRoomName = roomName;
    this.currentRoomPropKinds = [...propKinds];
    this.currentAttemptDestroyed = [];

    if (!this.data.visitedLevels.includes(level)) {
      this.data.visitedLevels.push(level);
      this.data.visitedLevels.sort((a, b) => a - b);
    }
    if (isCheckpoint && !this.data.checkpoints.includes(level)) {
      this.data.checkpoints.push(level);
      this.data.checkpoints.sort((a, b) => a - b);
    }

    const key = String(level);
    const existing = this.data.rooms[key];
    if (!existing) {
      this.data.rooms[key] = {
        level,
        roomName,
        entryTimestamp: Date.now(),
        destroyed: [],
        untouchedKinds: [...propKinds],
        sequenceSuccess: null,
        attempts: 1,
        deathsHere: 0,
        displacedFromHere: 0,
        completed: false,
      };
    } else {
      existing.attempts++;
      existing.entryTimestamp = Date.now();
    }
    void this.persist();
  }

  public recordObjectDestroyed(
    level: number,
    objectId: string,
    kind: PropKind,
    weaponUsed: WeaponId,
  ): void {
    if (level === 100) return; // Room 100 is the trial itself, not a source room
    const orderIndex = this.currentAttemptDestroyed.length + 1;
    const rec: DestroyedObjectRecord = {
      objectId,
      kind,
      label: PROP_CATALOG[kind].label,
      orderIndex,
      weaponUsed,
      timestamp: Date.now(),
    };
    this.currentAttemptDestroyed.push(rec);
    this.data.weaponUsage[weaponUsed] = (this.data.weaponUsage[weaponUsed] ?? 0) + 1;

    // Update live room entry so even mid-room saves/displacements remember real history
    const key = String(level);
    const entry = this.data.rooms[key];
    if (entry && !entry.completed) {
      entry.destroyed = [...this.currentAttemptDestroyed];
      const brokenSet = new Set(entry.destroyed.map((d) => d.kind));
      entry.untouchedKinds = this.currentRoomPropKinds.filter((k) => !brokenSet.has(k));
    }
  }

  public recordRoomCompleted(level: number, hadSequence: boolean): void {
    if (level === 100) return;
    const key = String(level);
    const brokenSet = new Set(this.currentAttemptDestroyed.map((d) => d.kind));
    const untouchedKinds = this.currentRoomPropKinds.filter((k) => !brokenSet.has(k));

    const prev = this.data.rooms[key];
    this.data.rooms[key] = {
      level,
      roomName: this.currentRoomName || prev?.roomName || `ROOM ${level}`,
      entryTimestamp: prev?.entryTimestamp ?? Date.now(),
      destroyed:
        this.currentAttemptDestroyed.length > 0
          ? [...this.currentAttemptDestroyed]
          : prev?.destroyed ?? [],
      untouchedKinds,
      sequenceSuccess: hadSequence ? true : prev?.sequenceSuccess ?? null,
      attempts: prev?.attempts ?? 1,
      deathsHere: prev?.deathsHere ?? 0,
      displacedFromHere: prev?.displacedFromHere ?? 0,
      completed: true,
    };
    void this.persist();
  }

  public recordRoomFailure(level: number, reason: string): void {
    const key = String(level);
    const entry = this.data.rooms[key];
    if (entry) {
      entry.deathsHere++;
      entry.sequenceSuccess = false;
    }
    if (this.currentAttemptDestroyed.length > 0) {
      this.data.failedAttempts.push({
        level,
        timestamp: Date.now(),
        destroyed: [...this.currentAttemptDestroyed],
        reason,
      });
      if (this.data.failedAttempts.length > 30) {
        this.data.failedAttempts.shift();
      }
    }
    void this.persist();
  }

  public setDisplacementState(state: DisplacementState | null): void {
    if (state && !this.data.displacementState) {
      this.data.totalDisplacements++;
      const key = String(state.interruptedLevel);
      if (this.data.rooms[key]) {
        this.data.rooms[key].displacedFromHere++;
      }
    }
    this.data.displacementState = state;
    void this.persist();
  }

  public getDisplacementState(): DisplacementState | null {
    return this.data.displacementState;
  }

  public getVisitedLevelsBefore(maxLevel: number): number[] {
    return this.data.visitedLevels.filter((l) => l < maxLevel && l >= 1);
  }

  public getRoomEntry(level: number): RoomHistoryEntry | null {
    return this.data.rooms[String(level)] ?? null;
  }

  public getRoomsWithDestructionHistory(maxLevel = 99): RoomHistoryEntry[] {
    return Object.values(this.data.rooms)
      .filter((r) => r.level <= maxLevel && r.destroyed.length > 0)
      .sort((a, b) => a.level - b.level);
  }

  public getPreferredWeapon(): WeaponId | null {
    const { bat, hammer } = this.data.weaponUsage;
    if (bat + hammer < 5) return null;
    if (hammer > bat * 1.35) return 'hammer';
    if (bat > hammer * 1.35) return 'bat';
    return null;
  }

  /**
   * Generates a real, grounded memory line for subtle wall messages in Levels 21–99.
   * Returns null if no genuine recorded history exists yet — NEVER fabricates!
   */
  public buildRealHistoryWallLine(currentLevel: number, seed: number): string | null {
    const eligible = this.getRoomsWithDestructionHistory(currentLevel - 1);
    if (eligible.length === 0) return null;

    const pick = eligible[Math.abs(seed) % eligible.length];
    const mode = Math.abs(seed) % 5;

    if (mode === 0 && pick.destroyed.length >= 1) {
      const first = pick.destroyed[0];
      return `IN ROOM ${pick.level}\nYOU BROKE THE ${PROP_CATALOG[first.kind].shortName} FIRST.`;
    }
    if (mode === 1 && pick.destroyed.length >= 3) {
      const third = pick.destroyed[2];
      return `ROOM ${pick.level}.\nTHE THIRD THING YOU BROKE WAS\nTHE ${PROP_CATALOG[third.kind].shortName}.`;
    }
    if (mode === 2 && pick.untouchedKinds.length > 0) {
      const left = pick.untouchedKinds[0];
      return `YOU LEFT THE ${PROP_CATALOG[left].shortName}\nSTANDING IN ROOM ${pick.level}.`;
    }
    if (mode === 3) {
      const pref = this.getPreferredWeapon();
      if (pref) {
        return pref === 'hammer'
          ? 'YOU PREFER THE HEAVY SWING.\nTHE WALLS HEAR IT COMING.'
          : 'YOU KEEP REACHING FOR THE BAT.\nIT STILL REMEMBERS YOUR GRIP.';
      }
    }
    const last = pick.destroyed[pick.destroyed.length - 1];
    return `WE REMEMBER ROOM ${pick.level}.\nTHE ${PROP_CATALOG[last.kind].shortName} WAS LAST.`;
  }
}
