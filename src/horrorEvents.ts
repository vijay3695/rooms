import * as THREE from 'three';
import { AudioSystem } from './audio';
import { CRYPTIC_TERMINAL_MESSAGES } from './lore';
import { BreakableProp, BuiltRoom } from './roomBuilder';
import { HudController } from './ui';

export interface HorrorEventContext {
  room: BuiltRoom;
  playerPos: THREE.Vector3;
  cameraForward: THREE.Vector3;
  audio: AudioSystem;
  hud: HudController;
  triggerPowerOutage: (duration: number) => void;
  onRareEvent: () => void;
  onSecretRevealed: () => void;
}

type RandomEventId =
  | 'distant_footsteps'
  | 'power_outage'
  | 'phantom_phone'
  | 'wall_scratch'
  | 'pa_announcement'
  | 'furniture_shift'
  | 'dynamic_silence'
  | 'distant_door_slam';

export class HorrorEventSystem {
  private eventCooldown = 9.0;
  private lastEventId: RandomEventId | null = null;
  private movingFootstepTimer = 0;
  private footstepStart = new THREE.Vector3();
  private footstepEnd = new THREE.Vector3();
  private footstepStepIdx = 0;

  public resetForRoom(level: number): void {
    // Slightly more frequent atmospheric anomalies deeper in the Backrooms
    this.eventCooldown = level === 100 ? 12.0 : Math.max(5.5, 11.5 - level * 0.05);
    this.movingFootstepTimer = 0;
  }

  /**
   * Probabilistic destruction-triggered horror events.
   * Not every object triggers an event to preserve unpredictability.
   */
  public onPropDestroyed(
    prop: BreakableProp,
    heavy: boolean,
    ctx: HorrorEventContext,
  ): void {
    const level = ctx.room.spec.level;
    const pos = prop.basePos.clone().add(new THREE.Vector3(0, 1.0, 0));

    // Levels 1–10 (False Comfort) & Room 100 (Silent Memory Trial): ZERO horror anomalies
    if (level <= 10 || level === 100) return;

    // Guaranteed secret reveal if this wardrobe hides a collectible!
    if (prop.kind === 'wardrobe' && prop.hidesSecret && ctx.room.collectible && !ctx.room.collectible.revealed) {
      ctx.room.collectible.revealed = true;
      ctx.room.collectible.mesh.visible = true;
      ctx.room.collectible.light.intensity = 1.6;
      ctx.audio.playSpatial('observer_presence', pos, { volume: 0.72 });
      ctx.hud.showWhisper('something was tucked behind the wardrobe...', 3.2);
      ctx.onSecretRevealed();
      return;
    }

    // Levels 11-20: very subtle, rare anomalies only
    const intensityScale = level <= 20 ? 0.25 : level <= 40 ? 0.65 : 1.0;

    // Destruction-to-silence contrast: heavy sledgehammer shatter occasionally cuts all ambience!
    if (heavy && Math.random() < 0.14 * intensityScale) {
      const distantPos = new THREE.Vector3(
        pos.x + (Math.random() < 0.5 ? -8 : 8),
        1.6,
        pos.z - 6,
      );
      ctx.audio.triggerDynamicSilence(4.0, distantPos);
      ctx.hud.showWhisper('...the fluorescent hum just stopped.', 2.8);
      return;
    }

    const roll = Math.random();
    if ((prop.kind === 'tv' || prop.kind === 'crt_tv') && roll < 0.35 * intensityScale) {
      ctx.audio.playSpatial('observer_presence', pos, { volume: 0.65 });
      ctx.hud.flashScreen(
        'radial-gradient(circle, rgba(160,220,210,0.20) 0%, rgba(4,10,9,0.65) 100%)',
        0.34,
      );
      ctx.hud.showWhisper('for a split second, the broken screen showed you from behind...', 3.0);
      ctx.onRareEvent();
    } else if (prop.kind === 'mirror' && roll < 0.42 * intensityScale) {
      ctx.audio.playSpatial('ghost_whisper', pos, { volume: 0.72 });
      ctx.hud.flashScreen(
        'radial-gradient(circle, rgba(210,235,240,0.22) 0%, rgba(6,8,10,0.62) 100%)',
        0.32,
      );
      ctx.hud.showWhisper('your reflection didn’t swing when you did...', 3.0);
      ctx.onRareEvent();
    } else if (prop.kind === 'telephone' && roll < 0.48 * intensityScale) {
      const wallPos = new THREE.Vector3(
        (Math.random() < 0.5 ? -1 : 1) * (ctx.room.spec.width * 0.5 + 1.2),
        1.5,
        pos.z,
      );
      setTimeout(() => {
        ctx.audio.playSpatial('horror_phone_ring', wallPos, { volume: 0.75, occluded: true });
      }, 450);
      ctx.hud.showWhisper('another telephone is ringing inside the wall...', 3.0);
      ctx.onRareEvent();
    } else if (prop.kind === 'fridge' && roll < 0.48 * intensityScale) {
      ctx.audio.playSpatial('horror_breath', pos, { volume: 0.80, refDistance: 2.0 });
      ctx.hud.showWhisper('something cold exhaled from inside...', 3.0);
      ctx.onRareEvent();
    } else if ((prop.kind === 'computer' || prop.kind === 'lab_console') && roll < 0.42 * intensityScale) {
      const msg =
        CRYPTIC_TERMINAL_MESSAGES[
          Math.floor(Math.random() * CRYPTIC_TERMINAL_MESSAGES.length)
        ];
      ctx.audio.playSpatial('horror_pa_static', pos, { volume: 0.50 });
      ctx.hud.showWhisper(msg.toLowerCase(), 3.2);
      ctx.onRareEvent();
    } else if (prop.kind === 'wall_clock' && roll < 0.55 * intensityScale) {
      for (const other of ctx.room.props) {
        if (other.kind === 'wall_clock') other.clockStopped = true;
      }
      ctx.audio.triggerDynamicSilence(2.8);
      ctx.hud.showWhisper('every ticking sound stopped at once...', 2.8);
      ctx.onRareEvent();
    }
  }

