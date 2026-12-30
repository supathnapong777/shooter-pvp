import * as THREE from 'three';
import { getWeaponById } from '/shared/weapons.js';

export class FPSViewModel {
  constructor(camera) {
    this.camera = camera;
    this.root = new THREE.Group();
    this.camera.add(this.root);

    this.weaponGroup = new THREE.Group();
    this.root.add(this.weaponGroup);

    this.currentKey = null;
    this.currentWeapon = getWeaponById('m4a1');
    this.adsAmount = 0;
    this.recoilZ = 0;
    this.recoilPitch = 0;
    this.muzzleTimer = 0;
    this.meleeTimer = 0;
    this.equipTimer = 0;
    this.throwTimer = 0;
    this.bobTime = 0;
    this.swayX = 0;
    this.swayY = 0;

    // Muzzle flash light
    this.muzzleLight = new THREE.PointLight(0xffb74d, 0, 8);
    this.muzzleLight.position.set(0.18, -0.1, -0.9);
    this.camera.add(this.muzzleLight);

    this.setWeapon('m4a1', '#f59e0b');
  }

  setWeapon(weaponId, accentColor = '#f59e0b') {
    const key = `${weaponId}:${accentColor}`;
    if (this.currentKey === key) return;
    const isSwap = this.currentKey !== null;
    this.currentKey = key;

    const w = getWeaponById(weaponId);
    this.currentWeapon = w;
    this.muzzleFlash = null;
    this.adsAmount = 0;
    if (isSwap) this.equipTimer = 0.2;

    while (this.weaponGroup.children.length > 0) {
      this.weaponGroup.remove(this.weaponGroup.children[0]);
    }

    if (w.type === 'melee') {
      this._buildCombatKnife(accentColor);
    } else if (w.slot === 'secondary') {
      this._buildPistol(w, accentColor);
    } else {
      this._buildPrimary(w, accentColor);
    }
  }

