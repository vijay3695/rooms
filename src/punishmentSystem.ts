import * as THREE from 'three';
import { AudioSystem } from './audio';
import { BuiltRoom } from './roomBuilder';
import { HudController } from './ui';

export interface PunishmentCallbacks {
  audio: AudioSystem;
  hud: HudController;
  triggerShake: (strength: number, duration: number) => void;
  onDeathComplete: (reason: string) => void;
  getPlayerPos: () => THREE.Vector3;
  setPlayerPos: (x: number, y: number, z: number) => void;
  setCameraRollOverride: (rollRad: number) => void;
  setCameraFovOverride: (fovDeg: number | null) => void;
  setControlLock: (locked: boolean) => void;
  triggerPowerOutage: (duration: number) => void;
}

const RUBIKS_DURATION = 7.4;

// Generous exploration allowance before idle punishment escalates
const IDLE_STAGE1_SEC = 58.0;
const IDLE_STAGE2_SEC = 78.0;
const IDLE_STAGE3_SEC = 94.0;

/**
 * Handles both:
 * 1. Wrong-Sequence Punishment: The Rubik's Cube Geometric Distortion & Death Sequence
 * 2. Idle Punishment: The Room Does Not Wait (3 escalating stages + wall pull & release)
 */
export class PunishmentSystem {
  // Rubik's Cube wrong-sequence punishment state
  private active = false;
  private countdown = 0;
  private reason = '';
  private groanCooldown = 0;
  private deathTriggered = false;
  private deathFadeTimer = 0;

  // Idle punishment state
  private idleTimer = 0;
  private idleStage: 0 | 1 | 2 | 3 = 0;
  private pullActive = false;
  private pullTimer = 0;
  private pullStartPos = new THREE.Vector3();
  private pullTargetWallPos = new THREE.Vector3();
  private idleStepCooldown = 0;

  public resetForRoom(): void {
    this.active = false;
    this.countdown = 0;
    this.reason = '';
    this.groanCooldown = 0;
    this.deathTriggered = false;
    this.deathFadeTimer = 0;

    this.idleTimer = 0;
    this.idleStage = 0;
    this.pullActive = false;
    this.pullTimer = 0;
    this.idleStepCooldown = 0;
  }

  public isPunishmentActive(): boolean {
    return this.active || this.deathTriggered;
  }

  public getCountdown(): number {
    return Math.max(0, this.countdown);
  }

  public getIdleStage(): number {
    return this.idleStage;
  }

  public isWallPullActive(): boolean {
    return this.pullActive;
  }

  /** Call when player makes meaningful puzzle progress (resets idle timer completely) */
  public notifyMeaningfulAction(fullReset = true): void {
    if (this.pullActive) return;
    if (fullReset) {
      this.idleTimer = 0;
      this.idleStage = 0;
    } else {
      // Exploring / smashing optional props gives extra breathing room
      this.idleTimer = Math.max(0, this.idleTimer - 14.0);
      if (this.idleTimer < IDLE_STAGE1_SEC) {
        this.idleStage = 0;
      }
    }
  }

  /** Starts the Rubik's Cube Distortion countdown (no explanatory UI — pure psychological dread) */
  public triggerWrongSequence(reason: string, cb: PunishmentCallbacks): void {
    if (this.active || this.deathTriggered) return;
    this.active = true;
    this.countdown = RUBIKS_DURATION;
    this.reason = reason;
    this.groanCooldown = 0.6;
    this.deathTriggered = false;
    this.deathFadeTimer = 0;

    cb.audio.playSequenceError();
    cb.triggerShake(0.024, 0.35);
    cb.hud.flashScreen(
      'radial-gradient(circle, rgba(40,12,10,0.22) 0%, rgba(4,2,2,0.58) 100%)',
      0.45,
    );
  }

