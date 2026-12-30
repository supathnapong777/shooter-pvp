import { OPERATORS, getOperator } from '/shared/operators.js';
import {
  PRIMARY_WEAPONS,
  SECONDARY_WEAPONS,
  GRENADES,
  getPrimaryWeapon,
  getSecondaryWeapon,
  getGrenade,
  getWeaponById,
} from '/shared/weapons.js';
import { MAP_DATA } from '/shared/mapData.js';

export class TacticalHUD {
  constructor(callbacks) {
    this.callbacks = callbacks;
    this.selectedOperatorId = 'striker';
    this.selectedPrimaryId = 'm4a1';
    this.selectedSecondaryId = 'm1911';
    this.selectedGrenadeId = 'frag';
    this.hitmarkerTimer = 0;
    this.hitmarkerHead = false;
    this.damageDirTimer = 0;
    this.damageDirAngle = 0;
    this.killFeed = [];
    this.toastTimer = 0;

    this._el = {
      lobbyOverlay: document.getElementById('lobby-overlay'),
      callsignInput: document.getElementById('callsign-input'),
      modeSelect: document.getElementById('mode-select'),
      botCountInput: document.getElementById('bot-count-input'),
      botCountVal: document.getElementById('bot-count-val'),
      lobbyOpGrid: document.getElementById('lobby-operator-grid'),
      lobbyPrimaryGrid: document.getElementById('lobby-primary-grid'),
      lobbySecondaryGrid: document.getElementById('lobby-secondary-grid'),
      lobbyGrenadeGrid: document.getElementById('lobby-grenade-grid'),
      selectedOpSummary: document.getElementById('selected-op-summary'),
      deployBtn: document.getElementById('deploy-btn'),

      hudLayer: document.getElementById('hud-layer'),
      scoreAlpha: document.getElementById('score-alpha'),
      scoreBravo: document.getElementById('score-bravo'),
      scoreBoxTdm: document.getElementById('score-tdm'),
      scoreBoxFfa: document.getElementById('score-ffa'),
      ffaRankText: document.getElementById('ffa-rank-text'),
      matchTimer: document.getElementById('match-timer'),
      modePill: document.getElementById('mode-pill'),

      minimap: document.getElementById('minimap-canvas'),
      killfeed: document.getElementById('killfeed'),

      crosshair: document.getElementById('crosshair'),
      hitmarker: document.getElementById('hitmarker'),
      scopeOverlay: document.getElementById('scope-overlay'),
      damageArc: document.getElementById('damage-indicator'),

      flashOverlay: document.getElementById('flash-overlay'),
      empOverlay: document.getElementById('emp-overlay'),
      bloodOverlay: document.getElementById('blood-overlay'),
      buffOverlay: document.getElementById('buff-overlay'),

      opAvatar: document.getElementById('hud-op-avatar'),
      opCodeBadge: document.getElementById('hud-op-badge'),
      hpVal: document.getElementById('hp-val'),
      hpBar: document.getElementById('hp-bar-fill'),
      armorRow: document.getElementById('armor-row'),
      armorVal: document.getElementById('armor-val'),
      armorBar: document.getElementById('armor-bar-fill'),
      statusPills: document.getElementById('status-pills'),

      skillBox: document.getElementById('skill-box'),
      skillIcon: document.getElementById('skill-icon'),
      skillName: document.getElementById('skill-name'),
      skillStatus: document.getElementById('skill-status'),
      skillBarFill: document.getElementById('skill-bar-fill'),

      slotPrimary: document.getElementById('slot-primary'),
      slotPrimaryImg: document.getElementById('slot-primary-img'),
      slotPrimaryName: document.getElementById('slot-primary-name'),
      slotSecondary: document.getElementById('slot-secondary'),
      slotSecondaryImg: document.getElementById('slot-secondary-img'),
      slotSecondaryName: document.getElementById('slot-secondary-name'),
      slotGrenade: document.getElementById('slot-grenade'),
      slotGrenadeImg: document.getElementById('slot-grenade-img'),
      slotGrenadeName: document.getElementById('slot-grenade-name'),
      slotGrenadeCount: document.getElementById('slot-grenade-count'),

      activeWeaponImg: document.getElementById('hud-active-weapon-img'),
      weaponName: document.getElementById('weapon-name'),
      ammoCur: document.getElementById('ammo-cur'),
      ammoMax: document.getElementById('ammo-max'),
      reloadBanner: document.getElementById('reload-banner'),

      deathOverlay: document.getElementById('death-overlay'),
      deathKillerAvatar: document.getElementById('death-killer-avatar'),
      deathKiller: document.getElementById('death-killer'),
      deathWeapon: document.getElementById('death-weapon'),
      deathCountdown: document.getElementById('death-countdown'),
      deathSwitchOpBtn: document.getElementById('death-switch-op-btn'),

      pauseOverlay: document.getElementById('pause-overlay'),
      resumeBtn: document.getElementById('resume-btn'),
      pauseOpBtn: document.getElementById('pause-op-btn'),
      pauseTeamBtn: document.getElementById('pause-team-btn'),
      pauseModeSelect: document.getElementById('pause-mode-select'),
      pauseBotsInput: document.getElementById('pause-bots-input'),
      pauseBotsVal: document.getElementById('pause-bots-val'),
      applyMatchBtn: document.getElementById('apply-match-btn'),
      sensSlider: document.getElementById('sens-slider'),
      volSlider: document.getElementById('vol-slider'),

      opModal: document.getElementById('operator-modal'),
      modalOpGrid: document.getElementById('modal-operator-grid'),
      modalPrimaryGrid: document.getElementById('modal-primary-grid'),
      modalSecondaryGrid: document.getElementById('modal-secondary-grid'),
      modalGrenadeGrid: document.getElementById('modal-grenade-grid'),
      modalLoadoutPreview: document.getElementById('modal-loadout-preview'),
      applyLoadoutBtn: document.getElementById('apply-loadout-btn'),
      applyLoadoutRespawnBtn: document.getElementById('apply-loadout-respawn-btn'),
      closeOpModalBtn: document.getElementById('close-op-modal'),

      scoreboard: document.getElementById('scoreboard-overlay'),
      scoreboardBody: document.getElementById('scoreboard-body'),

      matchOverOverlay: document.getElementById('matchover-overlay'),
      matchWinnerTitle: document.getElementById('match-winner-title'),
      matchOverStats: document.getElementById('matchover-stats'),
      matchNextTimer: document.getElementById('match-next-timer'),

      toastBanner: document.getElementById('toast-banner'),
    };

    this.minimapCtx = this._el.minimap.getContext('2d');
    this._renderOperatorCards(this._el.lobbyOpGrid, false);
    this._renderOperatorCards(this._el.modalOpGrid, true);
    this._renderLoadoutPickers(this._el.lobbyPrimaryGrid, this._el.lobbySecondaryGrid, this._el.lobbyGrenadeGrid);
    this._renderLoadoutPickers(this._el.modalPrimaryGrid, this._el.modalSecondaryGrid, this._el.modalGrenadeGrid);
    this._updateSelectedSummary();
    this._bindUI();
  }

