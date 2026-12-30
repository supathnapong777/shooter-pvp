import * as THREE from 'three';
import { getOperator } from '/shared/operators.js';

export class FPSViewModel {
  constructor(camera) {
    this.camera = camera;
    this.root = new THREE.Group();
    this.camera.add(this.root);

    this.weaponGroup = new THREE.Group();
    this.root.add(this.weaponGroup);

    this.currentOpId = null;
    this.adsAmount = 0;
    this.recoilZ = 0;
    this.recoilPitch = 0;
    this.muzzleTimer = 0;
    this.bobTime = 0;
    this.swayX = 0;
    this.swayY = 0;

    // Muzzle flash light
    this.muzzleLight = new THREE.PointLight(0xffb74d, 0, 8);
    this.muzzleLight.position.set(0.18, -0.1, -0.9);
    this.camera.add(this.muzzleLight);

    this.setOperator('striker');
  }

  setOperator(operatorId) {
    if (this.currentOpId === operatorId) return;
    this.currentOpId = operatorId;
    const op = getOperator(operatorId);

    while (this.weaponGroup.children.length > 0) {
      this.weaponGroup.remove(this.weaponGroup.children[0]);
    }

    const type = op.weapon.type;
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.42, metalness: 0.72 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.5, metalness: 0.65 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: type === 'ak' ? 0x6b4423 : type === 'battle' ? 0x9b8665 : op.accentColor,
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

    // Suppressor for Phantom MP5SD
    if (op.weapon.suppressed) {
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
      // Shotgun underbarrel tube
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
      // Holographic Red Dot Sight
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

      // Glowing red dot reticle inside optic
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
    const flashZ = -recLen * 0.5 - barrelLen - (op.weapon.suppressed ? 0.18 : 0.08);
    this.muzzleFlash = new THREE.Group();
    this.muzzleFlash.position.set(0, 0.016, flashZ);
    const fMat = new THREE.MeshBasicMaterial({
      color: op.weapon.suppressed ? 0x93c5fd : 0xfde047,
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
    this.recoilZ = Math.min(0.14, this.recoilZ + 0.065 * recoilStrength);
    this.recoilPitch = Math.min(0.22, this.recoilPitch + 0.095 * recoilStrength);
    this.muzzleTimer = suppressed ? 0.03 : 0.055;
    if (this.muzzleFlash) {
      this.muzzleFlash.visible = true;
      this.muzzleFlash.rotation.z = Math.random() * Math.PI;
      const s = suppressed ? 0.45 : 0.85 + Math.random() * 0.45;
      this.muzzleFlash.scale.set(s, s, s);
    }
    this.muzzleLight.intensity = suppressed ? 0.6 : 3.2;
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

    // Smooth ADS lerp
    const targetAds = ads && !reloading && !sprinting ? 1 : 0;
    this.adsAmount += (targetAds - this.adsAmount) * Math.min(1, dt * 15);

    // Recoil & sway decay
    this.recoilZ += (0 - this.recoilZ) * Math.min(1, dt * 18);
    this.recoilPitch += (0 - this.recoilPitch) * Math.min(1, dt * 16);
    this.swayX *= Math.pow(0.04, dt);
    this.swayY *= Math.pow(0.04, dt);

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

    // Hip vs ADS position
    const hipX = 0.23;
    const hipY = -0.21;
    const hipZ = -0.46;

    const adsX = 0.0;
    const adsY = -0.092;
    const adsZ = -0.34;

    let px = hipX + (adsX - hipX) * this.adsAmount + bobX + this.swayX * (1 - this.adsAmount * 0.7);
    let py = hipY + (adsY - hipY) * this.adsAmount - bobY + this.swayY * (1 - this.adsAmount * 0.7);
    let pz = hipZ + (adsZ - hipZ) * this.adsAmount + this.recoilZ;

    let rotX = this.recoilPitch;
    let rotY = 0;
    let rotZ = 0;

    if (reloading) {
      py -= 0.14;
      rotX -= 0.48;
      rotZ += 0.45;
    } else if (sprinting && this.adsAmount < 0.2) {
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
