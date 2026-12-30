// Интерфейс в стиле референса: верхняя полоса, круглый спидометр, сегменты нитро
import { STORAGE_KEY, detectDefaultQuality } from './config.js?v=17';

const $ = (id) => document.getElementById(id);
function setText(el, value) { if (el) el.textContent = value; }

export class UI {
  constructor(cb) {
    this.cb = cb;
    this.save = this.loadSave();
    this.toastTimer = 0;
    this.flashTimer = 0;

    this.gauge = $('gauge');
    this.gctx = this.gauge.getContext('2d');
    this.el = {
      hud: $('hud'), menu: $('menu'), pause: $('pauseMenu'),
      results: $('results'), settings: $('settings'), rotateHint: $('rotateHint'),
      score: $('score'), distance: $('distance'), best: $('menuBest'),
      speed: $('speed'), nitroSegs: $('nitroSegs'), hearts: $('hearts'),
      toast: $('toast'), flash: $('flash'), speedlines: $('speedlines'),
      distMark: $('distMark'), errorBox: $('errorBox'),
      qualitySel: $('qualitySel'), soundToggle: $('soundToggle'),
      autoGasToggle: $('autoGasToggle'), tiltToggle: $('tiltToggle'),
      sensRange: $('sensRange'), deviceNote: $('deviceNote'),
      resScore: $('resScore'), resDist: $('resDist'), resSpeed: $('resSpeed'),
      resOvertakes: $('resOvertakes'), newRecord: $('newRecord'), resultTitle: $('resultTitle'),
      gasBtn: document.querySelector('[data-action="gas"]'),
    };

    for (let i = 0; i < 14; i++) this.el.nitroSegs.appendChild(document.createElement('i'));
    this.segs = [...this.el.nitroSegs.children];
    this.settingsReturn = 'menu';
    this.bindButtons();
    this.applySettings();
    setText(this.el.best, Math.floor(this.save.best).toLocaleString('ru-RU'));
    setText(this.el.deviceNote,
      `Устройство: ${/Mobile|Android/i.test(navigator.userAgent) ? 'мобильное' : 'десктоп'} · ` +
      `ядер: ${navigator.hardwareConcurrency || '?'} · ОЗУ: ${navigator.deviceMemory || '?'} ГБ`);
    this.cb.onAutoGasChange(this.save.autoGas);
  }