  public update(dt: number, ctx: HorrorEventContext): void {
    const level = ctx.room.spec.level;
    // Levels 1-10 (False Comfort) and Room 100 (Silent Memory Trial): no random horror events
    if (level <= 10 || level === 100) return;

    // Update spatial moving footsteps behind wall (left-to-right headphone pan!)
    if (this.movingFootstepTimer > 0) {
      this.movingFootstepTimer -= dt;
      const elapsed = 2.8 - this.movingFootstepTimer;
      const stepIdx = Math.floor(elapsed / 0.68);
      if (stepIdx > this.footstepStepIdx && stepIdx <= 4) {
        this.footstepStepIdx = stepIdx;
        const t = stepIdx / 4;
        const stepPos = new THREE.Vector3().lerpVectors(this.footstepStart, this.footstepEnd, t);
        ctx.audio.playSpatial('horror_footsteps', stepPos, {
          volume: 0.68,
          occluded: true,
          pitchJitter: 0.08,
        });
      }
    }

    this.eventCooldown -= dt;
    if (this.eventCooldown > 0) return;

    const progress = (level - 1) / 99;
    this.eventCooldown =
      (level <= 20 ? 18.0 : Math.max(8.0, 15.0 - progress * 5.0)) + Math.random() * 6.5;

    // Pick a weighted random atmospheric event (avoiding immediate repeat)
    const pool: { id: RandomEventId; weight: number }[] = [
      { id: 'distant_footsteps', weight: 22 },
      { id: 'wall_scratch', weight: 20 },
      { id: 'distant_door_slam', weight: 16 },
      { id: 'phantom_phone', weight: 12 },
      { id: 'power_outage', weight: 10 },
      { id: 'furniture_shift', weight: 9 },
      { id: 'pa_announcement', weight: ctx.room.spec.level >= 15 ? 8 : 2 },
      { id: 'dynamic_silence', weight: 8 },
    ];
    const filtered = pool.filter((e) => e.id !== this.lastEventId);
    const totalW = filtered.reduce((s, e) => s + e.weight, 0);
    let r = Math.random() * totalW;
    let chosen: RandomEventId = 'distant_footsteps';
    for (const item of filtered) {
      r -= item.weight;
      if (r <= 0) {
        chosen = item.id;
        break;
      }
    }
    this.lastEventId = chosen;
    this.executeRandomEvent(chosen, ctx);
  }

