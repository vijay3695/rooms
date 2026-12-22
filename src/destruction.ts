import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { MaterialKind, PROP_CATALOG } from './types';
import { BreakableProp } from './roomBuilder';

interface DebrisChunk {
  mesh: THREE.Mesh;
  body: RAPIER.RigidBody;
  age: number;
  maxAge: number;
  baseScale: THREE.Vector3;
}

interface PooledParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  gravity: number;
  baseScale: number;
  isSmoke: boolean;
  active: boolean;
}

export class DestructionSystem {
  private readonly scene: THREE.Scene;
  private readonly world: RAPIER.World;
  private debris: DebrisChunk[] = [];
  private particlePool: PooledParticle[] = [];

  private readonly boxGeo: THREE.BufferGeometry;
  private readonly plankGeo: THREE.BufferGeometry;
  private readonly glassShardGeo: THREE.BufferGeometry;
  private readonly metalChunkGeo: THREE.BufferGeometry;
  private readonly particleGeo: THREE.BufferGeometry;
  private readonly matCache = new Map<number, THREE.MeshStandardMaterial>();

  private readonly MAX_DEBRIS = 78;
  private readonly PARTICLE_POOL_SIZE = 140;
  private particleCursor = 0;

  constructor(scene: THREE.Scene, world: RAPIER.World) {
    this.scene = scene;
    this.world = world;
    this.boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.plankGeo = new THREE.BoxGeometry(1.6, 0.28, 0.35);
    this.glassShardGeo = new THREE.TetrahedronGeometry(0.75, 0);
    this.metalChunkGeo = new THREE.DodecahedronGeometry(0.62, 0);
    this.particleGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);

