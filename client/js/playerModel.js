import * as THREE from 'three';
import { getOperator } from '/shared/operators.js';

function createNameplateSprite(name, role, teamColor) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 68;
  const ctx = canvas.getContext('2d');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.55, 0.42, 1);
  sprite.position.set(0, 2.22, 0);

  sprite.userData = { canvas, ctx, tex, name, role, teamColor, lastHp: -1, lastArmor: -1 };
  updateNameplate(sprite, 100, 100, 0, name, teamColor);
  return sprite;
}

export function updateNameplate(sprite, hp, maxHp, armor, name, teamColor) {
  const ud = sprite.userData;
  if (ud.lastHp === hp && ud.lastArmor === armor && ud.name === name && ud.teamColor === teamColor) return;
  ud.lastHp = hp;
  ud.lastArmor = armor;
  ud.name = name;
  ud.teamColor = teamColor;

  const { ctx, canvas, tex } = ud;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Dark tactical badge
  ctx.fillStyle = 'rgba(10, 15, 22, 0.72)';
  ctx.beginPath();
  ctx.roundRect(18, 6, 220, 52, 8);
  ctx.fill();
  ctx.strokeStyle = teamColor;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Name text
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 20px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(name, 128, 30);

  // Health bar
  const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
  ctx.fillStyle = 'rgba(30,41,59,0.95)';
  ctx.fillRect(34, 38, 188, 10);
  ctx.fillStyle = teamColor;
  ctx.fillRect(34, 38, 188 * ratio, 10);

  // Armor overlay bar
  if (armor > 0) {
    const aRatio = Math.min(1, armor / 100);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(34, 50, 188 * aRatio, 4);
  }

  tex.needsUpdate = true;
}

export class RemotePlayerMesh {
  constructor(playerData, isFriendly) {
    this.id = playerData.id;
    this.operatorId = playerData.operatorId;
    this.isFriendly = isFriendly;
    this.activeWeaponType = null;

    this.root = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.root.add(this.bodyGroup);

    this.materials = [];
    this.animPhase = Math.random() * 6;
    this.prevPos = new THREE.Vector3(playerData.x, playerData.y, playerData.z);
    this.targetPos = new THREE.Vector3(playerData.x, playerData.y, playerData.z);
    this.targetYaw = playerData.yaw || 0;

    this._buildSoldier(playerData, isFriendly);
  }