  loadSave() {
    const base = {
      best: 0, quality: 'auto', sound: true, autoGas: true,
      tilt: false, sensitivity: 1, rotateDismissed: false,
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return { ...base, ...JSON.parse(raw) };
    } catch { /* ok */ }
    return base;
  }
  persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.save)); } catch { /* ok */ }
  }
  effectiveQuality() {
    return this.save.quality === 'auto' ? detectDefaultQuality() : this.save.quality;
  }
  applySettings() {
    this.el.qualitySel.value = this.save.quality;
    for (const [el, val] of [[this.el.soundToggle, this.save.sound],
                             [this.el.autoGasToggle, this.save.autoGas],
                             [this.el.tiltToggle, this.save.tilt]]) {
      if (!el) continue;
      el.textContent = val ? 'ВКЛ' : 'ВЫКЛ';
      el.classList.toggle('on', val);
    }
    this.el.sensRange.value = String(this.save.sensitivity);
    this.el.gasBtn.classList.toggle('hidden', this.save.autoGas);
  }

  bindButtons() {
    const click = (id, fn) => $(id).addEventListener('click', fn);
    click('startBtn', () => this.cb.onStart());
    click('pauseBtn', () => this.cb.onPause());
    click('resumeBtn', () => this.cb.onResume());
    click('restartBtn', () => this.cb.onStart());
    click('toMenuBtn', () => this.cb.onMenu());
    click('againBtn', () => this.cb.onStart());
    click('resMenuBtn', () => this.cb.onMenu());
    click('settingsBtn', () => this.openSettings('menu'));
    click('pauseSettingsBtn', () => this.openSettings('pause'));
    click('closeSettingsBtn', () => this.closeSettings());
    click('rotateBtn', () => this.tryRotate());
    click('dismissRotate', () => {
      this.save.rotateDismissed = true;
      this.persist();
      this.el.rotateHint.classList.add('hidden');
    });
    this.rotateTimer = 0;

    this.el.qualitySel.addEventListener('change', (e) => {
      this.save.quality = e.target.value;
      this.persist();
      this.cb.onQualityChange(this.effectiveQuality());
    });
    this.el.soundToggle.addEventListener('click', () => {
      this.save.sound = !this.save.sound;
      this.persist(); this.applySettings();
      this.cb.onSoundChange(this.save.sound);
    });
    this.el.autoGasToggle.addEventListener('click', () => {
      this.save.autoGas = !this.save.autoGas;
      this.persist(); this.applySettings();
      this.cb.onAutoGasChange(this.save.autoGas);
    });
    this.el.tiltToggle.addEventListener('click', async () => {
      const want = !this.save.tilt;
      const ok = await this.cb.onTiltChange(want);
      if (!ok) { this.toast('Датчик наклона недоступен', true); return; }
      this.save.tilt = want;
      this.persist(); this.applySettings();
    });
    this.el.sensRange.addEventListener('input', (e) => {
      this.save.sensitivity = parseFloat(e.target.value);
      this.persist();
      this.cb.onSensitivityChange(this.save.sensitivity);
    });
  }

  async tryRotate() {
    try {
      if (screen.orientation?.lock) { await screen.orientation.lock('landscape'); return; }
    } catch { /* не все браузеры разрешают */ }
    this.toast('Поверните телефон вручную', true);
  }

  openSettings(from) {
    this.settingsReturn = from;
    $(from === 'pause' ? 'pauseMenu' : 'menu').classList.add('hidden');
    this.el.settings.classList.remove('hidden');
  }
  closeSettings() {
    this.el.settings.classList.add('hidden');
    $(this.settingsReturn === 'pause' ? 'pauseMenu' : 'menu').classList.remove('hidden');
  }
  showScreen(name) {
    this.el.menu.classList.toggle('hidden', name !== 'menu');
    this.el.pause.classList.toggle('hidden', name !== 'pause');
    this.el.results.classList.toggle('hidden', name !== 'results');
    this.el.settings.classList.add('hidden');
    this.el.hud.classList.toggle('hidden', name === 'menu' || name === 'results');
    if (name === 'race' && !this.save.rotateDismissed) this.checkOrientation();
  }
  checkOrientation() {
    const portrait = window.innerHeight > window.innerWidth;
    const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    if (portrait && mobile && !this.save.rotateDismissed && this.rotateTimer <= 0) {
      this.el.rotateHint.classList.remove('hidden');
      this.rotateTimer = 7;
    }
  }

  tickRotate(dt) {
    if (this.rotateTimer > 0) {
      this.rotateTimer -= dt;
      if (this.rotateTimer <= 0) this.el.rotateHint.classList.add('hidden');
    }
  }

  showError(msg) {
    setText(this.el.errorBox, `Ошибка: ${msg}`);
    this.el.errorBox.classList.remove('hidden');
  }
  toast(text, warn = false) {
    const t = this.el.toast;
    setText(t, text);
    t.classList.toggle('warn', warn);
    t.classList.add('show');
    this.toastTimer = 1.35;
  }
  flash() {
    this.el.flash.classList.add('on');
    clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => this.el.flash.classList.remove('on'), 70);
  }

  updateHud(dt, state) {
    setText(this.el.score, Math.floor(state.score).toLocaleString('ru-RU'));
    setText(this.el.distance, `${(state.distance / 1000).toFixed(2)} КМ`);
    setText(this.el.speed, String(Math.round(state.speedKmh)));
    this.el.speedlines.style.setProperty('--speed-alpha', String(state.speedAlpha));

    const lit = Math.round(state.nitro / 100 * this.segs.length);
    this.segs.forEach((s, i) => {
      s.classList.toggle('on', i < lit);
      s.classList.toggle('hot', i < lit && i >= this.segs.length - 3);
    });

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.el.toast.classList.remove('show');
    }
    if (this.el.hearts.childElementCount !== 3) {
      this.el.hearts.innerHTML = '<span class="heart">♥</span>'.repeat(3);
    }
    [...this.el.hearts.children].forEach((h, i) => h.classList.toggle('lost', i >= state.health));
    this.drawGauge(state.speedKmh, state.rpm);
  }

  setDistMarker(screenPos, meters) {
    const el = this.el.distMark;
    if (!screenPos || meters < 10 || meters > 140) {
      el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    setText(el, `${Math.round(meters / 5) * 5} м`);
    el.style.left = `${screenPos.x}px`;
    el.style.top = `${screenPos.y}px`;
  }

  drawGauge(kmh) {
    const ctx = this.gctx;
    const w = this.gauge.width;
    ctx.clearRect(0, 0, w, w);
    const cx = w / 2, cy = w / 2, r = 108;
    const start = Math.PI * 0.75, sweep = Math.PI * 1.5;

    // Тёмный циферблат
    ctx.fillStyle = 'rgba(14, 24, 34, 0.62)';
    ctx.beginPath(); ctx.arc(cx, cy, r + 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, r + 10, 0, Math.PI * 2); ctx.stroke();

    // Сегменты скорости (как на референсе)
    const total = 30;
    const t = Math.max(0, Math.min(1, kmh / 320));
    for (let i = 0; i < total; i++) {
      const a0 = start + (sweep * i) / total + 0.012;
      const a1 = start + (sweep * (i + 1)) / total - 0.012;
      const frac = i / total;
      let color = 'rgba(160, 200, 220, 0.18)';
      if (frac <= t) color = frac > 0.85 ? '#ff7b3c' : '#4cd8ff';
      ctx.strokeStyle = color;
      ctx.lineWidth = 9;
      ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1); ctx.stroke();
    }

    // Внутренняя тонкая шкала
    for (let i = 0; i <= 10; i++) {
      const a = start + (sweep * i) / 10;
      ctx.strokeStyle = i / 10 <= t ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = i % 5 === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - 18), cy + Math.sin(a) * (r - 18));
      ctx.lineTo(cx + Math.cos(a) * (r - 10), cy + Math.sin(a) * (r - 10));
      ctx.stroke();
    }
  }

  showResults(stats) {
    const score = Math.floor(stats.score);
    const isRecord = score > this.save.best;
    if (isRecord) {
      this.save.best = score;
      this.persist();
      setText(this.el.best, score.toLocaleString('ru-RU'));
    }
    setText(this.el.resultTitle, stats.reason === 'crash' ? 'АВАРИЯ' : 'ФИНИШ');
    setText(this.el.resScore, score.toLocaleString('ru-RU'));
    setText(this.el.resDist, `${(stats.distance / 1000).toFixed(2)} КМ`);
    setText(this.el.resSpeed, `${Math.round(stats.maxSpeedKmh)} КМ/Ч`);
    setText(this.el.resOvertakes, String(stats.overtakes));
    this.el.newRecord.classList.toggle('hidden', !isRecord);
    this.showScreen('results');
  }
}
