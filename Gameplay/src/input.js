// Ввод: клавиатура, мультитач и наклон телефона
export class Input {
  constructor() {
    this.keys = new Set();
    this.touch = { left: false, right: false, brake: false, nitro: false, gas: false };
    this.pointers = new Map();
    this.tiltEnabled = false;
    this.tiltValue = 0;
    this.tiltBase = null;
    this.tiltBaseBeta = null;
    this.sensitivity = 1;
    this.onPause = null;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if ((e.code === 'Escape' || e.code === 'KeyP') && this.onPause) this.onPause();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.touch = { left: false, right: false, brake: false, nitro: false, gas: false };
      this.pointers.clear();
      document.querySelectorAll('[data-action].pressed').forEach((el) => el.classList.remove('pressed'));
    });

    document.querySelectorAll('[data-action]').forEach((el) => {
      const action = el.dataset.action;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.setPointerCapture?.(e.pointerId);
        this.pointers.set(e.pointerId, action);
        this.touch[action] = true;
        el.classList.add('pressed');
      });
      const release = (e) => {
        const act = this.pointers.get(e.pointerId);
        if (!act) return;
        this.pointers.delete(e.pointerId);
        this.touch[act] = [...this.pointers.values()].includes(act);
        if (!this.touch[act]) el.classList.remove('pressed');
      };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('lostpointercapture', release);
    });

    window.addEventListener('deviceorientation', (e) => {
      if (!this.tiltEnabled || e.gamma == null || e.beta == null) return;
      if (this.tiltBase === null) { this.tiltBase = e.gamma; this.tiltBaseBeta = e.beta; }
      const angle = Math.abs(window.screen.orientation?.angle ?? window.orientation ?? 0);
      const val = (angle === 90 || angle === 270)
        ? this.tiltBaseBeta - e.beta
        : e.gamma - this.tiltBase;
      this.tiltValue = Math.max(-1, Math.min(1, (val / 20) * this.sensitivity));
    });
  }

  async enableTilt(on) {
    if (on) {
      this.tiltBase = null; this.tiltBaseBeta = null;
      const DOE = window.DeviceOrientationEvent;
      if (DOE && typeof DOE.requestPermission === 'function') {
        try { if (await DOE.requestPermission() !== 'granted') return false; }
        catch { return false; }
      }
      this.tiltEnabled = true;
      return true;
    }
    this.tiltEnabled = false;
    this.tiltValue = 0;
    return true;
  }

  get steer() {
    let v = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA') || this.touch.left) v -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD') || this.touch.right) v += 1;
    if (v === 0 && this.tiltEnabled) v = this.tiltValue;
    return Math.max(-1, Math.min(1, v));
  }
  get brake() { return this.keys.has('ArrowDown') || this.keys.has('KeyS') || this.touch.brake ? 1 : 0; }
  get gas() { return this.keys.has('ArrowUp') || this.keys.has('KeyW') || this.touch.gas ? 1 : 0; }
  get nitro() { return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('Space') || this.touch.nitro; }
}
