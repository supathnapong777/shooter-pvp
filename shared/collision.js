import {
  PLAYER_RADIUS,
  PLAYER_HEIGHT,
  PLAYER_CROUCH_HEIGHT,
  GRAVITY,
  STEP_HEIGHT,
  HEAD_RADIUS,
  BODY_RADIUS,
} from './constants.js';

export function getRampSurfaceY(ramp, x, z) {
  if (x < ramp.minX - PLAYER_RADIUS * 0.4 || x > ramp.maxX + PLAYER_RADIUS * 0.4) return null;
  if (z < ramp.minZ - PLAYER_RADIUS * 0.4 || z > ramp.maxZ + PLAYER_RADIUS * 0.4) return null;

  let t = 0;
  if (ramp.axis === 'z') {
    const len = ramp.maxZ - ramp.minZ;
    t = ramp.dir > 0 ? (z - ramp.minZ) / len : (ramp.maxZ - z) / len;
  } else {
    const len = ramp.maxX - ramp.minX;
    t = ramp.dir > 0 ? (x - ramp.minX) / len : (ramp.maxX - x) / len;
  }
  t = Math.max(0, Math.min(1, t));
  return ramp.y0 + (ramp.y1 - ramp.y0) * t;
}

function getFloorHeightAt(x, z, currentY, boxes, ramps) {
  let bestY = 0;

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (
      x + PLAYER_RADIUS * 0.85 > b.minX &&
      x - PLAYER_RADIUS * 0.85 < b.maxX &&
      z + PLAYER_RADIUS * 0.85 > b.minZ &&
      z - PLAYER_RADIUS * 0.85 < b.maxZ
    ) {
      if (b.maxY <= currentY + STEP_HEIGHT + 0.05 && b.maxY > bestY) {
        bestY = b.maxY;
      }
    }
  }

  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    const ry = getRampSurfaceY(r, x, z);
    if (ry !== null && ry <= currentY + STEP_HEIGHT + 0.15 && ry > bestY) {
      bestY = ry;
    }
  }

  return bestY;
}

function resolveCircleVsBox2D(pos, radius, b) {
  const closestX = Math.max(b.minX, Math.min(pos.x, b.maxX));
  const closestZ = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
  const dx = pos.x - closestX;
  const dz = pos.z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) return false;

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const push = radius - dist;
    pos.x += (dx / dist) * push;
    pos.z += (dz / dist) * push;
  } else {
    // Center is inside box: push out along minimum penetration axis
    const left = pos.x - b.minX;
    const right = b.maxX - pos.x;
    const front = pos.z - b.minZ;
    const back = b.maxZ - pos.z;
    const m = Math.min(left, right, front, back);
    if (m === left) pos.x = b.minX - radius;
    else if (m === right) pos.x = b.maxX + radius;
    else if (m === front) pos.z = b.minZ - radius;
    else pos.z = b.maxZ + radius;
  }
  return true;
}

