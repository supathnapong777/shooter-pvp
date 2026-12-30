export class TacticalAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.volume = 0.55;
    this.noiseBuffer = null;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
      this._createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain) {
      this.masterGain.gain.value = this.volume;
    }
  }

  _createNoiseBuffer() {
    const length = this.ctx.sampleRate * 1.5;
    const buf = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  _gainForDist(dist, maxDist = 65) {
    if (dist <= 2) return 1;
    return Math.max(0, 1 - dist / maxDist) ** 1.5;
  }

  playGunshot(weaponType = 'ar', dist = 0) {
    if (!this.ctx || !this.noiseBuffer) return;
    const atten = this._gainForDist(dist, weaponType === 'suppressed' ? 28 : 75);
    if (atten <= 0.02) return;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    let dur = 0.14;
    let peak = 0.45 * atten;
    let freqStart = 1800;
    let freqEnd = 260;

    if (weaponType === 'shotgun') {
      dur = 0.28;
      peak = 0.72 * atten;
      freqStart = 1200;
      freqEnd = 120;
    } else if (weaponType === 'sniper') {
      dur = 0.36;
      peak = 0.8 * atten;
      freqStart = 2400;
      freqEnd = 140;
    } else if (weaponType === 'suppressed') {
      dur = 0.085;
      peak = 0.22 * atten;
      freqStart = 2800;
      freqEnd = 650;
    } else if (weaponType === 'heavy' || weaponType === 'ak') {
      dur = 0.19;
      peak = 0.56 * atten;
      freqStart = 1500;
      freqEnd = 190;
    } else if (weaponType === 'lmg') {
      dur = 0.16;
      peak = 0.5 * atten;
      freqStart = 1650;
      freqEnd = 220;
    } else if (weaponType === 'pdw' || weaponType === 'smg') {
      dur = 0.095;
      peak = 0.36 * atten;
      freqStart = 2300;
      freqEnd = 420;
    } else if (weaponType === 'pistol') {
      dur = 0.11;
      peak = 0.42 * atten;
      freqStart = 2200;
      freqEnd = 360;
    } else if (weaponType === 'deagle') {
      dur = 0.25;
      peak = 0.74 * atten;
      freqStart = 1700;
      freqEnd = 155;
    } else if (weaponType === 'turret') {
      dur = 0.08;
      peak = 0.3 * atten;
      freqStart = 2900;
      freqEnd = 700;
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freqStart, now);
    filter.frequency.exponentialRampToValueAtTime(freqEnd, now + dur);

    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + dur);

    // Low punch thump oscillator
    if (weaponType !== 'suppressed') {
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(weaponType === 'sniper' || weaponType === 'shotgun' ? 155 : 195, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + Math.min(0.14, dur));
      og.gain.setValueAtTime(peak * 0.65, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + Math.min(0.14, dur));
      osc.connect(og);
      og.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + Math.min(0.15, dur));
    }
  }

  playHitmarker(headshot = false, killed = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = headshot ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(headshot ? 1650 : 920, now);
    osc.frequency.exponentialRampToValueAtTime(headshot ? 2350 : 540, now + 0.065);
    gain.gain.setValueAtTime(headshot ? 0.34 : 0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.085);

    if (killed) {
      const osc2 = this.ctx.createOscillator();
      const g2 = this.ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(520, now + 0.04);
      osc2.frequency.exponentialRampToValueAtTime(880, now + 0.16);
      g2.gain.setValueAtTime(0.26, now + 0.04);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc2.connect(g2);
      g2.connect(this.masterGain);
      osc2.start(now + 0.04);
      osc2.stop(now + 0.19);
    }
  }

  playReload() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const click = (offset, freq) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(freq, now + offset);
      g.gain.setValueAtTime(0.12, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.045);
      o.connect(g);
      g.connect(this.masterGain);
      o.start(now + offset);
      o.stop(now + offset + 0.05);
    };
    click(0, 420);
    click(0.18, 280);
  }

  playFootstep(sprinting = false) {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = sprinting ? 380 : 280;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(sprinting ? 0.12 : 0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.07);
  }

  playExplosion(kind = 'c4', dist = 0) {
    if (!this.ctx || !this.noiseBuffer) return;
    const atten = this._gainForDist(dist, 85);
    if (atten <= 0.02) return;
    const now = this.ctx.currentTime;

    if (kind === 'c4' || kind === 'frag' || kind === 'deployable_break') {
      const isBig = kind === 'c4' || kind === 'frag';
      const dur = isBig ? 0.9 : 0.35;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(780, now);
      filter.frequency.exponentialRampToValueAtTime(65, now + dur);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime((isBig ? 0.92 : 0.45) * atten, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
      src.stop(now + dur);
    } else if (kind === 'smoke') {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2200, now);
      filter.frequency.exponentialRampToValueAtTime(900, now + 0.9);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.32 * atten, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.96);
    } else if (kind === 'incendiary') {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.exponentialRampToValueAtTime(340, now + 0.7);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.55 * atten, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.75);
    } else if (kind === 'flashbang') {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.75 * atten, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      src.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.26);
    } else if (kind === 'recon') {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(1180, now);
      o.frequency.exponentialRampToValueAtTime(420, now + 0.65);
      g.gain.setValueAtTime(0.28 * atten, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
      o.connect(g);
      g.connect(this.masterGain);
      o.start(now);
      o.stop(now + 0.7);
    } else if (kind === 'emp') {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(620, now);
      o.frequency.exponentialRampToValueAtTime(48, now + 0.55);
      g.gain.setValueAtTime(0.42 * atten, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      o.connect(g);
      g.connect(this.masterGain);
      o.start(now);
      o.stop(now + 0.6);
    }
  }

  playMelee(hit = false, dist = 0) {
    if (!this.ctx || !this.noiseBuffer) return;
    const atten = this._gainForDist(dist, 24);
    if (atten <= 0.02) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(hit ? 1400 : 2600, now);
    filter.frequency.exponentialRampToValueAtTime(hit ? 380 : 620, now + 0.12);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime((hit ? 0.45 : 0.25) * atten, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.14);
  }

  playWeaponSwitch() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(320, now);
    o.frequency.exponentialRampToValueAtTime(580, now + 0.06);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    o.connect(g);
    g.connect(this.masterGain);
    o.start(now);
    o.stop(now + 0.075);
  }

  playGrenadeThrow(dist = 0) {
    if (!this.ctx || !this.noiseBuffer) return;
    const atten = this._gainForDist(dist, 28);
    if (atten <= 0.02) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(500, now + 0.14);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.22 * atten, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.16);
  }

  playFlashRing(intensity = 0.8) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.value = 3400;
    g.gain.setValueAtTime(0.18 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.8);
    o.connect(g);
    g.connect(this.masterGain);
    o.start(now);
    o.stop(now + 1.85);
  }

  playSkillSfx(skillId) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();

    if (skillId === 'adrenaline' || skillId === 'med_station') {
      o.type = 'sine';
      o.frequency.setValueAtTime(380, now);
      o.frequency.exponentialRampToValueAtTime(860, now + 0.28);
    } else if (skillId === 'armor_overdrive' || skillId === 'ballistic_shield' || skillId === 'auto_turret') {
      o.type = 'square';
      o.frequency.setValueAtTime(220, now);
      o.frequency.exponentialRampToValueAtTime(440, now + 0.16);
    } else {
      o.type = 'triangle';
      o.frequency.setValueAtTime(520, now);
      o.frequency.exponentialRampToValueAtTime(300, now + 0.18);
    }

    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    o.connect(g);
    g.connect(this.masterGain);
    o.start(now);
    o.stop(now + 0.32);
  }
}
