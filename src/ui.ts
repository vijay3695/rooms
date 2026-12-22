import { ACHIEVEMENTS, getAllKnownLore, LoreLogFragment } from './lore';
import { AudioSettings, SaveData, WeaponId } from './types';

export interface HudCallbacks {
  onSelectWeapon: (weapon: WeaponId) => void;
  onAudioSettingsChanged: (partial: Partial<AudioSettings>) => void;
  onModalToggle: (open: boolean) => void;
}

export class HudController {
  private hud = document.getElementById('hud')!;
  private titleOverlay = document.getElementById('title-overlay')!;
  private victoryOverlay = document.getElementById('victory-overlay')!;
  private victoryStats = document.getElementById('victory-stats')!;
  private vignette = document.getElementById('vignette')!;

  private roomEl = document.getElementById('hud-room')!;
  private themeEl = document.getElementById('hud-theme')!;
  private counterPlate = document.getElementById('hud-counter-plate')!;
  private remainingEl = document.getElementById('hud-remaining')!;
  private scoreEl = document.getElementById('hud-score')!;
  private crosshair = document.getElementById('crosshair')!;
  private targetLabel = document.getElementById('target-label')!;
  private banner = document.getElementById('banner')!;
  private bannerTitle = document.getElementById('banner-title')!;
  private bannerSub = document.getElementById('banner-sub')!;
  private loreLog = document.getElementById('lore-log')!;
  private loreHeader = document.getElementById('lore-header')!;
  private loreBody = document.getElementById('lore-body')!;
  private toastEl = document.getElementById('hud-toast')!;
  private toastTitle = document.getElementById('toast-title')!;
  private toastBody = document.getElementById('toast-body')!;
  private whisperEl = document.getElementById('whisper-text')!;
  private lockHint = document.getElementById('lock-hint')!;
  private screenFlash = document.getElementById('screen-flash')!;
  private slotBat = document.getElementById('slot-bat')!;
  private slotHammer = document.getElementById('slot-hammer')!;

  // New puzzle & punishment elements
  private wallInspect = document.getElementById('wall-inspect')!;
  private wallInspectLabel = document.getElementById('wall-inspect-label')!;
  private wallInspectBody = document.getElementById('wall-inspect-body')!;
  private punishmentBar = document.getElementById('punishment-bar')!;
  private punishmentTimer = document.getElementById('punishment-timer')!;
  private punishmentReason = document.getElementById('punishment-reason')!;
  private blackoutOverlay = document.getElementById('blackout-overlay')!;
  private blackoutText = document.getElementById('blackout-text')!;

  // Modals
  private audioModal = document.getElementById('audio-modal')!;
  private archiveModal = document.getElementById('archive-modal')!;
  private archiveContent = document.getElementById('archive-content')!;

  public readonly btnPlay = document.getElementById('btn-play') as HTMLButtonElement;
  public readonly btnContinue = document.getElementById('btn-continue') as HTMLButtonElement;
  public readonly btnRestart = document.getElementById('btn-restart') as HTMLButtonElement;
  public readonly btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
  public readonly btnAudioSettings = document.getElementById('btn-audio') as HTMLButtonElement;
  public readonly btnArchive = document.getElementById('btn-archive') as HTMLButtonElement;

  private bannerTimer = 0;
  private loreTimer = 0;
  private toastTimer = 0;
  private whisperTimer = 0;
  private hitFlashTimer = 0;
  private screenFlashTimer = 0;
  private callbacks: HudCallbacks;

