import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { AssetLibrary } from './assets';
import { AudioSystem } from './audio';
import { DestructionSystem } from './destruction';
import { DisplacementState, PlayerHistoryLedger } from './historyLedger';
import { HorrorEventSystem } from './horrorEvents';
import { generateRoomSpec } from './levels';
import { ACHIEVEMENTS, getLoreForLevel, pickWhisper } from './lore';
import {
  loadSaveData,
  registerAutoSave,
  setTouchGamepadControls,
  writeSaveData,
} from './platform';
import { PunishmentSystem } from './punishmentSystem';
import { DestructionSequenceSystem } from './puzzleSystem';
import { Room100MemoryTrial } from './room100Trial';
import {
  BreakableProp,
  buildRoom,
  BuiltRoom,
  spawnRoom100TrialSet,
  SpookyEntity,
  WallMessageObject,
} from './roomBuilder';
import {
  DEFAULT_AUDIO_SETTINGS,
  GameHandle,
  GameStateSnapshot,
  PROP_CATALOG,
  PropKind,
  SaveData,
  WEAPONS,
  WeaponId,
} from './types';
import { HudController } from './ui';
import { WeaponViewModel } from './weapons';

const PLAYER_EYE_HEIGHT = 1.62;
const PLAYER_RADIUS = 0.38;
const WALK_SPEED = 4.9;
const SPRINT_SPEED = 7.4;
const JUMP_VELOCITY = 5.4;
const GRAVITY = 15.5;
const FIXED_STEP = 1 / 60;
const BASE_FOV = 72;

class RoomSmashGame {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private timer = new THREE.Timer();

  private hemiLight: THREE.HemisphereLight;
  private dirLight: THREE.DirectionalLight;
  private playerLight: THREE.PointLight;

  private world!: RAPIER.World;
  private assets = new AssetLibrary();
  private audio = new AudioSystem();
  private ledger = new PlayerHistoryLedger();
  private room100Trial = new Room100MemoryTrial();
  private horrorEvents = new HorrorEventSystem();
  private puzzle = new DestructionSequenceSystem();
  private punishment = new PunishmentSystem();
  private hud: HudController;
  private weaponVM!: WeaponViewModel;
  private destruction!: DestructionSystem;
  private currentRoom: BuiltRoom | null = null;

  // Game progression & state
  private screen: 'title' | 'playing' | 'gameover' | 'victory' = 'title';
  private paused = false;
  private level = 1;
  private highestLevel = 1;
  private lastCheckpoint = 1;
  private score = 0;
  private totalSmashed = 0;
  private roomsCleared = 0;
  private secretsFound = 0;
  private rareEventsSeen = 0;
  private totalDeaths = 0;
  private roomDeaths: Record<string, number> = {};
  private collectedLoreIds = new Set<string>();
  private unlockedAchievements = new Set<string>();
  private physicsAcc = 0;
  private whisperCounter = 0;

  // Room 100 Memory Trial & Blackout/Displacement state
  private room100ResumeIndex = 0;
  private room100NextTrialTimer = 0;
  private inEpilogue = false;
  private blackoutActive = false;
  private blackoutElapsed = 0;
  private blackoutDuration = 5.4;
  private blackoutShowTextAt = 1.8;
  private blackoutTextShown = false;
  private blackoutMessage = '';
  private blackoutTargetLevel: number | null = null;

  // Player kinematic state
  private playerPos = new THREE.Vector3(0, 0, 3.0);
  private playerVelY = 0;
  private isGrounded = true;
  private yaw = 0;
  private pitch = -0.05;
  private currentMoveSpeed = 0;
  private footstepAcc = 0;
  private controlLocked = false;
  private cameraRollOverride = 0;
  private cameraFovOverride: number | null = null;

  // Lighting & horror atmosphere timers
  private powerOutageTimer = 0;
  private shadowSwayTime = 0;

  // Feel & slow-mo finale
  private hitStopTimer = 0;
  private slowMoTimer = 0;
  private timeScale = 1.0;
  private shakeTimer = 0;
  private shakeStrength = 0;
  private roomTransitionLock = 0;
  private titleOrbitAngle = 0;

  // Input state
  private keys = new Set<string>();
  private pointerLocked = false;
  private draggingLook = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private raycaster = new THREE.Raycaster();
  private centerNdc = new THREE.Vector2(0, 0);
  private gamepadSwapLatch = false;
  private gamepadSwingLatch = false;

  // Reusable vectors
  private tmpForward = new THREE.Vector3();
  private tmpRight = new THREE.Vector3();
  private tmpMove = new THREE.Vector3();
  private tmpDir = new THREE.Vector3();
  private tmpPos = new THREE.Vector3();
  private tmpUp = new THREE.Vector3(0, 1, 0);

  private saveData: SaveData = {
    schemaVersion: 3,
    currentLevel: 1,
    highestLevel: 1,
    lastCheckpoint: 1,
    totalSmashed: 0,
    score: 0,
    roomsCleared: 0,
    secretsFound: 0,
    rareEventsSeen: 0,
    totalDeaths: 0,
    roomDeaths: {},
    collectedLoreIds: [],
    achievements: [],
    audioSettings: { ...DEFAULT_AUDIO_SETTINGS },
  };

  constructor() {
    this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1e1d10);

    this.camera = new THREE.PerspectiveCamera(BASE_FOV, window.innerWidth / Math.max(1, window.innerHeight), 0.08, 56);
    this.scene.add(this.camera);

    this.playerLight = new THREE.PointLight(0xe4e8bc, 1.9, 10.0, 1.6);
    this.playerLight.position.set(0, -0.05, 0.15);
    this.camera.add(this.playerLight);