  _buildCombatKnife(accentColor) {
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.85, metalness: 0.15 });
    const guardMat = new THREE.MeshStandardMaterial({ color: 0x2f353d, roughness: 0.45, metalness: 0.75 });
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.22, metalness: 0.92 });
    const edgeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.15, metalness: 0.95 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0x2c302b, roughness: 0.9 });
    const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.5 });

    const knife = new THREE.Group();
    knife.rotation.set(-0.35, -0.35, 0.22);

    // Handle & tactical grip
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.15, 8), gripMat);
    handle.position.set(0, -0.05, 0.02);
    knife.add(handle);

    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.02, 8), accentMat);
    ring.position.set(0, -0.11, 0.02);
    knife.add(ring);

    // Crossguard
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.014, 0.075), guardMat);
    guard.position.set(0, 0.03, 0.01);
    knife.add(guard);

    // Blade body + sharp edge + tip
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.22, 0.04), bladeMat);
    blade.position.set(0, 0.145, 0.008);
    knife.add(blade);

    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.21, 0.012), edgeMat);
    edge.position.set(0, 0.145, -0.014);
    knife.add(edge);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.08, 4), bladeMat);
    tip.rotation.y = Math.PI / 4;
    tip.scale.set(0.35, 1, 1);
    tip.position.set(0, 0.29, 0.004);
    knife.add(tip);

    // Gloved right hand gripping handle
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.085, 0.095), gloveMat);
    hand.position.set(0, -0.055, 0.02);
    knife.add(hand);

    this.weaponGroup.add(knife);
  }

  _buildPistol(w, accentColor) {
    const isDeagle = w.type === 'pistol_heavy';
    const isAuto = w.type === 'pistol_auto';
    const slideColor = isDeagle ? 0xb8c2cc : 0x22262b;
    const frameColor = isDeagle ? 0x9aa4b0 : 0x181b1f;

    const slideMat = new THREE.MeshStandardMaterial({
      color: slideColor,
      roughness: isDeagle ? 0.25 : 0.4,
      metalness: isDeagle ? 0.88 : 0.72,
    });
    const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.65, metalness: 0.35 });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.88 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0x2c302b, roughness: 0.9 });
    const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.5 });

    const slideLen = isDeagle ? 0.27 : 0.21;
    const slideW = isDeagle ? 0.044 : 0.036;
    const slideH = isDeagle ? 0.048 : 0.038;

    // Top Slide
    const slide = new THREE.Mesh(new THREE.BoxGeometry(slideW, slideH, slideLen), slideMat);
    slide.position.set(0, 0.022, -0.02);
    this.weaponGroup.add(slide);

    // Lower Frame
    const frame = new THREE.Mesh(new THREE.BoxGeometry(slideW * 0.9, 0.024, slideLen * 0.86), frameMat);
    frame.position.set(0, -0.008, -0.01);
    this.weaponGroup.add(frame);

    // Angled Grip
    const grip = new THREE.Mesh(new THREE.BoxGeometry(slideW * 0.88, 0.125, 0.052), gripMat);
    grip.position.set(0, -0.068, 0.055);
    grip.rotation.x = -0.26;
    this.weaponGroup.add(grip);

    // Extended magazine for Glock-18 Auto
    if (isAuto) {
      const extMag = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.07, 0.04), accentMat);
      extMag.position.set(0, -0.145, 0.078);
      extMag.rotation.x = -0.26;
      this.weaponGroup.add(extMag);
    }

    // Trigger guard
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.034, 0.055), frameMat);
    guard.position.set(0, -0.036, -0.002);
    this.weaponGroup.add(guard);

    // Suppressor for USP-S
    if (w.suppressed) {
      const supp = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.19, 10), gripMat);
      supp.rotation.x = Math.PI / 2;
      supp.position.set(0, 0.022, -slideLen * 0.5 - 0.11);
      this.weaponGroup.add(supp);
    }

    // Glowing Green Tritium 3-Dot Iron Sights
    const dotMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
    const rearL = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.011, 0.008), dotMat);
    rearL.position.set(-0.011, slideH * 0.5 + 0.026, slideLen * 0.5 - 0.03);
    const rearR = rearL.clone();
    rearR.position.x = 0.011;
    const frontDot = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.012, 0.008), dotMat);
    frontDot.position.set(0, slideH * 0.5 + 0.027, -slideLen * 0.5);
    this.weaponGroup.add(rearL, rearR, frontDot);

    // Gloved two-hand grip
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.082, 0.088), gloveMat);
    hand.position.set(0, -0.072, 0.052);
    this.weaponGroup.add(hand);

    // Muzzle flash
    const flashZ = -slideLen * 0.5 - (w.suppressed ? 0.22 : 0.05);
    this.muzzleFlash = new THREE.Group();
    this.muzzleFlash.position.set(0, 0.022, flashZ);
    const fMat = new THREE.MeshBasicMaterial({
      color: w.suppressed ? 0x93c5fd : isDeagle ? 0xfb923c : 0xfde047,
      transparent: true,
      opacity: 0.92,
    });
    const fSize = isDeagle ? 0.19 : 0.12;
    const f1 = new THREE.Mesh(new THREE.PlaneGeometry(fSize, fSize), fMat);
    const f2 = f1.clone();
    f2.rotation.z = Math.PI / 4;
    this.muzzleFlash.add(f1, f2);
    this.muzzleFlash.visible = false;
    this.weaponGroup.add(this.muzzleFlash);
  }

  _buildPrimary(w, accentColor) {
    const type = w.type;
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.42, metalness: 0.72 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.5, metalness: 0.65 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: type === 'ak' ? 0x6b4423 : type === 'battle' ? 0x9b8665 : accentColor,
      roughness: 0.62,
      metalness: 0.25,
    });
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0x2c302b, roughness: 0.9 });

    // Base receiver
    const recLen = type === 'sniper' ? 0.55 : type === 'lmg' ? 0.52 : type === 'pdw' || type === 'smg' ? 0.34 : 0.44;
    const recH = type === 'lmg' ? 0.13 : 0.095;
    const recW = type === 'lmg' ? 0.095 : 0.068;

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(recW, recH, recLen), bodyMat);
    this.weaponGroup.add(receiver);

    // Handguard
    const guardLen = type === 'sniper' ? 0.35 : type === 'shotgun' ? 0.28 : 0.24;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(recW * 0.9, recH * 0.82, guardLen), accentMat);
    guard.position.set(0, -0.005, -recLen * 0.5 - guardLen * 0.35);
    this.weaponGroup.add(guard);

    // Barrel
    const barrelLen = type === 'sniper' ? 0.62 : type === 'shotgun' ? 0.48 : type === 'lmg' ? 0.45 : type === 'pdw' ? 0.18 : 0.34;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.016, barrelLen, 8), railMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.016, -recLen * 0.5 - barrelLen * 0.5 - 0.04);
    this.weaponGroup.add(barrel);

    // Suppressor for MP5SD
    if (w.suppressed) {
      const supp = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.22, 10), bodyMat);
      supp.rotation.x = Math.PI / 2;
      supp.position.set(0, 0.016, -recLen * 0.5 - barrelLen - 0.06);
      this.weaponGroup.add(supp);
    }

    // Magazine
    if (type === 'lmg') {
      const boxMag = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, 0.13), accentMat);
      boxMag.position.set(0, -0.11, -0.05);
      this.weaponGroup.add(boxMag);
    } else if (type !== 'shotgun') {
      const magH = type === 'sniper' ? 0.1 : type === 'pdw' ? 0.22 : 0.18;
      const mag = new THREE.Mesh(new THREE.BoxGeometry(0.042, magH, 0.065), railMat);
      mag.position.set(0, -recH * 0.5 - magH * 0.42, type === 'bullpup' ? 0.14 : -0.08);
      mag.rotation.x = type === 'ak' ? 0.24 : 0.08;
      this.weaponGroup.add(mag);
    } else {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.42, 8), railMat);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(0, -0.022, -recLen * 0.5 - 0.22);
      this.weaponGroup.add(tube);
    }

    // Pistol grip & Tactical Stock
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.13, 0.055), bodyMat);
    grip.position.set(0, -0.09, 0.1);
    grip.rotation.x = -0.25;
    this.weaponGroup.add(grip);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.22), bodyMat);
    stock.position.set(0, -0.02, recLen * 0.5 + 0.08);
    this.weaponGroup.add(stock);

    // Sight / Optic on Top Rail
    if (type === 'sniper') {
      const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.34, 10), bodyMat);
      scopeTube.rotation.x = Math.PI / 2;
      scopeTube.position.set(0, 0.085, -0.02);
      this.weaponGroup.add(scopeTube);
    } else {
      const sightBase = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.02, 0.1), railMat);
      sightBase.position.set(0, recH * 0.5 + 0.01, 0.02);
      this.weaponGroup.add(sightBase);

      const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.045, 0.06), bodyMat);
      frameL.position.set(-0.024, recH * 0.5 + 0.04, 0.02);
      this.weaponGroup.add(frameL);
      const frameR = frameL.clone();
      frameR.position.x = 0.024;
      this.weaponGroup.add(frameR);
      const frameTop = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.008, 0.06), bodyMat);
      frameTop.position.set(0, recH * 0.5 + 0.062, 0.02);
      this.weaponGroup.add(frameTop);

      const redDot = new THREE.Mesh(
        new THREE.SphereGeometry(0.0045, 6, 6),
        new THREE.MeshBasicMaterial({ color: 0xff2e2e })
      );
      redDot.position.set(0, recH * 0.5 + 0.04, 0.02);
      this.weaponGroup.add(redDot);
    }

    // Gloved tactical left hand supporting handguard
    const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.075, 0.12), gloveMat);
    leftHand.position.set(-0.02, -0.055, -0.26);
    this.weaponGroup.add(leftHand);

    // Muzzle flash star
    const flashZ = -recLen * 0.5 - barrelLen - (w.suppressed ? 0.18 : 0.08);
    this.muzzleFlash = new THREE.Group();
    this.muzzleFlash.position.set(0, 0.016, flashZ);
    const fMat = new THREE.MeshBasicMaterial({
      color: w.suppressed ? 0x93c5fd : 0xfde047,
      transparent: true,
      opacity: 0.92,
    });
    const f1 = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), fMat);
    const f2 = f1.clone();
    f2.rotation.z = Math.PI / 4;
    this.muzzleFlash.add(f1, f2);
    this.muzzleFlash.visible = false;
    this.weaponGroup.add(this.muzzleFlash);
  }

  triggerFire(recoilStrength = 1.0, suppressed = false) {
    if (this.currentWeapon?.type === 'melee') {
      this.meleeTimer = 0.26;
      return;
    }
    this.recoilZ = Math.min(0.14, this.recoilZ + 0.065 * recoilStrength);
    this.recoilPitch = Math.min(0.24, this.recoilPitch + 0.1 * recoilStrength);
    this.muzzleTimer = suppressed ? 0.03 : 0.055;
    if (this.muzzleFlash) {
      this.muzzleFlash.visible = true;
      this.muzzleFlash.rotation.z = Math.random() * Math.PI;
      const s = suppressed ? 0.45 : 0.85 + Math.random() * 0.45;
      this.muzzleFlash.scale.set(s, s, s);
    }
    this.muzzleLight.intensity = suppressed ? 0.6 : 3.2;
  }

  triggerThrow() {
    this.throwTimer = 0.28;
  }

  addMouseSway(dx, dy) {
    this.swayX = Math.max(-0.04, Math.min(0.04, this.swayX - dx * 0.00014));
    this.swayY = Math.max(-0.035, Math.min(0.035, this.swayY + dy * 0.00014));
  }

  update(dt, { ads, sprinting, moving, reloading, alive, hideForScope }) {
    this.root.visible = !!alive && !hideForScope;
    if (!alive) {
      this.muzzleLight.intensity = 0;
      return;
    }

    const isMelee = this.currentWeapon?.type === 'melee';
    const isPistol = this.currentWeapon?.slot === 'secondary' && !isMelee;

    // Smooth ADS lerp
    const targetAds = ads && !reloading && !sprinting && !isMelee ? 1 : 0;
    this.adsAmount += (targetAds - this.adsAmount) * Math.min(1, dt * 15);

    // Recoil, sway, equip & throw decay
    this.recoilZ += (0 - this.recoilZ) * Math.min(1, dt * 18);
    this.recoilPitch += (0 - this.recoilPitch) * Math.min(1, dt * 16);
    this.swayX *= Math.pow(0.04, dt);
    this.swayY *= Math.pow(0.04, dt);
    if (this.meleeTimer > 0) this.meleeTimer = Math.max(0, this.meleeTimer - dt);
    if (this.equipTimer > 0) this.equipTimer = Math.max(0, this.equipTimer - dt);
    if (this.throwTimer > 0) this.throwTimer = Math.max(0, this.throwTimer - dt);

    // Muzzle flash timer
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) {
        if (this.muzzleFlash) this.muzzleFlash.visible = false;
        this.muzzleLight.intensity = 0;
      }
    }

    // Walk / sprint weapon bob
    if (moving) {
      this.bobTime += dt * (sprinting ? 13 : 8.5);
    } else {
      this.bobTime += dt * 1.6;
    }
    const bobScale = (1 - this.adsAmount * 0.85) * (moving ? (sprinting ? 0.016 : 0.009) : 0.002);
    const bobX = Math.cos(this.bobTime) * bobScale;
    const bobY = Math.abs(Math.sin(this.bobTime)) * bobScale;

    // Hip vs ADS positions by weapon class
    const hipX = isMelee ? 0.24 : isPistol ? 0.19 : 0.23;
    const hipY = isMelee ? -0.22 : isPistol ? -0.18 : -0.21;
    const hipZ = isMelee ? -0.38 : isPistol ? -0.38 : -0.46;

    const adsX = 0.0;
    const adsY = isPistol ? -0.056 : -0.092;
    const adsZ = isPistol ? -0.29 : -0.34;

    let px = hipX + (adsX - hipX) * this.adsAmount + bobX + this.swayX * (1 - this.adsAmount * 0.7);
    let py = hipY + (adsY - hipY) * this.adsAmount - bobY + this.swayY * (1 - this.adsAmount * 0.7);
    let pz = hipZ + (adsZ - hipZ) * this.adsAmount + this.recoilZ;

    let rotX = this.recoilPitch;
    let rotY = 0;
    let rotZ = 0;

    // Combat Knife diagonal slash animation
    if (isMelee && this.meleeTimer > 0) {
      const p = 1 - this.meleeTimer / 0.26;
      const swing = Math.sin(p * Math.PI);
      px -= swing * 0.26;
      py -= swing * 0.05;
      pz -= swing * 0.14;
      rotX -= swing * 0.85;
      rotY += swing * 0.9;
      rotZ += swing * 0.95;
    }

    // Weapon draw/equip lift animation
    if (this.equipTimer > 0) {
      const t = this.equipTimer / 0.2;
      py -= t * 0.18;
      rotX -= t * 0.45;
    }

    // Grenade throw dip animation
    if (this.throwTimer > 0) {
      const s = Math.sin((this.throwTimer / 0.28) * Math.PI);
      py -= s * 0.15;
      rotX -= s * 0.35;
    }

    if (reloading && !isMelee) {
      py -= 0.14;
      rotX -= 0.48;
      rotZ += 0.45;
    } else if (sprinting && this.adsAmount < 0.2 && this.meleeTimer <= 0) {
      px -= 0.04;
      py -= 0.04;
      rotX -= 0.22;
      rotY += 0.36;
      rotZ += 0.18;
    }

    this.weaponGroup.position.set(px, py, pz);
    this.weaponGroup.rotation.set(rotX, rotY, rotZ);
  }
}
