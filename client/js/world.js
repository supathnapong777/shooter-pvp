import * as THREE from 'three';
import { MAP_DATA } from '/shared/mapData.js';
import { createMilitaryMaterials } from './textures.js';

export class World3D {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9fb4c4);
    this.scene.fog = new THREE.FogExp2(0x9fb4c4, 0.0085);

    this.materials = createMilitaryMaterials();
    this.deployableMeshes = new Map();
    this.projectileMeshes = new Map();
    this.fxList = [];

    this._setupLighting();
    this._setupSkybox();
    this._buildMap();
  }

  _setupLighting() {
    const hemi = new THREE.HemisphereLight(0xdce8f2, 0x5c5548, 0.85);
    hemi.position.set(0, 50, 0);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 1.45);
    sun.position.set(42, 68, 34);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 160;
    const d = 52;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    const fill = new THREE.DirectionalLight(0x8aa8c7, 0.45);
    fill.position.set(-40, 30, -35);
    this.scene.add(fill);
  }

  _setupSkybox() {
    // Simple gradient tactical sky dome
    const skyGeo = new THREE.SphereGeometry(220, 24, 16);
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#2c4c70');
    grad.addColorStop(0.42, '#698dab');
    grad.addColorStop(0.55, '#b6c5ce');
    grad.addColorStop(0.65, '#9d9585');
    grad.addColorStop(1.0, '#5a554c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 256);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const skyMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));
  }

  _buildMap() {
    // Ground plane
    const groundGeo = new THREE.PlaneGeometry(140, 140);
    const ground = new THREE.Mesh(groundGeo, this.materials.ground);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Tactical lane ground stripes (Alpha Blue side vs Bravo Red side)
    const alphaZoneMat = new THREE.MeshBasicMaterial({ color: 0x2563eb, transparent: true, opacity: 0.28 });
    const alphaZone = new THREE.Mesh(new THREE.PlaneGeometry(10, 16), alphaZoneMat);
    alphaZone.rotation.x = -Math.PI / 2;
    alphaZone.position.set(-34, 0.02, 0);
    this.scene.add(alphaZone);

    const bravoZoneMat = new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.28 });
    const bravoZone = new THREE.Mesh(new THREE.PlaneGeometry(10, 16), bravoZoneMat);
    bravoZone.rotation.x = -Math.PI / 2;
    bravoZone.position.set(34, 0.02, 0);
    this.scene.add(bravoZone);

    // Build all static MAP_DATA boxes
    for (const b of MAP_DATA.boxes) {
      const sx = b.maxX - b.minX;
      const sy = b.maxY - b.minY;
      const sz = b.maxZ - b.minZ;
      const cx = (b.minX + b.maxX) / 2;
      const cy = (b.minY + b.maxY) / 2;
      const cz = (b.minZ + b.maxZ) / 2;

      const mat = this.materials[b.material] || this.materials.concrete;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      mesh.position.set(cx, cy, cz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    }

    // Build all sloped wedge ramps
    for (const r of MAP_DATA.ramps) {
      const mesh = this._createWedgeRamp(r);
      this.scene.add(mesh);
    }

    // Decorative Military Landmarks (Outside collision / above roofs)
    this._addLandmarks();
  }

  _createWedgeRamp(r) {
    // 6-vertex solid triangular prism wedge matching exact collision surface
    const minX = r.minX;
    const maxX = r.maxX;
    const minZ = r.minZ;
    const maxZ = r.maxZ;
    const yLow = r.y0;
    const yHigh = r.y1;

    let zLow, zHigh;
    if (r.axis === 'z') {
      zLow = r.dir > 0 ? minZ : maxZ;
      zHigh = r.dir > 0 ? maxZ : minZ;
    } else {
      zLow = minZ;
      zHigh = maxZ;
    }

    const verts = [];
    const uvs = [];
    const addTri = (a, b, c) => {
      verts.push(...a, ...b, ...c);
      uvs.push(a[0] * 0.25, (a[2] + a[1]) * 0.25);
      uvs.push(b[0] * 0.25, (b[2] + b[1]) * 0.25);
      uvs.push(c[0] * 0.25, (c[2] + c[1]) * 0.25);
    };

    const p00 = [minX, yLow, zLow];
    const p10 = [maxX, yLow, zLow];
    const p01_b = [minX, yLow, zHigh];
    const p11_b = [maxX, yLow, zHigh];
    const p01_t = [minX, yHigh, zHigh];
    const p11_t = [maxX, yHigh, zHigh];

    // Ensure outward winding depending on ramp direction
    if (r.dir > 0) {
      // Slope top
      addTri(p00, p01_t, p11_t);
      addTri(p00, p11_t, p10);
      // Back vertical face
      addTri(p01_b, p11_b, p11_t);
      addTri(p01_b, p11_t, p01_t);
      // Left side
      addTri(p00, p01_b, p01_t);
      // Right side
      addTri(p10, p11_t, p11_b);
    } else {
      // Slope top
      addTri(p00, p11_t, p01_t);
      addTri(p00, p10, p11_t);
      // Back vertical face
      addTri(p01_b, p11_t, p11_b);
      addTri(p01_b, p01_t, p11_t);
      // Left side
      addTri(p00, p01_t, p01_b);
      // Right side
      addTri(p10, p11_b, p11_t);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();

    const mat = this.materials[r.material] || this.materials.concrete_floor;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  _addLandmarks() {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x33393d, roughness: 0.55, metalness: 0.65 });
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });

    // Radio Comm Tower on Central Bunker NE Corner Roof
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 9, 8), steelMat);
    pole.position.set(8.2, 8.9, -8.2);
    this.scene.add(pole);
    const dish = new THREE.Mesh(new THREE.ConeGeometry(0.9, 0.4, 12), steelMat);
    dish.position.set(8.2, 11.5, -7.8);
    dish.rotation.x = Math.PI / 2.5;
    this.scene.add(dish);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    beacon.position.set(8.2, 13.5, -8.2);
    this.scene.add(beacon);

    // Corner Floodlight Poles
    for (const [fx, fz] of [
      [-38, -38],
      [38, -38],
      [-38, 38],
      [38, 38],
    ]) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 11, 8), steelMat);
      mast.position.set(fx, 5.5, fz);
      this.scene.add(mast);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 0.6), lightMat);
      lamp.position.set(fx, 11.1, fz);
      lamp.lookAt(0, 2, 0);
      this.scene.add(lamp);
    }

    // Alpha & Bravo Base Tactical Flags
    const makeFlag = (x, z, color) => {
      const fpole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 6.5, 8), steelMat);
      fpole.position.set(x, 3.25, z);
      this.scene.add(fpole);
      const banner = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 1.3, 2.2),
        new THREE.MeshStandardMaterial({ color, roughness: 0.7 })
      );
      banner.position.set(x, 5.7, z + 1.1);
      this.scene.add(banner);
    };
    makeFlag(-37.5, -11, 0x2563eb);
    makeFlag(37.5, 11, 0xdc2626);
  }

  // =========================================================================
  // DYNAMIC DEPLOYABLES & PROJECTILES SYNC
  // =========================================================================
  syncDeployables(deployables, myTeam, mode) {
    const activeIds = new Set();

    for (const d of deployables) {
      activeIds.add(d.id);
      let entry = this.deployableMeshes.get(d.id);
      if (!entry) {
        entry = this._createDeployableMesh(d, myTeam, mode);
        this.scene.add(entry.group);
        this.deployableMeshes.set(d.id, entry);
      }

      entry.group.position.set(d.x, d.y, d.z);
      if (d.type === 'shield') {
        entry.group.rotation.y = d.yaw || 0;
        const hpRatio = Math.max(0.15, d.hp / d.maxHp);
        entry.stripMat.color.setHex(hpRatio > 0.4 ? (d.team === 'alpha' ? 0x3b82f6 : 0xf97316) : 0xef4444);
      } else if (d.type === 'turret') {
        entry.head.rotation.y = d.yaw || 0;
        entry.barrel.rotation.x = d.pitch || 0;
        entry.laser.visible = !!d.targetId;
      } else if (d.type === 'med_station') {
        entry.cross.rotation.y += 0.05;
        entry.ring.rotation.z += 0.02;
      } else if (d.type === 'c4') {
        entry.led.visible = Math.floor(performance.now() / 220) % 2 === 0;
      } else if (d.type === 'smoke') {
        entry.group.rotation.y += 0.008;
        const fade = Math.min(1, d.ttl / 1.8);
        entry.mat.opacity = 0.88 * fade;
      } else if (d.type === 'fire_zone') {
        const now = performance.now() * 0.008;
        const fade = Math.min(1, d.ttl / 1.2);
        entry.ringMat.opacity = (0.55 + Math.sin(now * 1.4) * 0.2) * fade;
        entry.coreMat.opacity = 0.28 * fade;
        for (let f = 0; f < entry.flames.length; f++) {
          const fl = entry.flames[f];
          const s = (0.7 + Math.sin(now * 1.7 + f * 1.3) * 0.35) * fade;
          fl.scale.set(1, Math.max(0.1, s), 1);
          fl.position.y = fl.userData.baseY + Math.sin(now * 2.1 + f) * 0.08;
        }
      }
    }

    for (const [id, entry] of this.deployableMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(entry.group);
        this.deployableMeshes.delete(id);
      }
    }
  }

  _createDeployableMesh(d, myTeam, mode) {
    const group = new THREE.Group();
    const isFriendly = mode === 'tdm' && d.team === myTeam;
    const teamHex = isFriendly ? 0x38bdf8 : 0xf43f5e;

    if (d.type === 'shield') {
      const steel = new THREE.MeshStandardMaterial({ color: 0x303740, roughness: 0.45, metalness: 0.72 });
      const glass = new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        roughness: 0.15,
        metalness: 0.2,
        transparent: true,
        opacity: 0.42,
      });
      const stripMat = new THREE.MeshBasicMaterial({ color: teamHex });

      // Lower steel barricade
      const lower = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.2, 0.22), steel);
      lower.position.y = 0.6;
      lower.castShadow = true;
      group.add(lower);

      // Side armor frames + top bar
      const leftBar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.75, 0.24), steel);
      leftBar.position.set(-1.09, 1.57, 0);
      group.add(leftBar);
      const rightBar = leftBar.clone();
      rightBar.position.x = 1.09;
      group.add(rightBar);
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.16, 0.24), steel);
      topBar.position.set(0, 1.9, 0);
      group.add(topBar);

      // Bulletproof glass viewport
      const pane = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.62, 0.08), glass);
      pane.position.set(0, 1.52, 0);
      group.add(pane);

      // Status strip
      const strip = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.09, 0.26), stripMat);
      strip.position.set(0, 1.15, 0);
      group.add(strip);

      return { group, stripMat };
    }

    if (d.type === 'turret') {
      const darkMetal = new THREE.MeshStandardMaterial({ color: 0x262a2e, roughness: 0.45, metalness: 0.75 });
      const accent = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5, metalness: 0.4 });
      const ledMat = new THREE.MeshBasicMaterial({ color: teamHex });

      // Tripod legs
      for (let i = 0; i < 3; i++) {
        const ang = (i * Math.PI * 2) / 3;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.85, 6), darkMetal);
        leg.position.set(Math.sin(ang) * 0.28, 0.34, Math.cos(ang) * 0.28);
        leg.rotation.z = -Math.sin(ang) * 0.45;
        leg.rotation.x = Math.cos(ang) * 0.45;
        group.add(leg);
      }

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.35, 8), darkMetal);
      post.position.y = 0.72;
      group.add(post);

      const head = new THREE.Group();
      head.position.y = 0.94;
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.62), accent);
      head.add(body);
      const sensor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.12), ledMat);
      sensor.position.set(0, 0.18, -0.26);
      head.add(sensor);

      const barrel = new THREE.Group();
      const gunL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.75, 6), darkMetal);
      gunL.rotation.x = Math.PI / 2;
      gunL.position.set(-0.08, 0, -0.55);
      barrel.add(gunL);
      const gunR = gunL.clone();
      gunR.position.x = 0.08;
      barrel.add(gunR);

      // Red targeting laser
      const laserGeo = new THREE.CylinderGeometry(0.012, 0.012, 16, 4);
      laserGeo.rotateX(Math.PI / 2);
      laserGeo.translate(0, 0, -8.5);
      const laser = new THREE.Mesh(
        laserGeo,
        new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.5 })
      );
      laser.visible = false;
      barrel.add(laser);

      head.add(barrel);
      group.add(head);
      return { group, head, barrel, laser };
    }

    if (d.type === 'c4') {
      const pack = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.14, 0.22),
        new THREE.MeshStandardMaterial({ color: 0x4b5548, roughness: 0.75 })
      );
      pack.position.y = 0.07;
      group.add(pack);

      const tape = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.15, 0.06),
        new THREE.MeshStandardMaterial({ color: 0x18181b })
      );
      tape.position.y = 0.07;
      group.add(tape);

      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xff1e1e })
      );
      led.position.set(0.06, 0.16, 0);
      group.add(led);
      return { group, led };
    }

    if (d.type === 'med_station') {
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.42, 0.35, 10),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.3 })
      );
      base.position.y = 0.18;
      group.add(base);

      const greenMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
      const cross = new THREE.Group();
      cross.position.y = 0.82;
      cross.add(new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.1), greenMat));
      cross.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.38, 0.1), greenMat));
      group.add(cross);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry((d.radius || 6) - 0.16, d.radius || 6, 36),
        new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      group.add(ring);

      const aura = new THREE.Mesh(
        new THREE.CircleGeometry(d.radius || 6, 36),
        new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide, transparent: true, opacity: 0.12 })
      );
      aura.rotation.x = -Math.PI / 2;
      aura.position.y = 0.04;
      group.add(aura);

      return { group, cross, ring };
    }

    if (d.type === 'smoke') {
      const mat = new THREE.MeshLambertMaterial({
        color: 0xcbd5e1,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      });
      const r = d.radius || 5.0;
      const offsets = [
        [0, 1.5, 0, r * 0.65],
        [-1.8, 1.3, 1.2, r * 0.52],
        [1.9, 1.4, -1.1, r * 0.55],
        [1.4, 1.3, 1.8, r * 0.5],
        [-1.6, 1.5, -1.7, r * 0.52],
        [0, 2.8, 0.5, r * 0.48],
        [-0.9, 2.4, -0.9, r * 0.44],
        [1.0, 2.3, 0.7, r * 0.44],
      ];
      for (const [ox, oy, oz, rad] of offsets) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 1), mat);
        puff.position.set(ox, oy, oz);
        group.add(puff);
      }
      return { group, mat };
    }

    if (d.type === 'fire_zone') {
      const r = d.radius || 4.5;
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xf97316,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.22, r, 36), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      group.add(ring);

      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xea580c,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.28,
      });
      const core = new THREE.Mesh(new THREE.CircleGeometry(r, 32), coreMat);
      core.rotation.x = -Math.PI / 2;
      core.position.y = 0.05;
      group.add(core);

      const flameMat1 = new THREE.MeshBasicMaterial({ color: 0xff5722, transparent: true, opacity: 0.85 });
      const flameMat2 = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.9 });
      const flames = [];
      for (let k = 0; k < 14; k++) {
        const ang = (k / 14) * Math.PI * 2 + (k % 2) * 0.2;
        const dist = k === 0 ? 0 : (0.35 + ((k * 37) % 10) / 14) * (r * 0.88);
        const h = 0.65 + (k % 3) * 0.28;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28 + (k % 2) * 0.14, h, 6), k % 2 === 0 ? flameMat1 : flameMat2);
        cone.position.set(Math.cos(ang) * dist, h * 0.45, Math.sin(ang) * dist);
        cone.userData.baseY = h * 0.45;
        group.add(cone);
        flames.push(cone);
      }

      const light = new THREE.PointLight(0xff6b00, 2.2, r * 2.4);
      light.position.y = 1.1;
      group.add(light);

      return { group, flames, ringMat, coreMat };
    }

    return { group };
  }

  syncProjectiles(projectiles) {
    const active = new Set();
    for (const pr of projectiles) {
      active.add(pr.id);
      let mesh = this.projectileMeshes.get(pr.id);
      if (!mesh) {
        mesh = this._createProjectileMesh(pr.type);
        this.scene.add(mesh);
        this.projectileMeshes.set(pr.id, mesh);
      }
      mesh.position.set(pr.x, pr.y, pr.z);
      mesh.rotation.x += 0.25;
      mesh.rotation.z += 0.18;
    }

    for (const [id, mesh] of this.projectileMeshes.entries()) {
      if (!active.has(id)) {
        this.scene.remove(mesh);
        this.projectileMeshes.delete(id);
      }
    }
  }

  _createProjectileMesh(type) {
    const g = new THREE.Group();
    if (type === 'frag') {
      const body = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0x4d7c0f, metalness: 0.45, roughness: 0.55 })
      );
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 0.06, 6),
        new THREE.MeshStandardMaterial({ color: 0x27272a, metalness: 0.7, roughness: 0.3 })
      );
      cap.position.y = 0.09;
      g.add(body, cap);
      return g;
    }
    const bodyColor = type === 'smoke' ? 0x64748b : type === 'incendiary' ? 0x3f3f46 : 0xd4d4d8;
    const bandColor = type === 'smoke' ? 0x22c55e : type === 'incendiary' ? 0xf97316 : 0xfacc15;
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: bodyColor, metalness: 0.65, roughness: 0.35 })
    );
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.064, 0.064, 0.045, 8),
      new THREE.MeshBasicMaterial({ color: bandColor })
    );
    g.add(body, band);
    return g;
  }

  // =========================================================================
  // TRANSIENT COMBAT VFX (Tracers, Sparks, Explosions, Recon Wave, EMP Dome)
  // =========================================================================
  spawnTracer(from, to, isTurret = false) {
    const start = new THREE.Vector3(from.x, from.y, from.z);
    const end = new THREE.Vector3(to.x, to.y, to.z);
    const dist = start.distanceTo(end);
    if (dist < 0.2) return;

    const geo = new THREE.CylinderGeometry(0.018, 0.018, Math.min(dist, 42), 4);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: isTurret ? 0xff4444 : 0xfde68a,
      transparent: true,
      opacity: 0.82,
    });
    const mesh = new THREE.Mesh(geo, mat);
    const mid = start.clone().lerp(end, 0.5);
    mesh.position.copy(mid);
    mesh.lookAt(end);
    this.scene.add(mesh);

    this.fxList.push({
      mesh,
      life: 0.075,
      maxLife: 0.075,
      onUpdate: (fx, t) => {
        fx.mesh.material.opacity = 0.82 * (1 - t);
      },
    });
  }

  spawnImpact(pos, hitType) {
    const color = hitType === 'head' || hitType === 'body' ? 0xef4444 : 0xfbbf24;
    const geo = new THREE.SphereGeometry(hitType === 'head' ? 0.16 : 0.09, 6, 6);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x, pos.y, pos.z);
    this.scene.add(mesh);

    this.fxList.push({
      mesh,
      life: 0.2,
      maxLife: 0.2,
      onUpdate: (fx, t) => {
        const s = 1 + t * 2.2;
        fx.mesh.scale.set(s, s, s);
        fx.mesh.material.opacity = 1 - t;
      },
    });
  }

  spawnExplosion(ev) {
    const pos = new THREE.Vector3(ev.x, ev.y, ev.z);

    if (ev.kind === 'c4' || ev.kind === 'frag' || ev.kind === 'deployable_break') {
      const maxR = ev.kind === 'c4' || ev.kind === 'frag' ? ev.radius * 0.72 : 1.6;
      const fire = new THREE.Mesh(
        new THREE.SphereGeometry(1, 14, 10),
        new THREE.MeshBasicMaterial({ color: 0xff6b00, transparent: true, opacity: 0.9 })
      );
      fire.position.copy(pos);
      this.scene.add(fire);

      this.fxList.push({
        mesh: fire,
        life: 0.45,
        maxLife: 0.45,
        onUpdate: (fx, t) => {
          const s = 0.4 + Math.sin(t * Math.PI * 0.65) * maxR;
          fx.mesh.scale.set(s, s, s);
          fx.mesh.material.opacity = 0.9 * (1 - t);
        },
      });

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.4, 0.9, 28),
        new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(ev.x, Math.max(0.1, ev.y), ev.z);
      this.scene.add(ring);
      this.fxList.push({
        mesh: ring,
        life: 0.5,
        maxLife: 0.5,
        onUpdate: (fx, t) => {
          const s = 1 + t * (ev.radius || 4);
          fx.mesh.scale.set(s, s, s);
          fx.mesh.material.opacity = 0.85 * (1 - t);
        },
      });
    } else if (ev.kind === 'smoke') {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.9, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.75 })
      );
      puff.position.copy(pos);
      this.scene.add(puff);
      this.fxList.push({
        mesh: puff,
        life: 0.45,
        maxLife: 0.45,
        onUpdate: (fx, t) => {
          const s = 1 + t * 4.2;
          fx.mesh.scale.set(s, s, s);
          fx.mesh.material.opacity = 0.75 * (1 - t);
        },
      });
    } else if (ev.kind === 'incendiary') {
      const burst = new THREE.Mesh(
        new THREE.SphereGeometry(0.8, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0xff6b00, transparent: true, opacity: 0.92 })
      );
      burst.position.copy(pos);
      this.scene.add(burst);
      this.fxList.push({
        mesh: burst,
        life: 0.4,
        maxLife: 0.4,
        onUpdate: (fx, t) => {
          const s = 1 + t * (ev.radius || 4.5) * 0.75;
          fx.mesh.scale.set(s, s * 0.45, s);
          fx.mesh.material.opacity = 0.92 * (1 - t);
        },
      });
    } else if (ev.kind === 'flashbang') {
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.8, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1 })
      );
      orb.position.copy(pos);
      this.scene.add(orb);
      this.fxList.push({
        mesh: orb,
        life: 0.25,
        maxLife: 0.25,
        onUpdate: (fx, t) => {
          const s = 1 + t * 5.5;
          fx.mesh.scale.set(s, s, s);
          fx.mesh.material.opacity = 1 - t;
        },
      });
    } else if (ev.kind === 'recon') {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(1, 20, 14),
        new THREE.MeshBasicMaterial({
          color: 0x06b6d4,
          wireframe: true,
          transparent: true,
          opacity: 0.65,
        })
      );
      dome.position.copy(pos);
      this.scene.add(dome);
      this.fxList.push({
        mesh: dome,
        life: 1.15,
        maxLife: 1.15,
        onUpdate: (fx, t) => {
          const s = 1 + t * 44;
          fx.mesh.scale.set(s, s * 0.55, s);
          fx.mesh.material.opacity = 0.65 * (1 - t);
        },
      });
    } else if (ev.kind === 'emp') {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(1, 20, 14),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          wireframe: true,
          transparent: true,
          opacity: 0.85,
        })
      );
      dome.position.copy(pos);
      this.scene.add(dome);
      this.fxList.push({
        mesh: dome,
        life: 0.65,
        maxLife: 0.65,
        onUpdate: (fx, t) => {
          const s = 1 + t * (ev.radius || 18);
          fx.mesh.scale.set(s, s, s);
          fx.mesh.material.opacity = 0.85 * (1 - t);
        },
      });
    }
  }

  updateFX(dt) {
    for (let i = this.fxList.length - 1; i >= 0; i--) {
      const fx = this.fxList[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        this.scene.remove(fx.mesh);
        fx.mesh.geometry?.dispose?.();
        fx.mesh.material?.dispose?.();
        this.fxList.splice(i, 1);
      } else {
        const t = 1 - fx.life / fx.maxLife;
        fx.onUpdate(fx, t);
      }
    }
  }
}
