import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { AssetLibrary, TextureKey } from './assets';
import {
  createSurveillanceTexture,
  createWallMarkingTexture,
  createWallMessageTexture,
} from './lore';
import {
  CollectibleKind,
  PROP_CATALOG,
  PropKind,
  RoomSpec,
  SpookyKind,
  WallSide,
} from './types';

export interface BreakableProp {
  id: number;
  kind: PropKind;
  label: string;
  hp: number;
  maxHp: number;
  role: 'required' | 'optional' | 'forbidden';
  sequenceIndex?: number;
  root: THREE.Group;
  colliderHandle: number;
  body: RAPIER.RigidBody;
  basePos: THREE.Vector3;
  baseRotY: number;
  flinchTimer: number;
  flinchDir: THREE.Vector3;
  destroyed: boolean;
  hidesSecret?: boolean;
  hidesClueId?: string;
  clockStopped?: boolean;
}

export interface WallMessageObject {
  id: string;
  label: string;
  text: string;
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  wallNormal: THREE.Vector3;
  revealed: boolean; // false if blocked behind furniture until smashed
  isMemoryMessage: boolean;
  isReversed: boolean;
  gazeBehavior: import('./types').GazeBehavior;
  gazeAngleCos: number;
  gazeDistance: number;
  currentOpacity: number;
  seenDuration: number;
  wasLookedAt: boolean;
  consumed: boolean;
}

export interface RubiksSlice {
  group: THREE.Group;
  axis: 'x' | 'y' | 'z';
  dir: 1 | -1;
  basePos: THREE.Vector3;
}

export type LurkerState = 'emerging' | 'peeking' | 'retreating' | 'dormant';

export interface SpookyEntity {
  id: number;
  kind: SpookyKind;
  label: string;
  tangible: boolean;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  root: THREE.Group;
  meshHolder: THREE.Group;
  rimLight: THREE.PointLight;
  wallSide: WallSide;
  wallAnchor: THREE.Vector3;
  inwardNormal: THREE.Vector3;
  lurkState: LurkerState;
  emergeT: number;
  lookExposure: number;
  stateTimer: number;
  reemergeCount: number;
  phase: number;
  flinchTimer: number;
  flinchDir: THREE.Vector3;
  basePos: THREE.Vector3;
  vanished: boolean;
  soundCooldown: number;
  behaviorMode: 'blink_gone' | 'stare_still' | 'classic_retreat';
}

export interface RoomCollectible {
  id: string;
  kind: CollectibleKind;
  title: string;
  body: string;
  mesh: THREE.Group;
  light: THREE.PointLight;
  pos: THREE.Vector3;
  collected: boolean;
  revealed: boolean;
}

export interface FluorescentFixture {
  panelMat: THREE.MeshStandardMaterial;
  light: THREE.PointLight | null;
  baseEmissive: number;
  baseLightIntensity: number;
  flickerTimer: number;
  flickerDuration: number;
  nextFlickerIn: number;
  dead: boolean;
  pos: THREE.Vector3;
}

export interface BuiltRoom {
  spec: RoomSpec;
  group: THREE.Group;
  rubiksSlices: RubiksSlice[];
  wallMessages: WallMessageObject[];
  props: BreakableProp[];
  spookies: SpookyEntity[];
  fixtures: FluorescentFixture[];
  emergencyLights: THREE.PointLight[];
  ceilingFanPivot: THREE.Group | null;
  collectible: RoomCollectible | null;
  doorPivot: THREE.Group;
  doorStatusMat: THREE.MeshStandardMaterial;
  doorLight: THREE.PointLight;
  doorColliderHandle: number;
  doorOpenProgress: number;
  doorOpening: boolean;
  exitZ: number;
  staticBodies: RAPIER.RigidBody[];
  dispose: () => void;
}

let nextPropId = 1;
let nextEntityId = 1;

