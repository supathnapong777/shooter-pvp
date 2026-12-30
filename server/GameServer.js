import {
  TICK_RATE,
  TICK_MS,
  EYE_HEIGHT,
  CROUCH_EYE_HEIGHT,
  RESPAWN_TIME,
  SPAWN_PROTECTION_TIME,
  MODES,
  TEAMS,
  MATCH_SETTINGS,
  GRAVITY,
  BASE_MOVE_SPEED,
  SPRINT_MULTIPLIER,
} from '../shared/constants.js';
import { OPERATORS, getOperator } from '../shared/operators.js';
import {
  SECONDARY_WEAPONS,
  GRENADES,
  getPrimaryWeapon,
  getSecondaryWeapon,
  getGrenade,
} from '../shared/weapons.js';
import { MAP_DATA } from '../shared/mapData.js';
import {
  stepPlayerPhysics,
  raycastWorld,
  raycastPlayer,
  hasLineOfSight,
  getForwardDir,
} from '../shared/collision.js';
import { createBotState, getBotCallsign, updateBotAI } from './BotAI.js';

let nextEntityId = 1;
function makeId(prefix) {
  return `${prefix}_${nextEntityId++}`;
}

export class GameServer {
  constructor() {
    this.players = new Map(); // id -> player
    this.sockets = new Map(); // id -> ws
    this.deployables = [];
    this.projectiles = [];
    this.pendingEvents = [];

    this.mode = MODES.TDM;
    this.targetBotCount = 5;
    this.matchState = 'playing'; // 'playing' | 'intermission'
    this.matchTimer = MATCH_SETTINGS.MATCH_DURATION_SEC;
    this.intermissionTimer = 0;
    this.scores = { alpha: 0, bravo: 0 };
    this.winnerText = '';

    this.tickCount = 0;
    this.lastTickTime = Date.now();

    this.syncBots();
    this.interval = setInterval(() => this.tick(), TICK_MS);
  }

  stop() {
    if (this.interval) clearInterval(this.interval);
  }

  areEnemies(a, b) {
    if (!a || !b || a.id === b.id) return false;
    if (this.mode === MODES.FFA) return true;
    return a.team !== b.team;
  }

  isEnemyTeam(teamA, ownerIdA, playerB) {
    if (!playerB) return false;
    if (ownerIdA === playerB.id) return false;
    if (this.mode === MODES.FFA) return true;
    return teamA !== playerB.team;
  }

  isRevealedTo(target, viewer) {
    if (!target.alive || !this.areEnemies(target, viewer)) return false;
    for (const p of this.players.values()) {
      if (!p.alive || p.reconPulseTimer <= 0) continue;
      const sameSide = p.id === viewer.id || (this.mode === MODES.TDM && p.team === viewer.team);
      if (!sameSide) continue;
      const dist = Math.hypot(target.x - p.x, target.z - p.z);
      if (dist <= 46) return true;
    }
    return false;
  }

  pickTeam(requestedTeam) {
    if (this.mode === MODES.FFA) return TEAMS.FFA;
    if (requestedTeam === TEAMS.ALPHA || requestedTeam === TEAMS.BRAVO) return requestedTeam;
    let alphaCount = 0;
    let bravoCount = 0;
    for (const p of this.players.values()) {
      if (p.team === TEAMS.ALPHA) alphaCount++;
      else if (p.team === TEAMS.BRAVO) bravoCount++;
    }
    return alphaCount <= bravoCount ? TEAMS.ALPHA : TEAMS.BRAVO;
  }

  pickSpawn(team, ignorePlayerId) {
    const list =
      this.mode === MODES.FFA
        ? MAP_DATA.spawns.ffa
        : team === TEAMS.BRAVO
          ? MAP_DATA.spawns.bravo
          : MAP_DATA.spawns.alpha;

    // Pick spawn furthest from nearest living enemy
    let bestSpawn = list[0];
    let bestMinDist = -1;

    for (const sp of list) {
      let minDist = 999;
      for (const other of this.players.values()) {
        if (other.id === ignorePlayerId || !other.alive) continue;
        if (this.mode === MODES.TDM && other.team === team) continue;
        const d = Math.hypot(other.x - sp.x, other.z - sp.z);
        if (d < minDist) minDist = d;
      }
      // Small jitter so spawns don't repeat identically
      const score = minDist + Math.random() * 4;
      if (score > bestMinDist) {
        bestMinDist = score;
        bestSpawn = sp;
      }
    }

    return {
      x: bestSpawn.x + (Math.random() - 0.5) * 1.4,
      y: bestSpawn.y,
      z: bestSpawn.z + (Math.random() - 0.5) * 1.4,
      yaw: bestSpawn.yaw,
    };
  }

  getActiveWeapon(player) {
    return player.activeSlot === 'secondary'
      ? getSecondaryWeapon(player.secondaryId)
      : getPrimaryWeapon(player.primaryId);
  }

  syncActiveAmmo(player) {
    if (player.activeSlot === 'secondary') {
      player.ammo = player.secondaryAmmo;
      player.maxAmmo = player.secondaryMaxAmmo;
    } else {
      player.ammo = player.primaryAmmo;
      player.maxAmmo = player.primaryMaxAmmo;
    }
  }

  createPlayerObj({ id, name, isBot, operatorId, primaryId, secondaryId, grenadeId, team }) {
    const op = getOperator(operatorId);
    const primary = getPrimaryWeapon(primaryId || op.defaultPrimaryId);
    const secondary = getSecondaryWeapon(secondaryId || op.defaultSecondaryId);
    const grenade = getGrenade(grenadeId || op.defaultGrenadeId);
    const sp = this.pickSpawn(team, id);
    return {
      id,
      name: (name || 'SOLDIER').slice(0, 16),
      isBot,
      team,
      operatorId: op.id,
      pendingOperatorId: null,
      primaryId: primary.id,
      pendingPrimaryId: null,
      secondaryId: secondary.id,
      pendingSecondaryId: null,
      grenadeId: grenade.id,
      pendingGrenadeId: null,
      activeSlot: 'primary',
      x: sp.x,
      y: sp.y,
      z: sp.z,
      vy: 0,
      yaw: sp.yaw,
      pitch: 0,
      grounded: true,
      crouched: false,
      sprinting: false,
      ads: false,
      hp: op.maxHp,
      maxHp: op.maxHp,
      armor: 0,
      alive: true,
      respawnTimer: 0,
      spawnProtTimer: SPAWN_PROTECTION_TIME,
      primaryAmmo: primary.magSize,
      primaryMaxAmmo: primary.magSize,
      secondaryAmmo: secondary.magSize,
      secondaryMaxAmmo: secondary.magSize,
      ammo: primary.magSize,
      maxAmmo: primary.magSize,
      reloading: false,
      reloadTimer: 0,
      nextShotAt: 0,
      weaponSwitchLockUntil: 0,
      grenadeCount: grenade.maxCount,
      maxGrenades: grenade.maxCount,
      grenadeCooldown: 0,
      skillCooldown: 0,
      skillActiveTimer: 0,
      adrenalineTimer: 0,
      cloakTimer: 0,
      armorOverdriveTimer: 0,
      reconPulseTimer: 0,
      flashTimer: 0,
      flashIntensity: 0,
      empTimer: 0,
      burnTimer: 0,
      kills: 0,
      deaths: 0,
      streak: 0,
      hasActiveC4: false,
      lastInputAt: Date.now(),
      botState: isBot ? createBotState() : null,
      _botMoveX: 0,
      _botMoveZ: 0,
      _botJump: false,
    };
  }

  respawnPlayer(player) {
    if (player.pendingOperatorId) {
      player.operatorId = getOperator(player.pendingOperatorId).id;
      player.pendingOperatorId = null;
    }
    if (player.pendingPrimaryId) {
      player.primaryId = getPrimaryWeapon(player.pendingPrimaryId).id;
      player.pendingPrimaryId = null;
    }
    if (player.pendingSecondaryId) {
      player.secondaryId = getSecondaryWeapon(player.pendingSecondaryId).id;
      player.pendingSecondaryId = null;
    }
    if (player.pendingGrenadeId) {
      player.grenadeId = getGrenade(player.pendingGrenadeId).id;
      player.pendingGrenadeId = null;
    }
    const op = getOperator(player.operatorId);
    const primary = getPrimaryWeapon(player.primaryId);
    const secondary = getSecondaryWeapon(player.secondaryId);
    const grenade = getGrenade(player.grenadeId);
    const sp = this.pickSpawn(player.team, player.id);

    player.x = sp.x;
    player.y = sp.y;
    player.z = sp.z;
    player.vy = 0;
    player.yaw = sp.yaw;
    player.pitch = 0;
    player.grounded = true;
    player.crouched = false;
    player.hp = op.maxHp;
    player.maxHp = op.maxHp;
    player.armor = 0;
    player.alive = true;
    player.respawnTimer = 0;
    player.spawnProtTimer = SPAWN_PROTECTION_TIME;
    player.activeSlot = 'primary';
    player.primaryAmmo = primary.magSize;
    player.primaryMaxAmmo = primary.magSize;
    player.secondaryAmmo = secondary.magSize;
    player.secondaryMaxAmmo = secondary.magSize;
    this.syncActiveAmmo(player);
    player.grenadeCount = grenade.maxCount;
    player.maxGrenades = grenade.maxCount;
    player.grenadeCooldown = 0;
    player.reloading = false;
    player.reloadTimer = 0;
    player.adrenalineTimer = 0;
    player.cloakTimer = 0;
    player.armorOverdriveTimer = 0;
    player.reconPulseTimer = 0;
    player.flashTimer = 0;
    player.flashIntensity = 0;
    player.empTimer = 0;
    player.burnTimer = 0;
    player.skillActiveTimer = 0;
    player.streak = 0;

    if (!player.isBot) {
      this.sendTo(player.id, {
        type: 'respawn',
        x: player.x,
        y: player.y,
        z: player.z,
        yaw: player.yaw,
        operatorId: player.operatorId,
        primaryId: player.primaryId,
        secondaryId: player.secondaryId,
        grenadeId: player.grenadeId,
        activeSlot: player.activeSlot,
      });
    }
  }