  _bindUI() {
    this._el.botCountInput.addEventListener('input', () => {
      this._el.botCountVal.textContent = this._el.botCountInput.value;
    });
    this._el.pauseBotsInput.addEventListener('input', () => {
      this._el.pauseBotsVal.textContent = this._el.pauseBotsInput.value;
    });

    this._el.deployBtn.addEventListener('click', () => {
      this.callbacks.onDeploy?.({
        name: this._el.callsignInput.value.trim() || 'OPERATIVE',
        operatorId: this.selectedOperatorId,
        primaryId: this.selectedPrimaryId,
        secondaryId: this.selectedSecondaryId,
        grenadeId: this.selectedGrenadeId,
        mode: this._el.modeSelect.value,
        botCount: Number(this._el.botCountInput.value),
      });
    });

    this._el.resumeBtn.addEventListener('click', () => this.callbacks.onResume?.());
    this._el.pauseOpBtn.addEventListener('click', () => this.openOperatorModal());
    this._el.deathSwitchOpBtn.addEventListener('click', () => this.openOperatorModal());
    this._el.closeOpModalBtn.addEventListener('click', () => this.closeOperatorModal());

    this._el.applyLoadoutBtn.addEventListener('click', () => {
      this.callbacks.onApplyLoadout?.({
        operatorId: this.selectedOperatorId,
        primaryId: this.selectedPrimaryId,
        secondaryId: this.selectedSecondaryId,
        grenadeId: this.selectedGrenadeId,
        respawnNow: false,
      });
      this.closeOperatorModal();
    });

    this._el.applyLoadoutRespawnBtn.addEventListener('click', () => {
      this.callbacks.onApplyLoadout?.({
        operatorId: this.selectedOperatorId,
        primaryId: this.selectedPrimaryId,
        secondaryId: this.selectedSecondaryId,
        grenadeId: this.selectedGrenadeId,
        respawnNow: true,
      });
      this.closeOperatorModal();
    });

    this._el.pauseTeamBtn.addEventListener('click', () => {
      this.callbacks.onSwitchTeam?.();
      this.callbacks.onResume?.();
    });

    this._el.applyMatchBtn.addEventListener('click', () => {
      this.callbacks.onConfigureMatch?.({
        mode: this._el.pauseModeSelect.value,
        botCount: Number(this._el.pauseBotsInput.value),
        restart: true,
      });
      this.callbacks.onResume?.();
    });

    this._el.sensSlider.addEventListener('input', () => {
      this.callbacks.onSensitivityChange?.(Number(this._el.sensSlider.value));
    });

    this._el.volSlider.addEventListener('input', () => {
      this.callbacks.onVolumeChange?.(Number(this._el.volSlider.value));
    });
  }