export function buildRoom(
  spec: RoomSpec,
  assets: AssetLibrary,
  world: RAPIER.World,
): BuiltRoom {
  const group = new THREE.Group();
  const staticBodies: RAPIER.RigidBody[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTex: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  const { width, depth, height, theme } = spec;
  const halfW = width * 0.5;
  const halfD = depth * 0.5;
  const doorW = 1.65;
  const doorH = 2.42;

  // Create Rubik's Cube architectural slice groups pivoted at the room center (0, height/2, 0).
  // In normal gameplay all slice rotations are 0; during wrong-sequence punishment they rotate 90 deg!
  const centerY = height * 0.5;
  const makeSlice = (axis: 'x' | 'y' | 'z', dir: 1 | -1): RubiksSlice => {
    const sg = new THREE.Group();
    sg.position.set(0, centerY, 0);
    group.add(sg);
    return { group: sg, axis, dir, basePos: sg.position.clone() };
  };

  const sliceFloor = makeSlice('y', 1);
  const sliceCeiling = makeSlice('y', -1);
  const sliceWest = makeSlice('x', 1);
  const sliceEast = makeSlice('x', -1);
  const sliceNorth = makeSlice('z', 1);
  const sliceSouth = makeSlice('z', -1);
  const sliceInterior = makeSlice('y', 1);
  const rubiksSlices: RubiksSlice[] = [
    sliceFloor,
    sliceCeiling,
    sliceWest,
    sliceEast,
    sliceNorth,
    sliceSouth,
    sliceInterior,
  ];

  // Helper to add a mesh positioned in room-world coordinates into a center-pivoted Rubik's slice
  const addToSlice = (slice: RubiksSlice, obj: THREE.Object3D, wx: number, wy: number, wz: number) => {
    obj.position.set(wx, wy - centerY, wz);
    slice.group.add(obj);
  };

  // Floor (damp carpet, hotel carpet, wood, sterile tile, or flooded concrete)
  const floorTex = assets.getTiledTexture(theme.floorTexture as TextureKey, width / 2.2, depth / 2.2);
  disposableTex.push(floorTex);
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: floorTex,
      color: theme.floorTint,
      roughness: theme.wetFloor ? 0.16 : theme.id === 'abandoned_hospital' || theme.id === 'research_lab' ? 0.42 : 0.90,
      metalness: theme.wetFloor ? 0.34 : 0.04,
    }),
  );
  const floorMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(width, depth)), floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  addToSlice(sliceFloor, floorMesh, 0, 0, 0);

  if (theme.wetFloor) {
    const waterMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b585c,
        roughness: 0.08,
        metalness: 0.65,
        transparent: true,
        opacity: 0.34,
      }),
    );
    const waterPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(width - 0.4, depth - 0.4)), waterMat);
    waterPlane.rotation.x = -Math.PI / 2;
    addToSlice(sliceFloor, waterPlane, 0, 0.015, 0);
  }

  const floorBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.25, 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(halfW + 1.5, 0.25, halfD + 2.5), floorBody);
  staticBodies.push(floorBody);

  // Acoustic Drop-Ceiling
  const ceilTex = assets.getTiledTexture(theme.ceilingTexture as TextureKey, width / 2.4, depth / 2.4);
  disposableTex.push(ceilTex);
  const ceilMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: ceilTex,
      color: theme.ceilingTint,
      emissive: new THREE.Color(theme.ceilingTint),
      emissiveIntensity: 0.12,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );
  const ceilMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(width, depth)), ceilMat);
  ceilMesh.rotation.x = Math.PI / 2;
  addToSlice(sliceCeiling, ceilMesh, 0, height, 0);

  // Recessed Fluorescent Light Panels + PointLights
  const fixtures: FluorescentFixture[] = [];
  const emergencyLights: THREE.PointLight[] = [];
  const panelGeo = trackGeo(new THREE.BoxGeometry(1.25, 0.05, 0.52));
  const housingGeo = trackGeo(new THREE.BoxGeometry(1.34, 0.04, 0.60));
  const housingMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2c2b22, roughness: 0.7, metalness: 0.3 }));

  const rows = depth > 11.5 ? 3 : 2;
  const cols = width > 10.5 ? 3 : 2;
  let fixtureIndex = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const px = ((c + 0.5) / cols - 0.5) * (width - 2.0);
      const pz = ((r + 0.5) / rows - 0.5) * (depth - 2.2);

      const housing = new THREE.Mesh(housingGeo, housingMat);
      addToSlice(sliceCeiling, housing, px, height - 0.015, pz);

      const isDead = spec.level >= 15 && fixtureIndex === 1 && spec.level % 3 === 0;
      const baseEmissive = isDead ? 0.08 : 1.18;

      const panelMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: isDead ? 0x3b3c32 : 0xf2f4dc,
          emissive: new THREE.Color(theme.fluorescentColor),
          emissiveIntensity: baseEmissive,
          roughness: 0.26,
        }),
      );
      const panel = new THREE.Mesh(panelGeo, panelMat);
      addToSlice(sliceCeiling, panel, px, height - 0.035, pz);

      let light: THREE.PointLight | null = null;
      const attachLight =
        !isDead &&
        (fixtureIndex === 0 ||
          fixtureIndex === rows * cols - 1 ||
          (rows * cols >= 6 && fixtureIndex === Math.floor((rows * cols) / 2)));

      if (attachLight) {
        light = new THREE.PointLight(
          theme.fluorescentColor,
          theme.fluorescentIntensity,
          Math.max(width, depth) * 1.05,
          1.7,
        );
        addToSlice(sliceCeiling, light, px, height - 0.25, pz);
      }

      fixtures.push({
        panelMat,
        light,
        baseEmissive,
        baseLightIntensity: light ? light.intensity : 0,
        flickerTimer: 0,
        flickerDuration: 0,
        nextFlickerIn: 1.5 + ((fixtureIndex * 2.7 + spec.level * 1.3) % 5.5),
        dead: isDead,
        pos: new THREE.Vector3(px, height - 0.25, pz),
      });

      fixtureIndex++;
    }
  }

  // Emergency wall beacon light
  if (theme.emergencyLightColor || spec.returnCount > 0) {
    const eCol = theme.emergencyLightColor ?? 0xc83428;
    const emMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: eCol,
        emissive: new THREE.Color(eCol),
        emissiveIntensity: 1.4,
      }),
    );
    const emBulb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.24, 0.14)), emMat);
    addToSlice(sliceWest, emBulb, -halfW + 0.09, height - 0.55, 0);

    const emLight = new THREE.PointLight(eCol, spec.returnCount > 0 ? 1.8 : 0.8, 12, 1.8);
    addToSlice(sliceWest, emLight, -halfW + 0.45, height - 0.55, 0);
    emergencyLights.push(emLight);
  }

  // Optional ceiling fan
  let ceilingFanPivot: THREE.Group | null = null;
  if (spec.hasCeilingFan) {
    ceilingFanPivot = new THREE.Group();
    const fanMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2c2822, roughness: 0.6, metalness: 0.45 }));
    const stem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.36, 10)), fanMat);
    stem.position.y = 0.18;
    const hub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12)), fanMat);
    ceilingFanPivot.add(stem, hub);
    const bladeGeo = trackGeo(new THREE.BoxGeometry(0.92, 0.02, 0.14));
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(bladeGeo, fanMat);
      const a = (b * Math.PI) / 2;
      blade.position.set(Math.cos(a) * 0.52, 0, Math.sin(a) * 0.52);
      blade.rotation.y = -a;
      ceilingFanPivot.add(blade);
    }
    addToSlice(sliceCeiling, ceilingFanPivot, 0, height - 0.38, 0);
  }

  // Wall builder helper attached to Rubik's slices
  const addWall = (
    slice: RubiksSlice,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    texRepeatX: number,
    texRepeatY: number,
  ) => {
    const tex = assets.getTiledTexture(theme.wallTexture as TextureKey, texRepeatX, texRepeatY);
    disposableTex.push(tex);
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        map: tex,
        color: theme.wallTint,
        roughness: theme.id === 'abandoned_hospital' || theme.id === 'research_lab' ? 0.62 : 0.90,
        metalness: theme.id === 'research_lab' ? 0.24 : 0.03,
      }),
    );
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.receiveShadow = true;
    addToSlice(slice, mesh, x, y, z);

    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z));
    world.createCollider(RAPIER.ColliderDesc.cuboid(w * 0.5, h * 0.5, d * 0.5), body);
    staticBodies.push(body);
  };

  const wallT = 0.3;
  addWall(sliceSouth, width + wallT * 2, height, wallT, 0, height * 0.5, halfD + wallT * 0.5, width / 2.5, height / 2.5);
  addWall(sliceWest, wallT, height, depth, -halfW - wallT * 0.5, height * 0.5, 0, depth / 2.5, height / 2.5);
  addWall(sliceEast, wallT, height, depth, halfW + wallT * 0.5, height * 0.5, 0, depth / 2.5, height / 2.5);

  const sideW = (width - doorW) * 0.5;
  addWall(sliceNorth, sideW, height, wallT, -(doorW * 0.5 + sideW * 0.5), height * 0.5, -halfD - wallT * 0.5, sideW / 2.5, height / 2.5);
  addWall(sliceNorth, sideW, height, wallT, doorW * 0.5 + sideW * 0.5, height * 0.5, -halfD - wallT * 0.5, sideW / 2.5, height / 2.5);
  const topH = height - doorH;
  if (topH > 0.05) {
    addWall(sliceNorth, doorW, topH, wallT, 0, doorH + topH * 0.5, -halfD - wallT * 0.5, doorW / 2.5, topH / 2.5);
  }

  // Interior Architectural Partitions (for L-shape, split_chamber, alcove_hall, cruciform)
  for (const iw of spec.interiorWalls) {
    const wh = iw.h ?? height;
    addWall(
      sliceInterior,
      iw.w,
      wh,
      iw.d,
      iw.x,
      wh * 0.5,
      iw.z,
      Math.max(0.5, Math.max(iw.w, iw.d) / 2.5),
      wh / 2.5,
    );
  }

  // Structural Pillars
  if (spec.hasPillars) {
    const pTex = assets.getTiledTexture(theme.wallTexture as TextureKey, 0.5, height / 2.5);
    disposableTex.push(pTex);
    const pMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: pTex,
        color: theme.wallTint,
        roughness: 0.82,
      }),
    );
    const pGeo = trackGeo(new THREE.BoxGeometry(0.58, height, 0.58));
    const px = halfW * 0.48;
    const pz = halfD * 0.25;
    for (const sx of [-px, px]) {
      for (const sz of [-pz, pz]) {
        const pillar = new THREE.Mesh(pGeo, pMat);
        pillar.castShadow = true;
        pillar.receiveShadow = true;
        if (spec.hasDistortedBeams) {
          pillar.rotation.z = (sx < 0 ? 1 : -1) * 0.07;
        }
        addToSlice(sliceInterior, pillar, sx, height * 0.5, sz);
        const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(sx, height * 0.5, sz));
        world.createCollider(RAPIER.ColliderDesc.cuboid(0.30, height * 0.5, 0.30), body);
        staticBodies.push(body);
      }
    }
  }

  // Distorted Architecture Beams
  if (spec.hasDistortedBeams) {
    const beamMat = trackMat(new THREE.MeshStandardMaterial({ color: theme.trimColor, roughness: 0.85 }));
    const beamGeo = trackGeo(new THREE.BoxGeometry(width * 0.95, 0.24, 0.28));
    for (let i = 0; i < 3; i++) {
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.065;
      beam.rotation.y = (i - 1) * 0.14;
      addToSlice(sliceCeiling, beam, 0, height - 0.25 - i * 0.06, -halfD * 0.5 + i * (halfD * 0.5));
    }
  }

  // Gaze-Triggered Hidden Wall Messages
  const wallMessages: WallMessageObject[] = [];
  for (const wm of spec.wallMessages) {
    const tex = createWallMessageTexture(wm.text, wm.style, Boolean(wm.isReversed));
    disposableTex.push(tex);
    const behavior = wm.gazeBehavior ?? 'fade_in';
    const initialOpacity =
      behavior === 'always_subtle'
        ? 0.55
        : behavior === 'stain_to_text'
          ? 0.14
          : behavior === 'room_100_trial' || behavior === 'behind_furniture'
            ? 0.0
            : 0.06;
    const mat = trackMat(
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: initialOpacity,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    );
    const planeW = wm.wall === 'north' ? Math.min(2.6, Math.max(1.8, sideW - 0.35)) : 2.95;
    const planeH = planeW * 0.5;
    const plane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(planeW, planeH)), mat);
    plane.userData.wallMessageId = wm.id;

    const yPos = wm.yPos ?? 1.68;
    const off = wm.offsetAlongWall ?? 0;
    const worldPos = new THREE.Vector3();
    const wallNormal = new THREE.Vector3();

    if (wm.wall === 'west') {
      worldPos.set(-halfW + 0.025, yPos, off * (depth - 3.2));
      plane.rotation.y = Math.PI * 0.5;
      wallNormal.set(1, 0, 0);
      addToSlice(sliceWest, plane, worldPos.x, worldPos.y, worldPos.z);
    } else if (wm.wall === 'east') {
      worldPos.set(halfW - 0.025, yPos, off * (depth - 3.2));
      plane.rotation.y = -Math.PI * 0.5;
      wallNormal.set(-1, 0, 0);
      addToSlice(sliceEast, plane, worldPos.x, worldPos.y, worldPos.z);
    } else if (wm.wall === 'north') {
      const sideSign = off >= 0 ? 1 : -1;
      worldPos.set(sideSign * (doorW * 0.5 + sideW * 0.5), yPos, -halfD + 0.025);
      wallNormal.set(0, 0, 1);
      addToSlice(sliceNorth, plane, worldPos.x, worldPos.y, worldPos.z);
    } else {
      worldPos.set(off * (width - 3.2), yPos, halfD - 0.025);
      plane.rotation.y = Math.PI;
      wallNormal.set(0, 0, -1);
      addToSlice(sliceSouth, plane, worldPos.x, worldPos.y, worldPos.z);
    }

    const blockedBehindProp = behavior === 'behind_furniture';
    plane.visible = !blockedBehindProp;
    const angleDeg = wm.gazeAngleDeg ?? 32;
    wallMessages.push({
      id: wm.id,
      label: wm.label || 'WALL MARKING',
      text: wm.text,
      mesh: plane,
      pos: worldPos,
      wallNormal,
      revealed: !blockedBehindProp,
      isMemoryMessage: Boolean(wm.isMemoryMessage),
      isReversed: Boolean(wm.isReversed),
      gazeBehavior: behavior,
      gazeAngleCos: Math.cos((angleDeg * Math.PI) / 180),
      gazeDistance: wm.gazeDistance ?? 8.0,
      currentOpacity: initialOpacity,
      seenDuration: 0,
      wasLookedAt: false,
      consumed: false,
    });
  }

  // Wall-mounted Surveillance Monitor (also serves as inspectable screen clue when screenClueText is set!)
  if (spec.hasSurveillanceScreen) {
    const showObs = spec.level >= 25 && (spec.level % 2 === 1 || spec.level === 100);
    const survTex = createSurveillanceTexture(spec.level, showObs, spec.screenClueText);
    disposableTex.push(survTex);
    const survFrameMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x161818, roughness: 0.5, metalness: 0.6 }));
    const survScreenMat = trackMat(new THREE.MeshBasicMaterial({ map: survTex }));
    const monGroup = new THREE.Group();
    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.36, 0.86, 0.12)), survFrameMat);
    const screen = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.24, 0.74)), survScreenMat);
    screen.position.z = 0.066;
    if (spec.screenClueText) {
      screen.userData.wallMessageId = 'screen_clue';
      frame.userData.wallMessageId = 'screen_clue';
    }
    monGroup.add(frame, screen);
    const monPos = new THREE.Vector3(halfW - 0.08, 1.98, -halfD * 0.32);
    monGroup.rotation.y = -Math.PI * 0.5;
    addToSlice(sliceEast, monGroup, monPos.x, monPos.y, monPos.z);

    if (spec.screenClueText) {
      wallMessages.push({
        id: 'screen_clue',
        label: 'MONITOR FEED',
        text: spec.screenClueText,
        mesh: screen,
        pos: monPos,
        wallNormal: new THREE.Vector3(-1, 0, 0),
        revealed: true,
        isMemoryMessage: false,
        isReversed: false,
        gazeBehavior: 'always_subtle',
        gazeAngleCos: Math.cos((35 * Math.PI) / 180),
        gazeDistance: 8.5,
        currentOpacity: 1.0,
        seenDuration: 0,
        wasLookedAt: false,
        consumed: false,
      });
    }
  }

  // False Exit Door (cracks slightly ajar on return after death!)
  if (spec.hasFalseExit) {
    const fSide = spec.level % 2 === 0 ? -1 : 1;
    const fDoorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2b241d, roughness: 0.75, metalness: 0.25 }));
    const fDoor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.10, 2.32, 1.42)), fDoorMat);
    if (spec.returnCount > 0) {
      fDoor.rotation.y = fSide * 0.22; // Subtly ajar when the room remembers you
    }
    addToSlice(fSide < 0 ? sliceWest : sliceEast, fDoor, fSide * (halfW - 0.05), 1.16, 1.8);
    const fSignMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x5c1814,
        emissive: 0x8f2018,
        emissiveIntensity: 0.8,
      }),
    );
    const fSign = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.14, 0.48)), fSignMat);
    addToSlice(fSide < 0 ? sliceWest : sliceEast, fSign, fSide * (halfW - 0.05), 2.48, 1.8);
  }

  // Decorative Backrooms Markings (placed away from main wall message)
  spec.markingSeeds.forEach((seed) => {
    const tex = createWallMarkingTexture(seed, spec.level);
    disposableTex.push(tex);
    const mat = trackMat(
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    const plane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.85, 0.92)), mat);
    plane.rotation.y = Math.PI;
    addToSlice(sliceSouth, plane, ((seed % 2 === 0 ? 1 : -1) * Math.min(2.2, halfW * 0.45)), 1.52, halfD - 0.02);
  });

  // Baseboard trim
  const trimMat = trackMat(new THREE.MeshStandardMaterial({ color: theme.trimColor, roughness: 0.72 }));
  const addTrim = (slice: RubiksSlice, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), trimMat);
    addToSlice(slice, m, x, y, z);
  };
  addTrim(sliceSouth, width, 0.14, 0.05, 0, 0.07, halfD - 0.025);
  addTrim(sliceWest, 0.05, 0.14, depth, -halfW + 0.025, 0.07, 0);
  addTrim(sliceEast, 0.05, 0.14, depth, halfW - 0.025, 0.07, 0);
  addTrim(sliceNorth, sideW, 0.14, 0.05, -(doorW * 0.5 + sideW * 0.5), 0.07, -halfD + 0.025);
  addTrim(sliceNorth, sideW, 0.14, 0.05, doorW * 0.5 + sideW * 0.5, 0.07, -halfD + 0.025);

  // Heavy Exit Door Frame & Vestibule
  const frameMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e201e, roughness: 0.58, metalness: 0.55 }));
  const addFrame = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), frameMat);
    addToSlice(sliceNorth, m, x, y, z);
  };
  addFrame(0.12, doorH + 0.08, 0.36, -doorW * 0.5 - 0.04, doorH * 0.5, -halfD - 0.05);
  addFrame(0.12, doorH + 0.08, 0.36, doorW * 0.5 + 0.04, doorH * 0.5, -halfD - 0.05);
  addFrame(doorW + 0.2, 0.12, 0.36, 0, doorH + 0.04, -halfD - 0.05);

  const alcoveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9aa678,
      emissive: 0x6f824e,
      emissiveIntensity: 0.55,
      roughness: 0.75,
    }),
  );
  const alcoveBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(doorW + 0.4, doorH + 0.2, 0.12)), alcoveMat);
  addToSlice(sliceNorth, alcoveBack, 0, doorH * 0.5, -halfD - 1.65);

  const alcoveSideGeo = trackGeo(new THREE.BoxGeometry(0.12, doorH + 0.2, 1.7));
  const alcoveSideMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x22221a, roughness: 0.85 }));
  const alcoveL = new THREE.Mesh(alcoveSideGeo, alcoveSideMat);
  addToSlice(sliceNorth, alcoveL, -doorW * 0.5 - 0.08, doorH * 0.5, -halfD - 0.85);
  const alcoveR = new THREE.Mesh(alcoveSideGeo, alcoveSideMat);
  addToSlice(sliceNorth, alcoveR, doorW * 0.5 + 0.08, doorH * 0.5, -halfD - 0.85);

  const doorPivot = new THREE.Group();
  addToSlice(sliceNorth, doorPivot, -doorW * 0.5, 0, -halfD - 0.06);

  const doorPanelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: theme.id === 'research_lab' || theme.id === 'industrial_maintenance' ? 0x2c3234 : 0x3b3123,
      roughness: 0.62,
      metalness: 0.35,
    }),
  );
  const doorMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(doorW - 0.04, doorH - 0.04, 0.09)), doorPanelMat);
  doorMesh.position.set(doorW * 0.5, doorH * 0.5, 0);
  doorMesh.castShadow = true;
  doorMesh.receiveShadow = true;
  doorPivot.add(doorMesh);

  const handleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8f8254, roughness: 0.4, metalness: 0.75 }));
  const handleMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.04, 0.14)), handleMat);
  handleMesh.position.set(doorW - 0.22, 1.05, 0.04);
  doorPivot.add(handleMesh);

  const doorStatusMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcc2c24,
      emissive: 0xc42018,
      emissiveIntensity: 1.8,
      roughness: 0.25,
    }),
  );
  const statusBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.10, 0.11)), doorStatusMat);
  addToSlice(sliceNorth, statusBar, 0, doorH + 0.20, -halfD + 0.02);

  const doorLight = new THREE.PointLight(0xcc2a20, 2.0, 5.2, 2);
  addToSlice(sliceNorth, doorLight, 0, doorH + 0.14, -halfD + 0.45);

  const doorBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed().setTranslation(0, doorH * 0.5, -halfD - 0.06),
  );
  const doorCollider = world.createCollider(
    RAPIER.ColliderDesc.cuboid(doorW * 0.5, doorH * 0.5, 0.15),
    doorBody,
  );
  staticBodies.push(doorBody);

  // Spawn Breakable Props
  const props: BreakableProp[] = [];
  for (const p of spec.props) {
    const meta = PROP_CATALOG[p.kind];
    const model = assets.cloneModel(p.kind);
    model.position.set(p.x, 0, p.z);
    model.rotation.y = p.rotY;

    const id = nextPropId++;
    model.traverse((obj) => {
      obj.userData.propId = id;
    });
    group.add(model);

    const [hx, hy, hz] = meta.halfExtents;
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(p.x, hy, p.z)
        .setRotation(
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rotY),
        ),
    );
    const col = world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz), body);

    props.push({
      id,
      kind: p.kind,
      label: meta.label,
      hp: p.hp,
      maxHp: p.hp,
      role: p.role,
      sequenceIndex: p.sequenceIndex,
      root: model,
      colliderHandle: col.handle,
      body,
      basePos: new THREE.Vector3(p.x, 0, p.z),
      baseRotY: p.rotY,
      flinchTimer: 0,
      flinchDir: new THREE.Vector3(),
      destroyed: false,
      hidesSecret: p.hidesSecret,
      hidesClueId: p.hidesClueId,
    });
  }

  // Spawn Hidden Collectible
  let collectible: RoomCollectible | null = null;
  if (spec.collectible) {
    const cSpec = spec.collectible;
    const cGroup = new THREE.Group();
    const colColor =
      cSpec.kind === 'tape' ? 0x6ac7b4 : cSpec.kind === 'photograph' ? 0xe4d4a2 : 0xd9c87a;
    const itemMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: colColor,
        emissive: new THREE.Color(colColor),
        emissiveIntensity: 0.75,
        roughness: 0.35,
      }),
    );
    const itemMesh = new THREE.Mesh(
      trackGeo(
        cSpec.kind === 'tape'
          ? new THREE.BoxGeometry(0.24, 0.05, 0.16)
          : new THREE.BoxGeometry(0.28, 0.025, 0.36),
      ),
      itemMat,
    );
    cGroup.add(itemMesh);

    const cLight = new THREE.PointLight(colColor, 1.4, 3.8, 2);
    cLight.position.set(0, 0.35, 0);
    cGroup.add(cLight);

    const revealed = !cSpec.hiddenBehindWardrobe;
    cGroup.position.set(cSpec.x, 0.16, cSpec.z);
    cGroup.visible = revealed;
    cLight.intensity = revealed ? 1.4 : 0;
    group.add(cGroup);

    collectible = {
      id: cSpec.id,
      kind: cSpec.kind,
      title: cSpec.title,
      body: cSpec.body,
      mesh: cGroup,
      light: cLight,
      pos: new THREE.Vector3(cSpec.x, 0.16, cSpec.z),
      collected: false,
      revealed,
    };
  }

  // Spawn Psychological Horror Entities
  const spookies: SpookyEntity[] = [];
  for (const sSpec of spec.spookies) {
    const id = nextEntityId++;
    const root = new THREE.Group();
    const meshHolder = new THREE.Group();
    const sModel = assets.cloneModel(sSpec.kind);
    meshHolder.add(sModel);
    root.add(meshHolder);

    if (sSpec.tangible) {
      root.traverse((obj) => {
        obj.userData.bossEntityId = id;
      });
    } else {
      root.traverse((obj) => {
        obj.userData.spookyLurker = true;
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).castShadow = sSpec.kind === 'observer';
        }
      });
    }

    const rimColor =
      sSpec.kind === 'ghost' ? 0x7cb8bd : sSpec.kind === 'observer' ? 0xc2d6cc : 0x9aa368;
    const rimLight = new THREE.PointLight(
      rimColor,
      sSpec.tangible ? 2.4 : sSpec.kind === 'observer' ? 0.65 : 0.85,
      sSpec.tangible ? 5.6 : 3.4,
      2,
    );
    rimLight.position.set(0, 1.65, 0.45);
    root.add(rimLight);

    const wallAnchor = new THREE.Vector3(sSpec.x, sSpec.kind === 'ghost' ? 0.14 : 0, sSpec.z);
    const inwardNormal = new THREE.Vector3(sSpec.inwardX, 0, sSpec.inwardZ).normalize();

    if (sSpec.tangible || sSpec.kind === 'observer') {
      root.position.copy(wallAnchor);
    } else {
      root.position.copy(wallAnchor).addScaledVector(inwardNormal, 0.18);
      root.rotation.y = Math.atan2(inwardNormal.x, inwardNormal.z);
    }

    group.add(root);

    const label =
      sSpec.kind === 'ghost'
        ? 'HOLLOW WRAITH'
        : sSpec.kind === 'observer'
          ? 'THE OBSERVER'
          : 'WALL-STALKER';

    spookies.push({
      id,
      kind: sSpec.kind,
      label,
      tangible: sSpec.tangible,
      hp: sSpec.hp,
      maxHp: sSpec.hp,
      destroyed: false,
      root,
      meshHolder,
      rimLight,
      wallSide: sSpec.wallSide,
      wallAnchor,
      inwardNormal,
      lurkState: sSpec.tangible || sSpec.kind === 'observer' ? 'peeking' : 'emerging',
      emergeT: sSpec.tangible || sSpec.kind === 'observer' ? 1 : 0.45,
      lookExposure: 0,
      stateTimer: 0,
      reemergeCount: 0,
      phase: id * 1.7,
      flinchTimer: 0,
      flinchDir: new THREE.Vector3(),
      basePos: wallAnchor.clone(),
      vanished: false,
      soundCooldown: 2.5 + (id % 3) * 1.5,
      behaviorMode:
        (spec.level + id) % 3 === 0
          ? 'stare_still'
          : (spec.level + id) % 3 === 1
            ? 'blink_gone'
            : 'classic_retreat',
    });
  }

  const dispose = () => {
    for (const b of staticBodies) {
      if (world.bodies.contains(b.handle)) world.removeRigidBody(b);
    }
    for (const p of props) {
      if (!p.destroyed && world.bodies.contains(p.body.handle)) {
        world.removeRigidBody(p.body);
      }
    }
    for (const g of disposableGeos) g.dispose();
    for (const m of disposableMats) m.dispose();
    for (const t of disposableTex) t.dispose();
  };

  return {
    spec,
    group,
    rubiksSlices,
    wallMessages,
    props,
    spookies,
    fixtures,
    emergencyLights,
    ceilingFanPivot,
    collectible,
    doorPivot,
    doorStatusMat,
    doorLight,
    doorColliderHandle: doorCollider.handle,
    doorOpenProgress: 0,
    doorOpening: false,
    exitZ: -halfD - 0.15,
    staticBodies,
    dispose,
  };
}