  addHumanPlayer(ws, joinMsg) {
    const id = makeId('p');
    // Optionally update mode/botCount if requested by first human or explicit config
    if (joinMsg.applyMatchConfig) {
      const wantMode = joinMsg.mode === MODES.FFA ? MODES.FFA : MODES.TDM;
      const wantBots = Math.max(0, Math.min(9, Number(joinMsg.botCount ?? this.targetBotCount)));
      const modeChanged = wantMode !== this.mode;
      this.targetBotCount = wantBots;
      if (modeChanged) {
        this.mode = wantMode;
        this.resetMatch(false);
      }
    }

    const team = this.pickTeam(joinMsg.team);
    const player = this.createPlayerObj({
      id,
      name: joinMsg.name || `OPERATIVE-${Math.floor(10 + Math.random() * 89)}`,
      isBot: false,
      operatorId: joinMsg.operatorId || 'striker',
      primaryId: joinMsg.primaryId,
      secondaryId: joinMsg.secondaryId,
      grenadeId: joinMsg.grenadeId,
      team,
    });

    this.players.set(id, player);
    this.sockets.set(id, ws);
    this.syncBots();

    this.sendTo(id, {
      type: 'welcome',
      playerId: id,
      mode: this.mode,
      botCount: this.targetBotCount,
      team: player.team,
      operatorId: player.operatorId,
      primaryId: player.primaryId,
      secondaryId: player.secondaryId,
      grenadeId: player.grenadeId,
      activeSlot: player.activeSlot,
      x: player.x,
      y: player.y,
      z: player.z,
      yaw: player.yaw,
    });

    return id;
  }

  removeHumanPlayer(playerId) {
    this.sockets.delete(playerId);
    this.players.delete(playerId);
    // Clean up player's deployables
    this.deployables = this.deployables.filter((d) => d.ownerId !== playerId);
    this.syncBots();
  }

  configureMatch({ mode, botCount, restart }) {
    const newMode = mode === MODES.FFA ? MODES.FFA : MODES.TDM;
    const modeChanged = newMode !== this.mode;
    this.mode = newMode;
    if (typeof botCount === 'number') {
      this.targetBotCount = Math.max(0, Math.min(9, Math.floor(botCount)));
    }

    if (modeChanged || restart) {
      this.resetMatch(true);
    } else {
      this.syncBots();
    }
  }

  resetMatch(notifyHumans = true) {
    this.matchState = 'playing';
    this.matchTimer = MATCH_SETTINGS.MATCH_DURATION_SEC;
    this.intermissionTimer = 0;
    this.scores = { alpha: 0, bravo: 0 };
    this.winnerText = '';
    this.deployables = [];
    this.projectiles = [];

    // Reassign teams cleanly
    let idx = 0;
    for (const p of this.players.values()) {
      p.kills = 0;
      p.deaths = 0;
      p.streak = 0;
      p.skillCooldown = 0;
      p.hasActiveC4 = false;
      p.team = this.mode === MODES.FFA ? TEAMS.FFA : idx % 2 === 0 ? TEAMS.ALPHA : TEAMS.BRAVO;
      idx++;
    }

    this.syncBots();

    for (const p of this.players.values()) {
      this.respawnPlayer(p);
    }

    if (notifyHumans) {
      this.broadcast({
        type: 'match_reset',
        mode: this.mode,
        botCount: this.targetBotCount,
      });
    }
  }

  syncBots() {
    const currentBots = [];
    for (const p of this.players.values()) {
      if (p.isBot) currentBots.push(p);
    }

    // Remove excess bots
    while (currentBots.length > this.targetBotCount) {
      const removed = currentBots.pop();
      this.players.delete(removed.id);
      this.deployables = this.deployables.filter((d) => d.ownerId !== removed.id);
    }

    // Add missing bots with diverse operators across all 10
    while (currentBots.length < this.targetBotCount) {
      const usedOps = new Set([...this.players.values()].map((p) => p.operatorId));
      const availableOps = OPERATORS.filter((o) => !usedOps.has(o.id));
      const chosenOp =
        availableOps.length > 0
          ? availableOps[Math.floor(Math.random() * availableOps.length)]
          : OPERATORS[Math.floor(Math.random() * OPERATORS.length)];

      const id = makeId('bot');
      const team = this.pickTeam();
      const randSec = SECONDARY_WEAPONS[Math.floor(Math.random() * (SECONDARY_WEAPONS.length - 1))];
      const randGren = GRENADES[Math.floor(Math.random() * GRENADES.length)];
      const bot = this.createPlayerObj({
        id,
        name: getBotCallsign(currentBots.length),
        isBot: true,
        operatorId: chosenOp.id,
        primaryId: chosenOp.defaultPrimaryId,
        secondaryId: randSec.id,
        grenadeId: randGren.id,
        team,
      });
      this.players.set(id, bot);
      currentBots.push(bot);
    }

    // Rebalance teams in TDM when bots change
    if (this.mode === MODES.TDM) {
      let alpha = 0;
      let bravo = 0;
      for (const p of this.players.values()) {
        if (!p.isBot) {
          if (p.team === TEAMS.ALPHA) alpha++;
          else bravo++;
        }
      }
      for (const p of this.players.values()) {
        if (p.isBot) {
          if (alpha <= bravo) {
            p.team = TEAMS.ALPHA;
            alpha++;
          } else {
            p.team = TEAMS.BRAVO;
            bravo++;
          }
        }
      }
    }
  }