  _buildSoldier(p, isFriendly) {
    const op = getOperator(p.operatorId);
    const teamHex = isFriendly ? 0x3b82f6 : 0xef4444;
    const teamCss = isFriendly ? '#38bdf8' : '#ef4444';

    const makeMat = (color, roughness = 0.78, metalness = 0.12) => {
      const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, transparent: true, opacity: 1 });
      this.materials.push(m);
      return m;
    };

    const uniformMat = makeMat(op.uniformColor, 0.85, 0.05);
    const vestMat = makeMat(op.vestColor, 0.75, 0.15);
    const helmetMat = makeMat(op.helmetColor, 0.65, 0.2);
    const skinMat = makeMat(0xcfa584, 0.8, 0.05);
    const visorMat = makeMat(0x111827, 0.25, 0.8);
    const teamMat = makeMat(teamHex, 0.4, 0.2);
    const gunMat = makeMat(0x1f2428, 0.45, 0.7);
    this._gunMat = gunMat;
    this._bladeMat = makeMat(0xcbd5e1, 0.25, 0.9);

    // Legs
    this.legL = new THREE.Group();
    this.legL.position.set(-0.14, 0.78, 0);
    const legMeshL = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.76, 0.21), uniformMat);
    legMeshL.position.y = -0.38;
    legMeshL.castShadow = true;
    this.legL.add(legMeshL);
    const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.28), vestMat);
    bootL.position.set(0, -0.71, -0.04);
    this.legL.add(bootL);
    this.bodyGroup.add(this.legL);

    this.legR = new THREE.Group();
    this.legR.position.set(0.14, 0.78, 0);
    const legMeshR = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.76, 0.21), uniformMat);
    legMeshR.position.y = -0.38;
    legMeshR.castShadow = true;
    this.legR.add(legMeshR);
    const bootR = bootL.clone();
    this.legR.add(bootR);
    this.bodyGroup.add(this.legR);

    // Torso & Tactical Plate Carrier
    this.torso = new THREE.Group();
    this.torso.position.y = 1.12;
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.28), uniformMat);
    chest.castShadow = true;
    this.torso.add(chest);

    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.5, 0.34), vestMat);
    vest.position.y = 0.02;
    vest.castShadow = true;
    this.torso.add(vest);

    // Team shoulder patches & chest strip (easy instant IFF!)
    const badgeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.16), teamMat);
    badgeL.position.set(-0.31, 0.17, 0);
    this.torso.add(badgeL);
    const badgeR = badgeL.clone();
    badgeR.position.x = 0.31;
    this.torso.add(badgeR);
    const chestPatch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.36), teamMat);
    chestPatch.position.set(0, 0.14, 0);
    this.torso.add(chestPatch);

    // Tactical Backpack
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.18), helmetMat);
    pack.position.set(0, 0.02, 0.22);
    this.torso.add(pack);

    // Arms + Weapon
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.48, 0.16), uniformMat);
    armL.position.set(-0.32, -0.02, -0.14);
    armL.rotation.x = Math.PI / 3;
    this.torso.add(armL);

    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.48, 0.16), uniformMat);
    armR.position.set(0.32, -0.02, -0.14);
    armR.rotation.x = Math.PI / 3;
    this.torso.add(armR);

    // Operator Weapon model in hands (swaps dynamically between Primary / Pistol / Knife)
    this.weaponHolder = new THREE.Group();
    this.torso.add(this.weaponHolder);
    this._setWeaponVisual(p.activeWeaponType || op.weapon.type);

    // Head + Combat Helmet + Visor
    this.head = new THREE.Group();
    this.head.position.set(0, 0.48, 0);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), skinMat);
    skull.castShadow = true;
    this.head.add(skull);

    const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.34), helmetMat);
    helmet.position.y = 0.09;
    helmet.castShadow = true;
    this.head.add(helmet);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.08), visorMat);
    visor.position.set(0, 0.02, -0.14);
    this.head.add(visor);

    this.torso.add(this.head);
    this.bodyGroup.add(this.torso);

    // Juggernaut Armor Overdrive energy shell
    this.armorAura = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 1.55, 10),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        wireframe: true,
        transparent: true,
        opacity: 0.45,
      })
    );
    this.armorAura.position.y = 0.92;
    this.armorAura.visible = false;
    this.bodyGroup.add(this.armorAura);

    // Ghost Recon Thermal X-Ray Silhouette (visible through walls!)
    this.thermalMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.36, 0.92, 4, 8),
      new THREE.MeshBasicMaterial({
        color: 0xff3b30,
        wireframe: true,
        transparent: true,
        opacity: 0.85,
        depthTest: false,
      })
    );
    this.thermalMesh.position.y = 0.95;
    this.thermalMesh.renderOrder = 999;
    this.thermalMesh.visible = false;
    this.root.add(this.thermalMesh);

    // Overhead Nameplate
    this.nameplate = createNameplateSprite(p.name, op.name, teamCss);
    this.root.add(this.nameplate);
  }

  _setWeaponVisual(weaponType) {
    if (this.activeWeaponType === weaponType) return;
    this.activeWeaponType = weaponType;
    while (this.weaponHolder.children.length > 0) {
      this.weaponHolder.remove(this.weaponHolder.children[0]);
    }
    if (weaponType === 'melee') {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.34), this._bladeMat);
      blade.position.set(0.24, 0.02, -0.34);
      this.weaponHolder.add(blade);
    } else if (weaponType && weaponType.startsWith('pistol')) {
      const len = weaponType === 'pistol_suppressed' ? 0.44 : 0.3;
      const gun = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.09, len), this._gunMat);
      gun.position.set(0.18, 0.04, -0.36);
      this.weaponHolder.add(gun);
    } else {
      const gunLen =
        weaponType === 'sniper' ? 1.15 : weaponType === 'lmg' ? 0.92 : weaponType === 'smg' || weaponType === 'pdw' ? 0.58 : 0.78;
      const gun = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, gunLen), this._gunMat);
      gun.position.set(0.16, 0.04, -0.45);
      this.weaponHolder.add(gun);
    }
  }

  updateFromServer(p, isFriendly, thermalRevealed, dt) {
    if (p.activeWeaponType) {
      this._setWeaponVisual(p.activeWeaponType);
    }
    this.targetPos.set(p.x, p.y, p.z);
    this.targetYaw = p.yaw || 0;

    // Smooth position interpolation
    const alpha = Math.min(1, dt * 18);
    this.root.position.lerp(this.targetPos, alpha);

    // Smooth yaw interpolation
    let dy = this.targetYaw - this.root.rotation.y;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.root.rotation.y += dy * alpha;

    // Visibility & alive
    this.root.visible = !!p.alive;
    if (!p.alive) return;

    // Crouch scale/drop
    const targetBodyY = p.crouched ? -0.34 : 0;
    this.bodyGroup.position.y += (targetBodyY - this.bodyGroup.position.y) * Math.min(1, dt * 14);
    this.head.rotation.x = Math.max(-0.6, Math.min(0.6, p.pitch || 0));

    // Walk animation based on horizontal speed
    const moved = Math.hypot(this.root.position.x - this.prevPos.x, this.root.position.z - this.prevPos.z);
    this.prevPos.copy(this.root.position);
    const speedEst = moved / Math.max(0.001, dt);
    if (speedEst > 0.4) {
      this.animPhase += dt * Math.min(14, speedEst * 1.85);
      const swing = Math.sin(this.animPhase) * 0.65;
      this.legL.rotation.x = swing;
      this.legR.rotation.x = -swing;
    } else {
      this.legL.rotation.x *= 0.82;
      this.legR.rotation.x *= 0.82;
    }

    // Phantom Optical Cloak transparency
    const targetOpacity = p.cloaked ? (isFriendly ? 0.45 : 0.14) : 1.0;
    for (const m of this.materials) {
      m.opacity = targetOpacity;
    }

    // Juggernaut Armor Overdrive visual
    this.armorAura.visible = !!p.armorOverdrive;
    if (p.armorOverdrive) {
      this.armorAura.rotation.y += dt * 1.8;
    }

    // Thermal X-ray highlight (Ghost Recon Pulse)
    this.thermalMesh.visible = !!thermalRevealed && !isFriendly;

    // Nameplate visibility, wall occlusion & health update
    const teamCss = isFriendly ? '#38bdf8' : '#ef4444';
    updateNameplate(this.nameplate, p.hp, p.maxHp, p.armor, p.name, teamCss);
    this.nameplate.material.depthTest = !isFriendly && !thermalRevealed;
    this.nameplate.visible = isFriendly || thermalRevealed || !p.cloaked;
  }
}