  constructor(callbacks: HudCallbacks) {
    this.callbacks = callbacks;

    this.slotBat.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      callbacks.onSelectWeapon('bat');
    });
    this.slotHammer.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      callbacks.onSelectWeapon('hammer');
    });

    this.btnAudioSettings.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openModal('audio');
    });
    document.getElementById('btn-close-audio')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeModals();
    });

    this.btnArchive.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openModal('archive');
    });
    document.getElementById('btn-close-archive')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeModals();
    });

    this.bindAudioSlider('slider-master', 'master');
    this.bindAudioSlider('slider-music', 'music');
    this.bindAudioSlider('slider-ambient', 'ambient');
    this.bindAudioSlider('slider-effects', 'effects');
    this.bindAudioSlider('slider-spatial', 'spatial3d');

    const hrtfToggle = document.getElementById('toggle-headphone') as HTMLInputElement | null;
    if (hrtfToggle) {
      hrtfToggle.addEventListener('change', () => {
        callbacks.onAudioSettingsChanged({ headphoneMode: hrtfToggle.checked });
      });
    }

    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
      const copy = document.getElementById('controls-copy');
      if (copy) {
        copy.innerHTML =
          '<strong>D-Pad</strong> Move &bull; <strong>Drag</strong> Look &bull; <strong>SMASH</strong> Swing &bull; <strong>SWAP</strong> Weapon';
      }
    }
  }

  private bindAudioSlider(elId: string, key: keyof Omit<AudioSettings, 'headphoneMode'>): void {
    const input = document.getElementById(elId) as HTMLInputElement | null;
    const valEl = document.getElementById(`${elId}-val`);
    if (!input) return;
    input.addEventListener('input', () => {
      const v = Math.max(0, Math.min(1, Number(input.value) / 100));
      if (valEl) valEl.textContent = `${Math.round(v * 100)}%`;
      this.callbacks.onAudioSettingsChanged({ [key]: v });
    });
  }

  public syncAudioSettingsUI(settings: AudioSettings): void {
    const setSlider = (elId: string, v: number) => {
      const input = document.getElementById(elId) as HTMLInputElement | null;
      const valEl = document.getElementById(`${elId}-val`);
      const pct = Math.round(v * 100);
      if (input) input.value = String(pct);
      if (valEl) valEl.textContent = `${pct}%`;
    };
    setSlider('slider-master', settings.master);
    setSlider('slider-music', settings.music);
    setSlider('slider-ambient', settings.ambient);
    setSlider('slider-effects', settings.effects);
    setSlider('slider-spatial', settings.spatial3d);
    const hrtf = document.getElementById('toggle-headphone') as HTMLInputElement | null;
    if (hrtf) hrtf.checked = settings.headphoneMode;
  }

  public openModal(which: 'audio' | 'archive'): void {
    this.audioModal.classList.toggle('visible', which === 'audio');
    this.archiveModal.classList.toggle('visible', which === 'archive');
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.callbacks.onModalToggle(true);
  }

  public closeModals(): void {
    const wasOpen =
      this.audioModal.classList.contains('visible') ||
      this.archiveModal.classList.contains('visible');
    this.audioModal.classList.remove('visible');
    this.archiveModal.classList.remove('visible');
    if (wasOpen) {
      this.callbacks.onModalToggle(false);
    }
  }

  public isModalOpen(): boolean {
    return (
      this.audioModal.classList.contains('visible') ||
      this.archiveModal.classList.contains('visible')
    );
  }

  public showBlackout(message?: string): void {
    this.blackoutOverlay.classList.add('visible');
    if (message) {
      this.blackoutText.textContent = message;
      this.blackoutText.classList.add('visible');
    } else {
      this.blackoutText.classList.remove('visible');
      this.blackoutText.textContent = '';
    }
  }

  public setBlackoutText(message: string | null): void {
    if (message) {
      this.blackoutText.textContent = message;
      this.blackoutText.classList.add('visible');
    } else {
      this.blackoutText.classList.remove('visible');
    }
  }

  public hideBlackout(): void {
    this.blackoutText.classList.remove('visible');
    this.blackoutOverlay.classList.remove('visible');
  }

  public renderArchive(save: SaveData, currentRoomStory?: string, currentRoomName?: string): void {
    const knownLore = getAllKnownLore(save.collectedLoreIds, save.highestLevel);
    const unlockedSet = new Set(save.achievements);

    const statsHtml = `
      <div class="archive-stats-grid">
        <div class="stat-box"><div class="stat-val">${save.highestLevel}/100</div><div class="stat-lbl">Highest Room</div></div>
        <div class="stat-box"><div class="stat-val">${save.totalSmashed}</div><div class="stat-lbl">Items Broken</div></div>
        <div class="stat-box"><div class="stat-val">${save.roomsCleared}</div><div class="stat-lbl">Rooms Cleared</div></div>
        <div class="stat-box"><div class="stat-val">${save.secretsFound}</div><div class="stat-lbl">Finds</div></div>
      </div>
    `;

    const roomStoryHtml = currentRoomStory
      ? `<div class="archive-section-title">CURRENT ROOM // ${currentRoomName || 'STAGE'}</div>
         <div class="lore-entry"><div class="lore-entry-body">${currentRoomStory}</div></div>`
      : '';

    const achHtml = ACHIEVEMENTS.map((a) => {
      const done = unlockedSet.has(a.id);
      return `<div class="ach-item ${done ? 'unlocked' : ''}">
        <span class="ach-badge">${done ? 'UNLOCKED' : 'LOCKED'}</span>
        <div>
          <div class="ach-title">${a.title}</div>
          <div class="ach-desc">${a.description}</div>
        </div>
      </div>`;
    }).join('');

    const loreHtml = knownLore
      .map(
        (l) => `<div class="lore-entry">
        <div class="lore-entry-head">${l.header}</div>
        <div class="lore-entry-body">${l.body}</div>
      </div>`,
      )
      .join('');

    this.archiveContent.innerHTML = `
      ${statsHtml}
      ${roomStoryHtml}
      <div class="archive-section-title">ACHIEVEMENTS (${unlockedSet.size}/${ACHIEVEMENTS.length})</div>
      <div class="ach-list">${achHtml}</div>
      ${knownLore.length > 0 ? `<div class="archive-section-title">NOTES (${knownLore.length})</div><div class="lore-list">${loreHtml}</div>` : ''}
    `;
  }

  public setContinueLevel(level: number): void {
    if (level > 1) {
      this.btnContinue.style.display = 'inline-block';
      this.btnContinue.textContent = `CONTINUE ROOM ${level}`;
    } else {
      this.btnContinue.style.display = 'none';
    }
  }

  public showTitle(): void {
    this.closeModals();
    this.hideBlackout();
    this.hidePunishmentCountdown();
    this.updateWallInspect(null);
    this.titleOverlay.classList.add('visible');
    this.victoryOverlay.classList.remove('visible');
    this.hud.classList.remove('visible');
  }

  public showPlaying(): void {
    this.titleOverlay.classList.remove('visible');
    this.victoryOverlay.classList.remove('visible');
    this.hud.classList.add('visible');
  }

  public showVictory(
    totalSmashed: number,
    score: number,
    secretsFound: number,
    roomsRecorded: number,
    achievementsUnlocked = 0,
    preferredWeapon: WeaponId | null = null,
  ): void {
    this.closeModals();
    this.hideBlackout();
    this.hidePunishmentCountdown();
    this.updateWallInspect(null);
    this.titleOverlay.classList.remove('visible');
    this.hud.classList.remove('visible');
    const weaponLine =
      preferredWeapon === 'hammer'
        ? ' &bull; Favorite: <strong>Sledgehammer</strong>'
        : preferredWeapon === 'bat'
          ? ' &bull; Favorite: <strong>Baseball Bat</strong>'
          : '';
    this.victoryStats.innerHTML =
      `You walked back through Room 1. Every room before it still remembered.<br><br>` +
      `<strong>${totalSmashed}</strong> Broken &bull; <strong>${score.toLocaleString()}</strong> Score &bull; <strong>${roomsRecorded}</strong> Rooms Remembered &bull; <strong>${secretsFound}</strong> Finds &bull; <strong>${achievementsUnlocked}/${ACHIEVEMENTS.length}</strong> Milestones${weaponLine}`;
    this.victoryOverlay.classList.add('visible');
  }

  public updateRoom(level: number, roomName: string, sectorName: string, hasPresence: boolean): void {
    this.roomEl.textContent = `ROOM ${level} / 100`;
    if (level === 100) {
      this.themeEl.textContent = '';
      this.themeEl.classList.remove('boss', 'spooky');
    } else if (level <= 10) {
      this.themeEl.textContent = roomName;
      this.themeEl.classList.remove('spooky', 'boss');
    } else {
      this.themeEl.textContent = `${roomName} • ${sectorName}`;
      this.themeEl.classList.toggle('spooky', hasPresence);
      this.themeEl.classList.remove('boss');
    }

    const dread = level <= 10 ? 0.22 : 0.34 + (level / 100) * 0.38;
    this.vignette.style.setProperty('--vignette-alpha', dread.toFixed(2));
  }

  public updateCounts(
    mode: 'free_smash' | 'sequence' | 'room100',
    primaryVal: number,
    primaryTotal: number,
    doorOpen: boolean,
    totalSmashed: number,
    score: number,
  ): void {
    if (doorOpen) {
      this.remainingEl.textContent = 'EXIT UNLOCKED';
      this.counterPlate.classList.add('cleared');
    } else if (mode === 'room100') {
      this.remainingEl.textContent = `TRIAL ${primaryVal} / ${primaryTotal}`;
      this.counterPlate.classList.remove('cleared');
    } else if (mode === 'free_smash') {
      this.remainingEl.textContent = `ITEMS LEFT: ${primaryVal} / ${primaryTotal}`;
      this.counterPlate.classList.remove('cleared');
    } else {
      // Sequence room: don't expose "SEQUENCE" label explicitly; show items left cleanly
      this.remainingEl.textContent = `ITEMS LEFT: ${primaryVal}`;
      this.counterPlate.classList.remove('cleared');
    }
    this.scoreEl.textContent = `BROKEN: ${totalSmashed} • ${score.toLocaleString()}`;
  }

  public updateWeapon(weapon: WeaponId): void {
    this.slotBat.classList.toggle('active', weapon === 'bat');
    this.slotHammer.classList.toggle('active', weapon === 'hammer');
  }

  public updateTarget(label: string | null, hp?: number, maxHp?: number, isBoss = false): void {
    if (label) {
      this.crosshair.classList.add('target-active');
      this.crosshair.classList.toggle('boss-target', isBoss);
      const hpStr = hp !== undefined && maxHp !== undefined && maxHp > 1 ? ` [${hp}/${maxHp}]` : '';
      this.targetLabel.textContent = `${label}${hpStr}`;
      this.targetLabel.classList.toggle('boss', isBoss);
      this.targetLabel.classList.add('visible');
    } else {
      this.crosshair.classList.remove('target-active', 'boss-target');
      this.targetLabel.classList.remove('visible', 'boss');
    }
  }

  public updateWallInspect(info: { label: string; text: string; isMemory?: boolean; isReversed?: boolean } | null): void {
    if (!info) {
      this.wallInspect.classList.remove('visible', 'memory');
      return;
    }
    this.wallInspectLabel.textContent = info.isReversed
      ? `${info.label} (MIRROR DECODED)`
      : info.label;
    this.wallInspectBody.textContent = info.text;
    this.wallInspect.classList.toggle('memory', Boolean(info.isMemory));
    this.wallInspect.classList.add('visible');
  }

  public updatePunishmentCountdown(secondsLeft: number, reason: string): void {
    this.punishmentBar.classList.add('visible');
    this.punishmentTimer.textContent = `${secondsLeft.toFixed(1)}s`;
    this.punishmentReason.textContent = reason;
    this.punishmentReason.style.display = reason ? 'block' : 'none';
  }

  public hidePunishmentCountdown(): void {
    this.punishmentBar.classList.remove('visible');
  }

  public setLockHintVisible(visible: boolean): void {
    this.lockHint.classList.toggle('visible', visible);
  }

  public setMuted(muted: boolean): void {
    this.btnMute.textContent = muted ? 'MUTE' : 'SFX';
  }

  public flashHit(): void {
    this.hitFlashTimer = 0.12;
    this.crosshair.classList.add('hit-flash');
  }

  public flashScreen(colorCss: string, duration = 0.35): void {
    this.screenFlash.style.background = colorCss;
    this.screenFlash.style.opacity = '1';
    this.screenFlashTimer = duration;
  }

  public showBanner(title: string, sub: string, duration = 2.6, spooky = false): void {
    this.bannerTitle.textContent = title;
    this.bannerSub.textContent = sub;
    this.banner.classList.toggle('spooky', spooky);
    this.banner.classList.add('visible');
    this.bannerTimer = duration;
  }

  public showLoreFragment(fragment: LoreLogFragment, duration = 7.2): void {
    this.loreHeader.textContent = fragment.header;
    this.loreBody.textContent = fragment.body;
    this.loreLog.classList.add('visible');
    this.loreTimer = duration;
  }

  public showToast(title: string, body: string, duration = 4.0): void {
    this.toastTitle.textContent = title;
    this.toastBody.textContent = body;
    this.toastEl.classList.add('visible');
    this.toastTimer = duration;
  }

  public showWhisper(text: string, duration = 2.8): void {
    this.whisperEl.textContent = text;
    this.whisperEl.classList.add('visible');
    this.whisperTimer = duration;
  }

  public update(dt: number): void {
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.banner.classList.remove('visible');
    }
    if (this.loreTimer > 0) {
      this.loreTimer -= dt;
      if (this.loreTimer <= 0) this.loreLog.classList.remove('visible');
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.remove('visible');
    }
    if (this.whisperTimer > 0) {
      this.whisperTimer -= dt;
      if (this.whisperTimer <= 0) this.whisperEl.classList.remove('visible');
    }
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dt;
      if (this.hitFlashTimer <= 0) this.crosshair.classList.remove('hit-flash');
    }
    if (this.screenFlashTimer > 0) {
      this.screenFlashTimer -= dt;
      if (this.screenFlashTimer <= 0) this.screenFlash.style.opacity = '0';
    }
  }
}
