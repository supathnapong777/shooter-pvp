export class FPSControls {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.locked = false;
    this.sensitivity = 0.0022;
    this.yaw = 0;
    this.pitch = 0;

    this.keys = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      jump: false,
      sprint: false,
      crouch: false,
      scoreboard: false,
    };

    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.justClickedLeft = false;
    this.lastWheelSwitchAt = 0;

    this._bindEvents();
  }

  requestLock() {
    if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) {
      try {
        this.canvas.requestPointerLock();
      } catch {
        // Ignore browser rejection if not triggered by user gesture
      }
    }
  }

  exitLock() {
    if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
      document.exitPointerLock();
    }
  }

  applyRecoil(pitchKick, yawKick) {
    this.pitch = Math.max(-1.48, Math.min(1.48, this.pitch + pitchKick));
    this.yaw += yawKick;
  }

  _bindEvents() {
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked) {
        this.mouseDownLeft = false;
        this.mouseDownRight = false;
        for (const k of Object.keys(this.keys)) this.keys[k] = false;
      }
      this.callbacks.onLockChange?.(this.locked);
    });

    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      const adsScale = this.mouseDownRight ? this.callbacks.getAdsSensScale?.() ?? 0.65 : 1.0;
      const dx = e.movementX || 0;
      const dy = e.movementY || 0;
      this.yaw -= dx * this.sensitivity * adsScale;
      this.pitch = Math.max(-1.48, Math.min(1.48, this.pitch - dy * this.sensitivity * adsScale));
      this.callbacks.onMouseMove?.(dx, dy);
    });

    document.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      if (e.button === 0) {
        this.mouseDownLeft = true;
        this.justClickedLeft = true;
      } else if (e.button === 2) {
        this.mouseDownRight = true;
      }
    });

    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDownLeft = false;
      if (e.button === 2) this.mouseDownRight = false;
    });

    window.addEventListener('contextmenu', (e) => {
      if (this.locked) e.preventDefault();
    });

    window.addEventListener(
      'wheel',
      (e) => {
        if (!this.locked) return;
        const now = performance.now();
        if (now - this.lastWheelSwitchAt < 150) return;
        if (Math.abs(e.deltaY) > 4) {
          this.lastWheelSwitchAt = now;
          this.callbacks.onSwitchWeapon?.('toggle');
        }
      },
      { passive: true }
    );

    document.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;

      if (e.code === 'Tab') {
        if (this.locked || this.callbacks.isInMatch?.()) {
          e.preventDefault();
          this.keys.scoreboard = true;
          this.callbacks.onScoreboardToggle?.(true);
        }
        return;
      }

      if (e.code === 'KeyB' && !e.repeat && this.callbacks.isInMatch?.()) {
        this.callbacks.onToggleOperatorMenu?.();
        return;
      }

      if (!this.locked) return;

      switch (e.code) {
        case 'KeyW':
          this.keys.forward = true;
          break;
        case 'KeyS':
          this.keys.backward = true;
          break;
        case 'KeyA':
          this.keys.left = true;
          break;
        case 'KeyD':
          this.keys.right = true;
          break;
        case 'Space':
          this.keys.jump = true;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          this.keys.sprint = true;
          break;
        case 'KeyC':
        case 'ControlLeft':
          this.keys.crouch = true;
          break;
        case 'KeyR':
          if (!e.repeat) this.callbacks.onReload?.();
          break;
        case 'KeyE':
        case 'KeyQ':
          if (!e.repeat) this.callbacks.onSkill?.();
          break;
        case 'Digit1':
          if (!e.repeat) this.callbacks.onSwitchWeapon?.('primary');
          break;
        case 'Digit2':
          if (!e.repeat) this.callbacks.onSwitchWeapon?.('secondary');
          break;
        case 'KeyG':
        case 'Digit3':
          if (!e.repeat) this.callbacks.onThrowGrenade?.();
          break;
      }
    });

    document.addEventListener('keyup', (e) => {
      if (e.code === 'Tab') {
        this.keys.scoreboard = false;
        this.callbacks.onScoreboardToggle?.(false);
        return;
      }
      switch (e.code) {
        case 'KeyW':
          this.keys.forward = false;
          break;
        case 'KeyS':
          this.keys.backward = false;
          break;
        case 'KeyA':
          this.keys.left = false;
          break;
        case 'KeyD':
          this.keys.right = false;
          break;
        case 'Space':
          this.keys.jump = false;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          this.keys.sprint = false;
          break;
        case 'KeyC':
        case 'ControlLeft':
          this.keys.crouch = false;
          break;
      }
    });
  }
}