    // Pre-allocate pooled particles to avoid GC spikes during rapid smashing
    for (let i = 0; i < this.PARTICLE_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particlePool.push({
        mesh,
        mat,
        vel: new THREE.Vector3(),
        age: 0,
        maxAge: 0.5,
        gravity: 9.8,
        baseScale: 1,
        isSmoke: false,
        active: false,
      });
    }
  }

  private getMaterial(colorHex: number, materialKind: MaterialKind): THREE.MeshStandardMaterial {
    const typeCode =
      materialKind === 'metal' ? 1 : materialKind === 'glass' ? 2 : materialKind === 'electronic' ? 3 : 0;
    const key = colorHex * 10 + typeCode;
    let mat = this.matCache.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: materialKind === 'glass' ? 0.10 : materialKind === 'metal' ? 0.28 : 0.78,
        metalness: materialKind === 'metal' ? 0.78 : materialKind === 'glass' ? 0.25 : materialKind === 'electronic' ? 0.38 : 0.04,
        transparent: materialKind === 'glass',
        opacity: materialKind === 'glass' ? 0.78 : 1.0,
      });
      this.matCache.set(key, mat);
    }
    return mat;
  }

  private allocParticle(
    origin: THREE.Vector3,
    vel: THREE.Vector3,
    colorHex: number,
    scale: number,
    maxAge: number,
    gravity: number,
    isSmoke = false,
  ): void {
    const p = this.particlePool[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.PARTICLE_POOL_SIZE;

    p.active = true;
    p.age = 0;
    p.maxAge = maxAge;
    p.gravity = gravity;
    p.baseScale = scale;
    p.isSmoke = isSmoke;
    p.vel.copy(vel);
    p.mat.color.setHex(colorHex);
    p.mat.opacity = isSmoke ? 0.42 : 0.95;
    p.mesh.position.copy(origin);
    p.mesh.scale.setScalar(scale);
    p.mesh.visible = true;
  }

  public spawnHitSparks(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    material: MaterialKind,
    count = 12,
    heavy = false,
  ): void {
    const palette =
      material === 'electronic'
        ? [0x74e5ff, 0xffe46b, 0xffffff]
        : material === 'metal'
          ? [0xffcc55, 0xff8c2b, 0xfff0b0]
          : material === 'glass'
            ? [0xdff8ff, 0xffffff, 0xa8e0f0]
            : [0xc7a37a, 0x997957, 0xded3c1];

    const pos = new THREE.Vector3();
    const vel = new THREE.Vector3();

    for (let i = 0; i < count; i++) {
      const col = palette[i % palette.length];
      const isSpark = material === 'electronic' || material === 'metal';
      pos.copy(origin).add(
        new THREE.Vector3(
          (Math.random() - 0.5) * 0.48,
          (Math.random() - 0.5) * 0.48,
          (Math.random() - 0.5) * 0.48,
        ),
      );
      vel
        .copy(dir)
        .multiplyScalar(2.2 + Math.random() * (heavy ? 5.8 : 4.0))
        .add(
          new THREE.Vector3(
            (Math.random() - 0.5) * 5.4,
            1.6 + Math.random() * 4.2,
            (Math.random() - 0.5) * 5.4,
          ),
        );
      const s = isSpark ? 0.42 + Math.random() * 0.55 : 0.65 + Math.random() * 0.95;
      this.allocParticle(
        pos,
        vel,
        col,
        s,
        isSpark ? 0.30 + Math.random() * 0.25 : 0.45 + Math.random() * 0.32,
        isSpark ? 14 : 6.8,
        false,
      );
    }

    // Electronics produce rising dark smoke puffs when struck
    if (material === 'electronic') {
      for (let i = 0; i < 6; i++) {
        pos.copy(origin).add(new THREE.Vector3((Math.random() - 0.5) * 0.35, 0.1 + Math.random() * 0.3, (Math.random() - 0.5) * 0.35));
        vel.set((Math.random() - 0.5) * 0.9, 1.1 + Math.random() * 1.4, (Math.random() - 0.5) * 0.9);
        this.allocParticle(pos, vel, 0x26292c, 1.4 + Math.random() * 1.1, 0.9 + Math.random() * 0.5, -0.6, true);
      }
    }

    // Heavy sledgehammer impacts kick up a radial dust cloud
    if (heavy) {
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2 + Math.random() * 0.4;
        pos.set(origin.x + Math.cos(ang) * 0.25, Math.max(0.15, origin.y * 0.4), origin.z + Math.sin(ang) * 0.25);
        vel.set(Math.cos(ang) * (1.8 + Math.random() * 1.8), 0.7 + Math.random() * 1.2, Math.sin(ang) * (1.8 + Math.random() * 1.8));
        this.allocParticle(pos, vel, 0x9c957e, 1.5 + Math.random() * 1.2, 0.75 + Math.random() * 0.45, 0.8, true);
      }
    }
  }

  /** Eerie dark shadow-ash & cold mist dissipating when an entity retreats or is hit */
  public spawnShadowDissolve(origin: THREE.Vector3, isGhost: boolean): void {
    const palette = isGhost ? [0x1c2426, 0x38484c, 0x769498] : [0x1b1c15, 0x353829, 0x5d6149];
    const pos = new THREE.Vector3();
    const vel = new THREE.Vector3();
    for (let i = 0; i < 18; i++) {
      pos.copy(origin).add(
        new THREE.Vector3(
          (Math.random() - 0.5) * 0.55,
          0.35 + Math.random() * 1.45,
          (Math.random() - 0.5) * 0.55,
        ),
      );
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.6 + Math.random() * 1.8;
      vel.set(Math.cos(ang) * spd, 0.5 + Math.random() * 1.5, Math.sin(ang) * spd);
      this.allocParticle(pos, vel, palette[i % palette.length], 0.9 + Math.random() * 1.2, 0.6 + Math.random() * 0.4, -0.8, true);
    }
  }

  /** Dramatic Room 100 boss shatter burst */
  public spawnBossShatter(origin: THREE.Vector3, impactDir: THREE.Vector3, isGhost: boolean): void {
    const palette = isGhost
      ? [0x1a2226, 0x455c62, 0x98c8cd, 0x0e1012]
      : [0x26291e, 0x4f543e, 0x878a6a, 0x1a1712];
    this.spawnShadowDissolve(origin, isGhost);

    for (let i = 0; i < 24; i++) {
      if (this.debris.length >= this.MAX_DEBRIS) {
        this.removeDebrisAt(0);
      }
      const sx = 0.10 + Math.random() * 0.22;
      const sy = 0.10 + Math.random() * 0.26;
      const sz = 0.08 + Math.random() * 0.20;
      const geo = isGhost ? this.glassShardGeo : this.metalChunkGeo;
      const mat = this.getMaterial(palette[i % palette.length], isGhost ? 'glass' : 'wood');
      const mesh = new THREE.Mesh(geo, mat);
      mesh.scale.set(sx, sy, sz);
      mesh.castShadow = true;

      const px = origin.x + (Math.random() - 0.5) * 0.65;
      const py = 0.35 + Math.random() * 1.55;
      const pz = origin.z + (Math.random() - 0.5) * 0.65;
      mesh.position.set(px, py, pz);
      this.scene.add(mesh);

      const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(px, py, pz)
        .setLinearDamping(0.35)
        .setAngularDamping(0.45);
      const body = this.world.createRigidBody(bodyDesc);
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(sx * 0.5, sy * 0.5, sz * 0.5).setRestitution(0.32).setFriction(0.6),
        body,
      );

      const outX = px - origin.x;
      const outZ = pz - origin.z;
      body.setLinvel(
        {
          x: impactDir.x * 9.0 + outX * 7.5 + (Math.random() - 0.5) * 3.5,
          y: 3.4 + Math.random() * 5.2,
          z: impactDir.z * 9.0 + outZ * 7.5 + (Math.random() - 0.5) * 3.5,
        },
        true,
      );
      body.setAngvel(
        { x: (Math.random() - 0.5) * 18, y: (Math.random() - 0.5) * 18, z: (Math.random() - 0.5) * 18 },
        true,
      );

      this.debris.push({
        mesh,
        body,
        age: 0,
        maxAge: 7.5 + Math.random() * 2.0,
        baseScale: new THREE.Vector3(sx, sy, sz),
      });
    }
  }

  public shatterProp(
    prop: BreakableProp,
    impactDir: THREE.Vector3,
    impulsePower: number,
    heavy = false,
  ): void {
    const meta = PROP_CATALOG[prop.kind];
    const [hx, hy, hz] = meta.halfExtents;
    const center = new THREE.Vector3(prop.basePos.x, hy, prop.basePos.z);

    this.spawnHitSparks(center, impactDir, meta.material, heavy ? 22 : 15, heavy);

    const count = Math.min(18, meta.debrisCount + (heavy ? 3 : 0));
    for (let i = 0; i < count; i++) {
      if (this.debris.length >= this.MAX_DEBRIS) {
        this.removeDebrisAt(0);
      }

      // Material-specific debris shapes!
      let geo: THREE.BufferGeometry;
      let sx = 0.09 + Math.random() * Math.min(0.24, hx * 0.55);
      let sy = 0.07 + Math.random() * Math.min(0.22, hy * 0.45);
      let sz = 0.08 + Math.random() * Math.min(0.24, hz * 0.55);

      if (meta.material === 'wood') {
        geo = i % 3 === 0 ? this.boxGeo : this.plankGeo;
        sx *= 1.3;
        sy *= 0.65;
      } else if (meta.material === 'glass') {
        geo = this.glassShardGeo;
        sx *= 0.85;
        sy *= 0.85;
        sz *= 0.35;
      } else if (meta.material === 'metal') {
        geo = i % 2 === 0 ? this.metalChunkGeo : this.boxGeo;
      } else {
        geo = i % 3 === 0 ? this.glassShardGeo : this.boxGeo;
      }

      const color = meta.debrisColors[i % meta.debrisColors.length];
      const mat = this.getMaterial(color, meta.material);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.scale.set(sx, sy, sz);
      mesh.castShadow = i < 6; // Keep shadow casters light for 60fps
      mesh.receiveShadow = true;

      const px = center.x + (Math.random() * 2 - 1) * hx * 0.72;
      const py = Math.max(0.16, center.y + (Math.random() * 2 - 1) * hy * 0.75);
      const pz = center.z + (Math.random() * 2 - 1) * hz * 0.72;
      mesh.position.set(px, py, pz);
      this.scene.add(mesh);

      const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(px, py, pz)
        .setLinearDamping(0.35)
        .setAngularDamping(0.45);
      const body = this.world.createRigidBody(bodyDesc);
      const colDesc = RAPIER.ColliderDesc.cuboid(
        Math.max(0.03, sx * 0.5),
        Math.max(0.03, sy * 0.5),
        Math.max(0.03, sz * 0.5),
      )
        .setRestitution(meta.material === 'metal' ? 0.46 : meta.material === 'glass' ? 0.34 : 0.25)
        .setFriction(0.65)
        .setDensity(meta.material === 'metal' ? 2.4 : 1.4);
      this.world.createCollider(colDesc, body);

      const outX = px - center.x + (Math.random() - 0.5) * 0.3;
      const outZ = pz - center.z + (Math.random() - 0.5) * 0.3;
      const powerScale = heavy ? 1.18 : 1.0;
      const vx = (impactDir.x * impulsePower * (0.45 + Math.random() * 0.65) + outX * 5.2) * powerScale;
      const vy = (2.5 + Math.random() * (impulsePower * 0.42)) * powerScale;
      const vz = (impactDir.z * impulsePower * (0.45 + Math.random() * 0.65) + outZ * 5.2) * powerScale;
      body.setLinvel({ x: vx, y: vy, z: vz }, true);
      body.setAngvel(
        {
          x: (Math.random() - 0.5) * 16,
          y: (Math.random() - 0.5) * 16,
          z: (Math.random() - 0.5) * 16,
        },
        true,
      );

      this.debris.push({
        mesh,
        body,
        age: 0,
        maxAge: 6.0 + Math.random() * 2.5,
        baseScale: new THREE.Vector3(sx, sy, sz),
      });
    }
  }

  private removeDebrisAt(index: number): void {
    const item = this.debris.splice(index, 1)[0];
    if (!item) return;
    this.scene.remove(item.mesh);
    if (this.world.bodies.contains(item.body.handle)) {
      this.world.removeRigidBody(item.body);
    }
  }

  public clearAll(): void {
    while (this.debris.length > 0) {
      this.removeDebrisAt(0);
    }
    for (const p of this.particlePool) {
      p.active = false;
      p.mesh.visible = false;
    }
  }

  public update(dt: number): void {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.age += dt;
      if (d.age >= d.maxAge) {
        this.removeDebrisAt(i);
        continue;
      }
      const t = d.body.translation();
      const q = d.body.rotation();
      d.mesh.position.set(t.x, t.y, t.z);
      d.mesh.quaternion.set(q.x, q.y, q.z, q.w);

      const rem = d.maxAge - d.age;
      if (rem < 0.8) {
        const f = Math.max(0.01, rem / 0.8);
        d.mesh.scale.copy(d.baseScale).multiplyScalar(f);
      }
    }

    for (let i = 0; i < this.particlePool.length; i++) {
      const p = this.particlePool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 5;
      p.mesh.rotation.y += dt * 7;
      const life = 1 - p.age / p.maxAge;
      if (p.isSmoke) {
        p.mesh.scale.setScalar(p.baseScale * (1 + (1 - life) * 1.4));
        p.mat.opacity = 0.42 * life;
      } else {
        p.mesh.scale.setScalar(Math.max(0.01, p.baseScale * life));
      }
    }
  }
}
