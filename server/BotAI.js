import { MAP_DATA } from '../shared/mapData.js';
import { getOperator } from '../shared/operators.js';
import { hasLineOfSight } from '../shared/collision.js';
import { EYE_HEIGHT, BASE_MOVE_SPEED } from '../shared/constants.js';

const BOT_CALLSIGNS = [
  'VIPER-1',
  'HAWK-2',
  'REAPER-3',
  'FALCON-4',
  'TITAN-5',
  'SHADOW-6',
  'WOLF-7',
  'SPECTRE-8',
  'COBRA-9',
  'DELTA-10',
];

export function getBotCallsign(index) {
  return BOT_CALLSIGNS[index % BOT_CALLSIGNS.length];
}

export function createBotState() {
  return {
    waypointIdx: Math.floor(Math.random() * MAP_DATA.waypoints.length),
    strafeDir: Math.random() < 0.5 ? -1 : 1,
    strafeTimer: 1.0 + Math.random() * 1.5,
    stuckTimer: 0,
    lastX: 0,
    lastZ: 0,
    reactionTimer: 0,
    targetId: null,
    skillThinkTimer: 1.5 + Math.random() * 2.5,
    grenadeThinkTimer: 3.0 + Math.random() * 4.0,
    aimYawOffset: 0,
    aimPitchOffset: 0,
    aimJitterTimer: 0,
  };
}

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function updateBotAI(bot, dt, game) {
  if (!bot.alive || !bot.botState) return;
  const st = bot.botState;
  const op = getOperator(bot.operatorId);
  const w = game.getActiveWeapon(bot);
  const dynamicBoxes = game.getShieldCollisionBoxes();
  const smokes = game.getActiveSmokes();

  // Check if bot is revealed or has recon active
  const botEye = { x: bot.x, y: bot.y + EYE_HEIGHT, z: bot.z };
  const isFlashed = bot.flashTimer > 0.25;

  // Find closest visible enemy
  let bestTarget = null;
  let bestDist = 48;

  if (!isFlashed) {
    for (const other of game.players.values()) {
      if (other.id === bot.id || !other.alive) continue;
      if (!game.areEnemies(bot, other)) continue;

      const dx = other.x - bot.x;
      const dy = other.y - bot.y;
      const dz = other.z - bot.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > bestDist) continue;

      // Cloaked Phantom is hard to spot unless very close or recon active
      if (other.cloakTimer > 0 && dist > 7 && !game.isRevealedTo(other, bot)) {
        continue;
      }

      const targetEye = { x: other.x, y: other.y + (other.crouched ? 0.9 : 1.35), z: other.z };
      if (hasLineOfSight(botEye, targetEye, MAP_DATA.boxes, MAP_DATA.ramps, dynamicBoxes, smokes)) {
        bestDist = dist;
        bestTarget = other;
      }
    }
  }

  // Aim jitter update
  st.aimJitterTimer -= dt;
  if (st.aimJitterTimer <= 0) {
    st.aimJitterTimer = 0.28 + Math.random() * 0.25;
    const baseErr = w.type === 'sniper' ? 0.035 : 0.065;
    const flashErr = isFlashed ? 0.35 : 0;
    st.aimYawOffset = (Math.random() - 0.5) * (baseErr + flashErr) * 2;
    st.aimPitchOffset = (Math.random() - 0.5) * (baseErr * 0.8 + flashErr) * 2;
  }

  // Strafe rhythm update
  st.strafeTimer -= dt;
  if (st.strafeTimer <= 0) {
    st.strafeTimer = 0.9 + Math.random() * 1.4;
    st.strafeDir = Math.random() < 0.5 ? -1 : 1;
  }

  // Stuck detection
  const movedDist = Math.hypot(bot.x - st.lastX, bot.z - st.lastZ);
  st.stuckTimer += dt;
  if (st.stuckTimer >= 0.75) {
    if (movedDist < 0.45 && !bestTarget) {
      // Pick a new waypoint
      st.waypointIdx = Math.floor(Math.random() * MAP_DATA.waypoints.length);
      st.strafeDir = -st.strafeDir;
    }
    st.lastX = bot.x;
    st.lastZ = bot.z;
    st.stuckTimer = 0;
  }

  let moveX = 0;
  let moveZ = 0;
  let wantsJump = false;
  let wantsCrouch = false;
  let wantsSprint = false;

  if (bestTarget) {
    if (st.targetId !== bestTarget.id) {
      st.targetId = bestTarget.id;
      st.reactionTimer = 0.22 + Math.random() * 0.22;
    } else {
      st.reactionTimer = Math.max(0, st.reactionTimer - dt);
    }

    const dx = bestTarget.x - bot.x;
    const dz = bestTarget.z - bot.z;
    const targetY = bestTarget.y + (bestTarget.crouched ? 0.95 : 1.32);
    const dy = targetY - (bot.y + EYE_HEIGHT);
    const horizDist = Math.hypot(dx, dz) || 0.001;

    // Look toward target (note forward is (-sin(yaw), 0, -cos(yaw)))
    const desiredYaw = Math.atan2(-dx, -dz) + st.aimYawOffset;
    const desiredPitch = Math.max(-1.1, Math.min(1.1, Math.atan2(dy, horizDist) + st.aimPitchOffset));

    const yawDiff = normalizeAngle(desiredYaw - bot.yaw);
    const turnSpeed = 7.5 * dt;
    bot.yaw = normalizeAngle(bot.yaw + Math.max(-turnSpeed, Math.min(turnSpeed, yawDiff)));
    bot.pitch += (desiredPitch - bot.pitch) * Math.min(1, 8 * dt);

    // Tactical spacing based on weapon type
    const preferredDist =
      w.type === 'shotgun' ? 8 : w.type === 'sniper' ? 28 : w.type === 'smg' || w.type === 'pdw' || w.slot === 'secondary' ? 14 : 20;

    const dirX = dx / horizDist;
    const dirZ = dz / horizDist;
    const rightX = -dirZ;
    const rightZ = dirX;

    let forwardFactor = 0;
    if (horizDist > preferredDist + 4) forwardFactor = 0.75;
    else if (horizDist < preferredDist - 5) forwardFactor = -0.65;

    const strafeFactor = st.strafeDir * 0.75;
    moveX = dirX * forwardFactor + rightX * strafeFactor;
    moveZ = dirZ * forwardFactor + rightZ * strafeFactor;

    // Swap to sidearm mid-fight if primary runs dry at close-mid range
    if (bot.activeSlot === 'primary' && bot.primaryAmmo <= 0 && bot.secondaryAmmo > 0 && horizDist < 22) {
      bot.activeSlot = 'secondary';
      bot.reloading = false;
      bot.reloadTimer = 0;
      game.syncActiveAmmo(bot);
    }

    // Fire when aimed roughly at target and reaction done
    if (st.reactionTimer <= 0 && Math.abs(yawDiff) < 0.28) {
      if (bot.ammo <= 0 && !bot.reloading) {
        game.startReload(bot);
      } else if (!bot.reloading && bot.ammo > 0) {
        // Slightly throttle bot fire rate so fights feel fun and fair
        if (Math.random() < 0.78) {
          game.handlePlayerShoot(bot, bot.yaw, bot.pitch, true, wantsCrouch);
        }
      }
    }

    // Occasional tactical grenade toss
    st.grenadeThinkTimer -= dt;
    if (st.grenadeThinkTimer <= 0) {
      st.grenadeThinkTimer = 4.5 + Math.random() * 5.0;
      if (bot.grenadeCount > 0 && bot.grenadeCooldown <= 0 && horizDist >= 7 && horizDist <= 22 && Math.random() < 0.45) {
        game.handleThrowGrenade(bot, bot.yaw, Math.max(0.1, bot.pitch + 0.16));
      }
    }
  } else {
    st.targetId = null;

    // Return to primary weapon out of combat & reload if below half
    if (bot.activeSlot === 'secondary' && !bot.reloading) {
      bot.activeSlot = 'primary';
      game.syncActiveAmmo(bot);
    }
    if (!bot.reloading && bot.ammo < Math.floor(bot.maxAmmo * 0.5)) {
      game.startReload(bot);
    }

    // Navigate toward current waypoint
    const wp = MAP_DATA.waypoints[st.waypointIdx] || MAP_DATA.waypoints[0];
    const dx = wp.x - bot.x;
    const dz = wp.z - bot.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 2.2) {
      // Pick next waypoint, preferring ones reasonably near or central
      const candidates = [];
      for (let i = 0; i < MAP_DATA.waypoints.length; i++) {
        if (i === st.waypointIdx) continue;
        const w2 = MAP_DATA.waypoints[i];
        const d2 = Math.hypot(w2.x - bot.x, w2.z - bot.z);
        if (d2 >= 7 && d2 <= 28) candidates.push(i);
      }
      st.waypointIdx =
        candidates.length > 0
          ? candidates[Math.floor(Math.random() * candidates.length)]
          : Math.floor(Math.random() * MAP_DATA.waypoints.length);
    } else {
      const dirX = dx / dist;
      const dirZ = dz / dist;
      moveX = dirX;
      moveZ = dirZ;
      wantsSprint = !isFlashed && dist > 6;

      const desiredYaw = Math.atan2(-dirX, -dirZ);
      const yawDiff = normalizeAngle(desiredYaw - bot.yaw);
      bot.yaw = normalizeAngle(bot.yaw + Math.max(-6 * dt, Math.min(6 * dt, yawDiff)));
      bot.pitch += (0 - bot.pitch) * Math.min(1, 5 * dt);
    }
  }

  // Normalize movement vector and apply speed
  const moveLen = Math.hypot(moveX, moveZ);
  let speed = BASE_MOVE_SPEED * op.speedMult * 0.88;
  if (wantsSprint) speed *= 1.25;
  if (bot.adrenalineTimer > 0) speed *= 1.35;
  if (isFlashed) speed *= 0.55;

  if (moveLen > 0.01) {
    moveX = (moveX / moveLen) * speed;
    moveZ = (moveZ / moveLen) * speed;
  }

  bot.crouched = wantsCrouch;
  bot.sprinting = wantsSprint;
  bot.ads = !!bestTarget;
  bot._botMoveX = moveX;
  bot._botMoveZ = moveZ;
  bot._botJump = wantsJump;

  // Smart Operator Skill Usage
  st.skillThinkTimer -= dt;
  if (st.skillThinkTimer <= 0) {
    st.skillThinkTimer = 1.2 + Math.random() * 1.5;
    if (bot.empTimer <= 0) {
      tryBotSkill(bot, op, bestTarget, bestDist, game);
    }
  }
}