/**
 * Clears any remaining Room 100 trial props and spawns a fresh gallery of candidate
 * destructible objects plus the slow-materializing Memory Trial wall question.
 */
export function spawnRoom100TrialSet(
  room: BuiltRoom,
  candidateKinds: PropKind[],
  questionText: string,
  assets: AssetLibrary,
  world: RAPIER.World,
): void {
  // Remove previous unbroken props
  for (const p of room.props) {
    if (!p.destroyed) {
      room.group.remove(p.root);
      if (world.bodies.contains(p.body.handle)) {
        world.removeRigidBody(p.body);
      }
      p.destroyed = true;
    }
  }
  room.props.length = 0;

  // Remove previous trial wall question meshes
  for (const wm of room.wallMessages) {
    if (wm.id === 'room100_question') {
      wm.mesh.parent?.remove(wm.mesh);
      wm.mesh.geometry.dispose();
      const mat = wm.mesh.material as THREE.MeshBasicMaterial;
      mat.map?.dispose();
      mat.dispose();
    }
  }
  room.wallMessages = room.wallMessages.filter((m) => m.id !== 'room100_question');

  // Spawn candidate objects in a clean semicircle facing the player
  const count = candidateKinds.length;
  const radius = 4.6;
  for (let i = 0; i < count; i++) {
    const kind = candidateKinds[i];
    const meta = PROP_CATALOG[kind];
    const t = count === 1 ? 0 : (i / (count - 1)) * 2 - 1; // -1 .. 1
    const angle = t * (Math.PI * 0.42);
    const px = Math.sin(angle) * radius;
    const pz = -Math.cos(angle) * radius + 0.8;
    const rotY = Math.atan2(-px, 4.5 - pz);

    const model = assets.cloneModel(kind);
    model.position.set(px, 0, pz);
    model.rotation.y = rotY;
    const id = nextPropId++;
    model.traverse((obj) => {
      obj.userData.propId = id;
    });
    room.group.add(model);

    const [hx, hy, hz] = meta.halfExtents;
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(px, hy, pz)
        .setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY)),
    );
    const col = world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz), body);

    room.props.push({
      id,
      kind,
      label: meta.label,
      hp: 1, // Single decisive smash to submit answer
      maxHp: 1,
      role: 'optional',
      root: model,
      colliderHandle: col.handle,
      body,
      basePos: new THREE.Vector3(px, 0, pz),
      baseRotY: rotY,
      flinchTimer: 0,
      flinchDir: new THREE.Vector3(),
      destroyed: false,
    });
  }

  // Materialize the Memory Trial question cleanly above the north exit doorframe
  const tex = createWallMessageTexture(questionText, 'scratched', false);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 2.1), mat);
  plane.userData.wallMessageId = 'room100_question';
  const wy = 3.32;
  const wz = -room.spec.depth * 0.5 + 0.14;
  plane.position.set(0, wy, wz);
  room.group.add(plane);

  room.wallMessages.push({
    id: 'room100_question',
    label: 'ROOM 100',
    text: questionText,
    mesh: plane,
    pos: new THREE.Vector3(0, wy, wz),
    wallNormal: new THREE.Vector3(0, 0, 1),
    revealed: true,
    isMemoryMessage: false,
    isReversed: false,
    gazeBehavior: 'room_100_trial',
    gazeAngleCos: -1,
    gazeDistance: 30,
    currentOpacity: 0.0,
    seenDuration: 0,
    wasLookedAt: false,
    consumed: false,
  });
}