    this.hemiLight = new THREE.HemisphereLight(0xc2bc7e, 0x3a3620, 1.15);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xebf0b2, 1.45);
    this.dirLight.position.set(4.5, 8.5, 3.5);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 0.5;
    this.dirLight.shadow.camera.far = 28;
    const d = 11;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.bias = -0.0008;
    this.scene.add(this.dirLight);

    this.hud = new HudController({
      onSelectWeapon: (w) => this.selectWeapon(w),
      onAudioSettingsChanged: (partial) => {
        this.audio.unlock();
        this.audio.applySettings(partial);
        this.saveData.audioSettings = this.audio.getSettings();
        void writeSaveData(this.buildSaveData());
      },
      onModalToggle: (open) => {
        this.paused = open;
        if (open) {
          this.hud.renderArchive(
            this.buildSaveData(),
            this.currentRoom?.spec.story,
            this.currentRoom ? `ROOM ${this.currentRoom.spec.level} — ${this.currentRoom.spec.roomName}` : undefined,
          );
        }
      },
    });
    this.handleResize();
    this.bindEvents();
    this.registerWindowHandle();
  }

  private ready = false;
  private pendingStartLevel: number | null = null;

  public async init(): Promise<void> {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -16.0, z: 0 });
    this.destruction = new DestructionSystem(this.scene, this.world);

    await this.assets.loadAll(this.renderer.capabilities.getMaxAnisotropy());
    this.weaponVM = new WeaponViewModel(this.assets);
    this.camera.add(this.weaponVM.root);
    this.ready = true;

    const [saved] = await Promise.all([loadSaveData(), this.ledger.load()]);
    this.saveData = saved;
    this.highestLevel = saved.highestLevel;
    this.lastCheckpoint = saved.lastCheckpoint;
    this.roomsCleared = saved.roomsCleared;
    this.secretsFound = saved.secretsFound;
    this.rareEventsSeen = saved.rareEventsSeen;
    this.totalDeaths = saved.totalDeaths;
    this.roomDeaths = { ...saved.roomDeaths };
    this.collectedLoreIds = new Set(saved.collectedLoreIds);
    this.unlockedAchievements = new Set(saved.achievements);
    this.audio.applySettings(saved.audioSettings);
    this.hud.syncAudioSettingsUI(saved.audioSettings);
    const activeDisp = this.ledger.getDisplacementState();
    if (typeof activeDisp?.room100ResumeIndex === 'number') {
      this.room100ResumeIndex = activeDisp.room100ResumeIndex;
    }
    this.hud.setContinueLevel(activeDisp ? activeDisp.interruptedLevel : saved.currentLevel);

    registerAutoSave(() => {
      void this.ledger.persist();
      return this.buildSaveData();
    });

    if (this.pendingStartLevel !== null) {
      const lvl = this.pendingStartLevel;
      this.pendingStartLevel = null;
      this.startPlaying(lvl);
    } else {
      this.loadRoom(1, false);
      this.hud.showTitle();
    }

    requestAnimationFrame((t) => this.loop(t));
  }

  private buildSaveData(): SaveData {
    return {
      schemaVersion: 3,
      currentLevel: this.level,
      highestLevel: Math.max(this.highestLevel, this.level),
      lastCheckpoint: this.lastCheckpoint,
      totalSmashed: this.totalSmashed,
      score: this.score,
      roomsCleared: this.roomsCleared,
      secretsFound: this.secretsFound,
      rareEventsSeen: this.rareEventsSeen,
      totalDeaths: this.totalDeaths,
      roomDeaths: { ...this.roomDeaths },
      collectedLoreIds: Array.from(this.collectedLoreIds),
      achievements: Array.from(this.unlockedAchievements),
      audioSettings: this.audio.getSettings(),
    };
  }

  private unlockAchievement(id: string): void {
    if (this.unlockedAchievements.has(id)) return;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return;
    this.unlockedAchievements.add(id);
    void writeSaveData(this.buildSaveData());
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => this.handleResize());

    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    this.hud.btnPlay.addEventListener('click', () => {
      this.audio.unlock();
      this.startNewRun();
    });

    this.hud.btnContinue.addEventListener('click', () => {
      this.audio.unlock();
      this.score = this.saveData.score;
      this.totalSmashed = this.saveData.totalSmashed;
      const disp = this.ledger.getDisplacementState();
      if (disp) {
        if (typeof disp.room100ResumeIndex === 'number') {
          this.room100ResumeIndex = disp.room100ResumeIndex;
        }
        const dispTarget =
          disp.visitedDisplacementRooms[disp.visitedDisplacementRooms.length - 1] ??
          Math.max(1, disp.interruptedLevel - 1);
        this.startPlaying(dispTarget);
      } else {
        this.startPlaying(this.saveData.currentLevel);
      }
    });

    this.hud.btnRestart.addEventListener('click', () => {
      this.audio.unlock();
      this.startNewRun();
    });

    this.hud.btnMute.addEventListener('click', (e) => {
      e.stopPropagation();
      this.audio.unlock();
      const muted = this.audio.toggleMute();
      this.hud.setMuted(muted);
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      this.hud.setLockHintVisible(this.screen === 'playing' && !this.pointerLocked && !this.paused);
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (this.screen !== 'playing' || this.paused) return;
      this.audio.unlock();

      if (e.button === 0) {
        if (!this.pointerLocked && this.canvas.requestPointerLock) {
          try {
            const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch {
            // Pointer lock may be blocked in headless/sandbox
          }
        }
        this.triggerSwing();
        this.draggingLook = true;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
      } else if (e.button === 2) {
        this.draggingLook = true;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
      }
    });

    window.addEventListener('mouseup', () => {
      this.draggingLook = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (this.screen !== 'playing' || this.paused) return;
      if (this.pointerLocked) {
        this.applyLookDelta(e.movementX, e.movementY);
      } else if (this.draggingLook) {
        const dx = e.clientX - this.lastDragX;
        const dy = e.clientY - this.lastDragY;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        this.applyLookDelta(dx * 1.4, dy * 1.4);
      }
    });

    window.addEventListener(
      'wheel',
      (e) => {
        if (this.screen !== 'playing' || this.paused) return;
        if (Math.abs(e.deltaY) > 10) {
          this.toggleWeapon();
        }
      },
      { passive: true },
    );

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.hud.isModalOpen()) {
        this.hud.closeModals();
        return;
      }
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown') {
        if (this.screen === 'playing') e.preventDefault();
      }
      this.keys.add(e.code);

      if (this.screen !== 'playing' || this.paused) {
        if (this.screen === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
          this.audio.unlock();
          this.startNewRun();
        }
        return;
      }

      this.audio.unlock();
      if (e.code === 'Digit1') this.selectWeapon('bat');
      else if (e.code === 'Digit2') this.selectWeapon('hammer');
      else if (e.code === 'KeyQ') this.toggleWeapon();
      else if (e.code === 'KeyF') this.triggerSwing();
      else if (e.code === 'Space' && this.isGrounded && !this.controlLocked) {
        this.playerVelY = JUMP_VELOCITY;
        this.isGrounded = false;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.draggingLook = false;
    });
  }

  private handleResize(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private applyLookDelta(dx: number, dy: number): void {
    const sens = 0.0024;
    this.yaw -= dx * sens;
    this.pitch = Math.max(-1.35, Math.min(1.25, this.pitch - dy * sens));
  }

  private startNewRun(): void {
    this.score = 0;
    this.totalSmashed = 0;
    this.roomsCleared = 0;
    this.lastCheckpoint = 1;
    this.roomDeaths = {};
    this.room100ResumeIndex = 0;
    this.inEpilogue = false;
    this.ledger.resetForNewRun();
    this.saveData = this.buildSaveData();
    void writeSaveData(this.saveData);
    this.startPlaying(1);
  }

  private startPlaying(startLevel: number): void {
    if (!this.ready) {
      this.pendingStartLevel = startLevel;
      return;
    }
    this.screen = 'playing';
    this.paused = false;
    this.hud.showPlaying();
    this.loadRoom(startLevel, true);

    setTouchGamepadControls(true, (dx, dy) => {
      if (this.screen === 'playing' && !this.paused) {
        this.applyLookDelta(dx * 1.45, dy * 1.45);
      }
    });

    if (!window.matchMedia('(pointer: coarse)').matches && this.canvas.requestPointerLock) {
      try {
        const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch {
        // Ignore
      }
    }
    this.hud.setLockHintVisible(!this.pointerLocked);
  }

  public loadRoom(levelNum: number, announce = true): void {
    const targetLevel = Math.max(1, Math.min(100, Math.floor(levelNum)));
    this.level = targetLevel;
    this.highestLevel = Math.max(this.highestLevel, targetLevel);
    if (!this.ledger.getDisplacementState()) {
      this.lastCheckpoint = targetLevel;
    }

    this.destruction.clearAll();
    if (this.currentRoom) {
      this.scene.remove(this.currentRoom.group);
      this.currentRoom.dispose();
      this.currentRoom = null;
    }

    const disp = this.ledger.getDisplacementState();
    const returnCount = (this.roomDeaths[String(targetLevel)] ?? 0) + (disp ? 1 : 0);
    const spec = generateRoomSpec(targetLevel, returnCount, this.ledger, this.collectedLoreIds);
    const room = buildRoom(spec, this.assets, this.world);
    this.currentRoom = room;
    this.scene.add(room.group);

    this.puzzle.resetForRoom(spec);
    this.punishment.resetForRoom();
    this.horrorEvents.resetForRoom(targetLevel);
    this.powerOutageTimer = 0;
    this.room100NextTrialTimer = 0;
    this.inEpilogue = false;
    this.controlLocked = false;
    this.cameraRollOverride = 0;
    this.cameraFovOverride = null;
    this.camera.fov = BASE_FOV;
    this.camera.updateProjectionMatrix();
    this.hud.hidePunishmentCountdown();
    this.hud.updateWallInspect(null);
    this.audio.setGazeHush(false);

    // Record room entry in persistent history ledger (skip when in title screen preview)
    if (this.screen === 'playing' && targetLevel < 100) {
      this.ledger.recordRoomEntry(
        targetLevel,
        spec.roomName,
        spec.props.map((p) => p.kind),
        spec.isCheckpoint,
      );
    }

    // Room 100: Silent, Distorted Memory Trial (NO ghost, NO zombie, NO music)
    if (targetLevel === 100) {
      this.audio.setRoom100Silent(true);
      this.room100Trial.reset(this.ledger, this.room100ResumeIndex);
      this.spawnCurrentRoom100Trial();
    } else {
      this.audio.setRoom100Silent(false);
    }

    // Apply room-specific lighting & fog
    this.hemiLight.color.setHex(spec.theme.ambientColor);
    this.hemiLight.groundColor.setHex(spec.theme.groundAmbientColor);
    this.hemiLight.intensity = spec.theme.ambientIntensity;
    this.dirLight.color.setHex(spec.theme.lightColor);
    this.dirLight.intensity = spec.theme.lightIntensity;
    this.scene.fog = new THREE.FogExp2(spec.theme.fogColor, spec.theme.fogDensity);
    this.scene.background = new THREE.Color(spec.theme.fogColor);

    this.audio.setSectorAtmosphere(spec.theme, spec.roomCue, targetLevel);

    // Position player near south wall facing the room cleanly
    this.playerPos.set(0, 0, spec.depth * 0.5 - 1.55);
    this.playerVelY = 0;
    this.isGrounded = true;
    this.yaw = targetLevel === 100 ? 0.0 : 0.08;
    this.pitch = -0.03;
    this.slowMoTimer = 0;
    this.timeScale = 1.0;
    this.roomTransitionLock = 0.45;

    const hasPresence = room.spookies.length > 0;
    this.hud.updateRoom(targetLevel, spec.roomName, spec.theme.sectorCode, hasPresence);
    this.syncHudCounts();

    if (targetLevel >= 11) this.unlockAchievement('room_10');
    if (targetLevel >= 30) this.unlockAchievement('room_30');
    if (targetLevel >= 50) this.unlockAchievement('room_50');
    if (targetLevel >= 80) this.unlockAchievement('room_80');

    if (this.screen === 'playing') {
      if (targetLevel <= 10) {
        this.audio.setBgmMode('smash');
      } else if (targetLevel < 100) {
        this.audio.setBgmMode('spooky');
      } else {
        this.audio.setBgmMode('silent');
      }

      if (targetLevel === 100) {
        // Silent, eerie Room 100 — no loud banner, let the wall question speak for itself
      } else if (targetLevel <= 10) {
        // Pure normal stress-relief destruction opening — ZERO horror hints!
        if (announce) {
          this.hud.showBanner(
            `ROOM ${targetLevel}: ${spec.roomName}`,
            'SMASH EVERYTHING TO UNLOCK THE DOOR',
            2.4,
            false,
          );
        }
      } else if (returnCount > 0) {
        // Subtle return atmosphere — NEVER explains why or reveals the sequence!
        this.hud.showBanner(`ROOM ${targetLevel}`, spec.roomName, 2.2, true);
      } else {
        const lore = getLoreForLevel(targetLevel);
        if (lore) {
          this.collectedLoreIds.add(lore.id);
          this.hud.showLoreFragment(lore, 6.8);
        }
        if (announce) {
          this.hud.showBanner(
            `ROOM ${targetLevel}: ${spec.roomName}`,
            spec.isFreeSmash ? 'CLEAR THE ROOM' : spec.theme.displayName,
            2.4,
            hasPresence,
          );
        }
      }

      const savedLevel = disp ? disp.interruptedLevel : this.level;
      this.saveData = {
        ...this.buildSaveData(),
        currentLevel: savedLevel,
        lastCheckpoint: disp ? this.lastCheckpoint : savedLevel,
      };
      void writeSaveData(this.saveData);
    }
  }

  private spawnCurrentRoom100Trial(): void {
    if (!this.currentRoom || this.currentRoom.spec.level !== 100) return;
    const q = this.room100Trial.getCurrentQuestion();
    if (!q) {
      this.triggerRoomClearFinale();
      return;
    }
    if (q.trialMode === 'weapon') {
      spawnRoom100TrialSet(this.currentRoom, ['mirror'], q.promptText, this.assets, this.world);
      this.syncHudCounts();
      return;
    }
    const candidates: PropKind[] = [q.answerKind, ...q.distractorKinds];
    // Deterministic shuffle per trial so the answer isn't always in slot 0
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = (this.room100Trial.getCurrentIndex() * 7 + i * 13 + (q.sourceLevel ?? 5)) % (i + 1);
      const tmp = candidates[i];
      candidates[i] = candidates[j];
      candidates[j] = tmp;
    }
    spawnRoom100TrialSet(this.currentRoom, candidates, q.promptText, this.assets, this.world);
    this.syncHudCounts();
  }

  /**
   * Quiet Room 1 callback epilogue after clearing Room 100:
   * Normal yellow waiting room, gentle fluorescent hum, zero horror UI, zero entities.
   * Anything you broke in Room 1 is gone; anything spared remains standing; the door is already open.
   */
  private loadEpilogueRoom1(): void {
    this.inEpilogue = true;
    this.level = 100;
    this.destruction.clearAll();
    if (this.currentRoom) {
      this.scene.remove(this.currentRoom.group);
      this.currentRoom.dispose();
      this.currentRoom = null;
    }

    const r1History = this.ledger.getRoomEntry(1);
    const brokenKinds = new Set<PropKind>(r1History?.destroyed.map((d) => d.kind) ?? []);
    const spec = generateRoomSpec(1, 0, this.ledger, this.collectedLoreIds);
    spec.roomName = 'THE WELCOME HALL';
    spec.props = r1History ? spec.props.filter((p) => !brokenKinds.has(p.kind)) : [];
    spec.spookies = [];
    spec.collectible = null;
    spec.wallMessages = [];
    if (r1History && r1History.destroyed.length > 0) {
      const first = r1History.destroyed[0];
      spec.wallMessages.push({
        id: 'epilogue_first',
        text: `FIRST: ${PROP_CATALOG[first.kind].shortName}.`,
        style: 'faded_paint',
        wall: 'north',
        offsetAlongWall: -0.35,
        yPos: 1.72,
        isHidden: true,
        gazeBehavior: 'always_subtle',
        gazeAngleDeg: 55,
        gazeDistance: 14,
        label: 'FAINT PAINT',
      });
    }

    const room = buildRoom(spec, this.assets, this.world);
    room.doorOpening = true;
    room.doorOpenProgress = 1;
    room.doorPivot.rotation.y = Math.PI * 0.62;
    room.doorStatusMat.color.setHex(0xe8e2b2);
    room.doorStatusMat.emissive.setHex(0xd4cc86);
    room.doorLight.color.setHex(0xf2ecc4);
    room.doorLight.intensity = 2.6;
    const col = this.world.colliders.get(room.doorColliderHandle);
    if (col) col.setEnabled(false);

    this.currentRoom = room;
    this.scene.add(room.group);

    this.hemiLight.color.setHex(spec.theme.ambientColor);
    this.hemiLight.groundColor.setHex(spec.theme.groundAmbientColor);
    this.hemiLight.intensity = spec.theme.ambientIntensity * 1.15;
    this.dirLight.color.setHex(spec.theme.lightColor);
    this.dirLight.intensity = spec.theme.lightIntensity * 1.08;
    this.scene.fog = new THREE.FogExp2(spec.theme.fogColor, 0.01);
    this.scene.background = new THREE.Color(spec.theme.fogColor);

    this.audio.setRoom100Silent(false);
    this.audio.setBgmMode('silent');
    this.audio.setSectorAtmosphere(spec.theme, 'distant_hum', 1);

    this.playerPos.set(0, 0, spec.depth * 0.5 - 1.55);
    this.playerVelY = 0;
    this.isGrounded = true;
    this.yaw = 0;
    this.pitch = -0.02;
    this.roomTransitionLock = 0.6;
    this.controlLocked = false;
    this.cameraRollOverride = 0;
    this.cameraFovOverride = null;
    this.hud.hidePunishmentCountdown();
    this.hud.updateWallInspect(null);
    this.hud.updateRoom(1, 'THE WELCOME HALL', spec.theme.sectorCode, false);
    this.hud.updateCounts('free_smash', 0, spec.props.length, true, this.totalSmashed, this.score);
  }

  public selectWeapon(weapon: WeaponId): void {
    if (!this.weaponVM) return;
    if (this.weaponVM.setWeapon(weapon)) {
      this.audio.play('weapon_swap', 0.72, 0.06);
      this.hud.updateWeapon(weapon);
    }
  }

  private toggleWeapon(): void {
    const next: WeaponId = this.weaponVM.getWeapon() === 'bat' ? 'hammer' : 'bat';
    this.selectWeapon(next);
  }

  public triggerSwing(): void {
    if (!this.weaponVM || this.screen !== 'playing' || this.paused || this.controlLocked) return;
    const w = this.weaponVM.getWeapon();
    const started = this.weaponVM.triggerSwing((weaponId) => this.performMeleeImpact(weaponId));
    if (started) {
      this.audio.play(w === 'bat' ? 'whoosh_bat' : 'whoosh_hammer', w === 'hammer' ? 0.85 : 0.72, 0.12);
    }
  }

  private getAimedTarget(maxRange: number): {
    prop: BreakableProp | null;
    boss: SpookyEntity | null;
    point: THREE.Vector3;
  } {
    const empty = { prop: null, boss: null, point: new THREE.Vector3() };
    if (!this.currentRoom) return empty;

    this.raycaster.setFromCamera(this.centerNdc, this.camera);
    this.raycaster.far = maxRange;

    const targets: THREE.Object3D[] = [];
    for (const p of this.currentRoom.props) {
      if (!p.destroyed) targets.push(p.root);
    }
    for (const s of this.currentRoom.spookies) {
      if (s.tangible && !s.destroyed) {
        targets.push(s.root);
      }
    }

    const hits = this.raycaster.intersectObjects(targets, true);
    if (hits.length === 0) return empty;

    const first = hits[0];
    let cur: THREE.Object3D | null = first.object;
    while (cur) {
      if (typeof cur.userData.bossEntityId === 'number') {
        const boss =
          this.currentRoom.spookies.find(
            (s) => s.id === cur!.userData.bossEntityId && s.tangible && !s.destroyed,
          ) || null;
        return { prop: null, boss, point: first.point };
      }
      if (typeof cur.userData.propId === 'number') {
        const found =
          this.currentRoom.props.find((p) => p.id === cur!.userData.propId && !p.destroyed) || null;
        return { prop: found, boss: null, point: first.point };
      }
      cur = cur.parent;
    }
    return empty;
  }

  private getAimedWallMessage(maxRange: number): WallMessageObject | null {
    if (!this.currentRoom || this.currentRoom.wallMessages.length === 0) return null;
    this.raycaster.setFromCamera(this.centerNdc, this.camera);
    this.raycaster.far = maxRange;

    const meshes: THREE.Object3D[] = [];
    for (const wm of this.currentRoom.wallMessages) {
      if (wm.revealed) meshes.push(wm.mesh);
    }
    if (meshes.length === 0) return null;

    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) return null;
    const id = hits[0].object.userData.wallMessageId;
    return this.currentRoom.wallMessages.find((m) => m.id === id) || null;
  }

  private performMeleeImpact(weaponId: WeaponId): void {
    if (!this.currentRoom) return;
    const spec = WEAPONS[weaponId];
    this.camera.getWorldDirection(this.tmpDir);

    const aim = this.getAimedTarget(spec.range);
    let primaryProp = aim.prop;
    let primaryBoss = aim.boss;

    if (!primaryProp && !primaryBoss) {
      let bestScore = Infinity;
      const eyePos = this.camera.position;

      for (const s of this.currentRoom.spookies) {
        if (!s.tangible || s.destroyed) continue;
        this.tmpPos.set(s.root.position.x, 1.15, s.root.position.z);
        const toBoss = this.tmpPos.clone().sub(eyePos);
        const dist = toBoss.length();
        if (dist > spec.range + 0.65) continue;
        toBoss.normalize();
        if (toBoss.dot(this.tmpDir) > 0.66 && dist < bestScore) {
          bestScore = dist;
          primaryBoss = s;
          primaryProp = null;
        }
      }

      for (const p of this.currentRoom.props) {
        if (p.destroyed) continue;
        const meta = PROP_CATALOG[p.kind];
        this.tmpPos.set(p.basePos.x, meta.halfExtents[1], p.basePos.z);
        const toProp = this.tmpPos.clone().sub(eyePos);
        const dist = toProp.length();
        if (dist > spec.range + 0.55) continue;
        toProp.normalize();
        if (toProp.dot(this.tmpDir) > 0.68 && dist < bestScore) {
          bestScore = dist;
          primaryProp = p;
          primaryBoss = null;
        }
      }
    }

    if (!primaryProp && !primaryBoss) return;

    const hitProps: { prop: BreakableProp; dmg: number }[] = [];
    const hitBosses: { boss: SpookyEntity; dmg: number }[] = [];
    const impactOrigin = primaryBoss ? primaryBoss.root.position : primaryProp!.basePos;

    if (primaryProp) hitProps.push({ prop: primaryProp, dmg: spec.damage });
    if (primaryBoss) hitBosses.push({ boss: primaryBoss, dmg: spec.damage });

    // Sledgehammer AOE: splashes onto optional props and bosses, but NEVER accidentally shatters
    // an out-of-order required prop or forbidden prop so puzzles remain 100% fair!
    if (spec.aoeRadius > 0) {
      for (const other of this.currentRoom.props) {
        if (other.destroyed || (primaryProp && other.id === primaryProp.id)) continue;
        if (this.puzzle.wouldViolateSequence(other.kind)) continue;
        if (other.basePos.distanceTo(impactOrigin) <= spec.aoeRadius) {
          hitProps.push({ prop: other, dmg: Math.max(1, spec.damage - 1) });
        }
      }
      for (const boss of this.currentRoom.spookies) {
        if (!boss.tangible || boss.destroyed || (primaryBoss && boss.id === primaryBoss.id)) continue;
        if (boss.root.position.distanceTo(impactOrigin) <= spec.aoeRadius) {
          hitBosses.push({ boss, dmg: Math.max(1, spec.damage - 1) });
        }
      }
    }

    let anyShattered = false;
    for (const entry of hitProps) {
      if (this.damageProp(entry.prop, entry.dmg, this.tmpDir, spec.knockback, weaponId === 'hammer')) {
        anyShattered = true;
      }
    }
    for (const entry of hitBosses) {
      if (this.damageBossEntity(entry.boss, entry.dmg, this.tmpDir, weaponId === 'hammer')) {
        anyShattered = true;
      }
    }

    this.weaponVM.triggerHitRecoil();
    this.hud.flashHit();
    this.triggerShake(spec.shakeIntensity * (anyShattered ? 1.38 : 0.85), anyShattered ? 0.22 : 0.11);
    this.hitStopTimer = anyShattered ? spec.hitStop : spec.hitStop * 0.5;
    if (navigator.vibrate) {
      try {
        navigator.vibrate(anyShattered ? 24 : 12);
      } catch {
        // Ignore
      }
    }
  }

  private damageBossEntity(
    boss: SpookyEntity,
    damage: number,
    dir: THREE.Vector3,
    heavy: boolean,
  ): boolean {
    if (!boss.tangible || boss.destroyed || !this.currentRoom) return false;
    boss.hp = Math.max(0, boss.hp - damage);
    const hitPoint = boss.root.position.clone().add(new THREE.Vector3(0, 1.25, 0));
    this.punishment.notifyMeaningfulAction(true);

    if (boss.hp <= 0) {
      boss.destroyed = true;
      boss.vanished = true;
      this.currentRoom.group.remove(boss.root);
      this.destruction.spawnBossShatter(boss.root.position, dir, boss.kind === 'ghost');
      this.audio.playSpatial('spooky_poof', hitPoint, { volume: 1.0 });
      this.audio.playImpact(boss.kind === 'ghost' ? 'glass' : 'wood', true, true, hitPoint);
      this.totalSmashed++;
      this.score += 1500;
      this.hud.flashScreen(
        'radial-gradient(circle, rgba(220,90,70,0.32) 0%, rgba(10,10,8,0.48) 100%)',
        0.5,
      );
      this.hud.showWhisper(
        boss.kind === 'ghost'
          ? 'the hollow wraith shattered into cold glass and static...'
          : 'the wall-stalker collapsed into ash and splintered bone...',
        3.2,
      );
      this.syncHudCountsAndCheckClear();
      return true;
    } else {
      boss.flinchTimer = 0.26;
      boss.flinchDir.set(dir.x, 0, dir.z).normalize();
      this.destruction.spawnShadowDissolve(hitPoint, boss.kind === 'ghost');
      this.audio.playImpact(boss.kind === 'ghost' ? 'glass' : 'wood', false, heavy, hitPoint);
      this.audio.playSpatial(boss.kind === 'ghost' ? 'ghost_whisper' : 'zombie_groan', hitPoint, {
        volume: 0.72,
      });
      return false;
    }
  }

  private damageProp(
    prop: BreakableProp,
    damage: number,
    dir: THREE.Vector3,
    knockback: number,
    heavy: boolean,
  ): boolean {
    if (prop.destroyed || !this.currentRoom) return false;
    const meta = PROP_CATALOG[prop.kind];
    prop.hp = Math.max(0, prop.hp - damage);

    const hitPoint = new THREE.Vector3(prop.basePos.x, meta.halfExtents[1], prop.basePos.z);

    if (prop.hp <= 0) {
      prop.destroyed = true;
      this.currentRoom.group.remove(prop.root);
      if (this.world.bodies.contains(prop.body.handle)) {
        this.world.removeRigidBody(prop.body);
      }

      this.destruction.shatterProp(prop, dir, knockback, heavy);
      this.audio.playImpact(meta.material, true, heavy, hitPoint);

      this.totalSmashed++;
      this.score += meta.score;
      if (this.totalSmashed === 1) this.unlockAchievement('first_smash');
      if (this.totalSmashed >= 100) this.unlockAchievement('heavy_breaker');

      const weaponId: WeaponId = heavy ? 'hammer' : 'bat';
      const stableObjectId = `room_${this.level}_${prop.kind}_${prop.id}`;
      this.ledger.recordObjectDestroyed(this.level, stableObjectId, prop.kind, weaponId);

      // Reveal hidden wall clue behind this prop if applicable!
      if (prop.hidesClueId) {
        const clue = this.currentRoom.wallMessages.find((m) => m.id === prop.hidesClueId);
        if (clue && !clue.revealed) {
          clue.revealed = true;
          clue.gazeBehavior = 'fade_in';
          clue.mesh.visible = true;
          this.audio.playSpatial('lore_pickup', hitPoint, { volume: 0.75 });
          this.secretsFound++;
          this.unlockAchievement('secret_finder');
        }
      }

      // ---------------------------------------------------------------------
      // ROOM 100 — THE MEMORY TRIAL EVALUATION
      // ---------------------------------------------------------------------
      if (this.level === 100 && !this.inEpilogue) {
        const res = this.room100Trial.evaluateAnswer(prop.kind, weaponId);
        if (res.correct) {
          this.audio.playMemoryTrialReact(true);
          this.room100ResumeIndex = this.room100Trial.getCurrentIndex();
          this.hud.flashScreen(
            'radial-gradient(circle, rgba(210,240,225,0.28) 0%, rgba(10,16,12,0.25) 100%)',
            0.55,
          );
          if (res.allCompleted) {
            this.triggerRoomClearFinale();
          } else {
            // Clear remaining distractors cleanly and advance to the next memory question
            for (const other of this.currentRoom.props) {
              if (!other.destroyed) {
                this.destruction.spawnShadowDissolve(other.basePos, true);
                this.currentRoom.group.remove(other.root);
                if (this.world.bodies.contains(other.body.handle)) {
                  this.world.removeRigidBody(other.body);
                }
                other.destroyed = true;
              }
            }
            this.room100NextTrialTimer = 1.35;
          }
        } else {
          // WRONG ANSWER IN ROOM 100: silence, lights out, "YOU FORGOT.", displace to referenced room!
          this.audio.playMemoryTrialReact(false);
          this.triggerDisplacement('room100_memory_fail', res.sourceLevel ?? undefined);
        }
        this.syncHudCounts();
        return true;
      }

      // ---------------------------------------------------------------------
      // STANDARD FREE-SMASH vs. SEQUENCE ROOM EVALUATION
      // ---------------------------------------------------------------------
      if (this.currentRoom.spec.isFreeSmash) {
        this.punishment.notifyMeaningfulAction(true);
      } else {
        const evalRes = this.puzzle.evaluateDestruction(prop.kind);
        if (evalRes.outcome === 'correct_step') {
          this.punishment.notifyMeaningfulAction(true);
          this.audio.playSequenceCorrect(evalRes.stepIndex, evalRes.totalSteps);
          if (
            evalRes.completed &&
            (this.currentRoom.spec.messageType === 'deceptive' ||
              this.currentRoom.spec.messageType === 'conflicting') &&
            this.currentRoom.spec.returnCount === 0
          ) {
            this.unlockAchievement('deception_broken');
          }
        } else if (evalRes.outcome === 'wrong_order' || evalRes.outcome === 'forbidden') {
          const failReason =
            evalRes.outcome === 'forbidden'
              ? `FORBIDDEN:${evalRes.destroyedLabel}`
              : `WRONG_ORDER:${evalRes.destroyedLabel}`;
          this.ledger.recordRoomFailure(this.level, failReason);

          // Rare Displacement punishment (Levels 25+ when player has visited >= 3 earlier rooms)
          const visitedBefore = this.ledger.getVisitedLevelsBefore(this.level);
          const alreadyDisplaced = Boolean(this.ledger.getDisplacementState());
          if (!alreadyDisplaced && this.level >= 25 && visitedBefore.length >= 3 && Math.random() < 0.32) {
            this.triggerDisplacement('random_displacement');
          } else {
            this.punishment.triggerWrongSequence(failReason, this.createPunishmentCallbacks());
          }
        } else if (evalRes.outcome === 'optional') {
          this.punishment.notifyMeaningfulAction(false);
        }
      }

      // Destruction-triggered horror events (only when not currently dying/displacing)
      if (!this.punishment.isPunishmentActive() && !this.blackoutActive) {
        this.horrorEvents.onPropDestroyed(prop, heavy, this.createHorrorContext());
      }

      this.syncHudCountsAndCheckClear();
      return true;
    } else {
      prop.flinchTimer = 0.22;
      prop.flinchDir.set(dir.x, 0, dir.z).normalize();
      const dmgRatio = 1 - prop.hp / prop.maxHp;

      if (meta.material === 'metal') {
        prop.root.scale.set(1 + dmgRatio * 0.05, 1 - dmgRatio * 0.08, 1 + dmgRatio * 0.05);
      }
      prop.root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mat = (obj as THREE.Mesh).material;
          if (mat instanceof THREE.MeshStandardMaterial) {
            mat.color.multiplyScalar(1 - dmgRatio * 0.18);
            if (meta.material === 'electronic' && mat.emissiveIntensity > 0) {
              mat.emissiveIntensity *= 0.45;
            }
          }
        }
      });

      this.destruction.spawnHitSparks(hitPoint, dir, meta.material, heavy ? 16 : 10, heavy);
      this.audio.playImpact(meta.material, false, heavy, hitPoint);
      return false;
    }
  }

  /**
   * Triggers THE DISPLACEMENT (full blackout + breathing/whispers + "DO YOU WANT TO GO BACK?" or "YOU FORGOT.")
   * Pulls player into a random previously visited room (never unvisited), preserving original progress.
   */
  public triggerDisplacement(
    reason: 'random_displacement' | 'room100_memory_fail',
    explicitTargetLevel?: number,
  ): boolean {
    if (this.blackoutActive) return false;
    const visitedBefore = this.ledger.getVisitedLevelsBefore(this.level);

    let destination: number;
    if (explicitTargetLevel && explicitTargetLevel >= 1 && explicitTargetLevel < this.level) {
      destination = explicitTargetLevel;
    } else if (visitedBefore.length > 0) {
      // Pick a previously experienced room
      destination = visitedBefore[Math.floor(Math.random() * visitedBefore.length)];
    } else {
      // Fallback if player jumped straight to high level in testing
      destination = Math.max(1, Math.min(this.level - 1, Math.floor(this.level * 0.4)));
    }

    const remainingRooms = reason === 'room100_memory_fail' ? 1 : Math.random() < 0.5 ? 2 : 3;
    const state: DisplacementState = {
      interruptedLevel: this.level,
      remainingRooms,
      visitedDisplacementRooms: [destination],
      reason,
      targetHistoryLevel: explicitTargetLevel,
      room100ResumeIndex: reason === 'room100_memory_fail' ? this.room100ResumeIndex : undefined,
    };
    this.ledger.setDisplacementState(state);

    this.blackoutActive = true;
    this.blackoutElapsed = 0;
    this.blackoutDuration = reason === 'room100_memory_fail' ? 4.4 : 5.6;
    this.blackoutShowTextAt = reason === 'room100_memory_fail' ? 1.2 : 2.0;
    this.blackoutTextShown = false;
    this.blackoutMessage = reason === 'room100_memory_fail' ? 'YOU FORGOT.' : 'DO YOU WANT TO GO BACK?';
    this.blackoutTargetLevel = destination;
    this.controlLocked = true;

    this.hud.hidePunishmentCountdown();
    this.hud.updateWallInspect(null);
    this.hud.showBlackout();
    this.audio.playBlackoutSequence(this.playerPos);
    return true;
  }

  private createHorrorContext() {
    this.camera.getWorldDirection(this.tmpDir);
    return {
      room: this.currentRoom!,
      playerPos: this.playerPos,
      cameraForward: this.tmpDir.clone(),
      audio: this.audio,
      hud: this.hud,
      triggerPowerOutage: (duration: number) => {
        this.powerOutageTimer = Math.max(this.powerOutageTimer, duration);
      },
      onRareEvent: () => {
        this.rareEventsSeen++;
      },
      onSecretRevealed: () => {
        this.secretsFound++;
        this.unlockAchievement('secret_finder');
      },
    };
  }

  private createPunishmentCallbacks() {
    return {
      audio: this.audio,
      hud: this.hud,
      triggerShake: (strength: number, duration: number) => this.triggerShake(strength, duration),
      onDeathComplete: (_reason: string) => {
        this.totalDeaths++;
        const key = String(this.level);
        this.roomDeaths[key] = (this.roomDeaths[key] ?? 0) + 1;
        this.unlockAchievement('room_remembers');
        const activeDisp = this.ledger.getDisplacementState();
        this.saveData = {
          ...this.buildSaveData(),
          currentLevel: activeDisp ? activeDisp.interruptedLevel : this.level,
          lastCheckpoint: activeDisp ? this.lastCheckpoint : this.level,
        };
        void writeSaveData(this.saveData);
        const respawnLevel = activeDisp ? this.level : this.lastCheckpoint;
        this.loadRoom(respawnLevel, true);
      },
      getPlayerPos: () => this.playerPos,
      setPlayerPos: (x: number, y: number, z: number) => {
        this.playerPos.set(x, y, z);
      },
      setCameraRollOverride: (rollRad: number) => {
        this.cameraRollOverride = rollRad;
      },
      setCameraFovOverride: (fovDeg: number | null) => {
        this.cameraFovOverride = fovDeg;
      },
      setControlLock: (locked: boolean) => {
        this.controlLocked = locked;
      },
      triggerPowerOutage: (duration: number) => {
        this.powerOutageTimer = Math.max(this.powerOutageTimer, duration);
      },
    };
  }

  private syncHudCounts(): void {
    const is100 = this.level === 100;
    const isFree = Boolean(this.currentRoom?.spec.isFreeSmash);
    const doorOpen = Boolean(this.currentRoom?.doorOpening);

    if (is100) {
      this.hud.updateCounts(
        'room100',
        Math.min(this.room100Trial.getCurrentIndex() + 1, this.room100Trial.getTotalTrials()),
        this.room100Trial.getTotalTrials(),
        doorOpen,
        this.totalSmashed,
        this.score,
      );
    } else if (isFree) {
      this.hud.updateCounts(
        'free_smash',
        this.getRemainingPropCount(),
        this.currentRoom?.props.length ?? 0,
        doorOpen,
        this.totalSmashed,
        this.score,
      );
    } else {
      this.hud.updateCounts(
        'sequence',
        this.getRemainingPropCount(),
        this.currentRoom?.props.length ?? 0,
        doorOpen,
        this.totalSmashed,
        this.score,
      );
    }
  }

  private syncHudCountsAndCheckClear(): void {
    if (!this.currentRoom || this.level === 100) {
      this.syncHudCounts();
      return;
    }
    const cleared = this.currentRoom.spec.isFreeSmash
      ? this.getRemainingPropCount() === 0
      : this.puzzle.isCompleted();

    if (cleared && !this.punishment.isPunishmentActive() && !this.blackoutActive) {
      this.triggerRoomClearFinale();
    }
    this.syncHudCounts();
  }

  private triggerRoomClearFinale(): void {
    if (!this.currentRoom || this.currentRoom.doorOpening) return;
    this.currentRoom.doorOpening = true;
    this.roomsCleared++;

    // Record room completion in persistent history ledger!
    if (this.level < 100) {
      this.ledger.recordRoomCompleted(this.level, !this.currentRoom.spec.isFreeSmash);
    }

    this.slowMoTimer = 1.4;
    this.timeScale = 0.22;
    this.triggerShake(0.065, 0.36);

    this.audio.play('slowmo_drop', 0.95, 0.02);
    this.audio.play('door_unlock', 0.9, 0.02);
    setTimeout(() => {
      this.audio.play('door_open', 0.85, 0.04);
    }, 320);

    this.currentRoom.doorStatusMat.color.setHex(0x5bc979);
    this.currentRoom.doorStatusMat.emissive.setHex(0x3bd468);
    this.currentRoom.doorLight.color.setHex(0x5bc979);
    this.currentRoom.doorLight.intensity = 2.8;

    const col = this.world.colliders.get(this.currentRoom.doorColliderHandle);
    if (col) {
      col.setEnabled(false);
    }

    this.hud.flashScreen(
      'radial-gradient(circle, rgba(196,204,110,0.26) 0%, rgba(18,22,12,0.18) 70%, transparent 100%)',
      0.58,
    );

    if (this.level >= 100) {
      this.unlockAchievement('threshold_breaker');
      this.hud.showBanner('THE DOOR IS OPEN', 'STEP THROUGH', 4.5, false);
    } else if (this.level <= 10) {
      this.hud.showBanner('ROOM CLEARED!', 'DOOR UNLOCKED — HEAD TO THE NEXT ROOM', 2.8, false);
    } else {
      this.hud.showBanner('DOOR UNLOCKED', this.currentRoom.spec.exitFlavor, 3.0, false);
    }

    const disp = this.ledger.getDisplacementState();
    const nextSavedLevel = disp ? disp.interruptedLevel : Math.min(100, this.level + 1);
    this.saveData = {
      ...this.buildSaveData(),
      currentLevel: nextSavedLevel,
      lastCheckpoint: nextSavedLevel,
      highestLevel: Math.max(this.highestLevel, nextSavedLevel),
    };
    void writeSaveData(this.saveData);
  }

  private getRemainingPropCount(): number {
    if (!this.currentRoom) return 0;
    let count = 0;
    for (const p of this.currentRoom.props) {
      if (!p.destroyed) count++;
    }
    return count;
  }

  private getRemainingBossCount(): number {
    if (!this.currentRoom) return 0;
    let count = 0;
    for (const s of this.currentRoom.spookies) {
      if (s.tangible && !s.destroyed) count++;
    }
    return count;
  }

  private triggerShake(strength: number, duration: number): void {
    this.shakeStrength = Math.max(this.shakeStrength, strength);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  private pollHardwareGamepad(dt: number): { moveX: number; moveZ: number; sprint: boolean } {
    const out = { moveX: 0, moveZ: 0, sprint: false };
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads[0];
    if (!pad) return out;

    const dead = 0.18;
    const lx = Math.abs(pad.axes[0] || 0) > dead ? pad.axes[0] : 0;
    const ly = Math.abs(pad.axes[1] || 0) > dead ? pad.axes[1] : 0;
    const rx = Math.abs(pad.axes[2] || 0) > dead ? pad.axes[2] : 0;
    const ry = Math.abs(pad.axes[3] || 0) > dead ? pad.axes[3] : 0;

    out.moveX = lx;
    out.moveZ = ly;
    if (rx !== 0 || ry !== 0) {
      this.applyLookDelta(rx * dt * 780, ry * dt * 620);
    }

    if (pad.buttons[0]?.pressed && this.isGrounded && !this.controlLocked) {
      this.playerVelY = JUMP_VELOCITY;
      this.isGrounded = false;
    }
    if (pad.buttons[10]?.pressed || pad.buttons[4]?.pressed) {
      out.sprint = true;
    }
    const swingPressed = Boolean(pad.buttons[7]?.pressed || pad.buttons[2]?.pressed);
    if (swingPressed && !this.gamepadSwingLatch) {
      this.triggerSwing();
    }
    this.gamepadSwingLatch = swingPressed;

    const swapPressed = Boolean(pad.buttons[3]?.pressed || pad.buttons[5]?.pressed);
    if (swapPressed && !this.gamepadSwapLatch) {
      this.toggleWeapon();
    }
    this.gamepadSwapLatch = swapPressed;

    return out;
  }

  public stepSimulation(rawDt: number): void {
    const dt = Math.min(0.05, Math.max(0, rawDt));
    this.hud.update(dt);
    this.updateFluorescentsAndLighting(dt);

    if (this.screen === 'title' || this.screen === 'victory') {
      this.titleOrbitAngle += dt * 0.18;
      const r = this.currentRoom
        ? Math.min(this.currentRoom.spec.width, this.currentRoom.spec.depth) * 0.34
        : 3.2;
      this.camera.position.set(
        Math.sin(this.titleOrbitAngle) * r,
        2.0,
        Math.cos(this.titleOrbitAngle) * r + 0.5,
      );
      this.camera.lookAt(0, 0.85, -0.8);
      if (this.weaponVM) this.weaponVM.root.visible = false;
      return;
    }

    if (this.paused) return;
    if (this.weaponVM) this.weaponVM.root.visible = true;

    // -----------------------------------------------------------------------
    // FULL-SCREEN BLACKOUT / DISPLACEMENT SEQUENCE
    // -----------------------------------------------------------------------
    if (this.blackoutActive) {
      this.blackoutElapsed += dt;
      if (!this.blackoutTextShown && this.blackoutElapsed >= this.blackoutShowTextAt) {
        this.blackoutTextShown = true;
        this.hud.setBlackoutText(this.blackoutMessage);
      }
      if (this.blackoutElapsed >= this.blackoutDuration - 0.8) {
        this.hud.setBlackoutText(null);
      }
      if (this.blackoutElapsed >= this.blackoutDuration) {
        this.blackoutActive = false;
        this.controlLocked = false;
        const target = this.blackoutTargetLevel ?? Math.max(1, this.level - 1);
        this.blackoutTargetLevel = null;
        this.hud.hideBlackout();
        this.loadRoom(target, true);
      }
      return;
    }

    // Room 100 next memory trial delay
    if (this.room100NextTrialTimer > 0) {
      this.room100NextTrialTimer = Math.max(0, this.room100NextTrialTimer - dt);
      if (this.room100NextTrialTimer === 0) {
        this.spawnCurrentRoom100Trial();
      }
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      return;
    }

    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - dt);
      const t = 1 - this.slowMoTimer / 1.4;
      this.timeScale = 0.22 + 0.78 * (t * t);
    } else {
      this.timeScale = 1.0;
    }

    const simDt = dt * this.timeScale;
    if (this.roomTransitionLock > 0) {
      this.roomTransitionLock -= dt;
    }

    if (!this.controlLocked) {
      this.updatePlayerMovement(dt);
    }
    this.stepPhysics(simDt);
    this.destruction.update(simDt);
    this.updatePropFlinches(simDt);
    this.updateDoorAnimation(dt);
    const entityProximity = this.updateSpookyEntities(dt);
    this.updateCollectible(dt);
    this.weaponVM.update(dt, this.currentMoveSpeed, this.isGrounded);

    if (this.currentRoom) {
      this.punishment.update(dt, this.currentRoom, this.createPunishmentCallbacks());
    }

    this.updateCameraTransform(dt);
    this.updateGazeWallMessages(dt);
    this.updateCrosshairTarget();

    // Update 3D spatial audio listener & ambient/horror event systems
    this.camera.getWorldDirection(this.tmpDir);
    this.audio.updateListener(this.camera.position, this.tmpDir, this.tmpUp);
    this.audio.update(dt, this.playerPos, entityProximity, true);
    if (this.currentRoom && !this.currentRoom.doorOpening && !this.punishment.isPunishmentActive()) {
      this.horrorEvents.update(dt, this.createHorrorContext());
    }

    this.checkExitTransition();
  }

  /**
   * Gaze-Triggered Hidden Wall-Message System:
   * Messages remain hidden until the player faces their location within a defined viewing
   * angle and distance, then disappear when the player turns away.
   */
  private updateGazeWallMessages(dt: number): void {
    if (!this.currentRoom || this.currentRoom.wallMessages.length === 0) {
      this.audio.setGazeHush(false);
      return;
    }

    this.camera.getWorldDirection(this.tmpDir);
    let anyGazingAtHidden = false;
    const isLightFlickering =
      this.powerOutageTimer > 0 ||
      this.currentRoom.fixtures.some((f) => f.flickerTimer > 0);

    for (const wm of this.currentRoom.wallMessages) {
      const mat = wm.mesh.material as THREE.MeshBasicMaterial;
      if (!wm.revealed || wm.consumed) {
        wm.currentOpacity = Math.max(0, wm.currentOpacity - dt * 3.0);
        mat.opacity = wm.currentOpacity;
        wm.mesh.visible = wm.currentOpacity > 0.015;
        continue;
      }

      if (wm.id === 'screen_clue') {
        wm.currentOpacity = 1.0;
        mat.opacity = 1.0;
        wm.mesh.visible = true;
        continue;
      }

      if (wm.gazeBehavior === 'room_100_trial') {
        wm.currentOpacity = Math.min(0.95, wm.currentOpacity + dt * 0.42);
        mat.opacity = wm.currentOpacity;
        wm.mesh.visible = wm.currentOpacity > 0.015;
        continue;
      }

      const toMsg = this.tmpPos.copy(wm.pos).sub(this.camera.position);
      const dist = toMsg.length();
      if (dist < 0.001) continue;
      toMsg.divideScalar(dist);

      const dotLook = toMsg.dot(this.tmpDir);
      // Ensure camera is on the front side of the wall
      const frontDot = -toMsg.dot(wm.wallNormal);
      const isLooking = dist <= wm.gazeDistance && dotLook >= wm.gazeAngleCos && frontDot > 0.12;

      let targetOpacity = 0.0;
      if (isLooking) {
        wm.wasLookedAt = true;
        wm.seenDuration += dt;
        if (wm.gazeBehavior === 'brief_flash' && wm.seenDuration > 2.4) {
          targetOpacity = 0.0;
        } else if (wm.gazeBehavior === 'flicker_reveal') {
          targetOpacity = isLightFlickering ? 0.92 : 0.24;
          if (isLightFlickering) anyGazingAtHidden = true;
        } else {
          targetOpacity = 0.90;
          if (wm.gazeBehavior !== 'always_subtle') {
            anyGazingAtHidden = true;
          }
        }
      } else {
        if (wm.gazeBehavior === 'one_shot' && wm.wasLookedAt && wm.seenDuration >= 1.1) {
          wm.consumed = true;
          targetOpacity = 0.0;
        } else if (wm.gazeBehavior === 'stain_to_text') {
          targetOpacity = 0.13;
        } else if (wm.gazeBehavior === 'always_subtle') {
          targetOpacity = 0.55;
        } else {
          targetOpacity = wm.gazeBehavior === 'behind_furniture' ? 0.0 : 0.06;
          if (wm.gazeBehavior === 'brief_flash') {
            wm.seenDuration = 0;
          }
        }
      }

      const speed = targetOpacity > wm.currentOpacity ? 2.1 : 3.4;
      wm.currentOpacity += (targetOpacity - wm.currentOpacity) * Math.min(1, dt * speed);
      mat.opacity = wm.currentOpacity;
      wm.mesh.visible = wm.currentOpacity > 0.015;
    }

    this.audio.setGazeHush(anyGazingAtHidden);
  }

  private updateFluorescentsAndLighting(dt: number): void {
    if (!this.currentRoom) return;
    const room = this.currentRoom;

    if (room.ceilingFanPivot) {
      room.ceilingFanPivot.rotation.y += dt * 1.15;
    }

    this.shadowSwayTime += dt;
    this.dirLight.position.x = 4.2 + Math.sin(this.shadowSwayTime * 0.28) * 2.2;
    this.dirLight.position.z = 3.2 + Math.cos(this.shadowSwayTime * 0.22) * 2.2;

    if (this.punishment.isPunishmentActive()) {
      // PunishmentSystem controls strobe/crimson lights during Rubik's cube collapse
      return;
    }

    if (this.powerOutageTimer > 0) {
      this.powerOutageTimer = Math.max(0, this.powerOutageTimer - dt);
      const outageActive = this.powerOutageTimer > 0.25;
      for (const f of room.fixtures) {
        f.panelMat.emissiveIntensity = outageActive ? 0.03 : f.baseEmissive;
        if (f.light) f.light.intensity = outageActive ? 0.15 : f.baseLightIntensity;
      }
      for (const em of room.emergencyLights) {
        em.intensity = outageActive ? 5.2 + Math.sin(this.shadowSwayTime * 7) * 1.2 : 0.8;
      }
      this.hemiLight.intensity = outageActive ? 0.42 : room.spec.theme.ambientIntensity;
      return;
    }

    for (const em of room.emergencyLights) {
      em.intensity = 0.75 + Math.sin(this.shadowSwayTime * 2.2) * 0.2;
    }

    const chance = room.spec.theme.flickerChance;
    for (const f of room.fixtures) {
      if (f.dead) continue;
      if (f.flickerTimer > 0) {
        f.flickerTimer -= dt;
        const stutter = Math.sin(f.flickerTimer * 68) > -0.15 ? 0.18 : 0.94;
        f.panelMat.emissiveIntensity = f.baseEmissive * stutter;
        if (f.light) {
          f.light.intensity = f.baseLightIntensity * (0.32 + stutter * 0.68);
        }
        if (f.flickerTimer <= 0) {
          f.panelMat.emissiveIntensity = f.baseEmissive;
          if (f.light) f.light.intensity = f.baseLightIntensity;
          f.nextFlickerIn = 2.4 + Math.random() * (6.5 - chance * 3.5);
        }
      } else {
        f.nextFlickerIn -= dt;
        if (f.nextFlickerIn <= 0) {
          if (Math.random() < chance) {
            f.flickerDuration = 0.18 + Math.random() * 0.45;
            f.flickerTimer = f.flickerDuration;
            if (this.screen === 'playing' && f.light) {
              this.audio.pulseFluorescentBuzz(0.8);
            }
          } else {
            f.nextFlickerIn = 2.5 + Math.random() * 4.0;
          }
        }
      }
    }
  }

  private updateCollectible(dt: number): void {
    const col = this.currentRoom?.collectible;
    if (!col || col.collected || !col.revealed) return;
    col.mesh.rotation.y += dt * 1.4;
    col.mesh.position.y = 0.20 + Math.sin(this.shadowSwayTime * 2.8) * 0.04;

    const dist = Math.hypot(this.playerPos.x - col.pos.x, this.playerPos.z - col.pos.z);
    if (dist < 1.35) {
      col.collected = true;
      col.mesh.visible = false;
      col.light.intensity = 0;
      this.audio.play('lore_pickup', 0.85, 0.04);
      this.collectedLoreIds.add(col.id);
      this.secretsFound++;
      this.score += 350;
      this.punishment.notifyMeaningfulAction(false);
      this.hud.showLoreFragment({ id: col.id, header: col.title, body: col.body }, 8.5);
      this.hud.showToast('EVIDENCE RECOVERED', col.title, 3.8);
      this.unlockAchievement('secret_finder');
      if (this.collectedLoreIds.size >= 5) {
        this.unlockAchievement('lore_collector');
      }
      this.syncHudCounts();
      void writeSaveData(this.buildSaveData());
    }
  }

  private resolveBoxPushOut(
    px: number,
    pz: number,
    bx: number,
    bz: number,
    halfW: number,
    halfD: number,
  ): { x: number; z: number } {
    const minX = bx - halfW - PLAYER_RADIUS;
    const maxX = bx + halfW + PLAYER_RADIUS;
    const minZ = bz - halfD - PLAYER_RADIUS;
    const maxZ = bz + halfD + PLAYER_RADIUS;

    if (px > minX && px < maxX && pz > minZ && pz < maxZ) {
      const penL = px - minX;
      const penR = maxX - px;
      const penT = pz - minZ;
      const penB = maxZ - pz;
      const m = Math.min(penL, penR, penT, penB);
      if (m === penL) return { x: minX, z: pz };
      if (m === penR) return { x: maxX, z: pz };
      if (m === penT) return { x: px, z: minZ };
      return { x: px, z: maxZ };
    }
    return { x: px, z: pz };
  }

  private updatePlayerMovement(dt: number): void {
    if (!this.currentRoom) return;
    const gp = this.pollHardwareGamepad(dt);

    let forwardInput = 0;
    let strafeInput = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forwardInput += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forwardInput -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafeInput += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafeInput -= 1;

    forwardInput -= gp.moveZ;
    strafeInput += gp.moveX;

    this.tmpForward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.tmpRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    this.tmpMove.set(0, 0, 0);
    this.tmpMove.addScaledVector(this.tmpForward, forwardInput);
    this.tmpMove.addScaledVector(this.tmpRight, strafeInput);

    const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || gp.sprint;
    const speed = sprinting ? SPRINT_SPEED : WALK_SPEED;

    if (this.tmpMove.lengthSq() > 0.0001) {
      this.tmpMove.normalize().multiplyScalar(speed);
      this.currentMoveSpeed = speed;
      if (this.isGrounded) {
        this.footstepAcc += dt * (sprinting ? 2.8 : 1.9);
        if (this.footstepAcc >= 1.0) {
          this.footstepAcc = 0;
          this.audio.playPlayerFootstep(this.currentRoom.spec.theme.wetFloor, sprinting);
        }
      }
    } else {
      this.currentMoveSpeed = 0;
    }

    const nextX = this.playerPos.x + this.tmpMove.x * dt;
    const nextZ = this.playerPos.z + this.tmpMove.z * dt;

    const halfW = this.currentRoom.spec.width * 0.5 - PLAYER_RADIUS - 0.08;
    const halfD = this.currentRoom.spec.depth * 0.5 - PLAYER_RADIUS - 0.08;
    const inDoorCorridor = this.currentRoom.doorOpening && Math.abs(nextX) < 0.72;

    let clampedX = Math.max(-halfW, Math.min(halfW, nextX));
    let clampedZ = Math.min(halfD, nextZ);
    if (!inDoorCorridor) {
      clampedZ = Math.max(-halfD, clampedZ);
    } else {
      clampedZ = Math.max(-this.currentRoom.spec.depth * 0.5 - 1.2, clampedZ);
    }

    // Collide against interior partition walls
    for (const iw of this.currentRoom.spec.interiorWalls) {
      const res = this.resolveBoxPushOut(clampedX, clampedZ, iw.x, iw.z, iw.w * 0.5, iw.d * 0.5);
      clampedX = res.x;
      clampedZ = res.z;
    }

    // Collide against atrium pillars
    if (this.currentRoom.spec.hasPillars) {
      const px = this.currentRoom.spec.width * 0.5 * 0.48;
      const pz = this.currentRoom.spec.depth * 0.5 * 0.25;
      for (const sx of [-px, px]) {
        for (const sz of [-pz, pz]) {
          const res = this.resolveBoxPushOut(clampedX, clampedZ, sx, sz, 0.30, 0.30);
          clampedX = res.x;
          clampedZ = res.z;
        }
      }
    }

    // Collide against unbroken props
    for (const p of this.currentRoom.props) {
      if (p.destroyed) continue;
      const meta = PROP_CATALOG[p.kind];
      const rad = Math.max(meta.halfExtents[0], meta.halfExtents[2]) * 0.85 + PLAYER_RADIUS;
      const dx = clampedX - p.basePos.x;
      const dz = clampedZ - p.basePos.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < rad * rad && distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        const push = rad - dist;
        clampedX += (dx / dist) * push;
        clampedZ += (dz / dist) * push;
      }
    }

    this.playerPos.x = Math.max(-halfW, Math.min(halfW, clampedX));
    this.playerPos.z = inDoorCorridor ? clampedZ : Math.max(-halfD, Math.min(halfD, clampedZ));

    if (!this.isGrounded || this.playerVelY !== 0) {
      this.playerVelY -= GRAVITY * dt;
      this.playerPos.y += this.playerVelY * dt;
      if (this.playerPos.y <= 0) {
        this.playerPos.y = 0;
        this.playerVelY = 0;
        this.isGrounded = true;
      }
    }
  }

  private stepPhysics(dt: number): void {
    this.physicsAcc = Math.min(this.physicsAcc + dt, FIXED_STEP * 4);
    while (this.physicsAcc >= FIXED_STEP) {
      this.world.timestep = FIXED_STEP;
      this.world.step();
      this.physicsAcc -= FIXED_STEP;
    }
  }

  private updatePropFlinches(dt: number): void {
    if (!this.currentRoom || this.punishment.isPunishmentActive()) return;
    for (const p of this.currentRoom.props) {
      if (p.destroyed || p.flinchTimer <= 0) continue;
      p.flinchTimer = Math.max(0, p.flinchTimer - dt);
      const t = p.flinchTimer / 0.22;
      const wobble = Math.sin(t * Math.PI * 3) * t * 0.14;
      p.root.position.set(
        p.basePos.x + p.flinchDir.x * t * 0.09,
        0,
        p.basePos.z + p.flinchDir.z * t * 0.09,
      );
      p.root.rotation.set(p.flinchDir.z * wobble, p.baseRotY, -p.flinchDir.x * wobble);
      if (p.flinchTimer === 0) {
        p.root.position.copy(p.basePos);
        p.root.rotation.set(0, p.baseRotY, 0);
      }
    }
  }

  private updateDoorAnimation(dt: number): void {
    if (!this.currentRoom || !this.currentRoom.doorOpening) return;
    if (this.currentRoom.doorOpenProgress < 1) {
      this.currentRoom.doorOpenProgress = Math.min(1, this.currentRoom.doorOpenProgress + dt * 1.35);
      const ease = 1 - Math.pow(1 - this.currentRoom.doorOpenProgress, 3);
      this.currentRoom.doorPivot.rotation.y = ease * (Math.PI * 0.62);
    }
  }

  private updateSpookyEntities(dt: number): number {
    if (!this.currentRoom) return 0;
    this.camera.getWorldDirection(this.tmpDir);

    const halfW = this.currentRoom.spec.width * 0.5 - 0.7;
    const halfD = this.currentRoom.spec.depth * 0.5 - 0.7;
    let maxProximity = 0;

    for (const s of this.currentRoom.spookies) {
      if (s.destroyed) continue;
      s.phase += dt;

      if (s.tangible) {
        const dx = this.playerPos.x - s.basePos.x;
        const dz = this.playerPos.z - s.basePos.z;
        const dist = Math.hypot(dx, dz);
        maxProximity = Math.max(maxProximity, Math.max(0, 1 - dist / 14));

        s.root.rotation.y = Math.atan2(dx, dz);

        const desiredDist = s.kind === 'ghost' ? 2.3 : 1.8;
        if (dist > desiredDist) {
          const spd = s.kind === 'ghost' ? 1.55 : 1.35;
          const nx = dx / Math.max(0.001, dist);
          const nz = dz / Math.max(0.001, dist);
          const strafe = s.kind === 'ghost' ? Math.sin(s.phase * 1.4) * 0.65 : 0;
          s.basePos.x = Math.max(-halfW, Math.min(halfW, s.basePos.x + (nx - nz * strafe) * spd * dt));
          s.basePos.z = Math.max(-halfD, Math.min(halfD, s.basePos.z + (nz + nx * strafe) * spd * dt));
        }

        let flinchOffX = 0;
        let flinchOffZ = 0;
        let flinchRoll = 0;
        if (s.flinchTimer > 0) {
          s.flinchTimer = Math.max(0, s.flinchTimer - dt);
          const ft = s.flinchTimer / 0.26;
          flinchOffX = s.flinchDir.x * ft * 0.38;
          flinchOffZ = s.flinchDir.z * ft * 0.38;
          flinchRoll = Math.sin(ft * Math.PI * 3) * 0.28 * ft;
        }

        const hoverY = s.kind === 'ghost' ? 0.16 + Math.sin(s.phase * 2.2) * 0.12 : 0;
        s.root.position.set(s.basePos.x + flinchOffX, hoverY, s.basePos.z + flinchOffZ);

        if (s.kind === 'zombie') {
          const twitch = Math.sin(s.phase * 19) > 0.92 ? (Math.random() - 0.5) * 0.14 : 0;
          s.meshHolder.rotation.z = Math.sin(s.phase * 3.1) * 0.07 + twitch + flinchRoll;
          s.meshHolder.rotation.x = 0.05 + Math.abs(Math.sin(s.phase * 3.1)) * 0.04;
        } else {
          s.meshHolder.rotation.z = Math.sin(s.phase * 1.7) * 0.06 + flinchRoll;
        }
        s.rimLight.intensity = 2.1 + Math.sin(s.phase * 4.5) * 0.45;

        s.soundCooldown -= dt;
        if (s.soundCooldown <= 0) {
          s.soundCooldown = 3.8 + Math.random() * 2.8;
          this.audio.playSpatial(
            s.kind === 'ghost' ? 'ghost_whisper' : 'zombie_groan',
            s.root.position,
            { volume: 0.72 },
          );
        }
        continue;
      }

      if (s.kind === 'observer') {
        if (s.vanished) {
          s.root.visible = false;
          s.rimLight.intensity = 0;
          continue;
        }
        s.root.visible = true;
        const dx = this.playerPos.x - s.root.position.x;
        const dz = this.playerPos.z - s.root.position.z;
        const dist = Math.hypot(dx, dz);
        maxProximity = Math.max(maxProximity, Math.max(0, 1 - dist / 15));

        s.root.rotation.y = Math.atan2(dx, dz);

        this.tmpPos.set(s.root.position.x, 1.75, s.root.position.z);
        const toObs = this.tmpPos.clone().sub(this.camera.position).normalize();
        const lookDot = toObs.dot(this.tmpDir);

        if (dist < 4.4 || (lookDot > 0.90 && dist < 15)) {
          s.lookExposure += dt;
          const threshold = s.behaviorMode === 'stare_still' ? 2.4 : s.behaviorMode === 'blink_gone' ? 0.32 : 0.65;
          if (dist < 4.4 || s.lookExposure > threshold) {
            s.vanished = true;
            s.root.visible = false;
            s.rimLight.intensity = 0;
            if (s.behaviorMode === 'classic_retreat') {
              this.destruction.spawnShadowDissolve(s.root.position, true);
              this.audio.playSpatial('observer_presence', s.root.position, { volume: 0.62 });
            }
            this.unlockAchievement('observer_seen');
          }
        } else {
          if (s.behaviorMode === 'blink_gone' && s.lookExposure > 0.08) {
            // Silently gone the moment you look away
            s.vanished = true;
            s.root.visible = false;
            s.rimLight.intensity = 0;
          }
          s.lookExposure = Math.max(0, s.lookExposure - dt * 1.5);
        }
        continue;
      }

      if (s.lurkState === 'dormant') {
        s.root.visible = false;
        s.rimLight.intensity = 0;
        s.stateTimer += dt;
        if (!this.currentRoom.doorOpening && s.reemergeCount < 1 && s.stateTimer > 8.5) {
          s.reemergeCount++;
          s.stateTimer = 0;
          s.lookExposure = 0;
          const hw = this.currentRoom.spec.width * 0.5;
          const hd = this.currentRoom.spec.depth * 0.5;
          if (s.wallSide === 'west') {
            s.wallSide = 'east';
            s.wallAnchor.set(hw, s.kind === 'ghost' ? 0.14 : 0, (Math.random() - 0.5) * hd);
            s.inwardNormal.set(-1, 0, 0);
          } else {
            s.wallSide = 'west';
            s.wallAnchor.set(-hw, s.kind === 'ghost' ? 0.14 : 0, (Math.random() - 0.5) * hd);
            s.inwardNormal.set(1, 0, 0);
          }
          s.emergeT = 0;
          s.lurkState = 'emerging';
          s.vanished = false;
        }
        continue;
      }

      s.root.visible = true;

      if (s.lurkState === 'emerging') {
        s.emergeT = Math.min(1, s.emergeT + dt * 0.34);
        if (s.emergeT >= 1) s.lurkState = 'peeking';
      } else if (s.lurkState === 'retreating') {
        s.emergeT = Math.max(0, s.emergeT - dt * 3.8);
        s.meshHolder.rotation.z = (s.kind === 'zombie' ? 0.22 : -0.20) * (1 - s.emergeT);
        if (s.emergeT <= 0.01) {
          s.lurkState = 'dormant';
          s.vanished = true;
          s.stateTimer = 0;
          s.root.visible = false;
          s.rimLight.intensity = 0;
          continue;
        }
      }

      const slideOffset = -0.52 + s.emergeT * 0.86;
      const hoverY = s.kind === 'ghost' ? 0.14 + Math.sin(s.phase * 1.9) * 0.08 : 0;
      s.root.position.set(
        s.wallAnchor.x + s.inwardNormal.x * slideOffset,
        hoverY,
        s.wallAnchor.z + s.inwardNormal.z * slideOffset,
      );

      const dx = this.playerPos.x - s.root.position.x;
      const dz = this.playerPos.z - s.root.position.z;
      const dist = Math.hypot(dx, dz);
      maxProximity = Math.max(maxProximity, Math.max(0, 1 - dist / 14) * s.emergeT);
      s.root.rotation.y = Math.atan2(dx, dz);

      if (s.lurkState !== 'retreating') {
        if (s.kind === 'zombie') {
          const twitch = Math.sin(s.phase * 23) > 0.94 ? 0.14 : 0;
          s.meshHolder.rotation.z = Math.sin(s.phase * 1.8) * 0.05 + twitch;
        } else {
          s.meshHolder.rotation.z = Math.sin(s.phase * 1.4) * 0.06;
        }
      }
      s.rimLight.intensity = 0.85 * s.emergeT;

      s.soundCooldown -= dt;
      if (s.soundCooldown <= 0 && s.emergeT > 0.5) {
        s.soundCooldown = 6.5 + Math.random() * 5.0;
        this.audio.playSpatial(
          s.kind === 'ghost' ? 'ghost_whisper' : 'zombie_groan',
          s.root.position,
          { volume: 0.45, occluded: false },
        );
      }

      if (s.lurkState !== 'retreating' && s.emergeT > 0.30) {
        this.tmpPos.set(s.root.position.x, s.root.position.y + 1.55, s.root.position.z);
        const toEntity = this.tmpPos.clone().sub(this.camera.position);
        const eDist = toEntity.length();
        if (eDist < 15.0) {
          toEntity.normalize();
          const lookDot = toEntity.dot(this.tmpDir);
          if (lookDot > 0.855) {
            s.lookExposure += dt;
            const threshold =
              s.behaviorMode === 'stare_still' ? 2.2 : s.behaviorMode === 'blink_gone' ? 0.24 : 0.18;
            if (s.lookExposure >= threshold) {
              if (s.behaviorMode === 'blink_gone') {
                // Silent instant disappearance — leaves you doubting whether you saw it
                s.lurkState = 'dormant';
                s.vanished = true;
                s.stateTimer = 0;
                s.root.visible = false;
                s.rimLight.intensity = 0;
                continue;
              }
              s.lurkState = 'retreating';
              if (s.behaviorMode === 'classic_retreat') {
                this.destruction.spawnShadowDissolve(s.root.position, s.kind === 'ghost');
                this.audio.playSpatial(
                  s.kind === 'ghost' ? 'ghost_whisper' : 'spooky_sting',
                  s.root.position,
                  { volume: 0.55 },
                );
                this.audio.playSpatial('spooky_poof', s.root.position, { volume: 0.28 });
                this.triggerShake(0.012, 0.12);
                this.hud.flashScreen(
                  'radial-gradient(circle, rgba(20,24,20,0.04) 20%, rgba(5,6,4,0.42) 100%)',
                  0.26,
                );
              }
            }
          } else {
            if (s.behaviorMode === 'blink_gone' && s.lookExposure > 0.06) {
              s.lurkState = 'dormant';
              s.vanished = true;
              s.stateTimer = 0;
              s.root.visible = false;
              s.rimLight.intensity = 0;
              continue;
            }
            s.lookExposure = Math.max(0, s.lookExposure - dt * 2.0);
          }
        }
      }
    }

    return maxProximity;
  }

  private updateCameraTransform(dt: number): void {
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const decay = this.shakeTimer > 0 ? this.shakeStrength : 0;
      shakeX = (Math.random() - 0.5) * 2 * decay;
      shakeY = (Math.random() - 0.5) * 2 * decay;
      if (this.shakeTimer === 0) this.shakeStrength = 0;
    }

    const targetFov = this.cameraFovOverride ?? BASE_FOV;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.set(
      this.playerPos.x + shakeX,
      this.playerPos.y + PLAYER_EYE_HEIGHT + shakeY,
      this.playerPos.z,
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.z = shakeX * 0.4 + this.cameraRollOverride;
  }

  private updateCrosshairTarget(): void {
    const spec = WEAPONS[this.weaponVM.getWeapon()];
    const aim = this.getAimedTarget(spec.range + 0.35);
    if (aim.boss) {
      this.hud.updateTarget(aim.boss.label, aim.boss.hp, aim.boss.maxHp, true);
    } else if (aim.prop) {
      this.hud.updateTarget(aim.prop.label, aim.prop.hp, aim.prop.maxHp, false);
    } else {
      this.hud.updateTarget(null);
    }

    // Only show subtle decoded transcript for reversed/mirror writing when clearly visible in gaze
    const wallMsg = this.getAimedWallMessage(6.5);
    if (wallMsg && wallMsg.isReversed && wallMsg.currentOpacity > 0.45) {
      this.hud.updateWallInspect({
        label: wallMsg.label,
        text: wallMsg.text,
        isMemory: wallMsg.isMemoryMessage,
        isReversed: wallMsg.isReversed,
      });
    } else {
      this.hud.updateWallInspect(null);
    }
  }

  private checkExitTransition(): void {
    if (!this.currentRoom || !this.currentRoom.doorOpening || this.roomTransitionLock > 0) return;
    if (this.playerPos.z < this.currentRoom.exitZ && Math.abs(this.playerPos.x) < 0.95) {
      if (this.level >= 100) {
        if (!this.inEpilogue) {
          this.room100ResumeIndex = 0;
          this.ledger.setDisplacementState(null);
          this.loadEpilogueRoom1();
          return;
        }
        this.inEpilogue = false;
        this.screen = 'victory';
        this.room100ResumeIndex = 0;
        this.ledger.setDisplacementState(null);
        this.saveData = this.buildSaveData();
        void writeSaveData(this.saveData);
        if (document.pointerLockElement === this.canvas) {
          document.exitPointerLock?.();
        }
        setTouchGamepadControls(false);
        this.hud.showVictory(
          this.totalSmashed,
          this.score,
          this.secretsFound,
          this.ledger.getRoomsWithDestructionHistory(99).length,
          this.unlockedAchievements.size,
          this.ledger.getPreferredWeapon(),
        );
        return;
      }

      // Check if player is currently completing a Displacement backtracking loop!
      const disp = this.ledger.getDisplacementState();
      if (disp) {
        const nextRem = disp.remainingRooms - 1;
        if (nextRem <= 0) {
          // Return player right back to the interrupted level with all progress preserved!
          const returnTo = disp.interruptedLevel;
          this.ledger.setDisplacementState(null);
          this.loadRoom(returnTo, true);
        } else {
          // Pick another previously visited room (or next sequential visited room)
          const visited = this.ledger
            .getVisitedLevelsBefore(disp.interruptedLevel)
            .filter((l) => !disp.visitedDisplacementRooms.includes(l));
          const nextDispRoom =
            visited.length > 0
              ? visited[Math.floor(Math.random() * visited.length)]
              : Math.min(disp.interruptedLevel - 1, this.level + 1);
          this.ledger.setDisplacementState({
            ...disp,
            remainingRooms: nextRem,
            visitedDisplacementRooms: [...disp.visitedDisplacementRooms, nextDispRoom],
          });
          this.loadRoom(nextDispRoom, true);
        }
        return;
      }

      this.loadRoom(this.level + 1, true);
    }
  }

  private loop(time: number): void {
    requestAnimationFrame((t) => this.loop(t));
    this.timer.update(time);
    const dt = this.timer.getDelta();
    this.stepSimulation(dt);
    this.renderer.render(this.scene, this.camera);
  }

  private buildStateSnapshot(): GameStateSnapshot {
    const remaining = this.getRemainingPropCount();
    const entitiesRem = this.getRemainingBossCount();
    const anySpookyVisible = Boolean(
      this.currentRoom?.spookies.some((s) => s.kind !== 'observer' && !s.destroyed && !s.vanished && s.root.visible),
    );
    const observerVisible = Boolean(
      this.currentRoom?.spookies.some((s) => s.kind === 'observer' && !s.destroyed && !s.vanished && s.root.visible),
    );
    const disp = this.ledger.getDisplacementState();
    const q = this.level === 100 ? this.room100Trial.getCurrentQuestion() : null;

    return {
      screen: this.screen,
      level: this.level,
      roomName: this.currentRoom?.spec.roomName || 'THE WELCOME HALL',
      layout: this.currentRoom?.spec.layout || 'standard',
      maxLevel: 100,
      theme: this.currentRoom?.spec.theme.id || 'classic_backrooms',
      sectorName: this.currentRoom?.spec.theme.displayName || 'SECTOR I • CLASSIC BACKROOMS',
      escalationPhase: this.currentRoom?.spec.escalationPhase || 'false_comfort',
      isFreeSmash: Boolean(this.currentRoom?.spec.isFreeSmash),
      itemsRemaining: remaining,
      itemsTotal: this.currentRoom?.props.length || 0,
      sequenceStep: this.puzzle.getStepIndex(),
      sequenceTotal: this.puzzle.getTotalSteps(),
      sequenceCompleted: this.puzzle.isCompleted(),
      punishmentActive: this.punishment.isPunishmentActive(),
      punishmentCountdown: Math.round(this.punishment.getCountdown() * 10) / 10,
      displacementActive: Boolean(disp),
      displacementRemaining: disp?.remainingRooms ?? 0,
      displacementInterruptedLevel: disp?.interruptedLevel ?? null,
      blackoutActive: this.blackoutActive,
      idleStage: this.punishment.getIdleStage(),
      returnCount: this.currentRoom?.spec.returnCount || 0,
      entitiesRemaining: entitiesRem,
      room100TrialIndex: this.level === 100 ? this.room100Trial.getCurrentIndex() : 0,
      room100TrialTotal: this.level === 100 ? this.room100Trial.getTotalTrials() : 0,
      room100Question: q ? q.promptText : null,
      historyRoomsRecorded: this.ledger.getRoomsWithDestructionHistory(99).length,
      doorOpen: Boolean(this.currentRoom?.doorOpening),
      weapon: this.weaponVM ? this.weaponVM.getWeapon() : 'bat',
      score: this.score,
      totalSmashed: this.totalSmashed,
      lives: 99,
      spookyActive: anySpookyVisible,
      observerActive: observerVisible,
      loreCollected: this.collectedLoreIds.size,
      achievementsUnlocked: this.unlockedAchievements.size,
      player: {
        x: Math.round(this.playerPos.x * 100) / 100,
        y: Math.round(this.playerPos.y * 100) / 100,
        z: Math.round(this.playerPos.z * 100) / 100,
        yaw: Math.round(this.yaw * 100) / 100,
      },
    };
  }

  private registerWindowHandle(): void {
    const self = this;
    const handle: GameHandle = {
      get state() {
        return self.buildStateSnapshot();
      },
      sim(seconds: number) {
        const steps = Math.max(1, Math.round(seconds / FIXED_STEP));
        for (let i = 0; i < steps; i++) {
          self.stepSimulation(FIXED_STEP);
        }
        self.renderer.render(self.scene, self.camera);
      },
      pause() {
        self.paused = true;
      },
      resume() {
        self.paused = false;
      },
      startGame(lvl = 1) {
        self.startPlaying(lvl);
      },
      loadRoom(lvl: number) {
        self.loadRoom(lvl, true);
      },
      setWeapon(weapon: WeaponId) {
        self.selectWeapon(weapon);
      },
      swing() {
        self.triggerSwing();
      },
      smashNext() {
        if (!self.currentRoom) return false;
        if (self.level === 100 && !self.inEpilogue) {
          const q = self.room100Trial.getCurrentQuestion();
          if (q) {
            const prop = self.currentRoom.props.find((p) => !p.destroyed && p.kind === q.answerKind);
            if (prop) {
              const useHeavy = q.trialMode === 'weapon' ? q.answerWeapon === 'hammer' : true;
              self.damageProp(prop, prop.hp + 5, new THREE.Vector3(0, 0.2, -1).normalize(), 12, useHeavy);
              return true;
            }
          }
          return false;
        }
        if (self.currentRoom.spec.isFreeSmash) {
          const prop = self.currentRoom.props.find((p) => !p.destroyed);
          if (prop) {
            self.damageProp(prop, prop.hp + 5, new THREE.Vector3(0, 0.2, -1).normalize(), 12, true);
            return true;
          }
          return false;
        }
        const nextKind = self.puzzle.getNextRequiredKind();
        if (nextKind) {
          const prop = self.currentRoom.props.find((p) => !p.destroyed && p.kind === nextKind);
          if (prop) {
            self.damageProp(prop, prop.hp + 5, new THREE.Vector3(0, 0.2, -1).normalize(), 12, true);
            return true;
          }
        }
        return false;
      },
      smashAll() {
        if (!self.currentRoom) return;
        let guard = 24;
        while (guard-- > 0 && handle.smashNext()) {
          if (self.level === 100 && !self.inEpilogue && self.room100NextTrialTimer > 0) {
            self.room100NextTrialTimer = 0;
            self.spawnCurrentRoom100Trial();
          }
        }
      },
      triggerWrongSequence() {
        if (!self.currentRoom) return false;
        if (self.level === 100 && !self.inEpilogue) {
          const q = self.room100Trial.getCurrentQuestion();
          if (q?.trialMode === 'weapon') {
            const prop = self.currentRoom.props.find((p) => !p.destroyed && p.kind === q.answerKind);
            if (prop) {
              const wrongHeavy = q.answerWeapon !== 'hammer';
              self.damageProp(prop, prop.hp + 5, new THREE.Vector3(0, 0.2, -1).normalize(), 12, wrongHeavy);
              return true;
            }
            return false;
          }
          const wrong = self.currentRoom.props.find((p) => !p.destroyed && p.kind !== q?.answerKind);
          if (wrong) {
            self.damageProp(wrong, wrong.hp + 5, new THREE.Vector3(0, 0.2, -1).normalize(), 12, true);
            return true;
          }
          return false;
        }
        const wrongProp = self.currentRoom.props.find(
          (p) => !p.destroyed && self.puzzle.wouldViolateSequence(p.kind),
        );
        if (wrongProp) {
          self.damageProp(wrongProp, wrongProp.hp + 5, new THREE.Vector3(0, 0.2, -1).normalize(), 12, true);
          return true;
        }
        return false;
      },
      triggerIdleStage(stage: 1 | 2 | 3) {
        if (!self.currentRoom) return;
        self.punishment.forceIdleStage(stage, self.currentRoom, self.createPunishmentCallbacks());
      },
      triggerDisplacement() {
        return self.triggerDisplacement('random_displacement');
      },
      teleportToExit() {
        if (!self.currentRoom) return;
        self.playerPos.set(0, 0, self.currentRoom.exitZ - 0.3);
        self.roomTransitionLock = 0;
        self.checkExitTransition();
      },
    };
    window.game = handle;
  }
}

const game = new RoomSmashGame();
game.init().catch((err) => {
  console.error('RoomSmashGame init failed:', err);
});