function tryBotSkill(bot, op, target, targetDist, game) {
  const skillId = op.skill.id;

  // Sapper C4 detonation check even while cooldown not relevant
  if (skillId === 'remote_c4' && bot.hasActiveC4) {
    const myC4 = game.deployables.find((d) => d.type === 'c4' && d.ownerId === bot.id && d.stuck);
    if (myC4) {
      for (const other of game.players.values()) {
        if (!other.alive || !game.areEnemies(bot, other)) continue;
        const d = Math.hypot(other.x - myC4.x, other.y - myC4.y, other.z - myC4.z);
        if (d < 6.8) {
          game.handlePlayerSkill(bot, bot.yaw, bot.pitch);
          return;
        }
      }
    }
    return;
  }

  if (bot.skillCooldown > 0) return;

  switch (skillId) {
    case 'adrenaline':
      if ((target && targetDist < 28) || bot.hp < bot.maxHp * 0.7) {
        game.handlePlayerSkill(bot, bot.yaw, bot.pitch);
      }
      break;
    case 'flashbang':
      if (target && targetDist > 6 && targetDist < 19) {
        game.handlePlayerSkill(bot, bot.yaw, Math.max(0.08, bot.pitch + 0.14));
      }
      break;
    case 'recon_pulse':
      if (!target || Math.random() < 0.45) {
        game.handlePlayerSkill(bot, bot.yaw, bot.pitch);
      }
      break;
    case 'smoke_cloak':
      if ((target && targetDist < 25) || bot.hp < bot.maxHp * 0.65) {
        game.handlePlayerSkill(bot, bot.yaw, bot.pitch);
      }
      break;
    case 'ballistic_shield':
      if (target && targetDist < 24 && bot.hp < bot.maxHp * 0.85) {
        game.handlePlayerSkill(bot, bot.yaw, bot.pitch);
      }
      break;
    case 'armor_overdrive':
      if (target && targetDist < 28) {
        game.handlePlayerSkill(bot, bot.yaw, bot.pitch);
      }
      break;
    case 'auto_turret':
      if (Math.hypot(bot.x, bot.z) < 25 && (target || Math.random() < 0.4)) {
        game.handlePlayerSkill(bot, bot.yaw, bot.pitch);
      }
      break;
    case 'remote_c4':
      if (target && targetDist < 14) {
        game.handlePlayerSkill(bot, bot.yaw, Math.max(0.1, bot.pitch + 0.15));
      }
      break;
    case 'med_station':
      if (bot.hp < bot.maxHp * 0.75) {
        game.handlePlayerSkill(bot, bot.yaw, bot.pitch);
      }
      break;
    case 'emp_pulse': {
      // Trigger if enemy or enemy deployable within 17m
      let foundNearby = target && targetDist < 17;
      if (!foundNearby) {
        for (const d of game.deployables) {
          if (d.ownerId !== bot.id && (game.mode === 'ffa' || d.team !== bot.team)) {
            if (Math.hypot(d.x - bot.x, d.z - bot.z) < 17) {
              foundNearby = true;
              break;
            }
          }
        }
      }
      if (foundNearby) {
        game.handlePlayerSkill(bot, bot.yaw, bot.pitch);
      }
      break;
    }
  }
}
