import { PlayerHistoryLedger, RoomHistoryEntry } from './historyLedger';
import { PROP_CATALOG, PropKind, WeaponId } from './types';

export interface MemoryTrialQuestion {
  id: string;
  promptText: string;
  answerKind: PropKind;
  distractorKinds: PropKind[];
  sourceLevel: number | null; // null only if fallback environmental question
  isFallback: boolean;
  trialMode?: 'prop' | 'weapon';
  answerWeapon?: WeaponId;
}

const ORDINAL_WORDS = ['FIRST', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH'];

const FALLBACK_PROP_POOL: PropKind[] = [
  'crt_tv',
  'fridge',
  'mirror',
  'wall_clock',
  'telephone',
  'radio',
  'lamp',
  'chair',
  'bookshelf',
  'dresser',
  'coffee_table',
  'computer',
];

function pickDistractors(
  answerKind: PropKind,
  preferredPool: PropKind[],
  count: number,
  seed: number,
): PropKind[] {
  const result: PropKind[] = [];
  const used = new Set<PropKind>([answerKind]);

  // First prefer real props from the player's history / same room
  for (let i = 0; i < preferredPool.length && result.length < count; i++) {
    const k = preferredPool[(i + seed) % preferredPool.length];
    if (!used.has(k)) {
      used.add(k);
      result.push(k);
    }
  }
  // Fill any remaining slots from fallback pool
  for (let i = 0; i < FALLBACK_PROP_POOL.length && result.length < count; i++) {
    const k = FALLBACK_PROP_POOL[(i + seed * 3) % FALLBACK_PROP_POOL.length];
    if (!used.has(k)) {
      used.add(k);
      result.push(k);
    }
  }
  return result;
}

/**
 * Room 100 — THE MEMORY TRIAL ENGINE
 * Generates 4 escalating questions strictly from REAL recorded player history.
 * Never fabricates past player actions. If insufficient history exists (e.g., player jumped
 * directly to Room 100 in testing), falls back to honest solvable observation questions.
 */
export class Room100MemoryTrial {
  private questions: MemoryTrialQuestion[] = [];
  private currentIndex = 0;
  private completed = false;

  public reset(ledger: PlayerHistoryLedger, resumeIndex = 0): void {
    this.questions = this.buildQuestionsFromHistory(ledger);
    this.currentIndex = Math.max(0, Math.min(resumeIndex, this.questions.length));
    this.completed = this.currentIndex >= this.questions.length;
  }

  public getCurrentQuestion(): MemoryTrialQuestion | null {
    if (this.completed || this.currentIndex >= this.questions.length) return null;
    return this.questions[this.currentIndex];
  }

  public getCurrentIndex(): number {
    return this.currentIndex;
  }

  public getTotalTrials(): number {
    return this.questions.length;
  }

  public isCompleted(): boolean {
    return this.completed;
  }

  public evaluateAnswer(
    destroyedKind: PropKind,
    weaponUsed?: WeaponId,
  ): {
    correct: boolean;
    trialCompleted: boolean;
    allCompleted: boolean;
    sourceLevel: number | null;
  } {
    const q = this.getCurrentQuestion();
    if (!q) {
      return { correct: true, trialCompleted: true, allCompleted: true, sourceLevel: null };
    }

    const isCorrect =
      q.trialMode === 'weapon' && q.answerWeapon
        ? weaponUsed === q.answerWeapon
        : destroyedKind === q.answerKind;

    if (isCorrect) {
      this.currentIndex++;
      if (this.currentIndex >= this.questions.length) {
        this.completed = true;
      }
      return {
        correct: true,
        trialCompleted: true,
        allCompleted: this.completed,
        sourceLevel: q.sourceLevel,
      };
    }

    return {
      correct: false,
      trialCompleted: false,
      allCompleted: false,
      sourceLevel: q.sourceLevel,
    };
  }

  private buildQuestionsFromHistory(ledger: PlayerHistoryLedger): MemoryTrialQuestion[] {
    const rooms = ledger.getRoomsWithDestructionHistory(99);
    const allSeenKinds: PropKind[] = [];
    for (const r of rooms) {
      for (const d of r.destroyed) allSeenKinds.push(d.kind);
      for (const u of r.untouchedKinds) allSeenKinds.push(u);
    }

    const questions: MemoryTrialQuestion[] = [];
    const usedLevels = new Set<number>();

    const pickRoom = (predicate: (r: RoomHistoryEntry) => boolean, preferDeep: boolean): RoomHistoryEntry | null => {
      const candidates = rooms.filter((r) => !usedLevels.has(r.level) && predicate(r));
      if (candidates.length === 0) return null;
      const chosen = preferDeep
        ? candidates[candidates.length - 1]
        : candidates[Math.floor(candidates.length * 0.5)];
      usedLevels.add(chosen.level);
      return chosen;
    };

    // Trial 1: First object destroyed in an earlier room
    const r1 = pickRoom((r) => r.destroyed.length >= 1, false);
    if (r1) {
      const ans = r1.destroyed[0].kind;
      const roomKinds = [...r1.destroyed.map((d) => d.kind), ...r1.untouchedKinds, ...allSeenKinds];
      questions.push({
        id: `trial_first_${r1.level}`,
        promptText: `WHAT WAS THE FIRST THING\nYOU BROKE IN ROOM ${r1.level}?`,
        answerKind: ans,
        distractorKinds: pickDistractors(ans, roomKinds, 4, r1.level),
        sourceLevel: r1.level,
        isFallback: false,
      });
    }

    // Trial 2: Third (or second) object destroyed in a deeper room
    const r2 = pickRoom((r) => r.destroyed.length >= 3, true) ?? pickRoom((r) => r.destroyed.length >= 2, true);
    if (r2) {
      const idx = r2.destroyed.length >= 3 ? 2 : 1;
      const ans = r2.destroyed[idx].kind;
      const ord = ORDINAL_WORDS[idx] ?? `#${idx + 1}`;
      const roomKinds = [...r2.destroyed.map((d) => d.kind), ...r2.untouchedKinds, ...allSeenKinds];
      questions.push({
        id: `trial_nth_${r2.level}_${idx}`,
        promptText: `WHAT WAS THE ${ord} THING\nYOU BROKE IN ROOM ${r2.level}?`,
        answerKind: ans,
        distractorKinds: pickDistractors(ans, roomKinds, 4, r2.level + idx),
        sourceLevel: r2.level,
        isFallback: false,
      });
    }

    // Trial 3: Last object destroyed OR untouched object left standing
    const r3Untouched = pickRoom((r) => r.untouchedKinds.length >= 1, false);
    if (r3Untouched) {
      const ans = r3Untouched.untouchedKinds[0];
      const roomKinds = [...r3Untouched.destroyed.map((d) => d.kind), ...allSeenKinds];
      questions.push({
        id: `trial_untouched_${r3Untouched.level}`,
        promptText: `WHAT DID YOU LEAVE\nUNTOUCHED IN ROOM ${r3Untouched.level}?`,
        answerKind: ans,
        distractorKinds: pickDistractors(ans, roomKinds, 4, r3Untouched.level + 5),
        sourceLevel: r3Untouched.level,
        isFallback: false,
      });
    } else {
      const r3Last = pickRoom((r) => r.destroyed.length >= 2, false);
      if (r3Last) {
        const ans = r3Last.destroyed[r3Last.destroyed.length - 1].kind;
        const roomKinds = [...r3Last.destroyed.map((d) => d.kind), ...allSeenKinds];
        questions.push({
          id: `trial_last_${r3Last.level}`,
          promptText: `WHAT WAS THE LAST THING\nYOU BROKE IN ROOM ${r3Last.level}?`,
          answerKind: ans,
          distractorKinds: pickDistractors(ans, roomKinds, 4, r3Last.level + 9),
          sourceLevel: r3Last.level,
          isFallback: false,
        });
      }
    }

    // Trial 4: Deepest room memory or failed attempt recall
    const failed = ledger.getData().failedAttempts.find((f) => f.destroyed.length >= 1);
    const r4 = pickRoom((r) => r.destroyed.length >= 2, true);
    if (r4) {
      const idx = Math.min(r4.destroyed.length - 1, 2);
      const ans = r4.destroyed[idx].kind;
      const ord = ORDINAL_WORDS[idx] ?? `#${idx + 1}`;
      const roomKinds = [...r4.destroyed.map((d) => d.kind), ...r4.untouchedKinds, ...allSeenKinds];
      questions.push({
        id: `trial_deep_${r4.level}_${idx}`,
        promptText: `IN ROOM ${r4.level},\nWHAT WAS THE ${ord} OBJECT\nYOU SHATTERED?`,
        answerKind: ans,
        distractorKinds: pickDistractors(ans, roomKinds, 5, r4.level + 17),
        sourceLevel: r4.level,
        isFallback: false,
      });
    } else if (failed) {
      const ans = failed.destroyed[0].kind;
      questions.push({
        id: `trial_failed_${failed.level}`,
        promptText: `BEFORE ROOM ${failed.level} FOLDED,\nWHAT DID YOU BREAK FIRST?`,
        answerKind: ans,
        distractorKinds: pickDistractors(ans, allSeenKinds, 4, failed.level + 3),
        sourceLevel: failed.level,
        isFallback: false,
      });
    }

    // Trial 4b: Weapon-memory question (break the single mirror using the exact weapon you used / favor)
    const weaponRecRoom = rooms.find((r) => r.destroyed.length >= 1 && r.destroyed[0].weaponUsed);
    if (weaponRecRoom && weaponRecRoom.destroyed[0].weaponUsed) {
      const rec = weaponRecRoom.destroyed[0];
      questions.push({
        id: `trial_weapon_${weaponRecRoom.level}`,
        promptText: `HOW DID YOU BREAK THE\n${PROP_CATALOG[rec.kind].shortName} IN ROOM ${weaponRecRoom.level}?\nBREAK THE MIRROR WITH IT.`,
        answerKind: 'mirror',
        distractorKinds: [],
        sourceLevel: weaponRecRoom.level,
        isFallback: false,
        trialMode: 'weapon',
        answerWeapon: rec.weaponUsed,
      });
    } else {
      const pref = ledger.getPreferredWeapon();
      if (pref) {
        questions.push({
          id: 'trial_weapon_pref',
          promptText: 'WHICH ONE DO YOU\nREACH FOR FIRST?\nBREAK THE MIRROR WITH IT.',
          answerKind: 'mirror',
          distractorKinds: [],
          sourceLevel: null,
          isFallback: false,
          trialMode: 'weapon',
          answerWeapon: pref,
        });
      }
    }

    // If the player has < 3 real history questions (e.g. jumped directly to Room 100),
    // add honest, solvable riddle trials rather than fabricating false history!
    const fallbacks: Array<{ prompt: string; answer: PropKind; distractors: PropKind[] }> = [
      {
        prompt: 'YOU HAVE NO HISTORY HERE.\nPROVE YOU ARE AWAKE:\nBREAK WHAT WATCHES YOU.',
        answer: 'mirror',
        distractors: ['crt_tv', 'fridge', 'wall_clock', 'chair'],
      },
      {
        prompt: 'IT SHOWS YOU THE TIME\nYOU HAVE LOST.',
        answer: 'wall_clock',
        distractors: ['telephone', 'lamp', 'radio', 'dresser'],
      },
      {
        prompt: 'THE COLD THING REMEMBERS.',
        answer: 'fridge',
        distractors: ['crt_tv', 'bookshelf', 'coffee_table', 'mirror'],
      },
    ];

    let fbIdx = 0;
    while (questions.length < 3 && fbIdx < fallbacks.length) {
      const fb = fallbacks[fbIdx++];
      questions.push({
        id: `trial_fallback_${fbIdx}`,
        promptText: fb.prompt,
        answerKind: fb.answer,
        distractorKinds: fb.distractors,
        sourceLevel: null,
        isFallback: true,
      });
    }

    return questions;
  }

  public getAnswerLabel(): string {
    const q = this.getCurrentQuestion();
    return q ? PROP_CATALOG[q.answerKind].label : '';
  }
}