  private executeRandomEvent(id: RandomEventId, ctx: HorrorEventContext): void {
    const hw = ctx.room.spec.width * 0.5;
    const hd = ctx.room.spec.depth * 0.5;
    const side = Math.random() < 0.5 ? -1 : 1;

    switch (id) {
      case 'distant_footsteps': {
        // Pan footsteps smoothly from left to right behind the north or side wall
        this.footstepStart.set(-hw * 0.85, 1.1, -hd - 1.4);
        this.footstepEnd.set(hw * 0.85, 1.1, -hd - 1.4);
        if (Math.random() < 0.5) {
          const tmp = this.footstepStart.clone();
          this.footstepStart.copy(this.footstepEnd);
          this.footstepEnd.copy(tmp);
        }
        this.movingFootstepTimer = 2.8;
        this.footstepStepIdx = 0;
        ctx.audio.playSpatial('horror_footsteps', this.footstepStart, {
          volume: 0.65,
          occluded: true,
        });
        break;
      }
      case 'wall_scratch': {
        const scratchPos = new THREE.Vector3(
          side * (hw + 0.8),
          1.4,
          ctx.playerPos.z + (Math.random() - 0.5) * 4.0,
        );
        ctx.audio.playSpatial('horror_scratch', scratchPos, { volume: 0.68, occluded: true });
        break;
      }
      case 'distant_door_slam': {
        const slamPos = new THREE.Vector3(
          side * (hw + 3.5),
          1.5,
          -hd - 2.5,
        );
        ctx.audio.playSpatial('horror_distant_bang', slamPos, { volume: 0.72, occluded: true });
        break;
      }
      case 'phantom_phone': {
        const phonePos = new THREE.Vector3(
          side * (hw + 1.1),
          1.5,
          (Math.random() - 0.5) * hd,
        );
        ctx.audio.playSpatial('horror_phone_ring', phonePos, { volume: 0.65, occluded: true });
        break;
      }
      case 'power_outage': {
        ctx.triggerPowerOutage(3.6 + Math.random() * 1.8);
        ctx.audio.play('observer_presence', 0.45, 0.06);
        ctx.hud.showWhisper('the overhead ballasts cut out...', 2.6);
        ctx.onRareEvent();
        break;
      }
      case 'furniture_shift': {
        // Subtly rotate/shift an unbroken prop behind the player's back
        const behindProps = ctx.room.props.filter((p) => {
          if (p.destroyed) return false;
          const toProp = p.basePos.clone().sub(ctx.playerPos).normalize();
          return toProp.dot(ctx.cameraForward) < -0.2;
        });
        if (behindProps.length > 0) {
          const target = behindProps[Math.floor(Math.random() * behindProps.length)];
          target.baseRotY += (Math.random() < 0.5 ? 1 : -1) * 0.42;
          target.root.rotation.y = target.baseRotY;
          ctx.audio.playSpatial('ambient_creak', target.basePos, { volume: 0.55 });
          ctx.onRareEvent();
        }
        break;
      }
      case 'pa_announcement': {
        const paPos = new THREE.Vector3(0, ctx.room.spec.height - 0.2, -hd * 0.5);
        ctx.audio.playSpatial('horror_pa_static', paPos, { volume: 0.64 });
        const msg =
          CRYPTIC_TERMINAL_MESSAGES[
            Math.floor(Math.random() * CRYPTIC_TERMINAL_MESSAGES.length)
          ];
        ctx.hud.showWhisper(msg.toLowerCase(), 3.6);
        ctx.onRareEvent();
        break;
      }
      case 'dynamic_silence': {
        const distantPos = new THREE.Vector3(
          side * (hw + 2.5),
          1.5,
          -hd - 1.5,
        );
        ctx.audio.triggerDynamicSilence(4.5, distantPos);
        ctx.onRareEvent();
        break;
      }
    }
  }
}