  _renderOperatorCards(container, isInGameModal) {
    container.innerHTML = '';
    for (const op of OPERATORS) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'op-card' + (op.id === this.selectedOperatorId ? ' selected' : '');
      card.dataset.opId = op.id;
      card.style.setProperty('--op-accent', op.accentColor);

      card.innerHTML = `
        <div class="op-portrait-wrap">
          <img class="op-portrait-img" src="${op.image}" alt="${op.name}" loading="lazy" />
          <div class="op-card-top">
            <span class="op-code">${op.code}</span>
            <span class="op-role">${op.roleTh}</span>
          </div>
        </div>
        <div class="op-card-body">
          <div class="op-name">${op.name}</div>
          <div class="op-weapon">${op.weapon.name}</div>
          <div class="op-skill-line">
            <span class="op-skill-ico">${op.skill.icon}</span>
            <span class="op-skill-title">${op.skill.nameTh}</span>
          </div>
          <div class="op-stats-mini">
            <span>HP ${op.maxHp}</span>
            <span>CD ${op.skill.cooldown}s</span>
          </div>
        </div>
      `;

      card.addEventListener('click', () => {
        this.selectOperator(op.id, true);
      });
      container.appendChild(card);
    }
  }

  _renderLoadoutPickers(primaryEl, secondaryEl, grenadeEl) {
    primaryEl.innerHTML = '';
    for (const w of PRIMARY_WEAPONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'weapon-chip' + (w.id === this.selectedPrimaryId ? ' selected' : '');
      btn.dataset.primaryId = w.id;
      btn.title = w.descTh;
      const dmgTxt = w.pellets > 1 ? `${w.damage}×${w.pellets}` : `${w.damage}`;
      btn.innerHTML = `
        <div class="wc-img-wrap">
          <img class="wc-img" src="${w.image}" alt="${w.name}" loading="lazy" />
          <span class="wc-cat-pill">${w.category}</span>
        </div>
        <div class="wc-info">
          <div class="wc-name">${w.name}</div>
          <div class="wc-meta">DMG ${dmgTxt} · ${w.rpm} RPM · ${w.magSize} นัด</div>
        </div>
      `;
      btn.addEventListener('click', () => this.selectPrimary(w.id));
      primaryEl.appendChild(btn);
    }

    secondaryEl.innerHTML = '';
    for (const w of SECONDARY_WEAPONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'weapon-chip' + (w.id === this.selectedSecondaryId ? ' selected' : '');
      btn.dataset.secondaryId = w.id;
      btn.title = w.descTh;
      const meta =
        w.type === 'melee'
          ? `DMG ${w.damage} · วิ่ง +15%`
          : `DMG ${w.damage} · MAG ${w.magSize}${w.auto ? ' · AUTO' : ''}`;
      btn.innerHTML = `
        <div class="wc-img-wrap">
          <img class="wc-img" src="${w.image}" alt="${w.name}" loading="lazy" />
          <span class="wc-cat-pill">${w.categoryTh}</span>
        </div>
        <div class="wc-info">
          <div class="wc-name">${w.name}</div>
          <div class="wc-meta">${meta}</div>
        </div>
      `;
      btn.addEventListener('click', () => this.selectSecondary(w.id));
      secondaryEl.appendChild(btn);
    }

    grenadeEl.innerHTML = '';
    for (const g of GRENADES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'weapon-chip grenade-chip' + (g.id === this.selectedGrenadeId ? ' selected' : '');
      btn.dataset.grenadeId = g.id;
      btn.title = g.descTh;
      btn.innerHTML = `
        <div class="wc-img-wrap grenade-img-wrap">
          <img class="wc-img" src="${g.image}" alt="${g.nameTh}" loading="lazy" />
          <span class="wc-cat-pill">×${g.maxCount} · ${g.radius}ม.</span>
        </div>
        <div class="wc-info">
          <div class="wc-name">${g.nameTh}</div>
          <div class="wc-meta">${g.name}</div>
        </div>
      `;
      btn.addEventListener('click', () => this.selectGrenade(g.id));
      grenadeEl.appendChild(btn);
    }
  }

  selectOperator(opId, adoptDefaultPrimary = false) {
    this.selectedOperatorId = opId;
    if (adoptDefaultPrimary) {
      const op = getOperator(opId);
      this.selectedPrimaryId = op.defaultPrimaryId || op.weapon.id;
    }
    this._syncSelectionHighlights();
    this._updateSelectedSummary();
  }

  selectPrimary(primaryId) {
    this.selectedPrimaryId = getPrimaryWeapon(primaryId).id;
    this._syncSelectionHighlights();
    this._updateSelectedSummary();
  }

  selectSecondary(secondaryId) {
    this.selectedSecondaryId = getSecondaryWeapon(secondaryId).id;
    this._syncSelectionHighlights();
    this._updateSelectedSummary();
  }

  selectGrenade(grenadeId) {
    this.selectedGrenadeId = getGrenade(grenadeId).id;
    this._syncSelectionHighlights();
    this._updateSelectedSummary();
  }

  _syncSelectionHighlights() {
    document.querySelectorAll('.op-card').forEach((el) => {
      el.classList.toggle('selected', el.dataset.opId === this.selectedOperatorId);
    });
    document.querySelectorAll('[data-primary-id]').forEach((el) => {
      el.classList.toggle('selected', el.dataset.primaryId === this.selectedPrimaryId);
    });
    document.querySelectorAll('[data-secondary-id]').forEach((el) => {
      el.classList.toggle('selected', el.dataset.secondaryId === this.selectedSecondaryId);
    });
    document.querySelectorAll('[data-grenade-id]').forEach((el) => {
      el.classList.toggle('selected', el.dataset.grenadeId === this.selectedGrenadeId);
    });
  }

  _updateSelectedSummary() {
    const op = getOperator(this.selectedOperatorId);
    const primary = getPrimaryWeapon(this.selectedPrimaryId);
    const secondary = getSecondaryWeapon(this.selectedSecondaryId);
    const grenade = getGrenade(this.selectedGrenadeId);
    const spdPct = Math.round(op.speedMult * 100);
    const pDmg = primary.pellets > 1 ? `${primary.damage}×${primary.pellets}` : `${primary.damage}`;

    this._el.selectedOpSummary.innerHTML = `
      <div class="summary-hero" style="border-color: ${op.accentColor};">
        <img class="summary-hero-img" src="${op.image}" alt="${op.name}" />
        <div class="summary-hero-meta">
          <div class="summary-code">${op.code} // ${op.role} (${op.roleTh})</div>
          <div class="summary-name">${op.name}</div>
          <div class="summary-weapon-tag">HP ${op.maxHp} · ความเร็ว ${spdPct}%</div>
        </div>
      </div>
      <div class="summary-skill">
        <div class="summary-skill-name">${op.skill.icon} สกิล [E]: ${op.skill.nameTh} (${op.skill.cooldown}s)</div>
        <p>${op.skill.descriptionTh}</p>
      </div>
      <div class="summary-loadout-list">
        <div class="summary-loadout-row">
          <img class="summary-item-img" src="${primary.image}" alt="${primary.name}" />
          <div class="summary-item-meta">
            <span>[1] ปืนหลัก · ${primary.category}</span>
            <strong>${primary.name}</strong>
            <small>DMG ${pDmg} · ${primary.rpm} RPM · ${primary.magSize} นัด</small>
          </div>
        </div>
        <div class="summary-loadout-row">
          <img class="summary-item-img" src="${secondary.image}" alt="${secondary.name}" />
          <div class="summary-item-meta">
            <span>[2] อาวุธสั้น · ${secondary.categoryTh}</span>
            <strong>${secondary.name}</strong>
            <small>${secondary.descTh}</small>
          </div>
        </div>
        <div class="summary-loadout-row">
          <img class="summary-item-img grenade-thumb-lg" src="${grenade.image}" alt="${grenade.nameTh}" />
          <div class="summary-item-meta">
            <span>[G] ระเบิด (×${grenade.maxCount})</span>
            <strong>${grenade.nameTh}</strong>
            <small>${grenade.descTh}</small>
          </div>
        </div>
      </div>
    `;

    if (this._el.modalLoadoutPreview) {
      this._el.modalLoadoutPreview.innerHTML = `
        <img class="preview-mini-op" src="${op.image}" alt="${op.name}" style="border-color:${op.accentColor};" />
        <img class="preview-mini-wpn" src="${primary.image}" alt="${primary.name}" />
        <img class="preview-mini-wpn" src="${secondary.image}" alt="${secondary.name}" />
        <img class="preview-mini-grn" src="${grenade.image}" alt="${grenade.nameTh}" />
        <span><strong>${op.name}</strong> · ${primary.name} + ${secondary.name} + ${grenade.nameTh}</span>
      `;
    }
  }

  showInMatch() {
    this._el.lobbyOverlay.classList.add('hidden');
    this._el.hudLayer.classList.remove('hidden');
  }

  showPause(show, currentMode, currentBots) {
    if (show) {
      this._el.pauseModeSelect.value = currentMode;
      this._el.pauseBotsInput.value = currentBots;
      this._el.pauseBotsVal.textContent = currentBots;
      this._el.pauseTeamBtn.style.display = currentMode === 'tdm' ? '' : 'none';
      this._el.pauseOverlay.classList.remove('hidden');
    } else {
      this._el.pauseOverlay.classList.add('hidden');
    }
  }

  openOperatorModal() {
    this._el.pauseOverlay.classList.add('hidden');
    this._el.opModal.classList.remove('hidden');
    this.callbacks.onModalStateChange?.(true);
  }

  closeOperatorModal() {
    this._el.opModal.classList.add('hidden');
    this.callbacks.onModalStateChange?.(false);
    this.callbacks.onResume?.();
  }

  isOperatorModalOpen() {
    return !this._el.opModal.classList.contains('hidden');
  }

  showScoreboard(show) {
    this._el.scoreboard.classList.toggle('hidden', !show);
  }

  showToast(text, duration = 2.6) {
    this._el.toastBanner.textContent = text;
    this._el.toastBanner.classList.remove('hidden');
    this.toastTimer = duration;
  }

  triggerHitmarker(headshot = false, killed = false) {
    this.hitmarkerTimer = killed ? 0.28 : 0.16;
    this.hitmarkerHead = headshot || killed;
    this._el.hitmarker.classList.remove('hidden');
    this._el.hitmarker.classList.toggle('head', this.hitmarkerHead);
  }

  triggerDamageDirection(fromX, fromZ, myX, myZ, myYaw) {
    const dx = fromX - myX;
    const dz = fromZ - myZ;
    // Angle of attacker relative to player's forward vector (-sin(yaw), -cos(yaw))
    const worldAngle = Math.atan2(-dx, -dz);
    let rel = myYaw - worldAngle;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    this.damageDirAngle = rel;
    this.damageDirTimer = 0.85;
  }

  addKillFeed(ev, myId) {
    this.killFeed.unshift({ ...ev, ttl: 6.0 });
    if (this.killFeed.length > 5) this.killFeed.pop();
    this._renderKillFeed(myId);
  }

  _renderKillFeed(myId) {
    this._el.killfeed.innerHTML = this.killFeed
      .map((k) => {
        const kc = k.killerId === myId ? 'kf-me' : k.killerTeam === 'alpha' ? 'kf-alpha' : k.killerTeam === 'bravo' ? 'kf-bravo' : 'kf-ffa';
        const vc = k.victimId === myId ? 'kf-me' : k.victimTeam === 'alpha' ? 'kf-alpha' : k.victimTeam === 'bravo' ? 'kf-bravo' : 'kf-ffa';
        const hs = k.headshot ? '<span class="kf-hs">☠ HS</span>' : '';
        return `<div class="kf-row"><span class="${kc}">${k.killerName}</span><span class="kf-wpn">[${k.weaponName}]${hs}</span><span class="${vc}">${k.victimName}</span></div>`;
      })
      .join('');
  }

  showDeathInfo(ev) {
    this._el.deathKiller.textContent = ev.killerName || 'ENEMY';
    this._el.deathWeapon.textContent = `${ev.weaponName || 'WEAPON'}${ev.headshot ? ' (HEADSHOT)' : ''}`;
    if (this._el.deathKillerAvatar) {
      if (ev.killerOperator) {
        const kop = getOperator(ev.killerOperator);
        this._el.deathKillerAvatar.src = kop.image;
        this._el.deathKillerAvatar.style.borderColor = kop.accentColor;
        this._el.deathKillerAvatar.classList.remove('hidden');
      } else {
        this._el.deathKillerAvatar.classList.add('hidden');
      }
    }
  }

  update(dt, state, me, localPos, localYaw, isAds, isMoving, isSprinting, myId) {
    // Timers
    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer -= dt;
      if (this.hitmarkerTimer <= 0) this._el.hitmarker.classList.add('hidden');
    }

    if (this.damageDirTimer > 0) {
      this.damageDirTimer -= dt;
      this._el.damageArc.style.opacity = Math.min(1, this.damageDirTimer * 1.4).toFixed(2);
      this._el.damageArc.style.transform = `translate(-50%, -50%) rotate(${this.damageDirAngle}rad)`;
    } else {
      this._el.damageArc.style.opacity = '0';
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this._el.toastBanner.classList.add('hidden');
    }

    // Decay killfeed
    let kfChanged = false;
    for (let i = this.killFeed.length - 1; i >= 0; i--) {
      this.killFeed[i].ttl -= dt;
      if (this.killFeed[i].ttl <= 0) {
        this.killFeed.splice(i, 1);
        kfChanged = true;
      }
    }
    if (kfChanged) this._renderKillFeed(myId);

    if (!state || !me) return;

    const op = getOperator(me.operatorId);
    const primaryW = getPrimaryWeapon(me.primaryId || op.defaultPrimaryId);
    const secondaryW = getSecondaryWeapon(me.secondaryId || op.defaultSecondaryId);
    const grenadeObj = getGrenade(me.grenadeId || op.defaultGrenadeId);
    const activeW = getWeaponById(me.activeWeaponId || primaryW.id);

    // Top Score & Timer Bar
    const mins = Math.floor(state.matchTimer / 60);
    const secs = String(state.matchTimer % 60).padStart(2, '0');
    this._el.matchTimer.textContent = `${mins}:${secs}`;
    this._el.modePill.textContent = state.mode === 'tdm' ? 'TDM 30' : 'FFA 20';

    if (state.mode === 'tdm') {
      this._el.scoreBoxTdm.classList.remove('hidden');
      this._el.scoreBoxFfa.classList.add('hidden');
      this._el.scoreAlpha.textContent = state.scores.alpha;
      this._el.scoreBravo.textContent = state.scores.bravo;
    } else {
      this._el.scoreBoxTdm.classList.add('hidden');
      this._el.scoreBoxFfa.classList.remove('hidden');
      const sorted = [...state.players].sort((a, b) => b.kills - a.kills);
      const leader = sorted[0];
      const rank = sorted.findIndex((p) => p.id === myId) + 1;
      this._el.ffaRankText.textContent = `RANK #${rank} (${me.kills} KILLS)  |  LEADER: ${leader ? leader.name + ' (' + leader.kills + ')' : '-'}`;
    }

    // Match Over Screen
    if (state.matchState === 'intermission') {
      this._el.matchOverOverlay.classList.remove('hidden');
      this._el.matchWinnerTitle.textContent = state.winnerText || 'MATCH COMPLETE';
      this._el.matchNextTimer.textContent = `รอบถัดไปเริ่มใน ${state.intermissionTimer} วินาที...`;
      const top = [...state.players].sort((a, b) => b.kills - a.kills).slice(0, 5);
      this._el.matchOverStats.innerHTML = top
        .map(
          (p, i) =>
            `<div class="mo-row"><span>#${i + 1} ${p.name} (${getOperator(p.operatorId).name})</span><span>${p.kills} K / ${p.deaths} D</span></div>`
        )
        .join('');
    } else {
      this._el.matchOverOverlay.classList.add('hidden');
    }

    // Death Overlay
    if (!me.alive && state.matchState === 'playing') {
      this._el.deathOverlay.classList.remove('hidden');
      this._el.deathCountdown.textContent = `เกิดใหม่ใน ${Math.max(0, me.respawnTimer).toFixed(1)} วิ`;
    } else {
      this._el.deathOverlay.classList.add('hidden');
    }

    // Crosshair & Sniper Scope
    const showScope = me.alive && isAds && activeW.scopeOverlay && !me.reloading;
    this._el.scopeOverlay.classList.toggle('hidden', !showScope);
    this._el.crosshair.classList.toggle('hidden', !me.alive || (isAds && activeW.type !== 'melee'));
    const gap = isSprinting ? 18 : isMoving ? 11 : 6;
    this._el.crosshair.style.setProperty('--ch-gap', `${gap}px`);

    // Screen FX Overlays (Flashbang, EMP, Low HP, Tactical Buffs, Fire Burn)
    const flashOp = me.flashTimer > 0 ? Math.min(1, me.flashTimer * 0.9 * (me.flashIntensity || 1)) : 0;
    this._el.flashOverlay.style.opacity = flashOp.toFixed(2);
    this._el.empOverlay.classList.toggle('hidden', !(me.empTimer > 0));

    const hpPct = me.hp / Math.max(1, me.maxHp);
    const lowHpOp = me.alive && hpPct < 0.45 ? (0.45 - hpPct) * 1.4 : 0;
    this._el.bloodOverlay.style.opacity = Math.min(0.85, lowHpOp).toFixed(2);

    if (me.burning) {
      this._el.buffOverlay.style.boxShadow = 'inset 0 0 95px rgba(249, 115, 22, 0.65)';
    } else if (me.adrenaline) {
      this._el.buffOverlay.style.boxShadow = 'inset 0 0 80px rgba(245, 158, 11, 0.45)';
    } else if (me.armorOverdrive) {
      this._el.buffOverlay.style.boxShadow = 'inset 0 0 80px rgba(56, 189, 248, 0.42)';
    } else if (me.cloaked) {
      this._el.buffOverlay.style.boxShadow = 'inset 0 0 90px rgba(139, 92, 246, 0.45)';
    } else if (me.reconActive) {
      this._el.buffOverlay.style.boxShadow = 'inset 0 0 70px rgba(6, 182, 212, 0.32)';
    } else {
      this._el.buffOverlay.style.boxShadow = 'none';
    }

    // Health, Armor & Operator Badge + Portrait
    if (this._el.opAvatar) {
      if (!this._el.opAvatar.src.endsWith(op.image)) this._el.opAvatar.src = op.image;
      this._el.opAvatar.style.borderColor = op.accentColor;
    }
    this._el.opCodeBadge.textContent = `${op.name} // ${op.roleTh}`;
    this._el.opCodeBadge.style.borderColor = op.accentColor;
    this._el.hpVal.textContent = `${me.hp}`;
    this._el.hpBar.style.width = `${Math.max(0, Math.min(100, hpPct * 100))}%`;
    this._el.hpBar.style.background = hpPct > 0.35 ? '#22c55e' : '#ef4444';

    if (me.armor > 0) {
      this._el.armorRow.classList.remove('hidden');
      this._el.armorVal.textContent = `+${me.armor}`;
      this._el.armorBar.style.width = `${Math.min(100, me.armor)}%`;
    } else {
      this._el.armorRow.classList.add('hidden');
    }

    // Active status pills
    const pills = [];
    if (me.burning) pills.push('<span class="st-pill pill-orange">🔥 BURNING</span>');
    if (me.adrenaline) pills.push('<span class="st-pill pill-gold">⚡ ADRENALINE</span>');
    if (me.armorOverdrive) pills.push('<span class="st-pill pill-blue">🪖 ARMOR OVERDRIVE</span>');
    if (me.cloaked) pills.push('<span class="st-pill pill-purple">🌫️ OPTICAL CLOAK</span>');
    if (me.reconActive) pills.push('<span class="st-pill pill-cyan">📡 RECON SCAN</span>');
    if (me.empTimer > 0) pills.push(`<span class="st-pill pill-red">⚡ EMP SILENCED (${me.empTimer.toFixed(1)}s)</span>`);
    this._el.statusPills.innerHTML = pills.join('');

    // Signature Skill HUD Box
    this._el.skillIcon.textContent = op.skill.icon;
    this._el.skillName.textContent = op.skill.nameTh;
    if (me.empTimer > 0) {
      this._el.skillBox.className = 'skill-box emp-locked';
      this._el.skillStatus.textContent = `EMP LOCKED ${me.empTimer.toFixed(1)}s`;
      this._el.skillBarFill.style.width = '0%';
    } else if (op.skill.id === 'remote_c4' && me.hasActiveC4) {
      this._el.skillBox.className = 'skill-box c4-armed';
      this._el.skillStatus.textContent = 'กด [E] จุดระเบิด C4!';
      this._el.skillBarFill.style.width = '100%';
    } else if (me.skillCooldown > 0) {
      this._el.skillBox.className = 'skill-box on-cd';
      this._el.skillStatus.textContent = `${me.skillCooldown.toFixed(1)}s`;
      const pct = Math.max(0, 100 * (1 - me.skillCooldown / op.skill.cooldown));
      this._el.skillBarFill.style.width = `${pct}%`;
    } else {
      this._el.skillBox.className = 'skill-box ready';
      this._el.skillStatus.textContent = 'READY [E]';
      this._el.skillBarFill.style.width = '100%';
    }

    // Weapon Slots, Grenade & Active Ammo HUD
    const isSec = me.activeSlot === 'secondary';
    this._el.slotPrimary.classList.toggle('active', !isSec);
    this._el.slotSecondary.classList.toggle('active', isSec);
    this._el.slotPrimaryName.textContent = primaryW.name;
    this._el.slotSecondaryName.textContent = secondaryW.name;
    if (this._el.slotPrimaryImg && !this._el.slotPrimaryImg.src.endsWith(primaryW.image)) {
      this._el.slotPrimaryImg.src = primaryW.image;
    }
    if (this._el.slotSecondaryImg && !this._el.slotSecondaryImg.src.endsWith(secondaryW.image)) {
      this._el.slotSecondaryImg.src = secondaryW.image;
    }

    if (this._el.slotGrenadeImg && !this._el.slotGrenadeImg.src.endsWith(grenadeObj.image)) {
      this._el.slotGrenadeImg.src = grenadeObj.image;
    }
    this._el.slotGrenadeName.textContent = grenadeObj.nameTh;
    const gCount = me.grenadeCount ?? 0;
    this._el.slotGrenadeCount.textContent =
      me.grenadeCooldown > 0 && gCount > 0 ? `${me.grenadeCooldown.toFixed(1)}s` : `×${gCount}`;
    this._el.slotGrenade.classList.toggle('empty', gCount <= 0);
    this._el.slotGrenade.classList.toggle('cooldown', gCount > 0 && me.grenadeCooldown > 0);

    if (this._el.activeWeaponImg && !this._el.activeWeaponImg.src.endsWith(activeW.image)) {
      this._el.activeWeaponImg.src = activeW.image;
    }
    this._el.weaponName.textContent = `${activeW.name} (${isSec ? 'อาวุธสั้น' : 'ปืนหลัก'})`;
    if (activeW.type === 'melee') {
      this._el.ammoCur.textContent = '∞';
      this._el.ammoCur.style.color = '#38bdf8';
      this._el.ammoMax.textContent = 'MELEE';
      this._el.reloadBanner.classList.add('hidden');
    } else {
      this._el.ammoCur.textContent = me.ammo;
      this._el.ammoCur.style.color = me.ammo <= Math.ceil(me.maxAmmo * 0.25) ? '#ef4444' : '#f8fafc';
      this._el.ammoMax.textContent = `/ ${me.maxAmmo}`;
      if (me.reloading) {
        this._el.reloadBanner.classList.remove('hidden');
        this._el.reloadBanner.textContent = `RELOADING... ${me.reloadTimer.toFixed(1)}s`;
      } else {
        this._el.reloadBanner.classList.add('hidden');
      }
    }

    // Update Scoreboard table if visible
    if (!this._el.scoreboard.classList.contains('hidden')) {
      const sorted = [...state.players].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
      this._el.scoreboardBody.innerHTML = sorted
        .map((p) => {
          const teamTag =
            state.mode === 'tdm'
              ? p.team === 'alpha'
                ? '<span class="sb-alpha">ALPHA</span>'
                : '<span class="sb-bravo">BRAVO</span>'
              : '<span class="sb-ffa">FFA</span>';
          const rowClass = p.id === myId ? 'sb-me' : '';
          return `<tr class="${rowClass}">
            <td>${teamTag}</td>
            <td>${p.name}${p.isBot ? ' <small>[BOT]</small>' : ''}</td>
            <td>${getOperator(p.operatorId).name}</td>
            <td>${p.kills}</td>
            <td>${p.deaths}</td>
            <td>${p.streak}</td>
          </tr>`;
        })
        .join('');
    }

    // Render Tactical Minimap / Radar
    this._drawMinimap(state, me, localPos, localYaw, myId);
  }

  _drawMinimap(state, me, localPos, localYaw, myId) {
    const ctx = this.minimapCtx;
    const size = this._el.minimap.width;
    const half = size / 2;
    const scale = size / 84; // map is -40..40

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(11, 17, 24, 0.85)';
    ctx.fillRect(0, 0, size, size);

    const toX = (wx) => half + wx * scale;
    const toY = (wz) => half + wz * scale;

    // Grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1;
    for (let g = -30; g <= 30; g += 15) {
      ctx.beginPath();
      ctx.moveTo(toX(g), 0);
      ctx.lineTo(toX(g), size);
      ctx.moveTo(0, toY(g));
      ctx.lineTo(size, toY(g));
      ctx.stroke();
    }

    // Static buildings/walls
    ctx.fillStyle = 'rgba(100, 116, 139, 0.55)';
    for (const b of MAP_DATA.boxes) {
      if (b.id === 'bunk_roof' || b.id.startsWith('wall_')) continue;
      ctx.fillRect(toX(b.minX), toY(b.minZ), (b.maxX - b.minX) * scale, (b.maxZ - b.minZ) * scale);
    }

    // Deployables on minimap
    for (const d of state.deployables) {
      const mx = toX(d.x);
      const my = toY(d.z);
      if (d.type === 'smoke') {
        ctx.fillStyle = 'rgba(203, 213, 225, 0.35)';
        ctx.beginPath();
        ctx.arc(mx, my, (d.radius || 5) * scale, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.type === 'fire_zone') {
        ctx.fillStyle = 'rgba(249, 115, 22, 0.42)';
        ctx.beginPath();
        ctx.arc(mx, my, (d.radius || 4.5) * scale, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.type === 'med_station') {
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(mx, my, (d.radius || 6) * scale, 0, Math.PI * 2);
        ctx.stroke();
      } else if (d.type === 'turret' && (d.ownerId === myId || (state.mode === 'tdm' && d.team === me.team))) {
        ctx.fillStyle = '#eab308';
        ctx.fillRect(mx - 3, my - 3, 6, 6);
      } else if (d.type === 'c4' && d.ownerId === myId) {
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(mx, my, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Check if team has Ghost Recon Pulse active
    const teamRecon = state.players.some(
      (p) => p.alive && p.reconActive && (p.id === myId || (state.mode === 'tdm' && p.team === me.team))
    );

    // Players
    for (const p of state.players) {
      if (!p.alive || p.id === myId) continue;
      const isFriend = state.mode === 'tdm' && p.team === me.team;
      const dist = Math.hypot(p.x - localPos.x, p.z - localPos.z);

      if (isFriend) {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(toX(p.x), toY(p.z), 3.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (teamRecon || (!p.cloaked && dist < 16)) {
        // Reveal enemies via Ghost Recon Pulse or close proximity
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(toX(p.x), toY(p.z), teamRecon ? 4.2 : 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Self marker + view cone
    const sx = toX(localPos.x);
    const sy = toY(localPos.z);
    // Forward direction is (-sin(yaw), -cos(yaw))
    const fx = -Math.sin(localYaw);
    const fz = -Math.cos(localYaw);
    const ang = Math.atan2(fz, fx);

    ctx.fillStyle = 'rgba(34, 197, 94, 0.22)';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.arc(sx, sy, 22, ang - 0.52, ang + 0.52);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(sx, sy, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // EMP radar scramble effect
    if (me.empTimer > 0) {
      ctx.fillStyle = 'rgba(34, 211, 238, 0.35)';
      for (let i = 0; i < 16; i++) {
        ctx.fillRect(0, Math.random() * size, size, 2 + Math.random() * 4);
      }
    }
  }
}