export function stepPlayerPhysics(state, moveX, moveZ, wantsJump, crouched, dt, boxes, ramps, dynamicBoxes = [], mapHalfSize = 39.4) {
  const height = crouched ? PLAYER_CROUCH_HEIGHT : PLAYER_HEIGHT;

  // Horizontal movement
  state.x += moveX * dt;
  state.z += moveZ * dt;

  // Resolve horizontal collisions against solid boxes (static + dynamic shields)
  const allBoxes = dynamicBoxes.length > 0 ? boxes.concat(dynamicBoxes) : boxes;

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < allBoxes.length; i++) {
      const b = allBoxes[i];
      // Skip boxes clearly below step height or above head
      if (b.maxY <= state.y + STEP_HEIGHT) continue;
      if (b.minY >= state.y + height - 0.05) continue;
      resolveCircleVsBox2D(state, PLAYER_RADIUS, b);
    }

    // Side wall of ramp if player is walking into the tall side below step height
    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      const ry = getRampSurfaceY(r, state.x, state.z);
      if (ry !== null && ry > state.y + STEP_HEIGHT + 0.1) {
        resolveCircleVsBox2D(state, PLAYER_RADIUS, r);
      }
    }
  }

  // Clamp inside arena bounds
  state.x = Math.max(-mapHalfSize, Math.min(mapHalfSize, state.x));
  state.z = Math.max(-mapHalfSize, Math.min(mapHalfSize, state.z));

  // Vertical movement & ground / ramp snapping
  const wasGrounded = state.grounded;
  if (wantsJump && wasGrounded) {
    state.vy = 8.4;
    state.grounded = false;
  }

  state.vy -= GRAVITY * dt;
  state.y += state.vy * dt;

  // Ceiling check
  if (state.vy > 0) {
    for (let i = 0; i < allBoxes.length; i++) {
      const b = allBoxes[i];
      if (
        state.x + PLAYER_RADIUS * 0.75 > b.minX &&
        state.x - PLAYER_RADIUS * 0.75 < b.maxX &&
        state.z + PLAYER_RADIUS * 0.75 > b.minZ &&
        state.z - PLAYER_RADIUS * 0.75 < b.maxZ
      ) {
        if (b.minY >= state.y && state.y + height > b.minY) {
          state.y = b.minY - height;
          state.vy = 0;
        }
      }
    }
  }

  const floorY = getFloorHeightAt(state.x, state.z, state.y, allBoxes, ramps);

  if (state.y <= floorY) {
    state.y = floorY;
    state.vy = 0;
    state.grounded = true;
  } else if (wasGrounded && state.vy <= 0 && state.y - floorY <= 0.45) {
    // Smoothly stick to ramps while walking downhill
    state.y = floorY;
    state.vy = 0;
    state.grounded = true;
  } else {
    state.grounded = false;
  }

  return state;
}

export function raycastBox(origin, dir, maxDist, b) {
  let tmin = 0;
  let tmax = maxDist;
  let hitNormal = { x: 0, y: 1, z: 0 };

  const axes = [
    ['x', 'minX', 'maxX'],
    ['y', 'minY', 'maxY'],
    ['z', 'minZ', 'maxZ'],
  ];

  for (let i = 0; i < 3; i++) {
    const [a, minK, maxK] = axes[i];
    const o = origin[a];
    const d = dir[a];
    const bmin = b[minK];
    const bmax = b[maxK];

    if (Math.abs(d) < 1e-8) {
      if (o < bmin || o > bmax) return null;
    } else {
      let t1 = (bmin - o) / d;
      let t2 = (bmax - o) / d;
      let sign = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        sign = 1;
      }
      if (t1 > tmin) {
        tmin = t1;
        hitNormal = { x: 0, y: 0, z: 0 };
        hitNormal[a] = sign;
      }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
  }

  if (tmin < 0 || tmin > maxDist) return null;
  return {
    dist: tmin,
    point: {
      x: origin.x + dir.x * tmin,
      y: origin.y + dir.y * tmin,
      z: origin.z + dir.z * tmin,
    },
    normal: hitNormal,
    box: b,
  };
}