  getShieldCollisionBoxes() {
    const out = [];
    for (let i = 0; i < this.deployables.length; i++) {
      const d = this.deployables[i];
      if (d.type === 'shield') {
        // Approximate rotated shield bar with 3 tight AABBs along its right vector
        const rx = Math.cos(d.yaw);
        const rz = -Math.sin(d.yaw);
        const offsets = [-0.88, 0, 0.88];
        for (let k = 0; k < offsets.length; k++) {
          const cx = d.x + rx * offsets[k];
          const cz = d.z + rz * offsets[k];
          out.push({
            id: d.id,
            hitType: 'deployable',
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

  getAllDeployableHitboxes() {
    const out = this.getShieldCollisionBoxes();
    for (let i = 0; i < this.deployables.length; i++) {
      const d = this.deployables[i];
      if (d.type === 'turret') {
        out.push({
          id: d.id,
          hitType: 'deployable',
          minX: d.x - 0.5,
          maxX: d.x + 0.5,
          minY: d.y,
          maxY: d.y + 1.3,
          minZ: d.z - 0.5,
          maxZ: d.z + 0.5,
        });
      } else if (d.type === 'med_station') {
        out.push({
          id: d.id,
          hitType: 'deployable',
          minX: d.x - 0.42,
          maxX: d.x + 0.42,
          minY: d.y,
          maxY: d.y + 0.9,
          minZ: d.z - 0.42,
          maxZ: d.z + 0.42,
        });
      } else if (d.type === 'c4') {
        out.push({
          id: d.id,
          hitType: 'deployable',
          minX: d.x - 0.3,
          maxX: d.x + 0.3,
          minY: d.y - 0.15,
          maxY: d.y + 0.35,
          minZ: d.z - 0.3,
          maxZ: d.z + 0.3,
        });
      }
    }
    return out;
  }

  getActiveSmokes() {
    const out = [];
    for (let i = 0; i < this.deployables.length; i++) {
      if (this.deployables[i].type === 'smoke') out.push(this.deployables[i]);
    }
    return out;
  }

  handleMessage(playerId, msg) {
    const player = this.players.get(playerId);
    if (!player) return;

    switch (msg.type) {
      case 'state_update': {
        if (!player.alive || this.matchState !== 'playing') return;
        const now = Date.now();
        const dtMax = Math.min(0.4, Math.max(0.05, (now - player.lastInputAt) / 1000));
        player.lastInputAt = now;

        const op = getOperator(player.operatorId);
        const w = this.getActiveWeapon(player);
        const maxSpeed =
          BASE_MOVE_SPEED *
          op.speedMult *
          (w.moveMult || 1.0) *
          SPRINT_MULTIPLIER *
          (player.adrenalineTimer > 0 ? 1.5 : 1.0) *
          1.45;
        const nx = Number(msg.x);
        const ny = Number(msg.y);
        const nz = Number(msg.z);
        if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nz)) return;

        const dist = Math.hypot(nx - player.x, nz - player.z);
        if (dist <= maxSpeed * dtMax + 2.2) {
          player.x = Math.max(-39.5, Math.min(39.5, nx));
          player.y = Math.max(0, Math.min(14, ny));
          player.z = Math.max(-39.5, Math.min(39.5, nz));
        } else {
          // Teleport back if extreme speed/desync
          this.sendTo(playerId, {
            type: 'position_correct',
            x: player.x,
            y: player.y,
            z: player.z,
          });
        }

        if (Number.isFinite(msg.yaw)) player.yaw = msg.yaw;
        if (Number.isFinite(msg.pitch)) player.pitch = Math.max(-1.52, Math.min(1.52, msg.pitch));
        player.crouched = !!msg.crouched;
        player.sprinting = !!msg.sprinting;
        player.ads = !!msg.ads;
        break;
      }

      case 'shoot': {
        if (!player.alive || this.matchState !== 'playing') return;
        const yaw = Number.isFinite(msg.yaw) ? msg.yaw : player.yaw;
        const pitch = Number.isFinite(msg.pitch) ? Math.max(-1.52, Math.min(1.52, msg.pitch)) : player.pitch;
        player.yaw = yaw;
        player.pitch = pitch;
        this.handlePlayerShoot(player, yaw, pitch, !!msg.ads, !!msg.crouched);
        break;
      }

      case 'reload': {
        if (!player.alive || this.matchState !== 'playing') return;
        this.startReload(player);
        break;
      }

      case 'skill': {
        if (!player.alive || this.matchState !== 'playing') return;
        const yaw = Number.isFinite(msg.yaw) ? msg.yaw : player.yaw;
        const pitch = Number.isFinite(msg.pitch) ? Math.max(-1.52, Math.min(1.52, msg.pitch)) : player.pitch;
        this.handlePlayerSkill(player, yaw, pitch);
        break;
      }

      case 'switch_weapon': {
        if (!player.alive || this.matchState !== 'playing') return;
        let nextSlot = player.activeSlot;
        if (msg.slot === 'primary' || msg.slot === 'secondary') {
          nextSlot = msg.slot;
        } else if (msg.slot === 'toggle') {
          nextSlot = player.activeSlot === 'primary' ? 'secondary' : 'primary';
        }
        if (nextSlot !== player.activeSlot) {
          player.activeSlot = nextSlot;
          player.reloading = false;
          player.reloadTimer = 0;
          player.weaponSwitchLockUntil = Date.now() + 200;
          this.syncActiveAmmo(player);
        }
        break;
      }

      case 'throw_grenade': {
        if (!player.alive || this.matchState !== 'playing') return;
        const yaw = Number.isFinite(msg.yaw) ? msg.yaw : player.yaw;
        const pitch = Number.isFinite(msg.pitch) ? Math.max(-1.52, Math.min(1.52, msg.pitch)) : player.pitch;
        this.handleThrowGrenade(player, yaw, pitch);
        break;
      }

      case 'change_loadout':
      case 'change_operator': {
        const op = getOperator(msg.operatorId || player.operatorId);
        const primary = getPrimaryWeapon(msg.primaryId || (msg.type === 'change_operator' ? op.defaultPrimaryId : player.primaryId));
        const secondary = getSecondaryWeapon(msg.secondaryId || player.secondaryId);
        const grenade = getGrenade(msg.grenadeId || player.grenadeId);

        if (!player.alive || player.spawnProtTimer > 0.2) {
          player.operatorId = op.id;
          player.primaryId = primary.id;
          player.secondaryId = secondary.id;
          player.grenadeId = grenade.id;
          player.pendingOperatorId = null;
          player.pendingPrimaryId = null;
          player.pendingSecondaryId = null;
          player.pendingGrenadeId = null;
          if (player.alive) {
            player.maxHp = op.maxHp;
            player.hp = Math.min(player.hp, op.maxHp);
            player.activeSlot = 'primary';
            player.primaryAmmo = primary.magSize;
            player.primaryMaxAmmo = primary.magSize;
            player.secondaryAmmo = secondary.magSize;
            player.secondaryMaxAmmo = secondary.magSize;
            this.syncActiveAmmo(player);
            player.grenadeCount = grenade.maxCount;
            player.maxGrenades = grenade.maxCount;
            player.grenadeCooldown = 0;
            player.reloading = false;
            player.reloadTimer = 0;
            player.skillCooldown = 0;
          }
          this.sendTo(playerId, {
            type: 'loadout_changed',
            operatorId: op.id,
            primaryId: primary.id,
            secondaryId: secondary.id,
            grenadeId: grenade.id,
            immediate: true,
          });
        } else if (msg.respawnNow) {
          player.pendingOperatorId = op.id;
          player.pendingPrimaryId = primary.id;
          player.pendingSecondaryId = secondary.id;
          player.pendingGrenadeId = grenade.id;
          this.respawnPlayer(player);
          this.sendTo(playerId, {
            type: 'loadout_changed',
            operatorId: op.id,
            primaryId: primary.id,
            secondaryId: secondary.id,
            grenadeId: grenade.id,
            immediate: true,
            respawned: true,
          });
        } else {
          player.pendingOperatorId = op.id;
          player.pendingPrimaryId = primary.id;
          player.pendingSecondaryId = secondary.id;
          player.pendingGrenadeId = grenade.id;
          this.sendTo(playerId, {
            type: 'loadout_changed',
            operatorId: op.id,
            primaryId: primary.id,
            secondaryId: secondary.id,
            grenadeId: grenade.id,
            immediate: false,
          });
        }
        break;
      }

      case 'configure_match': {
        this.configureMatch({
          mode: msg.mode,
          botCount: msg.botCount,
          restart: !!msg.restart,
        });
        break;
      }

      case 'switch_team': {
        if (this.mode !== MODES.TDM) return;
        player.team = player.team === TEAMS.ALPHA ? TEAMS.BRAVO : TEAMS.ALPHA;
        this.respawnPlayer(player);
        break;
      }
    }
  }

  startReload(player) {
    const w = this.getActiveWeapon(player);
    if (w.type === 'melee' || w.magSize <= 0) return;
    this.syncActiveAmmo(player);
    if (player.reloading || player.ammo >= player.maxAmmo) return;
    const speedFactor = player.adrenalineTimer > 0 ? 0.55 : 1.0;
    player.reloading = true;
    player.reloadTimer = w.reloadTime * speedFactor;
  }

  handlePlayerShoot(shooter, yaw, pitch, isAds, isCrouched) {
    const now = Date.now();
    const w = this.getActiveWeapon(shooter);
    const minIntervalMs = (60 / w.rpm) * 1000 * 0.9; // 10% tolerance for network jitter

    if (now < shooter.weaponSwitchLockUntil || now < shooter.nextShotAt) return;

    // Combat Knife / Melee Attack
    if (w.type === 'melee') {
      shooter.nextShotAt = now + minIntervalMs;
      if (shooter.cloakTimer > 0) shooter.cloakTimer = 0;
      if (shooter.spawnProtTimer > 0) shooter.spawnProtTimer = 0;

      const eyeY = shooter.y + (isCrouched ? CROUCH_EYE_HEIGHT : EYE_HEIGHT);
      const origin = { x: shooter.x, y: eyeY, z: shooter.z };
      const deployableBoxes = this.getAllDeployableHitboxes();

      // Test center + narrow cone rays so melee slashes feel responsive
      const offsets = [
        [0, 0],
        [0.11, 0],
        [-0.11, 0],
        [0, 0.08],
        [0, -0.08],
      ];
      let bestPlayer = null;
      let bestDist = w.range;
      let bestHead = false;
      let bestPoint = null;
      let bestDep = null;

      for (const [oy, op] of offsets) {
        const dir = getForwardDir(yaw + oy, pitch + op);
        const wHit = raycastWorld(origin, dir, bestDist, MAP_DATA.boxes, MAP_DATA.ramps, deployableBoxes);
        const rayMax = wHit ? wHit.dist : bestDist;

        for (const target of this.players.values()) {
          if (target.id === shooter.id || !target.alive) continue;
          if (!this.areEnemies(shooter, target)) continue;
          const pHit = raycastPlayer(origin, dir, rayMax, target);
          if (pHit && pHit.dist < bestDist) {
            bestDist = pHit.dist;
            bestPlayer = target;
            bestHead = pHit.headshot;
            bestPoint = pHit.point;
            bestDep = null;
          }
        }

        if (!bestPlayer && wHit && wHit.hitType === 'deployable' && wHit.dist < bestDist) {
          const dep = this.deployables.find((d) => d.id === wHit.id);
          if (dep && this.isEnemyTeam(dep.team, dep.ownerId, shooter)) {
            bestDist = wHit.dist;
            bestDep = dep;
            bestPoint = wHit.point;
          }
        }
      }

      this.pendingEvents.push({
        type: 'melee',
        shooterId: shooter.id,
        from: origin,
        to: bestPoint,
        hitType: bestPlayer ? (bestHead ? 'head' : 'body') : bestDep ? 'deployable' : 'none',
      });

      if (bestPlayer) {
        const dmg = w.damage * (bestHead ? w.headshotMult : 1.0);
        const res = this.applyDamage(bestPlayer, dmg, shooter, w.name, bestHead);
        if (!shooter.isBot && res.actualDamage > 0) {
          this.sendTo(shooter.id, {
            type: 'hit_confirm',
            targetId: bestPlayer.id,
            headshot: bestHead,
            killed: res.killed,
            damage: res.actualDamage,
          });
        }
      } else if (bestDep) {
        bestDep.hp -= w.damage;
        if (bestDep.hp <= 0) this.destroyDeployable(bestDep, shooter);
        if (!shooter.isBot) {
          this.sendTo(shooter.id, {
            type: 'hit_confirm',
            targetId: null,
            headshot: false,
            killed: false,
            damage: w.damage,
            isDeployable: true,
          });
        }
      }
      return;
    }

    this.syncActiveAmmo(shooter);
    if (shooter.reloading || shooter.ammo <= 0) return;

    shooter.nextShotAt = now + minIntervalMs;
    if (shooter.activeSlot === 'secondary') {
      shooter.secondaryAmmo = Math.max(0, shooter.secondaryAmmo - 1);
    } else {
      shooter.primaryAmmo = Math.max(0, shooter.primaryAmmo - 1);
    }
    this.syncActiveAmmo(shooter);
    if (shooter.ammo === 0) {
      this.startReload(shooter);
    }

    // Firing breaks Phantom cloak & spawn protection
    if (shooter.cloakTimer > 0) shooter.cloakTimer = 0;
    if (shooter.spawnProtTimer > 0) shooter.spawnProtTimer = 0;

    const eyeY = shooter.y + (isCrouched ? CROUCH_EYE_HEIGHT : EYE_HEIGHT);
    const origin = { x: shooter.x, y: eyeY, z: shooter.z };
    const baseDir = getForwardDir(yaw, pitch);

    const spreadBase = isAds ? w.spreadAds : w.spreadHip;
    const crouchMult = isCrouched ? 0.72 : 1.0;
    const spread = spreadBase * crouchMult;

    const deployableBoxes = this.getAllDeployableHitboxes();
    const pellets = w.pellets || 1;
    let totalHitDamage = 0;
    let anyHeadshot = false;
    let anyKill = false;
    let hitTargetId = null;
    let hitDeployable = false;

    for (let p = 0; p < pellets; p++) {
      // Apply spread
      const sy = (Math.random() - 0.5) * 2 * spread;
      const sx = (Math.random() - 0.5) * 2 * spread;
      const sz = (Math.random() - 0.5) * 2 * spread;
      let dx = baseDir.x + sx;
      let dy = baseDir.y + sy;
      let dz = baseDir.z + sz;
      const len = Math.hypot(dx, dy, dz) || 1;
      const dir = { x: dx / len, y: dy / len, z: dz / len };

      const worldHit = raycastWorld(origin, dir, w.range, MAP_DATA.boxes, MAP_DATA.ramps, deployableBoxes);
      let maxDist = worldHit ? worldHit.dist : w.range;
      let endPoint = worldHit
        ? worldHit.point
        : {
            x: origin.x + dir.x * w.range,
            y: origin.y + dir.y * w.range,
            z: origin.z + dir.z * w.range,
          };
      let hitType = worldHit ? worldHit.hitType : 'none';
      let hitPlayer = null;
      let hitHead = false;

      // Check players closer than worldHit
      for (const target of this.players.values()) {
        if (target.id === shooter.id || !target.alive) continue;
        if (!this.areEnemies(shooter, target)) continue;
        const pHit = raycastPlayer(origin, dir, maxDist, target);
        if (pHit && pHit.dist < maxDist) {
          maxDist = pHit.dist;
          endPoint = pHit.point;
          hitPlayer = target;
          hitHead = pHit.headshot;
          hitType = pHit.headshot ? 'head' : 'body';
        }
      }

      // Emit tracer for first pellet (or subset of shotgun pellets)
      if (p < 4) {
        this.pendingEvents.push({
          type: 'shot',
          shooterId: shooter.id,
          weaponType: w.soundType,
          suppressed: w.suppressed,
          from: origin,
          to: endPoint,
          hitType,
          silentVisualOnly: p > 0,
        });
      }

      if (hitPlayer) {
        // Damage falloff for shotguns / auto pistols
        let dmg = w.damage;
        if (w.type === 'shotgun' && maxDist > 12) {
          dmg *= Math.max(0.3, 1 - (maxDist - 12) / 26);
        } else if (w.type === 'pistol_auto' && maxDist > 20) {
          dmg *= Math.max(0.55, 1 - (maxDist - 20) / 36);
        }
        if (hitHead) {
          dmg *= w.headshotMult;
          anyHeadshot = true;
        }
        const dealt = this.applyDamage(hitPlayer, dmg, shooter, w.name, hitHead);
        totalHitDamage += dealt.actualDamage;
        hitTargetId = hitPlayer.id;
        if (dealt.killed) anyKill = true;
      } else if (worldHit && worldHit.hitType === 'deployable') {
        const dep = this.deployables.find((d) => d.id === worldHit.id);
        if (dep && this.isEnemyTeam(dep.team, dep.ownerId, shooter)) {
          dep.hp -= w.damage;
          hitDeployable = true;
          totalHitDamage += w.damage;
          if (dep.hp <= 0) {
            this.destroyDeployable(dep, shooter);
          }
        }
      }
    }

    if ((totalHitDamage > 0 || hitDeployable) && !shooter.isBot) {
      this.sendTo(shooter.id, {
        type: 'hit_confirm',
        targetId: hitTargetId,
        headshot: anyHeadshot,
        killed: anyKill,
        damage: Math.round(totalHitDamage),
        isDeployable: hitDeployable && !hitTargetId,
      });
    }
  }

  applyDamage(victim, rawDamage, attacker, weaponName, headshot = false) {
    if (!victim.alive || this.matchState !== 'playing') {
      return { actualDamage: 0, killed: false };
    }
    if (victim.spawnProtTimer > 0) {
      return { actualDamage: 0, killed: false };
    }

    let dmg = rawDamage;
    // Juggernaut Ballistic Armor Overdrive: 40% damage reduction
    if (victim.armorOverdriveTimer > 0) {
      dmg *= 0.6;
    }

    dmg = Math.max(1, Math.round(dmg));
    let remaining = dmg;

    if (victim.armor > 0) {
      const absorbed = Math.min(victim.armor, remaining);
      victim.armor -= absorbed;
      remaining -= absorbed;
    }

    victim.hp = Math.max(0, victim.hp - remaining);

    if (!victim.isBot && attacker) {
      this.sendTo(victim.id, {
        type: 'damaged',
        fromX: attacker.x,
        fromZ: attacker.z,
        damage: dmg,
        headshot,
        attackerId: attacker.id,
      });
    }

    let killed = false;
    if (victim.hp <= 0) {
      killed = true;
      this.handleKill(attacker, victim, weaponName, headshot);
    }

    return { actualDamage: dmg, killed };
  }

  handleKill(killer, victim, weaponName, headshot) {
    victim.alive = false;
    victim.deaths++;
    victim.streak = 0;
    victim.respawnTimer = RESPAWN_TIME;
    victim.reloading = false;
    victim.adrenalineTimer = 0;
    victim.cloakTimer = 0;
    victim.armorOverdriveTimer = 0;
    victim.reconPulseTimer = 0;
    victim.flashTimer = 0;
    victim.empTimer = 0;

    if (killer && killer.id !== victim.id) {
      killer.kills++;
      killer.streak++;

      if (this.mode === MODES.TDM) {
        if (killer.team === TEAMS.ALPHA) this.scores.alpha++;
        else if (killer.team === TEAMS.BRAVO) this.scores.bravo++;
      }
    }

    this.pendingEvents.push({
      type: 'kill',
      killerId: killer ? killer.id : null,
      killerName: killer ? killer.name : 'ENVIRONMENT',
      killerTeam: killer ? killer.team : 'ffa',
      victimId: victim.id,
      victimName: victim.name,
      victimTeam: victim.team,
      weaponName: weaponName || 'TACTICAL',
      headshot,
    });

    if (!victim.isBot) {
      this.sendTo(victim.id, {
        type: 'died',
        killerName: killer ? killer.name : 'ENVIRONMENT',
        killerOperator: killer ? killer.operatorId : null,
        weaponName,
        headshot,
        respawnTime: RESPAWN_TIME,
      });
    }

    this.checkWinCondition();
  }

  checkWinCondition() {
    if (this.matchState !== 'playing') return;

    if (this.mode === MODES.TDM) {
      if (this.scores.alpha >= MATCH_SETTINGS.TDM_SCORE_LIMIT) {
        this.endMatch('ALPHA SQUAD VICTORY');
      } else if (this.scores.bravo >= MATCH_SETTINGS.TDM_SCORE_LIMIT) {
        this.endMatch('BRAVO SQUAD VICTORY');
      }
    } else {
      for (const p of this.players.values()) {
        if (p.kills >= MATCH_SETTINGS.FFA_SCORE_LIMIT) {
          this.endMatch(`${p.name} WINS THE MATCH`);
          break;
        }
      }
    }
  }

  endMatch(winnerText) {
    this.matchState = 'intermission';
    this.intermissionTimer = MATCH_SETTINGS.INTERMISSION_SEC;
    this.winnerText = winnerText;
    this.pendingEvents.push({
      type: 'match_over',
      winnerText,
      scores: { ...this.scores },
    });
  }

  destroyDeployable(dep, destroyer) {
    this.deployables = this.deployables.filter((d) => d.id !== dep.id);
    if (dep.type === 'c4') {
      const owner = this.players.get(dep.ownerId);
      if (owner) owner.hasActiveC4 = false;
    }
    this.pendingEvents.push({
      type: 'explosion',
      x: dep.x,
      y: dep.y + 0.5,
      z: dep.z,
      radius: 2.5,
      kind: 'deployable_break',
    });
  }

  // =========================================================================
  // ALL 10 MILITARY OPERATOR SIGNATURE SKILLS
  // =========================================================================
  handlePlayerSkill(player, yaw, pitch) {
    if (!player.alive || player.empTimer > 0) return;
    const op = getOperator(player.operatorId);
    const skill = op.skill;
    const dir = getForwardDir(yaw, pitch);
    const eyeY = player.y + (player.crouched ? CROUCH_EYE_HEIGHT : EYE_HEIGHT);

    // Special case: Sapper pressing E a second time detonates planted C4!
    if (skill.id === 'remote_c4') {
      const existingC4 = this.deployables.find((d) => d.type === 'c4' && d.ownerId === player.id);
      if (existingC4) {
        this.detonateC4(existingC4, player);
        return;
      }
    }

    if (player.skillCooldown > 0) return;

    player.skillCooldown = skill.cooldown;
    player.skillActiveTimer = skill.duration;

    this.pendingEvents.push({
      type: 'skill_used',
      playerId: player.id,
      skillId: skill.id,
      x: player.x,
      y: player.y + 1,
      z: player.z,
    });

    switch (skill.id) {
      // 1. STRIKER — Adrenaline Stim
      case 'adrenaline': {
        player.adrenalineTimer = skill.duration;
        player.hp = Math.min(player.maxHp, player.hp + 25);
        break;
      }

      // 2. BREACHER — M84 Flashbang
      case 'flashbang': {
        const speed = 16.5;
        this.projectiles.push({
          id: makeId('fb'),
          type: 'flashbang',
          ownerId: player.id,
          team: player.team,
          x: player.x + dir.x * 0.6,
          y: eyeY - 0.1,
          z: player.z + dir.z * 0.6,
          vx: dir.x * speed,
          vy: dir.y * speed + 3.8,
          vz: dir.z * speed,
          fuse: 1.1,
        });
        break;
      }

      // 3. GHOST — Recon Thermal Pulse
      case 'recon_pulse': {
        player.reconPulseTimer = skill.duration;
        this.pendingEvents.push({
          type: 'explosion',
          x: player.x,
          y: player.y + 1.2,
          z: player.z,
          radius: 45,
          kind: 'recon',
          team: player.team,
          ownerId: player.id,
        });
        break;
      }

      // 4. PHANTOM — Tactical Smoke & Optical Cloak
      case 'smoke_cloak': {
        player.cloakTimer = 5.5;
        // Place smoke slightly in front of player (clamped by wall raycast)
        const flatDir = getForwardDir(yaw, 0);
        const hit = raycastWorld(
          { x: player.x, y: player.y + 1.0, z: player.z },
          flatDir,
          6.5,
          MAP_DATA.boxes,
          MAP_DATA.ramps
        );
        const dist = hit ? Math.max(1.2, hit.dist - 0.8) : 5.0;
        const sx = Math.max(-38, Math.min(38, player.x + flatDir.x * dist));
        const sz = Math.max(-38, Math.min(38, player.z + flatDir.z * dist));

        this.deployables.push({
          id: makeId('smk'),
          type: 'smoke',
          ownerId: player.id,
          team: player.team,
          x: sx,
          y: player.y,
          z: sz,
          radius: 5.0,
          hp: 9999,
          maxHp: 9999,
          ttl: 8.5,
        });
        break;
      }

      // 5. BASTION — Deployable Ballistic Shield
      case 'ballistic_shield': {
        // Limit 1 shield per Bastion
        this.deployables = this.deployables.filter((d) => !(d.type === 'shield' && d.ownerId === player.id));
        const flatDir = getForwardDir(yaw, 0);
        const hit = raycastWorld(
          { x: player.x, y: player.y + 0.8, z: player.z },
          flatDir,
          2.6,
          MAP_DATA.boxes,
          MAP_DATA.ramps
        );
        const dist = hit ? Math.max(1.1, hit.dist - 0.6) : 2.1;
        this.deployables.push({
          id: makeId('shd'),
          type: 'shield',
          ownerId: player.id,
          team: player.team,
          x: Math.max(-38, Math.min(38, player.x + flatDir.x * dist)),
          y: player.y,
          z: Math.max(-38, Math.min(38, player.z + flatDir.z * dist)),
          yaw,
          hp: 250,
          maxHp: 250,
          ttl: skill.duration,
        });
        break;
      }

      // 6. JUGGERNAUT — Ballistic Armor Overdrive
      case 'armor_overdrive': {
        player.armorOverdriveTimer = skill.duration;
        player.armor = Math.min(100, player.armor + 80);
        break;
      }

      // 7. ENGINEER — Sentry Auto-Turret
      case 'auto_turret': {
        // Limit 1 turret per Engineer
        this.deployables = this.deployables.filter((d) => !(d.type === 'turret' && d.ownerId === player.id));
        const flatDir = getForwardDir(yaw, 0);
        const hit = raycastWorld(
          { x: player.x, y: player.y + 0.7, z: player.z },
          flatDir,
          2.4,
          MAP_DATA.boxes,
          MAP_DATA.ramps
        );
        const dist = hit ? Math.max(1.0, hit.dist - 0.6) : 1.9;
        this.deployables.push({
          id: makeId('tur'),
          type: 'turret',
          ownerId: player.id,
          team: player.team,
          x: Math.max(-38, Math.min(38, player.x + flatDir.x * dist)),
          y: player.y,
          z: Math.max(-38, Math.min(38, player.z + flatDir.z * dist)),
          yaw,
          pitch: 0,
          hp: 120,
          maxHp: 120,
          ttl: skill.duration,
          fireCd: 0.4,
          targetId: null,
        });
        break;
      }

      // 8. SAPPER — Remote C4 Charge (Throw)
      case 'remote_c4': {
        const throwSpeed = 12.5;
        player.hasActiveC4 = true;
        // Delay cooldown until detonated so Sapper can detonate anytime
        player.skillCooldown = 0.35;
        this.deployables.push({
          id: makeId('c4'),
          type: 'c4',
          ownerId: player.id,
          team: player.team,
          x: player.x + dir.x * 0.6,
          y: eyeY - 0.15,
          z: player.z + dir.z * 0.6,
          vx: dir.x * throwSpeed,
          vy: dir.y * throwSpeed + 3.0,
          vz: dir.z * throwSpeed,
          stuck: false,
          hp: 40,
          maxHp: 40,
          ttl: skill.duration,
        });
        break;
      }

      // 9. MEDIC — Field Med-Station
      case 'med_station': {
        this.deployables = this.deployables.filter((d) => !(d.type === 'med_station' && d.ownerId === player.id));
        const flatDir = getForwardDir(yaw, 0);
        const dist = 1.6;
        this.deployables.push({
          id: makeId('med'),
          type: 'med_station',
          ownerId: player.id,
          team: player.team,
          x: Math.max(-38, Math.min(38, player.x + flatDir.x * dist)),
          y: player.y,
          z: Math.max(-38, Math.min(38, player.z + flatDir.z * dist)),
          radius: 6.0,
          hp: 100,
          maxHp: 100,
          ttl: skill.duration,
          healAccum: 0,
        });
        break;
      }

      // 10. CIPHER — EMP Disruptor Pulse
      case 'emp_pulse': {
        const empRadius = 18;
        this.pendingEvents.push({
          type: 'explosion',
          x: player.x,
          y: player.y + 1.2,
          z: player.z,
          radius: empRadius,
          kind: 'emp',
          ownerId: player.id,
        });

        // Destroy enemy tech deployables & heavily damage enemy shields
        const toKeep = [];
        for (const dep of this.deployables) {
          const d = Math.hypot(dep.x - player.x, dep.z - player.z);
          if (d <= empRadius && this.isEnemyTeam(dep.team, dep.ownerId, player)) {
            if (dep.type === 'turret' || dep.type === 'c4' || dep.type === 'med_station') {
              if (dep.type === 'c4') {
                const own = this.players.get(dep.ownerId);
                if (own) own.hasActiveC4 = false;
              }
              this.pendingEvents.push({
                type: 'explosion',
                x: dep.x,
                y: dep.y + 0.5,
                z: dep.z,
                radius: 2.5,
                kind: 'deployable_break',
              });
              continue;
            } else if (dep.type === 'shield') {
              dep.hp -= 150;
              if (dep.hp <= 0) continue;
            }
          }
          toKeep.push(dep);
        }
        this.deployables = toKeep;

        // Silence enemies, strip armor, break cloak/recon
        for (const target of this.players.values()) {
          if (!target.alive || !this.areEnemies(player, target)) continue;
          const d = Math.hypot(target.x - player.x, target.z - player.z);
          if (d <= empRadius) {
            target.empTimer = skill.duration;
            target.cloakTimer = 0;
            target.reconPulseTimer = 0;
            target.armor = Math.max(0, target.armor - 50);
            this.applyDamage(target, 18, player, 'EMP Pulse', false);
          }
        }
        break;
      }
    }
  }

  detonateC4(c4, owner) {
    this.deployables = this.deployables.filter((d) => d.id !== c4.id);
    if (owner) {
      owner.hasActiveC4 = false;
      owner.skillCooldown = getOperator('sapper').skill.cooldown;
    }

    const blastRadius = 8.2;
    this.pendingEvents.push({
      type: 'explosion',
      x: c4.x,
      y: c4.y + 0.4,
      z: c4.z,
      radius: blastRadius,
      kind: 'c4',
    });

    // Damage enemies (and reduced self-damage if Sapper stands right on it)
    const boxes = MAP_DATA.boxes;
    for (const target of this.players.values()) {
      if (!target.alive) continue;
      const isSelf = owner && target.id === owner.id;
      if (!isSelf && owner && !this.areEnemies(owner, target)) continue;

      const dist = Math.hypot(target.x - c4.x, target.y + 0.9 - c4.y, target.z - c4.z);
      if (dist <= blastRadius) {
        const los = hasLineOfSight(
          { x: c4.x, y: c4.y + 0.35, z: c4.z },
          { x: target.x, y: target.y + 1.0, z: target.z },
          boxes,
          MAP_DATA.ramps
        );
        const falloff = Math.max(0.25, 1 - dist / blastRadius);
        const dmg = 120 * falloff * (los ? 1.0 : 0.45) * (isSelf ? 0.4 : 1.0);
        const res = this.applyDamage(target, dmg, owner, 'Remote C4', false);
        if (owner && !owner.isBot && !isSelf && res.actualDamage > 0) {
          this.sendTo(owner.id, {
            type: 'hit_confirm',
            targetId: target.id,
            headshot: false,
            killed: res.killed,
            damage: res.actualDamage,
          });
        }
      }
    }

    // Also damage nearby enemy deployables
    for (const dep of [...this.deployables]) {
      if (Math.hypot(dep.x - c4.x, dep.z - c4.z) <= blastRadius) {
        dep.hp -= 160;
        if (dep.hp <= 0) this.destroyDeployable(dep, owner);
      }
    }
  }

  // =========================================================================
  // TACTICAL GRENADES (M67 Frag, M84 Flash, M18 Smoke, AN-M14 Incendiary)
  // =========================================================================
  handleThrowGrenade(player, yaw, pitch) {
    if (!player.alive || player.grenadeCount <= 0 || player.grenadeCooldown > 0) return;
    const gren = getGrenade(player.grenadeId);
    const dir = getForwardDir(yaw, pitch);
    const eyeY = player.y + (player.crouched ? CROUCH_EYE_HEIGHT : EYE_HEIGHT);

    player.grenadeCount--;
    player.grenadeCooldown = gren.cooldown;
    if (player.cloakTimer > 0) player.cloakTimer = 0;
    if (player.spawnProtTimer > 0) player.spawnProtTimer = 0;

    this.projectiles.push({
      id: makeId('grn'),
      type: gren.id,
      ownerId: player.id,
      team: player.team,
      x: player.x + dir.x * 0.6,
      y: eyeY - 0.1,
      z: player.z + dir.z * 0.6,
      vx: dir.x * gren.throwSpeed,
      vy: dir.y * gren.throwSpeed + 3.9,
      vz: dir.z * gren.throwSpeed,
      fuse: gren.fuse,
      age: 0,
    });

    this.pendingEvents.push({
      type: 'grenade_throw',
      playerId: player.id,
      grenadeId: gren.id,
      x: player.x,
      y: eyeY,
      z: player.z,
    });
  }

  detonateFrag(pr) {
    const gren = getGrenade('frag');
    const owner = this.players.get(pr.ownerId);
    const blastRadius = gren.radius;

    this.pendingEvents.push({
      type: 'explosion',
      x: pr.x,
      y: pr.y + 0.25,
      z: pr.z,
      radius: blastRadius,
      kind: 'frag',
    });

    for (const target of this.players.values()) {
      if (!target.alive) continue;
      const isSelf = owner && target.id === owner.id;
      if (!isSelf && owner && !this.areEnemies(owner, target)) continue;

      const dist = Math.hypot(target.x - pr.x, target.y + 0.9 - pr.y, target.z - pr.z);
      if (dist <= blastRadius) {
        const los = hasLineOfSight(
          { x: pr.x, y: pr.y + 0.35, z: pr.z },
          { x: target.x, y: target.y + 1.0, z: target.z },
          MAP_DATA.boxes,
          MAP_DATA.ramps
        );
        const falloff = Math.max(0.22, 1 - dist / blastRadius);
        const dmg = gren.maxDamage * falloff * (los ? 1.0 : 0.4) * (isSelf ? 0.45 : 1.0);
        const res = this.applyDamage(target, dmg, owner, gren.name, false);
        if (owner && !owner.isBot && !isSelf && res.actualDamage > 0) {
          this.sendTo(owner.id, {
            type: 'hit_confirm',
            targetId: target.id,
            headshot: false,
            killed: res.killed,
            damage: res.actualDamage,
          });
        }
      }
    }

    for (const dep of [...this.deployables]) {
      if (Math.hypot(dep.x - pr.x, dep.z - pr.z) <= blastRadius) {
        dep.hp -= 125;
        if (dep.hp <= 0) this.destroyDeployable(dep, owner);
      }
    }
  }

  detonateSmokeGrenade(pr) {
    const gren = getGrenade('smoke');
    this.deployables.push({
      id: makeId('smk'),
      type: 'smoke',
      ownerId: pr.ownerId,
      team: pr.team,
      x: Math.max(-38, Math.min(38, pr.x)),
      y: Math.max(0, pr.y - 0.1),
      z: Math.max(-38, Math.min(38, pr.z)),
      radius: gren.radius,
      hp: 9999,
      maxHp: 9999,
      ttl: gren.duration,
    });
    this.pendingEvents.push({
      type: 'explosion',
      x: pr.x,
      y: pr.y + 0.2,
      z: pr.z,
      radius: gren.radius,
      kind: 'smoke',
    });
  }

  detonateIncendiary(pr) {
    const gren = getGrenade('incendiary');
    this.deployables.push({
      id: makeId('fir'),
      type: 'fire_zone',
      ownerId: pr.ownerId,
      team: pr.team,
      x: Math.max(-38, Math.min(38, pr.x)),
      y: Math.max(0, pr.y - 0.1),
      z: Math.max(-38, Math.min(38, pr.z)),
      radius: gren.radius,
      hp: 9999,
      maxHp: 9999,
      ttl: gren.duration,
      burnAccum: 0,
    });
    this.pendingEvents.push({
      type: 'explosion',
      x: pr.x,
      y: pr.y + 0.25,
      z: pr.z,
      radius: gren.radius,
      kind: 'incendiary',
    });
  }

  detonateFlashbang(fb) {
    const flashRadius = 16.5;
    const owner = this.players.get(fb.ownerId);
    const dynamicBoxes = this.getShieldCollisionBoxes();

    this.pendingEvents.push({
      type: 'explosion',
      x: fb.x,
      y: fb.y + 0.2,
      z: fb.z,
      radius: flashRadius,
      kind: 'flashbang',
    });

    for (const target of this.players.values()) {
      if (!target.alive) continue;
      // Friendly fire off in TDM (except slight self-flash if staring directly)
      const isSelf = owner && target.id === owner.id;
      if (!isSelf && owner && !this.areEnemies(owner, target)) continue;

      const eye = { x: target.x, y: target.y + (target.crouched ? CROUCH_EYE_HEIGHT : EYE_HEIGHT), z: target.z };
      const dx = fb.x - eye.x;
      const dy = fb.y + 0.25 - eye.y;
      const dz = fb.z - eye.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > flashRadius) continue;

      if (!hasLineOfSight({ x: fb.x, y: fb.y + 0.25, z: fb.z }, eye, MAP_DATA.boxes, MAP_DATA.ramps, dynamicBoxes)) {
        continue;
      }

      const look = getForwardDir(target.yaw, target.pitch);
      const dot = (dx * look.x + dy * look.y + dz * look.z) / (dist || 1);
      const distFactor = Math.max(0.35, 1 - dist / flashRadius);
      const facingFactor = dot > 0.25 ? 1.0 : dot > -0.2 ? 0.65 : 0.35;
      const duration = (isSelf ? 1.4 : 3.2) * distFactor * facingFactor;
      const intensity = Math.min(1.0, (isSelf ? 0.65 : 1.0) * facingFactor * (0.6 + 0.4 * distFactor));

      if (duration > target.flashTimer) {
        target.flashTimer = duration;
        target.flashIntensity = intensity;
      }
    }
  }

  // =========================================================================
  // MAIN SIMULATION LOOP (30Hz)
  // =========================================================================
  tick() {
    const now = Date.now();
    const dt = Math.min(0.1, (now - this.lastTickTime) / 1000);
    this.lastTickTime = now;
    this.tickCount++;

    if (this.matchState === 'intermission') {
      this.intermissionTimer -= dt;
      if (this.intermissionTimer <= 0) {
        this.resetMatch(true);
      }
      this.broadcastSnapshot();
      return;
    }

    // Match countdown timer
    this.matchTimer -= dt;
    if (this.matchTimer <= 0) {
      if (this.mode === MODES.TDM) {
        const msg =
          this.scores.alpha > this.scores.bravo
            ? 'ALPHA SQUAD VICTORY'
            : this.scores.bravo > this.scores.alpha
              ? 'BRAVO SQUAD VICTORY'
              : 'MATCH DRAW';
        this.endMatch(msg);
      } else {
        const sorted = [...this.players.values()].sort((a, b) => b.kills - a.kills);
        this.endMatch(sorted[0] ? `${sorted[0].name} WINS THE MATCH` : 'MATCH COMPLETE');
      }
      this.broadcastSnapshot();
      return;
    }

    const shieldBoxes = this.getShieldCollisionBoxes();
    const smokes = this.getActiveSmokes();

    // Update players & bots
    for (const p of this.players.values()) {
      if (!p.alive) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          this.respawnPlayer(p);
        }
        continue;
      }

      if (p.spawnProtTimer > 0) p.spawnProtTimer = Math.max(0, p.spawnProtTimer - dt);
      if (p.grenadeCooldown > 0) p.grenadeCooldown = Math.max(0, p.grenadeCooldown - dt);
      if (p.skillCooldown > 0) p.skillCooldown = Math.max(0, p.skillCooldown - dt);
      if (p.skillActiveTimer > 0) p.skillActiveTimer = Math.max(0, p.skillActiveTimer - dt);
      if (p.adrenalineTimer > 0) p.adrenalineTimer = Math.max(0, p.adrenalineTimer - dt);
      if (p.cloakTimer > 0) p.cloakTimer = Math.max(0, p.cloakTimer - dt);
      if (p.reconPulseTimer > 0) p.reconPulseTimer = Math.max(0, p.reconPulseTimer - dt);
      if (p.flashTimer > 0) p.flashTimer = Math.max(0, p.flashTimer - dt);
      if (p.empTimer > 0) p.empTimer = Math.max(0, p.empTimer - dt);
      if (p.burnTimer > 0) p.burnTimer = Math.max(0, p.burnTimer - dt);

      if (p.armorOverdriveTimer > 0) {
        p.armorOverdriveTimer = Math.max(0, p.armorOverdriveTimer - dt);
        if (p.armorOverdriveTimer === 0) {
          p.armor = 0; // temporary overdrive armor fades
        }
      }

      if (p.reloading) {
        p.reloadTimer -= dt;
        if (p.reloadTimer <= 0) {
          p.reloading = false;
          p.reloadTimer = 0;
          if (p.activeSlot === 'secondary') {
            p.secondaryAmmo = p.secondaryMaxAmmo;
          } else {
            p.primaryAmmo = p.primaryMaxAmmo;
          }
          this.syncActiveAmmo(p);
        }
      }

      // Step Bot AI & Physics
      if (p.isBot) {
        updateBotAI(p, dt, this);
        stepPlayerPhysics(
          p,
          p._botMoveX,
          p._botMoveZ,
          p._botJump,
          p.crouched,
          dt,
          MAP_DATA.boxes,
          MAP_DATA.ramps,
          shieldBoxes
        );
      }
    }

    // Update projectiles (Flashbangs, Frag, Smoke, Incendiary Grenades)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.fuse -= dt;
      pr.age = (pr.age || 0) + dt;
      pr.vy -= GRAVITY * 0.72 * dt;

      let hitFloor = false;
      const stepDist = Math.hypot(pr.vx * dt, pr.vy * dt, pr.vz * dt);
      if (stepDist > 0.001) {
        const dir = { x: (pr.vx * dt) / stepDist, y: (pr.vy * dt) / stepDist, z: (pr.vz * dt) / stepDist };
        const hit = raycastWorld({ x: pr.x, y: pr.y, z: pr.z }, dir, stepDist + 0.12, MAP_DATA.boxes, MAP_DATA.ramps, shieldBoxes);
        if (hit) {
          pr.x = hit.point.x + hit.normal.x * 0.14;
          pr.y = Math.max(0.12, hit.point.y + hit.normal.y * 0.14);
          pr.z = hit.point.z + hit.normal.z * 0.14;
          // Bounce with energy damping
          if (Math.abs(hit.normal.x) > 0.5) pr.vx *= -0.45;
          if (Math.abs(hit.normal.y) > 0.5) {
            if (hit.normal.y > 0.5) hitFloor = true;
            pr.vy *= -0.42;
            pr.vx *= 0.7;
            pr.vz *= 0.7;
          }
          if (Math.abs(hit.normal.z) > 0.5) pr.vz *= -0.45;
        } else {
          pr.x += pr.vx * dt;
          pr.y += pr.vy * dt;
          pr.z += pr.vz * dt;
          if (pr.y < 0.12) {
            pr.y = 0.12;
            hitFloor = true;
            pr.vy = Math.abs(pr.vy) * 0.4;
            pr.vx *= 0.72;
            pr.vz *= 0.72;
          }
        }
      }

      if (pr.type === 'incendiary' && hitFloor && pr.age > 0.18) {
        pr.fuse = 0;
      }

      if (pr.fuse <= 0) {
        if (pr.type === 'flashbang' || pr.type === 'flash') this.detonateFlashbang(pr);
        else if (pr.type === 'frag') this.detonateFrag(pr);
        else if (pr.type === 'smoke') this.detonateSmokeGrenade(pr);
        else if (pr.type === 'incendiary') this.detonateIncendiary(pr);
        this.projectiles.splice(i, 1);
      }
    }

    // Update Deployables (Turrets, C4 physics, Med-Stations, Shields, Smokes)
    for (let i = this.deployables.length - 1; i >= 0; i--) {
      const dep = this.deployables[i];
      dep.ttl -= dt;
      if (dep.ttl <= 0) {
        if (dep.type === 'c4') {
          const own = this.players.get(dep.ownerId);
          if (own) own.hasActiveC4 = false;
        }
        this.deployables.splice(i, 1);
        continue;
      }

      if (dep.type === 'c4' && !dep.stuck) {
        dep.vy -= GRAVITY * 0.75 * dt;
        const stepDist = Math.hypot(dep.vx * dt, dep.vy * dt, dep.vz * dt);
        if (stepDist > 0.001) {
          const dir = { x: (dep.vx * dt) / stepDist, y: (dep.vy * dt) / stepDist, z: (dep.vz * dt) / stepDist };
          const hit = raycastWorld({ x: dep.x, y: dep.y, z: dep.z }, dir, stepDist + 0.15, MAP_DATA.boxes, MAP_DATA.ramps, shieldBoxes);
          if (hit) {
            dep.x = hit.point.x + hit.normal.x * 0.1;
            dep.y = Math.max(0.08, hit.point.y + hit.normal.y * 0.1);
            dep.z = hit.point.z + hit.normal.z * 0.1;
            dep.vx = 0;
            dep.vy = 0;
            dep.vz = 0;
            dep.stuck = true;
          } else {
            dep.x += dep.vx * dt;
            dep.y += dep.vy * dt;
            dep.z += dep.vz * dt;
            if (dep.y <= 0.08) {
              dep.y = 0.08;
              dep.vx = 0;
              dep.vy = 0;
              dep.vz = 0;
              dep.stuck = true;
            }
          }
        }
      } else if (dep.type === 'fire_zone') {
        dep.burnAccum = (dep.burnAccum || 0) + dt;
        if (dep.burnAccum >= 0.25) {
          dep.burnAccum -= 0.25;
          const owner = this.players.get(dep.ownerId);
          for (const p of this.players.values()) {
            if (!p.alive) continue;
            const isSelf = owner && p.id === owner.id;
            if (!isSelf && owner && !this.areEnemies(owner, p)) continue;
            const horiz = Math.hypot(p.x - dep.x, p.z - dep.z);
            if (horiz <= dep.radius && Math.abs(p.y - dep.y) < 2.2) {
              p.burnTimer = 0.45;
              const dmg = isSelf ? 3 : 6; // 24 DPS to enemies
              const res = this.applyDamage(p, dmg, owner, 'AN-M14 Thermite', false);
              if (owner && !owner.isBot && !isSelf && res.actualDamage > 0) {
                this.sendTo(owner.id, {
                  type: 'hit_confirm',
                  targetId: p.id,
                  headshot: false,
                  killed: res.killed,
                  damage: res.actualDamage,
                });
              }
            }
          }
          // Burn nearby enemy deployables
          for (const otherDep of [...this.deployables]) {
            if (otherDep.id === dep.id || otherDep.type === 'smoke' || otherDep.type === 'fire_zone') continue;
            if (owner && this.isEnemyTeam(otherDep.team, otherDep.ownerId, owner)) {
              if (Math.hypot(otherDep.x - dep.x, otherDep.z - dep.z) <= dep.radius) {
                otherDep.hp -= 8;
                if (otherDep.hp <= 0) this.destroyDeployable(otherDep, owner);
              }
            }
          }
        }
      } else if (dep.type === 'med_station') {
        dep.healAccum = (dep.healAccum || 0) + dt;
        if (dep.healAccum >= 0.25) {
          dep.healAccum -= 0.25;
          for (const p of this.players.values()) {
            if (!p.alive) continue;
            const isFriendly = p.id === dep.ownerId || (this.mode === MODES.TDM && p.team === dep.team);
            if (!isFriendly) continue;
            const dist = Math.hypot(p.x - dep.x, p.y - dep.y, p.z - dep.z);
            if (dist <= dep.radius) {
              p.hp = Math.min(p.maxHp, p.hp + 4.5); // 18 HP/sec
              p.flashTimer = Math.max(0, p.flashTimer - 0.8);
              p.empTimer = Math.max(0, p.empTimer - 0.8);
            }
          }
        }
      } else if (dep.type === 'turret') {
        dep.fireCd = Math.max(0, dep.fireCd - dt);
        const turretEye = { x: dep.x, y: dep.y + 0.92, z: dep.z };
        const owner = this.players.get(dep.ownerId);

        let bestEnemy = null;
        let bestDist = 26;
        for (const p of this.players.values()) {
          if (!p.alive) continue;
          if (!this.isEnemyTeam(dep.team, dep.ownerId, p)) continue;
          const dist = Math.hypot(p.x - dep.x, p.y + 1.0 - turretEye.y, p.z - dep.z);
          if (dist > bestDist) continue;
          if (p.cloakTimer > 0 && dist > 5) continue;

          const targetPos = { x: p.x, y: p.y + (p.crouched ? 0.85 : 1.25), z: p.z };
          if (hasLineOfSight(turretEye, targetPos, MAP_DATA.boxes, MAP_DATA.ramps, shieldBoxes, smokes)) {
            bestDist = dist;
            bestEnemy = p;
          }
        }

        if (bestEnemy) {
          dep.targetId = bestEnemy.id;
          const dx = bestEnemy.x - dep.x;
          const dz = bestEnemy.z - dep.z;
          const dy = bestEnemy.y + 1.1 - turretEye.y;
          const horiz = Math.hypot(dx, dz) || 0.001;
          dep.yaw = Math.atan2(-dx, -dz);
          dep.pitch = Math.atan2(dy, horiz);

          if (dep.fireCd <= 0) {
            dep.fireCd = 0.2;
            const targetPt = {
              x: bestEnemy.x + (Math.random() - 0.5) * 0.3,
              y: bestEnemy.y + 1.1 + (Math.random() - 0.5) * 0.3,
              z: bestEnemy.z + (Math.random() - 0.5) * 0.3,
            };
            this.pendingEvents.push({
              type: 'shot',
              shooterId: dep.ownerId,
              weaponType: 'turret',
              suppressed: false,
              from: turretEye,
              to: targetPt,
              hitType: 'body',
            });
            const res = this.applyDamage(bestEnemy, 9, owner, 'Sentry Turret', false);
            if (owner && !owner.isBot && res.actualDamage > 0) {
              this.sendTo(owner.id, {
                type: 'hit_confirm',
                targetId: bestEnemy.id,
                headshot: false,
                killed: res.killed,
                damage: res.actualDamage,
              });
            }
          }
        } else {
          dep.targetId = null;
          dep.yaw += dt * 0.85; // idle radar sweep
          dep.pitch = 0;
        }
      }
    }

    // Broadcast authoritative snapshot every tick (30Hz)
    this.broadcastSnapshot();
  }