  /** Test/debug helper to jump straight to an idle punishment stage */
  public forceIdleStage(stage: 1 | 2 | 3, room: BuiltRoom, cb: PunishmentCallbacks): void {
    if (this.active || this.deathTriggered) return;
    if (stage === 1) {
      this.idleTimer = IDLE_STAGE1_SEC + 0.1;
      this.enterIdleStage1(room, cb);
    } else if (stage === 2) {
      this.idleTimer = IDLE_STAGE2_SEC + 0.1;
      this.enterIdleStage2(room, cb);
    } else {
      this.idleTimer = IDLE_STAGE3_SEC + 0.1;
      this.enterIdleStage3(room, cb);
    }
  }

  public update(dt: number, room: BuiltRoom, cb: PunishmentCallbacks): void {
    // -----------------------------------------------------------------------
    // 1. DEATH FADE TRANSITION (after Rubik's Cube countdown hits zero)
    // -----------------------------------------------------------------------
    if (this.deathTriggered) {
      this.deathFadeTimer -= dt;
      cb.setCameraRollOverride(Math.sin(this.deathFadeTimer * 9) * 0.42);
      cb.setCameraFovOverride(96);
      if (this.deathFadeTimer <= 0) {
        this.deathTriggered = false;
        this.active = false;
        cb.setCameraRollOverride(0);
        cb.setCameraFovOverride(null);
        cb.setControlLock(false);
        cb.hud.hidePunishmentCountdown();
        cb.onDeathComplete(this.reason);
      }
      return;
    }

    // -----------------------------------------------------------------------
    // 2. ACTIVE RUBIK'S CUBE DISTORTION COUNTDOWN
    // -----------------------------------------------------------------------
    if (this.active) {
      this.countdown = Math.max(0, this.countdown - dt);
      const elapsed = RUBIKS_DURATION - this.countdown;
      const p = Math.min(1, elapsed / RUBIKS_DURATION); // 0 -> 1

      // Only show stark numeric countdown once architectural folding begins (Stage 3)
      if (p > 0.35) {
        cb.hud.updatePunishmentCountdown(this.countdown, '');
      }

      // Lights flicker intensely and shift crimson as distortion escalates
      for (const f of room.fixtures) {
        if (p > 0.12) {
          const strobe = Math.sin(elapsed * (18 + p * 46)) > (p > 0.6 ? 0.1 : -0.2);
          f.panelMat.emissive.setHex(p > 0.55 ? 0xd93828 : room.spec.theme.fluorescentColor);
          f.panelMat.emissiveIntensity = strobe ? f.baseEmissive * (0.4 + p * 1.1) : 0.04;
          if (f.light) {
            f.light.color.setHex(p > 0.55 ? 0xe04230 : room.spec.theme.fluorescentColor);
            f.light.intensity = strobe ? f.baseLightIntensity * (0.35 + p * 0.9) : 0.2;
          }
        }
      }

      // Continuous vibration & cinematic camera roll / FOV warp
      const shakeAmt = 0.008 + p * p * 0.085;
      cb.triggerShake(shakeAmt, 0.12);
      const roll = p > 0.25 ? Math.sin(elapsed * 2.4) * (p - 0.25) * 0.34 : 0;
      cb.setCameraRollOverride(roll);
      cb.setCameraFovOverride(p > 0.2 ? 72 + (p - 0.2) * 26 : null);

      // Spatially moving structural groans, metal sliding, concrete cracking
      this.groanCooldown -= dt;
      if (this.groanCooldown <= 0) {
        this.groanCooldown = Math.max(0.45, 1.35 - p * 0.85);
        const angle = elapsed * 2.1;
        const dist = 3.5;
        const pPos = cb.getPlayerPos();
        const soundPos = new THREE.Vector3(
          pPos.x + Math.cos(angle) * dist,
          1.8 + Math.sin(angle * 0.7) * 1.1,
          pPos.z + Math.sin(angle) * dist,
        );
        cb.audio.playRubiksGroan(0.4 + p * 0.6, soundPos);
      }

      // RUBIK'S CUBE GEOMETRIC TRANSFORMATION:
      const slices = room.rubiksSlices;
      if (p > 0.18 && slices.length > 0) {
        const geoT = Math.min(1, (p - 0.18) / 0.82);
        const ease = geoT * geoT * (3 - 2 * geoT);

        for (let i = 0; i < slices.length; i++) {
          const sl = slices[i];
          const phaseOffset = i * 0.14;
          const localT = Math.max(0, Math.min(1, (ease - phaseOffset * 0.25) / (1 - phaseOffset * 0.15)));
          const angle = localT * (Math.PI * 0.5) * sl.dir;

          if (sl.axis === 'y') {
            sl.group.rotation.y = angle;
            sl.group.position.y = sl.basePos.y + Math.sin(localT * Math.PI) * 0.42 * sl.dir;
          } else if (sl.axis === 'x') {
            sl.group.rotation.x = angle * 0.85;
            sl.group.position.x = sl.basePos.x + Math.sin(localT * Math.PI) * 0.55 * sl.dir;
          } else {
            sl.group.rotation.z = angle * 0.85;
            sl.group.position.z = sl.basePos.z + Math.sin(localT * Math.PI) * 0.55 * sl.dir;
          }
        }
      }

      // Furniture vibrates, slides, and tilts as geometry collapses
      if (p > 0.22) {
        const fT = (p - 0.22) / 0.78;
        for (const prop of room.props) {
          if (prop.destroyed) continue;
          const jitter = fT * 0.22;
          prop.root.position.set(
            prop.basePos.x + Math.sin(elapsed * 9 + prop.id) * jitter,
            Math.max(0, Math.sin(elapsed * 4 + prop.id * 1.7) * fT * 0.45),
            prop.basePos.z + Math.cos(elapsed * 8 + prop.id) * jitter,
          );
          prop.root.rotation.x = Math.sin(elapsed * 3.5 + prop.id) * fT * 0.55;
          prop.root.rotation.z = Math.cos(elapsed * 3.1 + prop.id) * fT * 0.55;
        }
      }

      // Countdown hits zero -> Silent blackout transition (no ordinary game-over screen!)
      if (this.countdown <= 0) {
        this.deathTriggered = true;
        this.deathFadeTimer = 1.65;
        cb.setControlLock(true);
        cb.audio.playDeathCutoff();
        cb.triggerShake(0.14, 0.85);
        cb.hud.flashScreen('rgba(0,0,0,0.99)', 1.75);
      }
      return;
    }

    // -----------------------------------------------------------------------
    // 3. IDLE PUNISHMENT — ONLY AFTER LEVEL 10 (never in False Comfort or Room 100)
    // -----------------------------------------------------------------------
    if (room.doorOpening || room.spec.level <= 10 || room.spec.level === 100) {
      return;
    }

    // Stage 3 active wall pull animation
    if (this.pullActive) {
      this.pullTimer += dt;
      const totalDur = 3.1;
      const t = Math.min(1, this.pullTimer / totalDur);

      if (t < 0.58) {
        // Pulled inexorably toward the nearest wall
        const pullT = t / 0.58;
        const ease = pullT * pullT;
        const nx = THREE.MathUtils.lerp(this.pullStartPos.x, this.pullTargetWallPos.x, ease);
        const nz = THREE.MathUtils.lerp(this.pullStartPos.z, this.pullTargetWallPos.z, ease);
        cb.setPlayerPos(nx, 0, nz);
        cb.setCameraRollOverride(Math.sin(pullT * Math.PI * 3) * 0.28 * ease);
        cb.setCameraFovOverride(72 + ease * 32);
        cb.triggerShake(0.03 + ease * 0.06, 0.1);
      } else if (t < 0.78) {
        // Momentarily swallowed by the wall surface (spatial distortion)
        cb.hud.flashScreen(
          'radial-gradient(circle, rgba(16,18,14,0.94) 0%, rgba(2,3,2,0.99) 100%)',
          0.55,
        );
        cb.setCameraFovOverride(104);
        cb.setCameraRollOverride(0.32);
      } else {
        // Thrown back toward center of the room!
        const releaseT = (t - 0.78) / 0.22;
        const nx = THREE.MathUtils.lerp(this.pullTargetWallPos.x, 0, releaseT);
        const nz = THREE.MathUtils.lerp(this.pullTargetWallPos.z, 0, releaseT);
        cb.setPlayerPos(nx, Math.sin(releaseT * Math.PI) * 0.45, nz);
        cb.setCameraRollOverride((1 - releaseT) * 0.24);
        cb.setCameraFovOverride(72 + (1 - releaseT) * 20);
      }

      if (t >= 1) {
        this.pullActive = false;
        this.idleTimer = 0;
        this.idleStage = 0;
        cb.setCameraRollOverride(0);
        cb.setCameraFovOverride(null);
        cb.setControlLock(false);
        cb.hud.showWhisper('the wall spat you back out. do not keep it waiting.', 3.8);
      }
      return;
    }

    this.idleTimer += dt;

    if (this.idleStage === 0 && this.idleTimer >= IDLE_STAGE1_SEC) {
      this.enterIdleStage1(room, cb);
    } else if (this.idleStage === 1 && this.idleTimer >= IDLE_STAGE2_SEC) {
      this.enterIdleStage2(room, cb);
    } else if (this.idleStage === 2 && this.idleTimer >= IDLE_STAGE3_SEC) {
      this.enterIdleStage3(room, cb);
    }

    // Ongoing stage 1 & 2 audio tension
    if (this.idleStage >= 1) {
      this.idleStepCooldown -= dt;
      if (this.idleStepCooldown <= 0) {
        this.idleStepCooldown = this.idleStage === 2 ? 1.4 : 2.8;
        const pPos = cb.getPlayerPos();
        const angle = this.idleTimer * 1.3;
        const sPos = new THREE.Vector3(
          pPos.x + Math.cos(angle) * 4.5,
          1.4,
          pPos.z + Math.sin(angle) * 4.5,
        );
        cb.audio.playSpatial(
          this.idleStage === 2 ? 'horror_scratch' : 'horror_footsteps',
          sPos,
          { volume: this.idleStage === 2 ? 0.78 : 0.62, occluded: true },
        );
      }
    }
  }

