import * as THREE from 'three';
import { AssetLibrary } from './assets';
import { WEAPONS, WeaponId } from './types';

export class WeaponViewModel {
  public readonly root = new THREE.Group();
  private readonly holder = new THREE.Group();
  private batGroup: THREE.Group;
  private hammerGroup: THREE.Group;
  private currentWeapon: WeaponId = 'bat';

  private swingTimer = 0;
  private swingDuration = 0.28;
  private impactFired = false;
  private swapAnim = 0;
  private bobTime = 0;
  private recoil = 0;

  private onImpactCallback: ((weapon: WeaponId) => void) | null = null;

  constructor(assets: AssetLibrary) {
    this.root.add(this.holder);

    // Subtle dedicated fill light on the camera so viewmodel silhouette stays readable even in dim corners
    const viewLight = new THREE.PointLight(0xfff1dc, 1.35, 3.2, 2);
    viewLight.position.set(0.25, 0.28, 0.15);
    this.root.add(viewLight);

    this.batGroup = assets.cloneModel('baseball_bat');
    this.batGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        (o as THREE.Mesh).castShadow = false;
        (o as THREE.Mesh).receiveShadow = false;
      }
    });
    this.batGroup.scale.setScalar(0.95);
    this.holder.add(this.batGroup);

    this.hammerGroup = assets.cloneModel('sledgehammer');
    this.hammerGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        (o as THREE.Mesh).castShadow = false;
        (o as THREE.Mesh).receiveShadow = false;
      }
    });
    this.hammerGroup.scale.setScalar(0.92);
    this.hammerGroup.visible = false;
    this.holder.add(this.hammerGroup);

    this.applyRestPose();
  }

  public getWeapon(): WeaponId {
    return this.currentWeapon;
  }

  public setWeapon(id: WeaponId): boolean {
    if (this.currentWeapon === id) return false;
    this.currentWeapon = id;
    this.batGroup.visible = id === 'bat';
    this.hammerGroup.visible = id === 'hammer';
    this.swapAnim = 1.0;
    this.swingTimer = 0;
    this.impactFired = true;
    return true;
  }

  public isSwinging(): boolean {
    return this.swingTimer > 0;
  }

  public triggerSwing(onImpact: (weapon: WeaponId) => void): boolean {
    if (this.swingTimer > 0) return false;
    const spec = WEAPONS[this.currentWeapon];
    this.swingDuration = spec.cooldown;
    this.swingTimer = spec.cooldown;
    this.impactFired = false;
    this.onImpactCallback = onImpact;
    return true;
  }

  public triggerHitRecoil(): void {
    this.recoil = 1.0;
  }

  private applyRestPose(): void {
    if (this.currentWeapon === 'bat') {
      this.holder.position.set(0.46, -0.74, -0.58);
      this.holder.rotation.set(-0.32, -0.28, 0.24);
    } else {
      this.holder.position.set(0.50, -0.82, -0.66);
      this.holder.rotation.set(-0.36, -0.42, 0.22);
    }
  }

  public update(dt: number, moveSpeed: number, isGrounded: boolean): void {
    if (moveSpeed > 0.25 && isGrounded) {
      this.bobTime += dt * (moveSpeed > 5.5 ? 11.5 : 8.2);
    } else {
      this.bobTime += dt * 1.4;
    }

    if (this.swapAnim > 0) {
      this.swapAnim = Math.max(0, this.swapAnim - dt * 5.2);
    }
    if (this.recoil > 0) {
      this.recoil = Math.max(0, this.recoil - dt * 9.0);
    }

    const spec = WEAPONS[this.currentWeapon];
    this.applyRestPose();

    const bobAmp = moveSpeed > 0.25 && isGrounded ? 0.022 : 0.005;
    this.holder.position.x += Math.cos(this.bobTime * 0.5) * bobAmp;
    this.holder.position.y += Math.abs(Math.sin(this.bobTime)) * bobAmp * 0.85;

    // Weapon swap lift-in
    if (this.swapAnim > 0) {
      const s = this.swapAnim * this.swapAnim;
      this.holder.position.y -= s * 0.34;
      this.holder.rotation.x -= s * 0.65;
    }

    // Active swing curve
    if (this.swingTimer > 0) {
      this.swingTimer = Math.max(0, this.swingTimer - dt);
      const elapsed = this.swingDuration - this.swingTimer;
      const p = elapsed / this.swingDuration;

      if (!this.impactFired && elapsed >= spec.impactDelay) {
        this.impactFired = true;
        this.onImpactCallback?.(this.currentWeapon);
      }

      if (this.currentWeapon === 'bat') {
        // Snappy horizontal windup -> whip-across strike -> recovery
        if (p < 0.22) {
          const t = p / 0.22;
          this.holder.position.x += t * 0.16;
          this.holder.position.z += t * 0.06;
          this.holder.rotation.z -= t * 0.55;
          this.holder.rotation.y -= t * 0.35;
        } else if (p < 0.56) {
          const t = (p - 0.22) / 0.34;
          const ease = 1 - Math.pow(1 - t, 3);
          this.holder.position.x += 0.16 - ease * 0.72;
          this.holder.position.y += Math.sin(ease * Math.PI) * 0.14;
          this.holder.position.z += 0.06 - Math.sin(ease * Math.PI) * 0.26;
          this.holder.rotation.x -= ease * 1.15;
          this.holder.rotation.z += -0.55 + ease * 1.75;
          this.holder.rotation.y += -0.35 + ease * 1.1;
        } else {
          const t = (p - 0.56) / 0.44;
          const ease = 1 - t;
          this.holder.position.x += -0.56 * ease;
          this.holder.rotation.x -= 1.15 * ease;
          this.holder.rotation.z += 1.2 * ease;
          this.holder.rotation.y += 0.75 * ease;
        }
      } else {
        // Heavy overhead-diagonal sledgehammer slam
        if (p < 0.26) {
          const t = p / 0.26;
          const ease = t * t;
          this.holder.position.y += ease * 0.36;
          this.holder.position.x += ease * 0.08;
          this.holder.position.z += ease * 0.12;
          this.holder.rotation.x += ease * 0.75;
          this.holder.rotation.z -= ease * 0.35;
        } else if (p < 0.52) {
          const t = (p - 0.26) / 0.26;
          const ease = t * t * (3 - 2 * t);
          this.holder.position.y += 0.36 - ease * 0.56;
          this.holder.position.x += 0.08 - ease * 0.38;
          this.holder.position.z += 0.12 - ease * 0.42;
          this.holder.rotation.x += 0.75 - ease * 2.25;
          this.holder.rotation.z += -0.35 + ease * 0.85;
        } else {
          const t = (p - 0.52) / 0.48;
          const ease = 1 - t;
          this.holder.position.y += -0.20 * ease;
          this.holder.position.x += -0.30 * ease;
          this.holder.position.z += -0.30 * ease;
          this.holder.rotation.x += -1.50 * ease;
          this.holder.rotation.z += 0.50 * ease;
        }
      }
    }

    // Impact bounce-back recoil
    if (this.recoil > 0) {
      this.holder.position.z += this.recoil * 0.08;
      this.holder.rotation.x += this.recoil * 0.22;
    }
  }
}