  broadcastSnapshot() {
    if (this.sockets.size === 0) {
      this.pendingEvents.length = 0;
      return;
    }

    const playersList = [];
    for (const p of this.players.values()) {
      const aw = this.getActiveWeapon(p);
      playersList.push({
        id: p.id,
        name: p.name,
        isBot: p.isBot,
        team: p.team,
        operatorId: p.operatorId,
        primaryId: p.primaryId,
        secondaryId: p.secondaryId,
        grenadeId: p.grenadeId,
        activeSlot: p.activeSlot,
        activeWeaponId: aw.id,
        activeWeaponType: aw.type,
        x: Math.round(p.x * 100) / 100,
        y: Math.round(p.y * 100) / 100,
        z: Math.round(p.z * 100) / 100,
        yaw: Math.round(p.yaw * 1000) / 1000,
        pitch: Math.round(p.pitch * 1000) / 1000,
        crouched: p.crouched,
        sprinting: p.sprinting,
        hp: Math.ceil(p.hp),
        maxHp: p.maxHp,
        armor: Math.ceil(p.armor),
        alive: p.alive,
        respawnTimer: Math.round(p.respawnTimer * 10) / 10,
        ammo: p.ammo,
        maxAmmo: p.maxAmmo,
        primaryAmmo: p.primaryAmmo,
        primaryMaxAmmo: p.primaryMaxAmmo,
        secondaryAmmo: p.secondaryAmmo,
        secondaryMaxAmmo: p.secondaryMaxAmmo,
        grenadeCount: p.grenadeCount,
        maxGrenades: p.maxGrenades,
        grenadeCooldown: Math.round(p.grenadeCooldown * 10) / 10,
        reloading: p.reloading,
        reloadTimer: Math.round(p.reloadTimer * 100) / 100,
        skillCooldown: Math.round(p.skillCooldown * 10) / 10,
        skillActiveTimer: Math.round(p.skillActiveTimer * 10) / 10,
        adrenaline: p.adrenalineTimer > 0,
        cloaked: p.cloakTimer > 0,
        armorOverdrive: p.armorOverdriveTimer > 0,
        reconActive: p.reconPulseTimer > 0,
        burning: p.burnTimer > 0,
        flashTimer: Math.round(p.flashTimer * 100) / 100,
        flashIntensity: Math.round(p.flashIntensity * 100) / 100,
        empTimer: Math.round(p.empTimer * 10) / 10,
        hasActiveC4: p.hasActiveC4,
        kills: p.kills,
        deaths: p.deaths,
        streak: p.streak,
      });
    }

    const deployablesList = this.deployables.map((d) => ({
      id: d.id,
      type: d.type,
      ownerId: d.ownerId,
      team: d.team,
      x: Math.round(d.x * 100) / 100,
      y: Math.round(d.y * 100) / 100,
      z: Math.round(d.z * 100) / 100,
      yaw: Math.round((d.yaw || 0) * 1000) / 1000,
      pitch: Math.round((d.pitch || 0) * 1000) / 1000,
      hp: Math.ceil(d.hp),
      maxHp: d.maxHp,
      ttl: Math.round(d.ttl * 10) / 10,
      radius: d.radius || 0,
      targetId: d.targetId || null,
    }));

    const projectilesList = this.projectiles.map((pr) => ({
      id: pr.id,
      type: pr.type,
      x: Math.round(pr.x * 100) / 100,
      y: Math.round(pr.y * 100) / 100,
      z: Math.round(pr.z * 100) / 100,
    }));

    const basePayload = {
      type: 'state',
      mode: this.mode,
      botCount: this.targetBotCount,
      matchState: this.matchState,
      matchTimer: Math.max(0, Math.ceil(this.matchTimer)),
      intermissionTimer: Math.max(0, Math.ceil(this.intermissionTimer)),
      scores: this.scores,
      winnerText: this.winnerText,
      players: playersList,
      deployables: deployablesList,
      projectiles: projectilesList,
      events: this.pendingEvents,
    };

    const json = JSON.stringify(basePayload);
    for (const ws of this.sockets.values()) {
      if (ws.readyState === 1) {
        ws.send(json);
      }
    }

    this.pendingEvents = [];
  }

  sendTo(playerId, obj) {
    const ws = this.sockets.get(playerId);
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify(obj));
    }
  }

  broadcast(obj) {
    const json = JSON.stringify(obj);
    for (const ws of this.sockets.values()) {
      if (ws.readyState === 1) {
        ws.send(json);
      }
    }
  }
}