  private enterIdleStage1(room: BuiltRoom, cb: PunishmentCallbacks): void {
    this.idleStage = 1;
    this.idleStepCooldown = 0.5;
    for (const f of room.fixtures) {
      f.flickerDuration = 2.8;
      f.flickerTimer = 2.8;
    }
    cb.audio.triggerDynamicSilence(3.0);
    cb.hud.showWhisper('the lights are flickering... something is pacing outside the walls.', 3.4);
  }

  private enterIdleStage2(_room: BuiltRoom, cb: PunishmentCallbacks): void {
    this.idleStage = 2;
    this.idleStepCooldown = 0.4;
    cb.triggerPowerOutage(14.0);
    cb.audio.playElectricalShutdown();
    cb.hud.showWhisper('the lights died. something is moving through the drywall...', 3.6);
  }

  private enterIdleStage3(room: BuiltRoom, cb: PunishmentCallbacks): void {
    this.idleStage = 3;
    this.pullActive = true;
    this.pullTimer = 0;
    const pPos = cb.getPlayerPos();
    this.pullStartPos.copy(pPos);

    // Pull toward whichever side wall is closer
    const hw = room.spec.width * 0.5 - 0.52;
    const wallX = pPos.x < 0 ? -hw : hw;
    this.pullTargetWallPos.set(wallX, 0, Math.max(-room.spec.depth * 0.35, Math.min(room.spec.depth * 0.35, pPos.z)));

    cb.setControlLock(true);
    cb.audio.playWallPullDistortion();
    cb.hud.showBanner('THE ROOM DOES NOT WAIT', 'SOMETHING GRABBED YOU', 2.8, true);
  }
}