export function raycastWorld(origin, dir, maxDist, boxes, ramps = [], dynamicBoxes = []) {
  let closest = null;
  let bestDist = maxDist;

  // Ground plane y = 0
  if (dir.y < -1e-6 && origin.y > 0) {
    const tGround = -origin.y / dir.y;
    if (tGround > 0 && tGround < bestDist) {
      bestDist = tGround;
      closest = {
        dist: tGround,
        point: {
          x: origin.x + dir.x * tGround,
          y: 0,
          z: origin.z + dir.z * tGround,
        },
        normal: { x: 0, y: 1, z: 0 },
        hitType: 'ground',
        id: 'ground',
      };
    }
  }

  for (let i = 0; i < boxes.length; i++) {
    const hit = raycastBox(origin, dir, bestDist, boxes[i]);
    if (hit && hit.dist < bestDist) {
      bestDist = hit.dist;
      closest = { ...hit, hitType: 'world', id: boxes[i].id };
    }
  }

  for (let i = 0; i < dynamicBoxes.length; i++) {
    const hit = raycastBox(origin, dir, bestDist, dynamicBoxes[i]);
    if (hit && hit.dist < bestDist) {
      bestDist = hit.dist;
      closest = { ...hit, hitType: dynamicBoxes[i].hitType || 'deployable', id: dynamicBoxes[i].id };
    }
  }

  // Approximate ramp hit via marching along ramp AABB overlap
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    const rBox = {
      minX: r.minX,
      maxX: r.maxX,
      minY: r.y0,
      maxY: r.y1,
      minZ: r.minZ,
      maxZ: r.maxZ,
    };
    const hit = raycastBox(origin, dir, bestDist, rBox);
    if (hit) {
      // Sample along ray inside ramp AABB to check actual sloped wedge
      const step = 0.25;
      for (let d = hit.dist; d <= bestDist; d += step) {
        const px = origin.x + dir.x * d;
        const py = origin.y + dir.y * d;
        const pz = origin.z + dir.z * d;
        if (px < r.minX || px > r.maxX || pz < r.minZ || pz > r.maxZ || py < 0 || py > r.y1 + 0.1) {
          if (d > hit.dist + step) break;
          continue;
        }
        const sy = getRampSurfaceY(r, px, pz);
        if (sy !== null && py <= sy) {
          bestDist = d;
          closest = {
            dist: d,
            point: { x: px, y: py, z: pz },
            normal: { x: 0, y: 1, z: 0 },
            hitType: 'world',
            id: r.id,
          };
          break;
        }
      }
    }
  }

  return closest;
}

function raycastSphere(origin, dir, maxDist, center, radius) {
  const ox = origin.x - center.x;
  const oy = origin.y - center.y;
  const oz = origin.z - center.z;
  const b = ox * dir.x + oy * dir.y + oz * dir.z;
  const c = ox * ox + oy * oy + oz * oz - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  if (t < 0 || t > maxDist) return null;
  return t;
}

export function raycastPlayer(origin, dir, maxDist, player) {
  const headY = player.y + (player.crouched ? 1.06 : 1.58);
  const bodyTop = player.y + (player.crouched ? 0.96 : 1.38);

  // Check head sphere first (for crisp headshots)
  const tHead = raycastSphere(origin, dir, maxDist, { x: player.x, y: headY, z: player.z }, HEAD_RADIUS);

  // Check body AABB
  const bodyBox = {
    minX: player.x - BODY_RADIUS,
    maxX: player.x + BODY_RADIUS,
    minY: player.y + 0.05,
    maxY: bodyTop,
    minZ: player.z - BODY_RADIUS,
    maxZ: player.z + BODY_RADIUS,
  };
  const bodyHit = raycastBox(origin, dir, maxDist, bodyBox);
  const tBody = bodyHit ? bodyHit.dist : null;

  if (tHead !== null && (tBody === null || tHead <= tBody + 0.15)) {
    return {
      dist: tHead,
      headshot: true,
      point: {
        x: origin.x + dir.x * tHead,
        y: origin.y + dir.y * tHead,
        z: origin.z + dir.z * tHead,
      },
    };
  }

  if (tBody !== null) {
    return {
      dist: tBody,
      headshot: false,
      point: bodyHit.point,
    };
  }

  return null;
}

export function hasLineOfSight(from, to, boxes, ramps = [], dynamicBoxes = [], smokes = []) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.01) return true;
  const dir = { x: dx / dist, y: dy / dist, z: dz / dist };

  const worldHit = raycastWorld(from, dir, dist - 0.08, boxes, ramps, dynamicBoxes);
  if (worldHit) return false;

  // Smoke clouds block AI / turret / flashbang line of sight
  for (let i = 0; i < smokes.length; i++) {
    const s = smokes[i];
    const t = raycastSphere(from, dir, dist, { x: s.x, y: s.y + 1.4, z: s.z }, s.radius || 4.8);
    if (t !== null) return false;
  }

  return true;
}

export function getForwardDir(yaw, pitch) {
  const cp = Math.cos(pitch);
  return {
    x: -Math.sin(yaw) * cp,
    y: Math.sin(pitch),
    z: -Math.cos(yaw) * cp,
  };
}
