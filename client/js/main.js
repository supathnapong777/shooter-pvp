import * as THREE from 'three';
import {
  BASE_MOVE_SPEED,
  SPRINT_MULTIPLIER,
  CROUCH_MULTIPLIER,
  ADS_MULTIPLIER,
  EYE_HEIGHT,
  CROUCH_EYE_HEIGHT,
} from '/shared/constants.js';
import { getOperator } from '/shared/operators.js';
import { getPrimaryWeapon, getSecondaryWeapon, getGrenade, getWeaponById } from '/shared/weapons.js';
import { MAP_DATA } from '/shared/mapData.js';
import { stepPlayerPhysics } from '/shared/collision.js';
import { World3D } from './world.js';
import { RemotePlayerMesh } from './playerModel.js';
import { FPSViewModel } from './viewModel.js';
import { FPSControls } from './controls.js';
import { TacticalAudio } from './audio.js';
import { TacticalHUD } from './hud.js';

class StrikeProtocolClient {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.08, 320);
    this.camera.rotation.order = 'YXZ';

    this.world = new World3D();
    this.world.scene.add(this.camera);
    this.viewModel = new FPSViewModel(this.camera);
    this.audio = new TacticalAudio();

    this.ws = null;
    this.joined = false;
    this.myId = null;
    this.serverState = null;
    this.me = null;
    this.remoteMeshes = new Map();

    // Local predicted FPS physics state
    this.localState = {
      x: -35,
      y: 0,
      z: 0,
      vy: 0,
      grounded: true,
    };
    this.currentEyeY = EYE_HEIGHT;
    this.currentFov = 75;
    this.lastShotClientAt = 0;
    this.lastStateSendAt = 0;
    this.footstepAccum = 0;
    this.screenShake = 0;
    this.wasFlashed = false;
    this.menuOpen = false;
    this.localActiveSlot = 'primary';
    this.switchGraceUntil = 0;
    this.lastGrenadeClientAt = 0;

    this.controls = new FPSControls(this.canvas, {
      onLockChange: (locked) => {
        if (!this.joined) return;
        if (!locked && !this.hud.isOperatorModalOpen() && this.serverState?.matchState !== 'intermission') {
          this.hud.showPause(true, this.serverState?.mode || 'tdm', this.serverState?.botCount ?? 5);
        } else if (locked) {
          this.hud.showPause(false);
        }
      },
      onMouseMove: (dx, dy) => {
        this.viewModel.addMouseSway(dx, dy);
      },
      getAdsSensScale: () => {
        const w = this._getMyActiveWeapon();
        return w.scopeOverlay ? 0.35 : 0.65;
      },
      isInMatch: () => this.joined,
      onReload: () => {
        const w = this._getMyActiveWeapon();
        if (w.type === 'melee') return;
        if (this.me?.alive && !this.me.reloading && this.me.ammo < this.me.maxAmmo) {
          this.send({ type: 'reload' });
          this.audio.playReload();
        }
      },
      onSkill: () => {
        if (!this.me?.alive) return;
        this.send({ type: 'skill', yaw: this.controls.yaw, pitch: this.controls.pitch });
      },
      onSwitchWeapon: (slot) => {
        this._switchWeapon(slot);
      },
      onThrowGrenade: () => {
        this._throwGrenade();
      },
      onToggleOperatorMenu: () => {
        if (this.hud.isOperatorModalOpen()) {
          this.hud.closeOperatorModal();
        } else {
          this.controls.exitLock();
          this.hud.openOperatorModal();
        }
      },
      onScoreboardToggle: (show) => {
        this.hud.showScoreboard(show);
      },
    });

    this.hud = new TacticalHUD({
      onDeploy: (cfg) => this.deployToMatch(cfg),
      onResume: () => {
        this.hud.showPause(false);
        this.controls.requestLock();
      },
      onModalStateChange: (open) => {
        this.menuOpen = open;
      },
      onApplyLoadout: (cfg) => {
        this.send({ type: 'change_loadout', ...cfg });
      },
      onSwitchTeam: () => {
        this.send({ type: 'switch_team' });
      },
      onConfigureMatch: (cfg) => {
        this.send({ type: 'configure_match', ...cfg });
      },
      onSensitivityChange: (val) => {
        this.controls.sensitivity = val;
      },
      onVolumeChange: (val) => {
        this.audio.setVolume(val);
      },
    });

    // Click canvas to re-lock pointer during gameplay
    this.canvas.addEventListener('click', () => {
      if (this.joined && !this.controls.locked && !this.hud.isOperatorModalOpen() && this.me?.alive) {
        this.controls.requestLock();
      }
    });

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // Lobby preview fly-around camera
    this.lobbyAngle = 0;
    this.lastFrameTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  deployToMatch({ name, operatorId, primaryId, secondaryId, grenadeId, mode, botCount }) {
    this.audio.unlock();
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const wsUrl = `${proto}://${location.host}`;

    if (this.ws && this.ws.readyState <= 1) {
      this.ws.close();
    }

    this.ws = new WebSocket(wsUrl);
    this.ws.onopen = () => {
      this.send({
        type: 'join',
        name,
        operatorId,
        primaryId,
        secondaryId,
        grenadeId,
        mode,
        botCount,
        applyMatchConfig: true,
      });
    };

    this.ws.onmessage = (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      this._handleServerMessage(msg);
    };

    this.ws.onclose = () => {
      if (this.joined) {
        this.hud.showToast('การเชื่อมต่อเซิร์ฟเวอร์ขาดหาย กำลังพยายามเชื่อมต่อใหม่...', 4);
      }
    };
  }

  send(obj) {
    if (this.ws && this.ws.readyState === 1) {
      this.ws.send(JSON.stringify(obj));
    }
  }

  _getMyActiveWeapon() {
    if (!this.me) return getPrimaryWeapon('m4a1');
    const slot = performance.now() < this.switchGraceUntil ? this.localActiveSlot : this.me.activeSlot || 'primary';
    return slot === 'secondary'
      ? getSecondaryWeapon(this.me.secondaryId)
      : getPrimaryWeapon(this.me.primaryId);
  }

  _switchWeapon(slot) {
    if (!this.me || !this.me.alive || this.serverState?.matchState !== 'playing') return;
    const target =
      slot === 'toggle'
        ? this.localActiveSlot === 'primary'
          ? 'secondary'
          : 'primary'
        : slot === 'secondary'
          ? 'secondary'
          : 'primary';
    if (target === this.localActiveSlot) return;

    this.localActiveSlot = target;
    this.switchGraceUntil = performance.now() + 260;
    this.send({ type: 'switch_weapon', slot: target });
    this.audio.playWeaponSwitch();

    const op = getOperator(this.me.operatorId);
    const w = target === 'secondary' ? getSecondaryWeapon(this.me.secondaryId) : getPrimaryWeapon(this.me.primaryId);
    this.viewModel.setWeapon(w.id, op.accentColor);
  }

  _throwGrenade() {
    if (!this.me || !this.me.alive || this.serverState?.matchState !== 'playing') return;
    const now = performance.now();
    if ((this.me.grenadeCount ?? 0) <= 0 || (this.me.grenadeCooldown ?? 0) > 0 || now - this.lastGrenadeClientAt < 1100) {
      return;
    }
    this.lastGrenadeClientAt = now;
    this.send({
      type: 'throw_grenade',
      yaw: this.controls.yaw,
      pitch: this.controls.pitch,
    });
    this.viewModel.triggerThrow();
    this.audio.playGrenadeThrow(0);
  }

  _handleServerMessage(msg) {
    switch (msg.type) {
      case 'welcome': {
        this.myId = msg.playerId;
        this.joined = true;
        this.localState.x = msg.x;
        this.localState.y = msg.y;
        this.localState.z = msg.z;
        this.localState.vy = 0;
        this.controls.yaw = msg.yaw || 0;
        this.controls.pitch = 0;
        this.localActiveSlot = msg.activeSlot || 'primary';
        const op = getOperator(msg.operatorId);
        this.viewModel.setWeapon(msg.primaryId || op.defaultPrimaryId, op.accentColor);
        this.hud.showInMatch();
        this.controls.requestLock();
        this.hud.showToast(`เข้าสู่ OUTPOST ECHO — [1/2] สลับปืน | [G] ขว้างระเบิด | [E] สกิล | [B] เปลี่ยนอาวุธ`, 4.5);
        break;
      }

      case 'respawn': {
        this.localState.x = msg.x;
        this.localState.y = msg.y;
        this.localState.z = msg.z;
        this.localState.vy = 0;
        this.controls.yaw = msg.yaw || 0;
        this.controls.pitch = 0;
        this.localActiveSlot = msg.activeSlot || 'primary';
        const op = getOperator(msg.operatorId);
        this.viewModel.setWeapon(msg.primaryId || op.defaultPrimaryId, op.accentColor);
        break;
      }

      case 'position_correct': {
        this.localState.x = msg.x;
        this.localState.y = msg.y;
        this.localState.z = msg.z;
        this.localState.vy = 0;
        break;
      }

      case 'loadout_changed':
      case 'operator_changed': {
        const op = getOperator(msg.operatorId);
        const primary = getPrimaryWeapon(msg.primaryId || op.defaultPrimaryId);
        const secondary = getSecondaryWeapon(msg.secondaryId || op.defaultSecondaryId);
        const grenade = getGrenade(msg.grenadeId || op.defaultGrenadeId);
        if (msg.immediate) {
          this.localActiveSlot = 'primary';
          this.viewModel.setWeapon(primary.id, op.accentColor);
          this.hud.showToast(
            `เปลี่ยนชุดเป็น ${op.name} | ${primary.name} + ${secondary.name} + ${grenade.nameTh}`,
            3.2
          );
        } else {
          this.hud.showToast(`บันทึกชุด ${op.name} (${primary.name} / ${secondary.name}) — ใช้ตอนเกิดใหม่`, 3.2);
        }
        break;
      }

      case 'hit_confirm': {
        this.hud.triggerHitmarker(msg.headshot, msg.killed);
        this.audio.playHitmarker(msg.headshot, msg.killed);
        break;
      }

      case 'damaged': {
        this.hud.triggerDamageDirection(msg.fromX, msg.fromZ, this.localState.x, this.localState.z, this.controls.yaw);
        this.screenShake = Math.min(0.08, this.screenShake + 0.025);
        break;
      }

      case 'died': {
        this.hud.showDeathInfo(msg);
        break;
      }

      case 'match_reset': {
        this.hud.showToast(`เริ่มแมตช์ใหม่ (${msg.mode.toUpperCase()})`, 3.0);
        break;
      }

      case 'state': {
        this.serverState = msg;
        this.me = msg.players.find((p) => p.id === this.myId) || null;
        if (this.me) {
          const op = getOperator(this.me.operatorId);
          if (performance.now() >= this.switchGraceUntil) {
            this.localActiveSlot = this.me.activeSlot || 'primary';
            this.viewModel.setWeapon(this.me.activeWeaponId || this.me.primaryId, op.accentColor);
          }
          // Flashbang ringing sound edge trigger
          if (this.me.flashTimer > 0.4 && !this.wasFlashed) {
            this.audio.playFlashRing(this.me.flashIntensity || 0.8);
            this.wasFlashed = true;
          } else if (this.me.flashTimer <= 0.1) {
            this.wasFlashed = false;
          }
        }
        this._processEvents(msg.events || []);
        break;
      }
    }
  }

  _processEvents(events) {
    for (const ev of events) {
      if (ev.type === 'shot') {
        const isMine = ev.shooterId === this.myId;
        this.world.spawnTracer(ev.from, ev.to, ev.weaponType === 'turret');
        if (ev.hitType && ev.hitType !== 'none') {
          this.world.spawnImpact(ev.to, ev.hitType);
        }
        if (!isMine && !ev.silentVisualOnly) {
          const dist = Math.hypot(ev.from.x - this.localState.x, ev.from.z - this.localState.z);
          this.audio.playGunshot(ev.suppressed ? 'suppressed' : ev.weaponType, dist);
        }
      } else if (ev.type === 'melee') {
        if (ev.to && ev.hitType && ev.hitType !== 'none') {
          this.world.spawnImpact(ev.to, ev.hitType);
        }
        if (ev.shooterId !== this.myId) {
          const dist = Math.hypot(ev.from.x - this.localState.x, ev.from.z - this.localState.z);
          this.audio.playMelee(ev.hitType !== 'none', dist);
        }
      } else if (ev.type === 'grenade_throw') {
        if (ev.playerId !== this.myId) {
          const dist = Math.hypot(ev.x - this.localState.x, ev.z - this.localState.z);
          this.audio.playGrenadeThrow(dist);
        }
      } else if (ev.type === 'kill') {
        this.hud.addKillFeed(ev, this.myId);
      } else if (ev.type === 'explosion') {
        this.world.spawnExplosion(ev);
        const dist = Math.hypot(ev.x - this.localState.x, ev.z - this.localState.z);
        this.audio.playExplosion(ev.kind, dist);
        if ((ev.kind === 'c4' || ev.kind === 'frag' || ev.kind === 'incendiary') && dist < 18) {
          this.screenShake = Math.min(0.14, this.screenShake + (1 - dist / 18) * 0.1);
        }
      } else if (ev.type === 'skill_used') {
        if (ev.playerId === this.myId) {
          this.audio.playSkillSfx(ev.skillId);
        }
      }
    }
  }

  _getClientShieldBoxes() {
    if (!this.serverState) return [];
    const out = [];
    for (const d of this.serverState.deployables) {
      if (d.type === 'shield') {
        const rx = Math.cos(d.yaw || 0);
        const rz = -Math.sin(d.yaw || 0);
        for (const off of [-0.88, 0, 0.88]) {
          const cx = d.x + rx * off;
          const cz = d.z + rz * off;
          out.push({
            minX: cx - 0.42,
            maxX: cx + 0.42,
            minY: d.y,
            maxY: d.y + 1.95,
            minZ: cz - 0.42,
            maxZ: cz + 0.42,
          });
        }
      }
    }
    return out;
  }

  _updateLocalPlayer(dt) {
    if (!this.me || !this.me.alive || this.serverState?.matchState !== 'playing') {
      this.controls.justClickedLeft = false;
      return;
    }

    const op = getOperator(this.me.operatorId);
    const activeW = this._getMyActiveWeapon();
    const isMelee = activeW.type === 'melee';
    const k = this.controls.keys;

    let fwd = (k.forward ? 1 : 0) - (k.backward ? 1 : 0);
    let side = (k.right ? 1 : 0) - (k.left ? 1 : 0);
    const isMoving = fwd !== 0 || side !== 0;
    const isCrouched = k.crouch;
    const isAds = this.controls.mouseDownRight && !this.me.reloading && !isMelee;
    const isSprinting = k.sprint && fwd > 0 && !isCrouched && !isAds && !this.controls.mouseDownLeft;

    let speed = BASE_MOVE_SPEED * op.speedMult * (activeW.moveMult || 1.0);
    if (this.me.adrenaline) speed *= 1.4;
    if (isSprinting) speed *= SPRINT_MULTIPLIER;
    else if (isCrouched) speed *= CROUCH_MULTIPLIER;
    else if (isAds) speed *= ADS_MULTIPLIER;

    // Forward vector = (-sin(yaw), -cos(yaw)), Right vector = (cos(yaw), -sin(yaw))
    const sinY = Math.sin(this.controls.yaw);
    const cosY = Math.cos(this.controls.yaw);
    let moveX = -sinY * fwd + cosY * side;
    let moveZ = -cosY * fwd - sinY * side;
    const len = Math.hypot(moveX, moveZ);
    if (len > 0.01) {
      moveX = (moveX / len) * speed;
      moveZ = (moveZ / len) * speed;
    }

    const shieldBoxes = this._getClientShieldBoxes();
    stepPlayerPhysics(
      this.localState,
      moveX,
      moveZ,
      k.jump,
      isCrouched,
      dt,
      MAP_DATA.boxes,
      MAP_DATA.ramps,
      shieldBoxes
    );

    // Footstep sound (silent while Phantom cloaked!)
    if (isMoving && this.localState.grounded && !isCrouched && !this.me.cloaked) {
      this.footstepAccum += dt * (isSprinting ? 2.6 : 1.75);
      if (this.footstepAccum >= 1) {
        this.footstepAccum = 0;
        this.audio.playFootstep(isSprinting);
      }
    }

    // Weapon shooting / melee logic (supports auto hold, semi-auto/bolt & melee slash)
    const wantsFire = activeW.auto ? this.controls.mouseDownLeft : this.controls.justClickedLeft;
    this.controls.justClickedLeft = false;

    const now = performance.now();
    const inSwitchGrace = now < this.switchGraceUntil;
    const isReloadingNow = inSwitchGrace ? false : this.me.reloading;
    const activeAmmo =
      this.localActiveSlot === 'secondary'
        ? this.me.secondaryAmmo ?? this.me.ammo
        : this.me.primaryAmmo ?? this.me.ammo;
    const fireInterval = (60 / activeW.rpm) * 1000;
    const hasAmmo = isMelee || activeAmmo > 0;
    if (this.controls.locked && wantsFire && !isReloadingNow && hasAmmo && now - this.lastShotClientAt >= fireInterval) {
      this.lastShotClientAt = now;
      this.send({
        type: 'shoot',
        yaw: this.controls.yaw,
        pitch: this.controls.pitch,
        ads: isAds,
        crouched: isCrouched,
      });

      if (isMelee) {
        this.audio.playMelee(false, 0);
        this.viewModel.triggerFire(1, true);
      } else {
        this.audio.playGunshot(activeW.suppressed ? 'suppressed' : activeW.soundType, 0);
        const recoilMult = (this.me.adrenaline ? 0.5 : 1.0) * (isAds ? 0.72 : 1.0) * (isCrouched ? 0.75 : 1.0);
        this.viewModel.triggerFire(recoilMult, activeW.suppressed);
        this.controls.applyRecoil(
          activeW.recoilPitch * recoilMult,
          (Math.random() - 0.5) * 2 * activeW.recoilYaw * recoilMult
        );
      }
    }

    // Smooth camera eye height & FOV zoom
    const targetEye = isCrouched ? CROUCH_EYE_HEIGHT : EYE_HEIGHT;
    this.currentEyeY += (targetEye - this.currentEyeY) * Math.min(1, dt * 14);

    const targetFov = isAds ? activeW.adsFov : isSprinting ? 82 : 75;
    if (Math.abs(targetFov - this.currentFov) > 0.05) {
      this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 14);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Screen shake decay
    this.screenShake = Math.max(0, this.screenShake - dt * 0.25);
    const sx = (Math.random() - 0.5) * this.screenShake;
    const sy = (Math.random() - 0.5) * this.screenShake;

    this.camera.position.set(this.localState.x + sx, this.localState.y + this.currentEyeY + sy, this.localState.z);
    this.camera.rotation.y = this.controls.yaw;
    this.camera.rotation.x = this.controls.pitch;

    const hideForScope = isAds && activeW.scopeOverlay && !this.me.reloading;
    this.viewModel.update(dt, {
      ads: isAds,
      sprinting: isSprinting,
      moving: isMoving && this.localState.grounded,
      reloading: this.me.reloading && !isMelee,
      alive: this.me.alive,
      hideForScope,
    });

    // Send movement update to server at 30Hz
    if (now - this.lastStateSendAt >= 33) {
      this.lastStateSendAt = now;
      this.send({
        type: 'state_update',
        x: this.localState.x,
        y: this.localState.y,
        z: this.localState.z,
        yaw: this.controls.yaw,
        pitch: this.controls.pitch,
        crouched: isCrouched,
        sprinting: isSprinting,
        ads: isAds,
      });
    }
  }

  _syncRemotePlayers(dt) {
    if (!this.serverState) return;
    const activeIds = new Set();
    const myTeam = this.me?.team || 'alpha';
    const mode = this.serverState.mode;

    // Check if my side has an active Ghost Recon Pulse
    const reconSources = this.serverState.players.filter(
      (p) => p.alive && p.reconActive && (p.id === this.myId || (mode === 'tdm' && p.team === myTeam))
    );

    for (const p of this.serverState.players) {
      if (p.id === this.myId) continue;
      activeIds.add(p.id);

      const isFriendly = mode === 'tdm' && p.team === myTeam;
      let mesh = this.remoteMeshes.get(p.id);
      if (!mesh || mesh.operatorId !== p.operatorId || mesh.isFriendly !== isFriendly) {
        if (mesh) this.world.scene.remove(mesh.root);
        mesh = new RemotePlayerMesh(p, isFriendly);
        this.world.scene.add(mesh.root);
        this.remoteMeshes.set(p.id, mesh);
      }

      const thermalRevealed =
        !isFriendly &&
        reconSources.some((src) => Math.hypot(p.x - src.x, p.z - src.z) <= 46);

      mesh.updateFromServer(p, isFriendly, thermalRevealed, dt);
    }

    for (const [id, mesh] of this.remoteMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.world.scene.remove(mesh.root);
        this.remoteMeshes.delete(id);
      }
    }
  }

  loop(now) {
    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    if (!this.joined) {
      // Cinematic rotating camera over OUTPOST ECHO in Lobby
      this.lobbyAngle += dt * 0.14;
      this.camera.position.set(Math.cos(this.lobbyAngle) * 32, 16, Math.sin(this.lobbyAngle) * 32);
      this.camera.lookAt(0, 2.5, 0);
      this.viewModel.root.visible = false;
    } else {
      this._updateLocalPlayer(dt);
      this._syncRemotePlayers(dt);
      if (this.serverState) {
        this.world.syncDeployables(this.serverState.deployables, this.me?.team || 'alpha', this.serverState.mode);
        this.world.syncProjectiles(this.serverState.projectiles);
      }

      // Death camera gently pulls up so you see the battlefield
      if (this.me && !this.me.alive) {
        this.camera.position.set(this.localState.x, this.localState.y + 4.5, this.localState.z);
        this.camera.rotation.x = -0.55;
        this.viewModel.root.visible = false;
      }

      const k = this.controls.keys;
      const isMoving = k.forward || k.backward || k.left || k.right;
      const isAds = this.controls.mouseDownRight && !this.me?.reloading;
      const isSprinting = k.sprint && k.forward && !k.crouch && !isAds;
      this.hud.update(dt, this.serverState, this.me, this.localState, this.controls.yaw, isAds, isMoving, isSprinting, this.myId);
    }

    this.world.updateFX(dt);
    this.renderer.render(this.world.scene, this.camera);
    requestAnimationFrame((t) => this.loop(t));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__game = new StrikeProtocolClient();
});
