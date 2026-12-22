import { PROP_CATALOG, PropKind, RoomSpec } from './types';

export type SequenceEvalResult =
  | { outcome: 'correct_step'; stepIndex: number; totalSteps: number; completed: boolean; propLabel: string }
  | { outcome: 'wrong_order'; destroyedLabel: string; expectedLabel: string }
  | { outcome: 'forbidden'; destroyedLabel: string }
  | { outcome: 'optional'; propLabel: string }
  | { outcome: 'already_done' };

/**
 * Dedicated destruction sequence-recognition system per room.
 * Tracks required destruction order, optional objects, forbidden objects, and sequence completion.
 */
export class DestructionSequenceSystem {
  private requiredSequence: PropKind[] = [];
  private forbiddenSet = new Set<PropKind>();
  private stepIndex = 0;
  private completed = false;
  private failed = false;

  public resetForRoom(spec: RoomSpec): void {
    this.requiredSequence = [...spec.requiredSequence];
    this.forbiddenSet = new Set(spec.forbiddenKinds);
    this.stepIndex = 0;
    this.completed = this.requiredSequence.length === 0;
    this.failed = false;
  }

  public getStepIndex(): number {
    return this.stepIndex;
  }

  public getTotalSteps(): number {
    return this.requiredSequence.length;
  }

  public isCompleted(): boolean {
    return this.completed;
  }

  public isFailed(): boolean {
    return this.failed;
  }

  public getNextRequiredKind(): PropKind | null {
    if (this.completed || this.stepIndex >= this.requiredSequence.length) return null;
    return this.requiredSequence[this.stepIndex];
  }

  public isForbidden(kind: PropKind): boolean {
    return this.forbiddenSet.has(kind);
  }

  /**
   * Returns true if destroying `kind` right now would violate the puzzle
   * (used to protect player from accidental Sledgehammer AOE splash on wrong/forbidden props).
   */
  public wouldViolateSequence(kind: PropKind): boolean {
    if (this.completed || this.failed) return false;
    if (this.forbiddenSet.has(kind)) return true;
    const expected = this.requiredSequence[this.stepIndex];
    if (kind === expected) return false;
    // Check if kind is a future required step
    for (let i = this.stepIndex + 1; i < this.requiredSequence.length; i++) {
      if (this.requiredSequence[i] === kind) return true;
    }
    return false;
  }

  public evaluateDestruction(kind: PropKind): SequenceEvalResult {
    if (this.completed || this.failed) {
      return { outcome: 'already_done' };
    }

    const destroyedLabel = PROP_CATALOG[kind].shortName;

    // 1. Forbidden object check
    if (this.forbiddenSet.has(kind)) {
      this.failed = true;
      return { outcome: 'forbidden', destroyedLabel };
    }

    // 2. Check if this is the exact next required step
    const expected = this.requiredSequence[this.stepIndex];
    if (kind === expected) {
      this.stepIndex++;
      if (this.stepIndex >= this.requiredSequence.length) {
        this.completed = true;
      }
      return {
        outcome: 'correct_step',
        stepIndex: this.stepIndex,
        totalSteps: this.requiredSequence.length,
        completed: this.completed,
        propLabel: destroyedLabel,
      };
    }

    // 3. Check if this is a future required object destroyed out of order
    for (let i = this.stepIndex + 1; i < this.requiredSequence.length; i++) {
      if (this.requiredSequence[i] === kind) {
        this.failed = true;
        return {
          outcome: 'wrong_order',
          destroyedLabel,
          expectedLabel: PROP_CATALOG[expected].shortName,
        };
      }
    }

    // 4. Optional object — safe to smash!
    return { outcome: 'optional', propLabel: destroyedLabel };
  }
}
