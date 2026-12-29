/* ==========================================================================
   Obelisk Voltage: Desert Monoliths
   Clean Modular Vanilla JavaScript Engine (HTML5 Canvas + Web Audio API)
   ========================================================================== */
(() => {
  "use strict";

  /* ========================================================================
     1. CONFIG — Virtual canvas, arena bounds, physics, and palette
     ======================================================================== */
  const CONFIG = {
    WIDTH: 1280,
    HEIGHT: 720,
    ARENA: {
      left: 66,
      right: 1214,
      top: 112,
      bottom: 642,
      cx: 640,
      cy: 382
    },
    MAX_DT: 0.05,
    COMBO_DURATION: 3.8,
    PLAYER: {
      radius: 17,
      accel: 1750,
      maxSpeed: 360,
      drag: 6.2,
      fireCooldown: 0.145,
      dashSpeed: 880,
      dashDuration: 0.18,
      dashCooldown: 1.55,
      invulnDuration: 1.05,
      maxHull: 5,
      tetherRange: 148,
      tetherChargeRate: 30
    },
    OBELISK: {
      baseRadius: 30,
      chargeMax: 100,
      passiveRate: 2.2,
      shotCharge: 16,
      arcDamagePerSec: 155,
      overloadBurstDuration: 0.65,
      drainGrace: 0.4
    },
    OVERLOAD: {
      chargeFromKill: 8,
      chargeFromShard: 5.5,
      chargeFromLink: 18,
      passiveRate: 2.4
    },
    COLORS: {
      voltCyan: "#57f0ff",
      voltBlue: "#199cd8",
      voltWhite: "#f4ffff",
      gold: "#f3be68",
      goldBright: "#fff0bf",
      amber: "#df8638",
      crimson: "#ff5e5b",
      violet: "#b66cff",
      sandLight: "#f0c988",
      sandMid: "#b97e47",
      sandDark: "#5d3524"
    },
    STORAGE_KEY_HIGH: "obelisk_voltage_high_score_v1",
    STORAGE_KEY_MUTE: "obelisk_voltage_muted_v1",
    STORAGE_KEY_VOLUME: "obelisk_voltage_volume_v1",
    STORAGE_KEY_DIFF: "obelisk_voltage_diff_v1",
    STORAGE_KEY_FX: "obelisk_voltage_fx_v1",
    STORAGE_KEY_PROGRESS: "obelisk_voltage_progress_v1"
  };

  const DIFFICULTIES = {
    acolyte: { key: "acolyte", label: "ACOLYTE", maxHull: 6, hpScale: 0.82, scoreMult: 0.85, stormMult: 1.35 },
    warden: { key: "warden", label: "WARDEN", maxHull: 5, hpScale: 1.0, scoreMult: 1.0, stormMult: 1.0 },
    pharaoh: { key: "pharaoh", label: "PHARAOH", maxHull: 4, hpScale: 1.25, scoreMult: 1.5, stormMult: 0.78 }
  };

  /* ========================================================================
     2. UTILS — Pure math & formatting helpers
     ======================================================================== */
  const Utils = {
    clamp(v, min, max) {
      return v < min ? min : v > max ? max : v;
    },
    lerp(a, b, t) {
      return a + (b - a) * t;
    },
    dist(ax, ay, bx, by) {
      return Math.hypot(bx - ax, by - ay);
    },
    distSq(ax, ay, bx, by) {
      const dx = bx - ax;
      const dy = by - ay;
      return dx * dx + dy * dy;
    },
    distToSegment(px, py, ax, ay, bx, by) {
      const abx = bx - ax;
      const aby = by - ay;
      const lenSq = abx * abx + aby * aby;
      if (lenSq === 0) return Math.hypot(px - ax, py - ay);
      const t = Utils.clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
      const cx = ax + abx * t;
      const cy = ay + aby * t;
      return Math.hypot(px - cx, py - cy);
    },
    rand(min, max) {
      return min + Math.random() * (max - min);
    },
    randInt(min, max) {
      return Math.floor(min + Math.random() * (max - min + 1));
    },
    pick(arr) {
      return arr[Math.floor(Math.random() * arr.length)];
    },
    formatNum(n) {
      return Math.floor(n).toLocaleString("en-US");
    },
    toRoman(num) {
      const pairs = [
        [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]
      ];
      let out = "";
      let rem = num;
      for (const [val, sym] of pairs) {
        while (rem >= val) {
          out += sym;
          rem -= val;
        }
      }
      return out || String(num);
    }
  };

  /* ========================================================================
     3. STORAGE — Safe localStorage persistence
     ======================================================================== */
  const Storage = {
    getHighScore() {
      try {
        const val = parseInt(localStorage.getItem(CONFIG.STORAGE_KEY_HIGH), 10);
        return Number.isFinite(val) && val > 0 ? val : 0;
      } catch {
        return 0;
      }
    },
    setHighScore(score) {
      try {
        localStorage.setItem(CONFIG.STORAGE_KEY_HIGH, String(Math.floor(score)));
      } catch {
        // Ignore storage errors in restricted environments
      }
    },
    getMuted() {
      try {
        return localStorage.getItem(CONFIG.STORAGE_KEY_MUTE) === "1";
      } catch {
        return false;
      }
    },
    setMuted(muted) {
      try {
        localStorage.setItem(CONFIG.STORAGE_KEY_MUTE, muted ? "1" : "0");
      } catch {
        // Ignore
      }
    },
    getVolume() {
      try {
        const v = parseFloat(localStorage.getItem(CONFIG.STORAGE_KEY_VOLUME));
        return Number.isFinite(v) ? Utils.clamp(v, 0, 1) : 0.42;
      } catch {
        return 0.42;
      }
    },
    setVolume(vol) {
      try {
        localStorage.setItem(CONFIG.STORAGE_KEY_VOLUME, String(Utils.clamp(vol, 0, 1)));
      } catch {
        // Ignore
      }
    },
    getDifficulty() {
      try {
        const d = localStorage.getItem(CONFIG.STORAGE_KEY_DIFF);
        return d && DIFFICULTIES[d] ? d : "warden";
      } catch {
        return "warden";
      }
    },
    setDifficulty(key) {
      try {
        localStorage.setItem(CONFIG.STORAGE_KEY_DIFF, key);
      } catch {
        // Ignore
      }
    },
    getFxEnabled() {
      try {
        return localStorage.getItem(CONFIG.STORAGE_KEY_FX) !== "0";
      } catch {
        return true;
      }
    },
    setFxEnabled(enabled) {
      try {
        localStorage.setItem(CONFIG.STORAGE_KEY_FX, enabled ? "1" : "0");
      } catch {
        // Ignore
      }
    },
    getProgress() {
      const fallback = { unlockedLevel: 1, levels: {} };
      try {
        const raw = localStorage.getItem(CONFIG.STORAGE_KEY_PROGRESS);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object") return fallback;
        return {
          unlockedLevel: Utils.clamp(parseInt(parsed.unlockedLevel, 10) || 1, 1, 5),
          levels: parsed.levels && typeof parsed.levels === "object" ? parsed.levels : {}
        };
      } catch {
        return fallback;
      }
    },
    saveProgress(progress) {
      try {
        localStorage.setItem(CONFIG.STORAGE_KEY_PROGRESS, JSON.stringify(progress));
      } catch {
        // Ignore
      }
    },
    recordSectorClear(sectorNum, elapsedSec, precisionPct, maxAlertPct) {
      const prog = Storage.getProgress();
      if (sectorNum < 5) {
        prog.unlockedLevel = Math.max(prog.unlockedLevel, sectorNum + 1);
      }
      const key = String(sectorNum);
      const prev = prog.levels[key] || {};
      prog.levels[key] = {
        cleared: true,
        bestTime: prev.bestTime != null ? Math.min(prev.bestTime, elapsedSec) : elapsedSec,
        bestPrecision: prev.bestPrecision != null ? Math.max(prev.bestPrecision, precisionPct) : precisionPct,
        minMaxAlert: prev.minMaxAlert != null ? Math.min(prev.minMaxAlert, maxAlertPct) : maxAlertPct
      };
      Storage.saveProgress(prog);
      return prog;
    }
  };

  /* ========================================================================
     4. AUDIO ENGINE — Procedural Web Audio API SFX & subtle desert wind
     ======================================================================== */
  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.windGain = null;
      this.muted = Storage.getMuted();
      this.volume = Storage.getVolume();
      this.noiseBuffer = null;
      this.lastChargeTone = 0;
      this.lastArcSizzle = 0;
    }

    unlock() {
      if (this.ctx) {
        if (this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => { });
        }
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.ctx.destination);

      // Build reusable white noise buffer
      const length = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this._startWindBed();
    }

    _startWindBed() {
      if (!this.ctx || !this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 280;
      filter.Q.value = 1.6;

      // Subtle slow filter modulation for desert breeze
      const lfo = this.ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 0.09;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 110;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.04;

      src.connect(filter);
      filter.connect(this.windGain);
      this.windGain.connect(this.master);

      src.start();
      lfo.start();
    }

    setWindActive(active) {
      if (!this.ctx || !this.windGain) return;
      const now = this.ctx.currentTime;
      this.windGain.gain.cancelScheduledValues(now);
      this.windGain.gain.setTargetAtTime(active ? 0.08 : 0.025, now, 0.25);
    }

    setMuted(muted) {
      this.muted = muted;
      Storage.setMuted(muted);
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
      }
    }

    setVolume(vol) {
      this.volume = Utils.clamp(vol, 0, 1);
      Storage.setVolume(this.volume);
      if (this.volume > 0 && this.muted) {
        this.muted = false;
        Storage.setMuted(false);
      }
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
      }
    }

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    _tone(freqStart, freqEnd, duration, type = "triangle", volume = 0.16, delay = 0) {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(40, freqStart), now);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    _noiseBurst(duration, freq = 1200, q = 1.2, volume = 0.12, type = "bandpass") {
      if (!this.ctx || !this.noiseBuffer || this.muted) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.setValueAtTime(freq, now);
      filter.Q.value = q;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(now, Math.random() * 1.2, duration + 0.02);
    }

    playShot() {
      const pitch = Utils.rand(720, 860);
      this._tone(pitch, 210, 0.085, "sawtooth", 0.075);
      this._tone(pitch * 1.5, 420, 0.06, "triangle", 0.06);
    }

    playMenuHover() {
      this._tone(880, 1046.5, 0.06, "sine", 0.032);
    }

    playMenuClick() {
      this._tone(523.25, 783.99, 0.12, "triangle", 0.075);
      this._tone(1046.5, 1174.66, 0.14, "sine", 0.045, 0.03);
    }

    playChargeTick(ratio) {
      const now = performance.now();
      if (now - this.lastChargeTone < 95) return;
      this.lastChargeTone = now;
      const base = 260 + ratio * 420;
      this._tone(base, base * 1.06, 0.09, "sine", 0.08);
    }

    playObeliskCharged() {
      this._tone(330, 330, 0.38, "triangle", 0.14, 0);
      this._tone(495, 495, 0.42, "triangle", 0.12, 0.05);
      this._tone(660, 660, 0.48, "sine", 0.11, 0.1);
    }

    playLink() {
      this._tone(440, 880, 0.22, "sawtooth", 0.07);
      this._tone(554.37, 1108.73, 0.28, "triangle", 0.11, 0.04);
      this._noiseBurst(0.14, 2400, 3, 0.08);
    }

    playOverload(linkedCount) {
      const power = Utils.clamp(linkedCount / 4, 0.6, 1.35);
      this._tone(160, 42, 0.62, "sawtooth", 0.22 * power);
      this._tone(220, 880, 0.28, "triangle", 0.15, 0.02);
      this._tone(440, 1320, 0.45, "sine", 0.11, 0.06);
      this._noiseBurst(0.45, 900, 0.6, 0.22 * power, "lowpass");
    }

    playDash() {
      this._noiseBurst(0.16, 1600, 0.9, 0.13);
      this._tone(420, 160, 0.14, "sine", 0.09);
    }

    playHit(heavy = false) {
      if (heavy) {
        this._tone(180, 75, 0.11, "square", 0.08);
      } else {
        this._tone(340, 140, 0.06, "triangle", 0.06);
      }
    }

    playArcSizzle() {
      const now = performance.now();
      if (now - this.lastArcSizzle < 70) return;
      this.lastArcSizzle = now;
      this._noiseBurst(0.055, 3400, 4, 0.045);
    }

    playEnemyDeath(kind) {
      if (kind === "boss") {
        this._tone(140, 32, 0.95, "sawtooth", 0.28);
        this._noiseBurst(0.85, 620, 0.5, 0.26, "lowpass");
        this._tone(523.25, 1046.5, 0.5, "triangle", 0.14, 0.12);
        return;
      }
      const base = kind === "bastion" ? 190 : kind === "weaver" ? 410 : 290;
      this._tone(base, base * 0.45, 0.14, "triangle", 0.11);
      this._noiseBurst(0.11, 1400, 1.5, 0.09);
    }

    playShard(combo) {
      const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
      const freq = scale[Math.min(combo, scale.length - 1)];
      this._tone(freq, freq * 1.12, 0.11, "sine", 0.09);
    }

    playPlayerHit() {
      this._tone(160, 58, 0.28, "sawtooth", 0.2);
      this._noiseBurst(0.22, 520, 0.7, 0.18, "lowpass");
    }

    playWarning() {
      this._tone(740, 520, 0.14, "sine", 0.065);
    }

    playWindGust() {
      // Sweeping howling desert wind fantasy sound effect
      this._noiseBurst(1.6, 420, 1.8, 0.18, "bandpass");
      this._tone(185, 310, 0.9, "sine", 0.04, 0.05);
      this._tone(280, 145, 1.1, "triangle", 0.03, 0.45);
    }

    playSentryAlert() {
      // Mystic desert horn / tension alert pulse
      this._tone(220, 293.66, 0.22, "sawtooth", 0.075, 0);
      this._tone(440, 392, 0.28, "triangle", 0.08, 0.08);
    }

    playThunder() {
      this._noiseBurst(0.38, 480, 0.45, 0.22, "lowpass");
      this._tone(110, 36, 0.36, "triangle", 0.18);
    }

    playStabilityLock() {
      this._tone(523.25, 523.25, 0.18, "sine", 0.11, 0);
      this._tone(659.25, 659.25, 0.2, "sine", 0.11, 0.07);
      this._tone(783.99, 1046.5, 0.32, "triangle", 0.12, 0.14);
    }

    playSectorClear() {
      const notes = [392, 493.88, 587.33, 783.99];
      notes.forEach((n, idx) => {
        this._tone(n, n, 0.48, "triangle", 0.13, idx * 0.09);
      });
    }

    playGameOver() {
      const notes = [329.63, 293.66, 246.94, 196];
      notes.forEach((n, idx) => {
        this._tone(n, n * 0.96, 0.42, "sawtooth", 0.09, idx * 0.12);
      });
    }
  }

  /* ========================================================================
     5. ASSET MANAGER — Preloads local SVG glyph assets with safe fallbacks
     ======================================================================== */
  class AssetManager {
    constructor() {
      this.glyphs = [];
      const files = [
        "assets/glyph-sun.svg",
        "assets/glyph-volt.svg",
        "assets/glyph-eye.svg",
        "assets/glyph-diamond.svg"
      ];
      files.forEach((src) => {
        const img = new Image();
        const entry = { img, loaded: false, src };
        img.onload = () => { entry.loaded = true; };
        img.onerror = () => { entry.loaded = false; };
        img.src = src;
        this.glyphs.push(entry);
      });
    }

    getGlyph(index) {
      return this.glyphs[((index % this.glyphs.length) + this.glyphs.length) % this.glyphs.length];
    }
  }

  /* ========================================================================
     6. INPUT MANAGER — Keyboard, scaled Mouse pointer, and Touch fallback
     ======================================================================== */
  class InputManager {
    constructor(canvas) {
      this.canvas = canvas;
      this.keys = new Set();
      this.mouseX = CONFIG.ARENA.cx + 120;
      this.mouseY = CONFIG.ARENA.cy;
      this.mouseDown = false;
      this.rightClickQueued = false;
      this.overloadQueued = false;
      this.dashQueued = false;
      this.pauseQueued = false;
      this.restartQueued = false;
      this.muteQueued = false;
      this.wiperStepQueue = 0;   // fine adjustment steps (±0.01)
      this.wiperJump = null;     // null | 0 | 0.5 | 1
      this.touchMove = { x: 0, y: 0, active: false };
      this.hasTouch = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
      this.autoAimTimer = 0;

      this._bindEvents();
    }

    _toCanvasCoords(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return { x: CONFIG.ARENA.cx, y: CONFIG.ARENA.cy };
      }
      const x = ((clientX - rect.left) / rect.width) * CONFIG.WIDTH;
      const y = ((clientY - rect.top) / rect.height) * CONFIG.HEIGHT;
      return {
        x: Utils.clamp(x, 0, CONFIG.WIDTH),
        y: Utils.clamp(y, 0, CONFIG.HEIGHT)
      };
    }

    _bindEvents() {
      window.addEventListener("keydown", (e) => {
        const code = e.code;
        if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Home", "End"].includes(code)) {
          e.preventDefault();
        }
        const firstPress = !this.keys.has(code);
        this.keys.add(code);

        // Allow key-repeat for fine potentiometer adjustment (±1% steps)
        if (code === "Minus" || code === "NumpadSubtract") {
          this.wiperStepQueue -= 1;
        } else if (code === "Equal" || code === "NumpadAdd") {
          this.wiperStepQueue += 1;
        }

        if (firstPress) {
          if (code === "Space" || code === "ShiftLeft" || code === "ShiftRight") {
            this.dashQueued = true;
          }
          if (code === "KeyE" || code === "KeyQ") {
            this.overloadQueued = true;
          }
          if (code === "KeyP" || code === "Escape") {
            this.pauseQueued = true;
          }
          if (code === "KeyR") {
            this.restartQueued = true;
          }
          if (code === "KeyM") {
            this.muteQueued = true;
          }
          if (code === "Digit0" || code === "Numpad0") {
            this.wiperJump = 0.5;
          } else if (code === "Home") {
            this.wiperJump = 0;
          } else if (code === "End") {
            this.wiperJump = 1;
          }
        }
      }, { passive: false });

      window.addEventListener("keyup", (e) => {
        this.keys.delete(e.code);
      });

      window.addEventListener("blur", () => {
        this.keys.clear();
        this.mouseDown = false;
      });

      this.canvas.addEventListener("mousemove", (e) => {
        const pos = this._toCanvasCoords(e.clientX, e.clientY);
        this.mouseX = pos.x;
        this.mouseY = pos.y;
      });

      this.canvas.addEventListener("mousedown", (e) => {
        const pos = this._toCanvasCoords(e.clientX, e.clientY);
        this.mouseX = pos.x;
        this.mouseY = pos.y;
        if (e.button === 0) this.mouseDown = true;
        if (e.button === 2) {
          this.rightClickQueued = true;
          this.overloadQueued = true;
        }
      });

      window.addEventListener("mouseup", (e) => {
        if (e.button === 0) this.mouseDown = false;
      });

      this.canvas.addEventListener("contextmenu", (e) => {
        e.preventDefault();
      });

      // Touch joystick & buttons
      const zone = document.getElementById("touchMoveZone");
      const knob = document.getElementById("touchKnob");
      if (zone && knob) {
        let stickId = null;
        const maxDist = 34;

        const updateStick = (touch) => {
          const rect = zone.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          let dx = touch.clientX - cx;
          let dy = touch.clientY - cy;
          const d = Math.hypot(dx, dy);
          if (d > maxDist) {
            dx = (dx / d) * maxDist;
            dy = (dy / d) * maxDist;
          }
          knob.style.transform = `translate(${dx}px, ${dy}px)`;
          this.touchMove.x = dx / maxDist;
          this.touchMove.y = dy / maxDist;
          this.touchMove.active = d > 6;
        };

        zone.addEventListener("touchstart", (e) => {
          e.preventDefault();
          const t = e.changedTouches[0];
          stickId = t.identifier;
          updateStick(t);
        }, { passive: false });

        zone.addEventListener("touchmove", (e) => {
          e.preventDefault();
          for (const t of e.changedTouches) {
            if (t.identifier === stickId) updateStick(t);
          }
        }, { passive: false });

        const resetStick = (e) => {
          for (const t of e.changedTouches) {
            if (t.identifier === stickId) {
              stickId = null;
              this.touchMove.x = 0;
              this.touchMove.y = 0;
              this.touchMove.active = false;
              knob.style.transform = "translate(0px, 0px)";
            }
          }
        };
        zone.addEventListener("touchend", resetStick);
        zone.addEventListener("touchcancel", resetStick);
      }

      const dashBtn = document.getElementById("touchDashBtn");
      const overloadBtn = document.getElementById("touchOverloadBtn");
      if (dashBtn) {
        dashBtn.addEventListener("touchstart", (e) => {
          e.preventDefault();
          this.dashQueued = true;
        }, { passive: false });
      }
      if (overloadBtn) {
        overloadBtn.addEventListener("touchstart", (e) => {
          e.preventDefault();
          this.overloadQueued = true;
        }, { passive: false });
      }
    }

    getMoveVector() {
      let x = 0;
      let y = 0;
      if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) y -= 1;
      if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) y += 1;
      if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) x -= 1;
      if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) x += 1;
      if (this.touchMove.active) {
        x += this.touchMove.x;
        y += this.touchMove.y;
      }
      const len = Math.hypot(x, y);
      if (len > 1) {
        x /= len;
        y /= len;
      }
      return { x, y };
    }

    consume(flag) {
      const val = this[flag];
      this[flag] = false;
      return val;
    }
  }

  /* ========================================================================
     7. PARTICLE SYSTEM — Sparks, dust plumes, shockwave rings, popups
     ======================================================================== */
  class ParticleSystem {
    constructor() {
      this.particles = [];
      this.rings = [];
      this.texts = [];
    }

    clear() {
      this.particles.length = 0;
      this.rings.length = 0;
      this.texts.length = 0;
    }

    spawnSpark(x, y, vx, vy, color, size = 3, life = 0.35, gravity = 0) {
      if (this.particles.length > 320) return;
      this.particles.push({ x, y, vx, vy, color, size, life, maxLife: life, gravity, kind: "spark" });
    }

    spawnDust(x, y, vx, vy, color = "rgba(232, 184, 114, 0.5)", size = 8, life = 0.45) {
      if (this.particles.length > 320) return;
      this.particles.push({ x, y, vx, vy, color, size, life, maxLife: life, gravity: -12, kind: "dust" });
    }

    burst(x, y, count, color, speedMin = 60, speedMax = 240, size = 3.2, life = 0.38) {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = Utils.rand(speedMin, speedMax);
        this.spawnSpark(
          x,
          y,
          Math.cos(angle) * spd,
          Math.sin(angle) * spd,
          color,
          Utils.rand(size * 0.65, size * 1.25),
          Utils.rand(life * 0.65, life * 1.25)
        );
      }
    }

    spawnRing(x, y, startR, endR, color, lineWidth = 4, life = 0.4) {
      this.rings.push({ x, y, r: startR, startR, endR, color, lineWidth, life, maxLife: life });
    }

    spawnText(x, y, text, color = "#fff2bf", size = 18, life = 0.85) {
      this.texts.push({ x, y, vy: -48, text, color, size, life, maxLife: life });
    }

    update(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === "spark") {
          p.vx *= 0.94;
          p.vy *= 0.94;
        } else {
          p.size += dt * 16;
          p.vx *= 0.92;
          p.vy *= 0.92;
        }
      }

      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.life -= dt;
        if (r.life <= 0) {
          this.rings.splice(i, 1);
          continue;
        }
        const t = 1 - r.life / r.maxLife;
        const ease = 1 - Math.pow(1 - t, 3);
        r.r = Utils.lerp(r.startR, r.endR, ease);
      }

      for (let i = this.texts.length - 1; i >= 0; i--) {
        const t = this.texts[i];
        t.life -= dt;
        if (t.life <= 0) {
          this.texts.splice(i, 1);
          continue;
        }
        t.y += t.vy * dt;
        t.vy *= 0.92;
      }
    }

    draw(ctx) {
      // Shockwave rings (single save/restore batch for 60 FPS)
      ctx.save();
      for (const r of this.rings) {
        const alpha = Utils.clamp(r.life / r.maxLife, 0, 1);
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = r.lineWidth * alpha;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Dust plumes (normal blend)
      ctx.save();
      for (const p of this.particles) {
        if (p.kind === "spark") continue;
        const alpha = Utils.clamp(p.life / p.maxLife, 0, 1);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Glowing electrical sparks (additive blend, velocity-aligned streaks)
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      for (const p of this.particles) {
        if (p.kind !== "spark") continue;
        const alpha = Utils.clamp(p.life / p.maxLife, 0, 1);
        const radius = p.size * (0.45 + alpha * 0.55);
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = radius * 1.4;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.032, p.y - p.vy * 0.032);
        ctx.stroke();

        // White-hot electrical core tip
        ctx.globalAlpha = alpha;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.9, radius * 0.55), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Floating text popups
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const t of this.texts) {
        const alpha = Utils.clamp(t.life / t.maxLife, 0, 1);
        const popScale = t.life > t.maxLife * 0.8 ? 1.2 : 1;
        ctx.globalAlpha = alpha;
        ctx.font = `700 ${Math.round(t.size * popScale)}px "Consolas", monospace`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = "rgba(18, 12, 18, 0.85)";
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
      }
      ctx.restore();
    }
  }

  /* ========================================================================
     8. LIGHTNING RENDERER — Procedural jagged plasma arcs
     ======================================================================== */
  const LightningRenderer = {
    buildPoints(ax, ay, bx, by, jitter, segments = 7) {
      const pts = [{ x: ax, y: ay }];
      const dx = bx - ax;
      const dy = by - ay;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      for (let i = 1; i < segments; i++) {
        const t = i / segments;
        const envelope = Math.sin(t * Math.PI);
        const offset = (Math.random() * 2 - 1) * jitter * envelope;
        pts.push({
          x: ax + dx * t + nx * offset,
          y: ay + dy * t + ny * offset
        });
      }
      pts.push({ x: bx, y: by });
      return pts;
    },

    strokePolyline(ctx, pts) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();
    },

    drawArc(ctx, ax, ay, bx, by, options = {}) {
      const {
        outerColor = "rgba(87, 240, 255, 0.28)",
        midColor = "#57f0ff",
        coreColor = "#f7ffff",
        width = 3,
        jitter = 18,
        segments = 8,
        strands = 2
      } = options;

      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      for (let s = 0; s < strands; s++) {
        const pts = this.buildPoints(ax, ay, bx, by, jitter * (s === 0 ? 1 : 1.45), segments);
        ctx.strokeStyle = outerColor;
        ctx.lineWidth = width * 4.2;
        this.strokePolyline(ctx, pts);

        ctx.strokeStyle = midColor;
        ctx.lineWidth = width * (s === 0 ? 1.65 : 0.9);
        this.strokePolyline(ctx, pts);

        if (s === 0) {
          ctx.strokeStyle = coreColor;
          ctx.lineWidth = Math.max(1.2, width * 0.6);
          this.strokePolyline(ctx, pts);
        }
      }
      ctx.restore();
    }
  };

  /* ========================================================================
     9. SECTOR MANAGER — 5 hand-crafted desert layouts + Endless scaling
     ======================================================================== */
  const SectorManager = {
    getDefinition(sectorNum) {
      const cx = CONFIG.ARENA.cx;
      const cy = CONFIG.ARENA.cy;

      const presets = [
        {
          name: "SILENT MONOLITH",
          sky: ["#161b30", "#4f323b", "#ba7444", "#ebb86e"],
          targetKills: 18,
          spawnInterval: 1.55,
          linkRange: 490,
          stormRate: 0,
          windEnabled: false,
          isTutorial: true,
          pool: ["scarab", "scarab", "scarab", "skimmer"],
          boss: false,
          obelisks: [
            { x: cx, y: cy - 165, glyph: 0 },
            { x: cx - 225, y: cy + 125, glyph: 1 },
            { x: cx + 225, y: cy + 125, glyph: 2 }
          ]
        },
        {
          name: "STORM OBELISKS",
          sky: ["#12162b", "#402642", "#9e4a3d", "#e39d52"],
          targetKills: 26,
          spawnInterval: 1.35,
          linkRange: 410,
          stormRate: 6.5,
          windEnabled: true,
          windMult: 1.55,
          sentrySpeedMult: 1.38,
          sentryRadiusBonus: 26,
          sentryAlertMult: 1.35,
          voltageToleranceKv: 1.2,
          pool: ["scarab", "scarab", "skimmer", "skimmer", "bastion"],
          boss: false,
          obelisks: [
            { x: cx, y: cy - 182, glyph: 0 },
            { x: cx + 295, y: cy, glyph: 1 },
            { x: cx, y: cy + 178, glyph: 2 },
            { x: cx - 295, y: cy, glyph: 3 }
          ]
        },
        {
          name: "SUNKEN MERIDIAN",
          sky: ["#151b31", "#4b2e47", "#b85c43", "#e69f5c"],
          targetKills: 34,
          spawnInterval: 1.2,
          linkRange: 390,
          stormRate: 5.5,
          pool: ["scarab", "skimmer", "skimmer", "bastion", "weaver"],
          boss: false,
          obelisks: SectorManager._polygon(cx, cy + 4, 5, 290, 200, -Math.PI / 2)
        },
        {
          name: "OBSIDIAN RING",
          sky: ["#101222", "#351e3e", "#873847", "#cf7249"],
          targetKills: 42,
          spawnInterval: 1.05,
          linkRange: 375,
          stormRate: 4.3,
          pool: ["scarab", "skimmer", "bastion", "bastion", "weaver", "weaver"],
          boss: false,
          obelisks: SectorManager._polygon(cx, cy + 2, 6, 330, 205, 0)
        },
        {
          name: "CROWN OF RA",
          sky: ["#1b1224", "#5c1f2e", "#be4d36", "#f4b961"],
          targetKills: 24,
          spawnInterval: 2.0,
          linkRange: 385,
          stormRate: 4.8,
          pool: ["scarab", "skimmer", "weaver"],
          boss: true,
          obelisks: SectorManager._polygon(cx, cy + 4, 6, 345, 208, Math.PI / 6)
        }
      ];

      if (sectorNum <= presets.length) {
        return { ...presets[sectorNum - 1], number: sectorNum, isEndless: false };
      }

      // Endless Ascension scaling beyond Sector 5
      const extra = sectorNum - presets.length;
      const isBoss = extra % 3 === 0;
      const count = extra % 2 === 0 ? 6 : 5;
      return {
        number: sectorNum,
        name: `ASCENSION ${Utils.toRoman(extra)}`,
        sky: ["#101324", "#3d2240", "#9e3f45", "#e8a556"],
        targetKills: isBoss ? 26 + extra * 3 : 36 + extra * 8,
        spawnInterval: Math.max(0.68, 1.08 - extra * 0.05),
        linkRange: count === 6 ? 375 : 400,
        stormRate: Math.max(2.9, 4.6 - extra * 0.25),
        pool: ["scarab", "skimmer", "skimmer", "bastion", "weaver", "weaver"],
        boss: isBoss,
        isEndless: true,
        obelisks: SectorManager._polygon(cx, cy + 4, count, 335, 204, extra * 0.35)
      };
    }

    _polygon(cx, cy, count, rx, ry, startAngle) {
      const list = [];
      for (let i = 0; i < count; i++) {
        const a = startAngle + (i / count) * Math.PI * 2;
        list.push({
          x: Math.round(cx + Math.cos(a) * rx),
          y: Math.round(cy + Math.sin(a) * ry),
          glyph: i % 4
        });
      }
      return list;
    }
  };

  /* ========================================================================
     10. ENTITIES — Obelisk, PlayerSkimmer, Projectile, Enemy, Shard, Hazard
     ======================================================================== */
  class Obelisk {
    constructor(x, y, glyphIndex, id) {
      this.id = id;
      this.x = x;
      this.y = y;
      this.glyphIndex = glyphIndex;
      this.radius = CONFIG.OBELISK.baseRadius;
      this.charge = 55; // start partially awakened so both twin motors power up right away
      this.charged = false;
      this.pulse = Math.random() * Math.PI * 2;
      this.flashTimer = 0;
      this.drainTimer = 0;
      this.linkedCount = 0;
    }

    getArcAnchor() {
      const floatLift = 58 + (this.charged ? 8 : this.charge * 0.05) + Math.sin(this.pulse * 2.2) * 3;
      return { x: this.x, y: this.y - floatLift };
    }

    addCharge(amount, audio, particles) {
      if (this.charge >= CONFIG.OBELISK.chargeMax) {
        this.flashTimer = Math.max(this.flashTimer, 0.09);
        return false;
      }
      const prev = this.charge;
      this.charge = Utils.clamp(this.charge + amount, 0, CONFIG.OBELISK.chargeMax);
      this.flashTimer = 0.14;
      if (amount > 2) audio.playChargeTick(this.charge / 100);
      if (prev < CONFIG.OBELISK.chargeMax && this.charge >= CONFIG.OBELISK.chargeMax) {
        this.charged = true;
        audio.playObeliskCharged();
        particles.spawnRing(this.x, this.y - 36, 14, 92, CONFIG.COLORS.voltCyan, 4, 0.45);
        particles.burst(this.x, this.y - 45, 18, CONFIG.COLORS.voltCyan, 70, 220, 3.2, 0.45);
        particles.spawnText(this.x, this.y - 98, "CHARGED!", CONFIG.COLORS.voltWhite, 15, 0.85);
        return true;
      }
      return false;
    }

    drainCharge(amount) {
      this.drainTimer = CONFIG.OBELISK.drainGrace;
      this.charge = Utils.clamp(this.charge - amount, 0, CONFIG.OBELISK.chargeMax);
      if (this.charge < 80) {
        this.charged = false;
      }
    }

    update(dt, activePlay) {
      this.pulse += dt * (this.charged ? 2.4 : 1.15);
      if (this.flashTimer > 0) this.flashTimer -= dt;
      if (this.drainTimer > 0) this.drainTimer -= dt;

      if (activePlay && this.drainTimer <= 0 && !this.charged) {
        this.charge = Utils.clamp(this.charge + CONFIG.OBELISK.passiveRate * dt, 0, CONFIG.OBELISK.chargeMax);
        if (this.charge >= CONFIG.OBELISK.chargeMax) {
          this.charged = true;
          return true; // newly charged passively
        }
      }
      return false;
    }

    draw(ctx, assets, overloadActive) {
      const ratio = this.charge / CONFIG.OBELISK.chargeMax;
      const anchor = this.getArcAnchor();

      ctx.save();

      // Ground rune circle + charge ring
      ctx.save();
      ctx.translate(this.x, this.y + 8);
      ctx.scale(1, 0.46);

      // Soft cast shadow
      const shadowGrad = ctx.createRadialGradient(14, 16, 8, 14, 16, 56);
      shadowGrad.addColorStop(0, "rgba(18, 10, 8, 0.55)");
      shadowGrad.addColorStop(1, "rgba(18, 10, 8, 0)");
      ctx.fillStyle = shadowGrad;
      ctx.beginPath();
      ctx.arc(14, 16, 56, 0, Math.PI * 2);
      ctx.fill();

      // Outer brass rune ring
      ctx.strokeStyle = this.drainTimer > 0
        ? "rgba(255, 94, 91, 0.7)"
        : this.charged
          ? "rgba(87, 240, 255, 0.75)"
          : "rgba(240, 186, 98, 0.34)";
      ctx.lineWidth = this.charged ? 4.5 : 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 48, 0, Math.PI * 2);
      ctx.stroke();

      // Progress arc around base
      ctx.strokeStyle = overloadActive
        ? "#fff7cc"
        : this.drainTimer > 0
          ? "#ff5e5b"
          : this.charged
            ? "#57f0ff"
            : "#f5be64";
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(0, 0, 40, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.stroke();

      // Aura glow on charged monolith
      if (this.charged || overloadActive) {
        const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 60);
        g.addColorStop(0, overloadActive ? "rgba(255, 244, 180, 0.55)" : "rgba(87, 240, 255, 0.4)");
        g.addColorStop(1, "rgba(87, 240, 255, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, 60, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Stone plinth base
      ctx.fillStyle = "#352119";
      ctx.strokeStyle = "#b57e46";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(this.x - 24, this.y + 4);
      ctx.lineTo(this.x + 24, this.y + 4);
      ctx.lineTo(this.x + 29, this.y + 13);
      ctx.lineTo(this.x - 29, this.y + 13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Obelisk main shaft (sunlit left face / shaded right face)
      const leftGrad = ctx.createLinearGradient(this.x - 18, this.y - 46, this.x, this.y + 4);
      leftGrad.addColorStop(0, "#f2c67c");
      leftGrad.addColorStop(1, "#a76c3a");
      ctx.fillStyle = leftGrad;
      ctx.beginPath();
      ctx.moveTo(this.x, this.y - 48);
      ctx.lineTo(this.x - 14, this.y - 44);
      ctx.lineTo(this.x - 20, this.y + 4);
      ctx.lineTo(this.x, this.y + 7);
      ctx.closePath();
      ctx.fill();

      const rightGrad = ctx.createLinearGradient(this.x, this.y - 46, this.x + 20, this.y + 4);
      rightGrad.addColorStop(0, "#6d4228");
      rightGrad.addColorStop(1, "#2f1b15");
      ctx.fillStyle = rightGrad;
      ctx.beginPath();
      ctx.moveTo(this.x, this.y - 48);
      ctx.lineTo(this.x + 14, this.y - 44);
      ctx.lineTo(this.x + 20, this.y + 4);
      ctx.lineTo(this.x, this.y + 7);
      ctx.closePath();
      ctx.fill();

      // Crisp edge bevel outline
      ctx.strokeStyle = this.flashTimer > 0
        ? "#fff7d6"
        : this.charged
          ? "rgba(87, 240, 255, 0.85)"
          : "rgba(38, 22, 16, 0.9)";
      ctx.lineWidth = this.flashTimer > 0 ? 2.4 : 1.5;
      ctx.beginPath();
      ctx.moveTo(this.x, this.y - 48);
      ctx.lineTo(this.x - 14, this.y - 44);
      ctx.lineTo(this.x - 20, this.y + 4);
      ctx.lineTo(this.x, this.y + 7);
      ctx.lineTo(this.x + 20, this.y + 4);
      ctx.lineTo(this.x + 14, this.y - 44);
      ctx.closePath();
      ctx.stroke();

      // Carved energy channel
      ctx.strokeStyle = this.charged ? "#57f0ff" : `rgba(87, 240, 255, ${0.22 + ratio * 0.65})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(this.x, this.y + 2);
      ctx.lineTo(this.x, this.y + 2 - ratio * 44);
      ctx.stroke();

      // Glyph emblem on face (SVG asset with procedural fallback)
      const glyph = assets.getGlyph(this.glyphIndex);
      const glyphSize = 20;
      const gy = this.y - 22;
      ctx.save();
      ctx.globalAlpha = 0.28 + ratio * 0.72;
      if (glyph && glyph.loaded) {
        ctx.drawImage(glyph.img, this.x - glyphSize / 2, gy - glyphSize / 2, glyphSize, glyphSize);
      } else {
        ctx.strokeStyle = this.charged ? "#fff7cc" : "#57f0ff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(this.x, gy - 8);
        ctx.lineTo(this.x + 7, gy);
        ctx.lineTo(this.x, gy + 8);
        ctx.lineTo(this.x - 7, gy);
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();

      // Floating glowing pyramidion capstone
      const capY = anchor.y;
      const capGlow = this.charged || overloadActive ? 1 : 0.28 + ratio * 0.7;
      const halo = ctx.createRadialGradient(this.x, capY, 2, this.x, capY, this.charged ? 34 : 20);
      halo.addColorStop(0, overloadActive ? "rgba(255,248,200,0.88)" : `rgba(87, 240, 255, ${capGlow * 0.68})`);
      halo.addColorStop(1, "rgba(87, 240, 255, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(this.x, capY, this.charged ? 34 : 20, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = overloadActive ? "#fff8d6" : this.charged ? "#e4feff" : "#f0cb88";
      ctx.beginPath();
      ctx.moveTo(this.x, capY - 14);
      ctx.lineTo(this.x - 12, capY + 6);
      ctx.lineTo(this.x, capY + 9);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = overloadActive ? "#ffe07a" : this.charged ? "#4be8ff" : "#8f5f35";
      ctx.beginPath();
      ctx.moveTo(this.x, capY - 14);
      ctx.lineTo(this.x + 12, capY + 6);
      ctx.lineTo(this.x, capY + 9);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }

  class PlayerSkimmer {
    constructor() {
      this.reset();
    }

    reset() {
      this.x = CONFIG.ARENA.cx;
      this.y = CONFIG.ARENA.cy + 14;
      this.vx = 0;
      this.vy = 0;
      this.angle = -Math.PI / 2;
      this.radius = CONFIG.PLAYER.radius;
      this.hull = CONFIG.PLAYER.maxHull;
      this.maxHull = CONFIG.PLAYER.maxHull;
      this.fireTimer = 0;
      this.dashTimer = 0;
      this.dashCooldown = 0;
      this.dashDirX = 0;
      this.dashDirY = -1;
      this.invulnTimer = 0;
      this.bob = 0;
      this.dustTimer = 0;
      this.afterimages = [];
    }

    startDash(moveVec) {
      if (this.dashCooldown > 0 || this.dashTimer > 0) return false;
      if (Math.hypot(moveVec.x, moveVec.y) > 0.1) {
        this.dashDirX = moveVec.x;
        this.dashDirY = moveVec.y;
      } else {
        this.dashDirX = Math.cos(this.angle);
        this.dashDirY = Math.sin(this.angle);
      }
      this.dashTimer = CONFIG.PLAYER.dashDuration;
      this.dashCooldown = CONFIG.PLAYER.dashCooldown;
      this.invulnTimer = Math.max(this.invulnTimer, CONFIG.PLAYER.dashDuration + 0.08);
      return true;
    }

    update(dt, moveVec, aimX, aimY, particles) {
      this.bob += dt * 7;
      if (this.fireTimer > 0) this.fireTimer -= dt;
      if (this.dashCooldown > 0) this.dashCooldown -= dt;
      if (this.invulnTimer > 0) this.invulnTimer -= dt;

      this.angle = Math.atan2(aimY - this.y, aimX - this.x);

      if (this.dashTimer > 0) {
        this.dashTimer -= dt;
        this.vx = this.dashDirX * CONFIG.PLAYER.dashSpeed;
        this.vy = this.dashDirY * CONFIG.PLAYER.dashSpeed;
        this.afterimages.push({ x: this.x, y: this.y, angle: this.angle, life: 0.22 });
        if (Math.random() < 0.7) {
          particles.spawnSpark(
            this.x + Utils.rand(-8, 8),
            this.y + Utils.rand(-8, 8),
            -this.vx * 0.12,
            -this.vy * 0.12,
            CONFIG.COLORS.voltCyan,
            3.2,
            0.22
          );
        }
      } else {
        this.vx += moveVec.x * CONFIG.PLAYER.accel * dt;
        this.vy += moveVec.y * CONFIG.PLAYER.accel * dt;
        const damp = Math.exp(-CONFIG.PLAYER.drag * dt);
        this.vx *= damp;
        this.vy *= damp;
        const spd = Math.hypot(this.vx, this.vy);
        if (spd > CONFIG.PLAYER.maxSpeed) {
          this.vx = (this.vx / spd) * CONFIG.PLAYER.maxSpeed;
          this.vy = (this.vy / spd) * CONFIG.PLAYER.maxSpeed;
        }
      }

      this.x = Utils.clamp(this.x + this.vx * dt, CONFIG.ARENA.left + 20, CONFIG.ARENA.right - 20);
      this.y = Utils.clamp(this.y + this.vy * dt, CONFIG.ARENA.top + 20, CONFIG.ARENA.bottom - 20);

      // Update dash afterimages
      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        this.afterimages[i].life -= dt;
        if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
      }

      // Sand wake dust when moving
      const speed = Math.hypot(this.vx, this.vy);
      this.dustTimer -= dt;
      if (speed > 65 && this.dustTimer <= 0) {
        this.dustTimer = 0.055;
        particles.spawnDust(
          this.x - this.vx * 0.04 + Utils.rand(-6, 6),
          this.y + 10 + Utils.rand(-3, 3),
          -this.vx * 0.12 + Utils.rand(-15, 15),
          -this.vy * 0.08 + Utils.rand(-10, 4),
          "rgba(232, 182, 114, 0.34)",
          Utils.rand(5, 9),
          0.38
        );
      }
    }

    draw(ctx) {
      // Afterimages during dash
      for (const a of this.afterimages) {
        ctx.save();
        ctx.globalAlpha = (a.life / 0.22) * 0.48;
        ctx.translate(a.x, a.y);
        ctx.rotate(a.angle);
        ctx.fillStyle = CONFIG.COLORS.voltCyan;
        ctx.beginPath();
        ctx.moveTo(20, 0);
        ctx.lineTo(-14, -12);
        ctx.lineTo(-8, 0);
        ctx.lineTo(-14, 12);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      const blink = this.invulnTimer > 0 && this.dashTimer <= 0 && Math.floor(this.invulnTimer * 18) % 2 === 0;
      if (blink) return;

      const hoverY = Math.sin(this.bob) * 2.2;

      ctx.save();
      // Hover shadow
      ctx.fillStyle = "rgba(18, 10, 8, 0.45)";
      ctx.beginPath();
      ctx.ellipse(this.x, this.y + 15, 16, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(this.x, this.y + hoverY);
      ctx.rotate(this.angle);

      // Engine glow
      const thruster = ctx.createRadialGradient(-16, 0, 1, -16, 0, 16);
      thruster.addColorStop(0, "#ffffff");
      thruster.addColorStop(0.4, "rgba(87, 240, 255, 0.85)");
      thruster.addColorStop(1, "rgba(87, 240, 255, 0)");
      ctx.fillStyle = thruster;
      ctx.beginPath();
      ctx.arc(-16, 0, 16, 0, Math.PI * 2);
      ctx.fill();

      // Skimmer wings (desert brass + obsidian)
      ctx.fillStyle = "#2d1d1b";
      ctx.strokeStyle = "#f2c67c";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(21, 0);
      ctx.lineTo(-12, -14);
      ctx.lineTo(-6, -4);
      ctx.lineTo(-15, 0);
      ctx.lineTo(-6, 4);
      ctx.lineTo(-12, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Bright brass nose trim
      ctx.fillStyle = "#f5cb78";
      ctx.beginPath();
      ctx.moveTo(21, 0);
      ctx.lineTo(2, -5.5);
      ctx.lineTo(6, 0);
      ctx.lineTo(2, 5.5);
      ctx.closePath();
      ctx.fill();

      // Electric core cockpit
      ctx.fillStyle = "#57f0ff";
      ctx.beginPath();
      ctx.ellipse(1, 0, 6.5, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(2.5, -1, 1.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  class Projectile {
    constructor(x, y, vx, vy, isPlayer, damage = 18, radius = 5.5) {
      this.x = x;
      this.y = y;
      this.vx = vx;
      this.vy = vy;
      this.isPlayer = isPlayer;
      this.damage = damage;
      this.radius = radius;
      this.life = isPlayer ? 1.15 : 3.2;
      this.dead = false;
    }

    update(dt) {
      this.life -= dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (
        this.life <= 0 ||
        this.x < -30 || this.x > CONFIG.WIDTH + 30 ||
        this.y < -30 || this.y > CONFIG.HEIGHT + 30
      ) {
        this.dead = true;
      }
    }

    draw(ctx) {
      ctx.save();
      if (this.isPlayer) {
        const angle = Math.atan2(this.vy, this.vx);
        ctx.translate(this.x, this.y);
        ctx.rotate(angle);
        ctx.fillStyle = "rgba(87, 240, 255, 0.35)";
        ctx.beginPath();
        ctx.ellipse(0, 0, 14, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#57f0ff";
        ctx.beginPath();
        ctx.ellipse(1, 0, 9, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.ellipse(3, 0, 5, 1.8, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "rgba(255, 94, 91, 0.35)";
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius + 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ff685c";
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff0d1";
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  class Enemy {
    constructor(kind, x, y, sectorScale = 1) {
      this.kind = kind;
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.dead = false;
      this.hitFlash = 0;
      this.phase = Math.random() * Math.PI * 2;
      this.fireTimer = Utils.rand(1.2, 2.5);
      this.summonTimer = 5.5;
      this.arcTick = 0;
      this.targetObelisk = null;

      if (kind === "scarab") {
        this.radius = 14;
        this.hp = Math.round(28 * sectorScale);
        this.maxHp = this.hp;
        this.speed = Utils.rand(148, 178) * Math.min(1.28, 0.96 + sectorScale * 0.05);
        this.score = 100;
        this.shards = 1;
      } else if (kind === "skimmer") {
        this.radius = 16;
        this.hp = Math.round(44 * sectorScale);
        this.maxHp = this.hp;
        this.speed = 128;
        this.score = 175;
        this.shards = 2;
      } else if (kind === "bastion") {
        this.radius = 24;
        this.hp = Math.round(130 * sectorScale);
        this.maxHp = this.hp;
        this.speed = 76;
        this.score = 320;
        this.shards = 3;
      } else if (kind === "weaver") {
        this.radius = 19;
        this.hp = Math.round(68 * sectorScale);
        this.maxHp = this.hp;
        this.speed = 112;
        this.score = 260;
        this.shards = 2;
      } else if (kind === "boss") {
        this.radius = 52;
        this.hp = Math.round(920 * sectorScale);
        this.maxHp = this.hp;
        this.speed = 86;
        this.score = 2500;
        this.shards = 12;
      }
    }

    damage(amount, particles, isArc = false) {
      if (this.dead) return false;
      // Bastions take bonus damage from Voltage Arcs!
      const mult = this.kind === "bastion" && isArc ? 1.55 : 1;
      this.hp -= amount * mult;
      this.hitFlash = 0.1;
      if (this.hp <= 0) {
        this.dead = true;
        return true;
      }
      if (!isArc && Math.random() < 0.45) {
        particles.spawnSpark(
          this.x + Utils.rand(-8, 8),
          this.y + Utils.rand(-8, 8),
          Utils.rand(-90, 90),
          Utils.rand(-90, 90),
          "#ffe09e",
          2.6,
          0.22
        );
      }
      return false;
    }

    update(dt, player, obelisks, projectiles, spawnCallback, particles) {
      this.phase += dt * 3.2;
      if (this.hitFlash > 0) this.hitFlash -= dt;
      if (this.arcTick > 0) this.arcTick -= dt;

      const dxP = player.x - this.x;
      const dyP = player.y - this.y;
      const dP = Math.hypot(dxP, dyP) || 1;

      if (this.kind === "scarab") {
        // Seek player with slight sinusoidal weave
        const angle = Math.atan2(dyP, dxP) + Math.sin(this.phase * 2.1) * 0.3;
        this.vx = Utils.lerp(this.vx, Math.cos(angle) * this.speed, dt * 4.5);
        this.vy = Utils.lerp(this.vy, Math.sin(angle) * this.speed, dt * 4.5);
      } else if (this.kind === "skimmer") {
        // Orbit around mid-range and fire ember bolts
        const desiredDist = 230;
        const dir = dP > desiredDist ? 1 : -0.4;
        const tx = (dxP / dP) * dir - (dyP / dP) * 0.72;
        const ty = (dyP / dP) * dir + (dxP / dP) * 0.72;
        this.vx = Utils.lerp(this.vx, tx * this.speed, dt * 3.2);
        this.vy = Utils.lerp(this.vy, ty * this.speed, dt * 3.2);

        this.fireTimer -= dt;
        if (this.fireTimer <= 0 && this.x > CONFIG.ARENA.left && this.x < CONFIG.ARENA.right) {
          this.fireTimer = Utils.rand(2.0, 2.9);
          const boltSpd = 230;
          projectiles.push(new Projectile(
            this.x,
            this.y,
            (dxP / dP) * boltSpd,
            (dyP / dP) * boltSpd,
            false,
            1,
            6
          ));
        }
      } else if (this.kind === "bastion") {
        // Heavy relentless march toward the player
        this.vx = Utils.lerp(this.vx, (dxP / dP) * this.speed, dt * 2.8);
        this.vy = Utils.lerp(this.vy, (dyP / dP) * this.speed, dt * 2.8);
      } else if (this.kind === "weaver") {
        // Prioritize highest-charge obelisk to drain its voltage
        let best = null;
        let bestCharge = -1;
        for (const ob of obelisks) {
          if (ob.charge > bestCharge) {
            bestCharge = ob.charge;
            best = ob;
          }
        }
        this.targetObelisk = best;
        if (best && best.charge > 12) {
          const dx = best.x - this.x;
          const dy = best.y - 42 - this.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d > 92) {
            this.vx = Utils.lerp(this.vx, (dx / d) * this.speed, dt * 3.6);
            this.vy = Utils.lerp(this.vy, (dy / d) * this.speed, dt * 3.6);
          } else {
            this.vx *= 0.85;
            this.vy *= 0.85;
            best.drainCharge(12.5 * dt);
            if (Math.random() < 0.25) {
              particles.spawnSpark(
                best.x + Utils.rand(-10, 10),
                best.y - 44,
                (this.x - best.x) * 1.4,
                (this.y - (best.y - 44)) * 1.4,
                CONFIG.COLORS.violet,
                2.5,
                0.28
              );
            }
          }
        } else {
          this.vx = Utils.lerp(this.vx, (dxP / dP) * this.speed * 0.8, dt * 3);
          this.vy = Utils.lerp(this.vy, (dyP / dP) * this.speed * 0.8, dt * 3);
        }
      } else if (this.kind === "boss") {
        // Storm Leviathan glides along an ancient figure-8 over the desert basin
        const targetX = CONFIG.ARENA.cx + Math.cos(this.phase * 0.24) * 340;
        const targetY = CONFIG.ARENA.cy - 20 + Math.sin(this.phase * 0.48) * 145;
        this.vx = (targetX - this.x) * 1.5;
        this.vy = (targetY - this.y) * 1.5;

        this.fireTimer -= dt;
        if (this.fireTimer <= 0) {
          const hpRatio = this.hp / this.maxHp;
          this.fireTimer = hpRatio < 0.45 ? 1.55 : 2.15;
          const count = hpRatio < 0.45 ? 9 : 6;
          const baseA = Math.atan2(dyP, dxP);
          for (let i = 0; i < count; i++) {
            const a = baseA + (i / count) * Math.PI * 2;
            projectiles.push(new Projectile(
              this.x + Math.cos(a) * 38,
              this.y + Math.sin(a) * 38,
              Math.cos(a) * 215,
              Math.sin(a) * 215,
              false,
              1,
              7.5
            ));
          }
        }

        this.summonTimer -= dt;
        if (this.summonTimer <= 0) {
          this.summonTimer = 6.2;
          spawnCallback("scarab", this.x - 54, this.y + 18);
          spawnCallback("scarab", this.x + 54, this.y + 18);
        }
      }

      this.x += this.vx * dt;
      this.y += this.vy * dt;

      if (this.kind !== "boss") {
        this.x = Utils.clamp(this.x, CONFIG.ARENA.left - 18, CONFIG.ARENA.right + 18);
        this.y = Utils.clamp(this.y, CONFIG.ARENA.top - 18, CONFIG.ARENA.bottom + 18);
      }
    }

    draw(ctx) {
      ctx.save();
      const flash = this.hitFlash > 0;

      // Ground contact shadow
      ctx.fillStyle = "rgba(18, 10, 8, 0.4)";
      ctx.beginPath();
      ctx.ellipse(this.x, this.y + this.radius * 0.85, this.radius * 0.9, this.radius * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();

      // Weaver drain tether drawn beneath body
      if (this.kind === "weaver" && this.targetObelisk && this.targetObelisk.charge > 12) {
        const d = Utils.dist(this.x, this.y, this.targetObelisk.x, this.targetObelisk.y - 42);
        if (d < 120) {
          LightningRenderer.drawArc(ctx, this.x, this.y, this.targetObelisk.x, this.targetObelisk.y - 48, {
            outerColor: "rgba(182, 108, 255, 0.25)",
            midColor: "#c86dff",
            coreColor: "#ffe6ff",
            width: 2.2,
            jitter: 10,
            segments: 6,
            strands: 1
          });
        }
      }

      ctx.translate(this.x, this.y);

      if (this.kind === "scarab") {
        const a = Math.atan2(this.vy, this.vx);
        ctx.rotate(a);
        ctx.fillStyle = flash ? "#fff6d6" : "#2f1b24";
        ctx.strokeStyle = flash ? "#ffffff" : "#ff6b57";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(15, 0);
        ctx.lineTo(4, -10);
        ctx.lineTo(-11, -8);
        ctx.lineTo(-14, 0);
        ctx.lineTo(-11, 8);
        ctx.lineTo(4, 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Glowing dorsal eye
        ctx.fillStyle = "#ff8559";
        ctx.beginPath();
        ctx.arc(3, 0, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.kind === "skimmer") {
        ctx.rotate(Math.atan2(this.vy, this.vx));
        ctx.fillStyle = flash ? "#fff6d6" : "#3a222b";
        ctx.strokeStyle = "#ffa552";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(19, 0);
        ctx.lineTo(-12, -13);
        ctx.lineTo(-6, 0);
        ctx.lineTo(-12, 13);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#ffd166";
        ctx.beginPath();
        ctx.arc(1, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.kind === "bastion") {
        ctx.rotate(Math.sin(this.phase * 0.4) * 0.08);
        ctx.fillStyle = flash ? "#fff6d6" : "#3a2824";
        ctx.strokeStyle = "#e09954";
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const r = this.radius;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Inner armored core
        ctx.fillStyle = "#ff685c";
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(87, 240, 255, 0.45)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, this.radius + 5, this.phase * 0.5, this.phase * 0.5 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (this.kind === "weaver") {
        const hover = Math.sin(this.phase * 1.8) * 3;
        ctx.translate(0, hover);
        ctx.fillStyle = flash ? "#fff6d6" : "#2b1636";
        ctx.strokeStyle = "#d27dff";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(0, -21);
        ctx.lineTo(15, 0);
        ctx.lineTo(0, 21);
        ctx.lineTo(-15, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#f2b6ff";
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.kind === "boss") {
        // Rotating ancient solar storm ring
        const glow = ctx.createRadialGradient(0, 0, 14, 0, 0, 84);
        glow.addColorStop(0, "rgba(255, 110, 82, 0.6)");
        glow.addColorStop(1, "rgba(255, 110, 82, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, 84, 0, Math.PI * 2);
        ctx.fill();

        // Outer spinning ring with 6 pylons
        ctx.save();
        ctx.rotate(this.phase * 0.45);
        ctx.strokeStyle = "#f0a957";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 48, 0, Math.PI * 2);
        ctx.stroke();

        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const px = Math.cos(a) * 52;
          const py = Math.sin(a) * 52;
          ctx.fillStyle = flash ? "#fff8d6" : "#2b171b";
          ctx.strokeStyle = "#ff6b57";
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(px, py, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();

        // Inner obsidian eye core
        ctx.fillStyle = flash ? "#ffffff" : "#231117";
        ctx.strokeStyle = "#ffe09e";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Burning iris
        ctx.fillStyle = "#ff4f4b";
        ctx.beginPath();
        ctx.ellipse(0, 0, 17, 11 + Math.sin(this.phase * 2) * 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff3b0";
        ctx.beginPath();
        ctx.ellipse(0, 0, 5, 9, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Micro HP bar for damaged non-boss enemies
      if (this.kind !== "boss" && this.hp < this.maxHp) {
        const w = this.radius * 1.9;
        const yOff = -this.radius - 10;
        ctx.fillStyle = "rgba(12, 8, 12, 0.72)";
        ctx.fillRect(-w / 2, yOff, w, 4);
        ctx.fillStyle = this.kind === "weaver" ? "#d27dff" : "#ff6b57";
        ctx.fillRect(-w / 2, yOff, w * Utils.clamp(this.hp / this.maxHp, 0, 1), 4);
      }

      ctx.restore();
    }
  }

  class VoltageShard {
    constructor(x, y) {
      this.x = x;
      this.y = y;
      const a = Math.random() * Math.PI * 2;
      const spd = Utils.rand(50, 130);
      this.vx = Math.cos(a) * spd;
      this.vy = Math.sin(a) * spd;
      this.life = 9.5;
      this.pulse = Math.random() * Math.PI * 2;
      this.dead = false;
    }

    update(dt, player) {
      this.life -= dt;
      this.pulse += dt * 7;
      if (this.life <= 0) {
        this.dead = true;
        return false;
      }
      const dx = player.x - this.x;
      const dy = player.y - this.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 165) {
        const pull = (1 - d / 165) * 900 + 260;
        this.vx += (dx / d) * pull * dt;
        this.vy += (dy / d) * pull * dt;
      } else {
        this.vx *= 0.92;
        this.vy *= 0.92;
      }
      this.x += this.vx * dt;
      this.y += this.vy * dt;

      if (d < player.radius + 14) {
        this.dead = true;
        return true;
      }
      return false;
    }

    draw(ctx) {
      const alpha = this.life < 2 ? Math.max(0.2, Math.sin(this.life * 14) * 0.5 + 0.5) : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(this.x, this.y + Math.sin(this.pulse) * 2.5);
      const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 14);
      glow.addColorStop(0, "rgba(87, 240, 255, 0.7)");
      glow.addColorStop(1, "rgba(87, 240, 255, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#57f0ff";
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(5.5, 0);
      ctx.lineTo(0, 8);
      ctx.lineTo(-5.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(0, -1, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  class StormHazard {
    constructor(x, y) {
      this.x = x;
      this.y = y;
      this.radius = 58;
      this.delay = 1.25;
      this.timer = this.delay;
      this.struck = false;
      this.strikeFade = 0.35;
      this.dead = false;
    }

    update(dt) {
      if (!this.struck) {
        this.timer -= dt;
        if (this.timer <= 0) {
          this.struck = true;
          return true; // strike now!
        }
      } else {
        this.strikeFade -= dt;
        if (this.strikeFade <= 0) this.dead = true;
      }
      return false;
    }

    draw(ctx) {
      ctx.save();
      if (!this.struck) {
        const t = 1 - this.timer / this.delay;
        ctx.strokeStyle = `rgba(255, 224, 150, ${0.35 + t * 0.65})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = `rgba(255, 110, 82, ${0.08 + t * 0.2})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius * t, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(87, 240, 255, ${0.5 + t * 0.5})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(this.x, this.y, Math.max(4, this.radius * (1 - t)), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const alpha = Utils.clamp(this.strikeFade / 0.35, 0, 1);
        ctx.globalAlpha = alpha;
        LightningRenderer.drawArc(ctx, this.x + Utils.rand(-18, 18), 0, this.x, this.y, {
          outerColor: "rgba(255, 240, 175, 0.35)",
          midColor: "#57f0ff",
          coreColor: "#ffffff",
          width: 4.2,
          jitter: 28,
          segments: 9,
          strands: 2
        });
        const flash = ctx.createRadialGradient(this.x, this.y, 4, this.x, this.y, this.radius * 1.15);
        flash.addColorStop(0, "rgba(255, 255, 240, 0.85)");
        flash.addColorStop(1, "rgba(87, 240, 255, 0)");
        ctx.fillStyle = flash;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius * 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /* ========================================================================
     11. BACKGROUND RENDERER — Desert Fantasy Sky, Sandstone Monolith Court,
         and Central Stone Walkway
     ======================================================================== */
  class BackgroundRenderer {
    constructor() {
      this.dustMotes = [];
      for (let i = 0; i < 48; i++) {
        this.dustMotes.push({
          x: Math.random() * CONFIG.WIDTH,
          y: Math.random() * CONFIG.HEIGHT,
          r: Utils.rand(1, 2.8),
          vx: Utils.rand(14, 42),
          vy: Utils.rand(-7, 6),
          alpha: Utils.rand(0.16, 0.54),
          gold: Math.random() < 0.72
        });
      }
      this.stars = [];
      for (let i = 0; i < 72; i++) {
        this.stars.push({
          x: Math.random() * CONFIG.WIDTH,
          y: Math.random() * 198,
          r: Utils.rand(0.7, 2.0),
          twinkle: Math.random() * Math.PI * 2
        });
      }
      this.sandStreaks = [];
      for (let i = 0; i < 6; i++) {
        this.sandStreaks.push({
          x: Math.random() * CONFIG.WIDTH,
          y: Utils.rand(255, 675),
          len: Utils.rand(160, 320),
          spd: Utils.rand(32, 68),
          alpha: Utils.rand(0.05, 0.11)
        });
      }
      // Brazier pillars framing the sandstone monolith court
      this.braziers = [
        { x: 112, y: 196 },
        { x: 1168, y: 196 },
        { x: 112, y: 586 },
        { x: 1168, y: 586 },
        { x: 522, y: 146 },
        { x: 758, y: 146 }
      ];
      // Deterministic cracks/sand drift accents on court flagstones
      this.courtPavers = [];
      for (let i = 0; i < 18; i++) {
        this.courtPavers.push({
          x: Utils.rand(160, 1120),
          y: Utils.rand(175, 605),
          w: Utils.rand(34, 72),
          h: Utils.rand(16, 30),
          alpha: Utils.rand(0.08, 0.18),
          dark: Math.random() < 0.5
        });
      }
      this.time = 0;
    }

    update(dt) {
      this.time += dt;
      for (const m of this.dustMotes) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.x > CONFIG.WIDTH + 10) m.x = -10;
        if (m.y < -10) m.y = CONFIG.HEIGHT + 10;
        if (m.y > CONFIG.HEIGHT + 10) m.y = -10;
      }
      for (const s of this.sandStreaks) {
        s.x += s.spd * dt;
        if (s.x - s.len > CONFIG.WIDTH) {
          s.x = -Utils.rand(60, 200);
          s.y = Utils.rand(255, 675);
        }
      }
    }

    draw(ctx, skyPalette) {
      const [c0, c1, c2, c3] = skyPalette || ["#1a1b30", "#65332f", "#c9743c", "#ecb264"];

      this._drawFantasySky(ctx, c0, c1, c2, c3);
      this._drawHorizonArchitecture(ctx, c1);
      this._drawDesertFloorAndDunes(ctx);
      this._drawSandstoneCourt(ctx);
      this._drawCentralStoneWalkway(ctx);
      this._drawSanctumMedallion(ctx);
      this._drawCourtBraziersAndPillars(ctx);
      this._drawForegroundAtmosphere(ctx);
    }

    _drawFantasySky(ctx, c0, c1, c2, c3) {
      const sky = ctx.createLinearGradient(0, 0, 0, 290);
      sky.addColorStop(0, c0);
      sky.addColorStop(0.42, c1);
      sky.addColorStop(0.78, c2);
      sky.addColorStop(1, c3);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, CONFIG.WIDTH, 305);

      // Soft fantasy celestial ribbons (warm gold & mystic teal wisps)
      ctx.save();
      const ribbonGrad = ctx.createLinearGradient(120, 40, 1160, 150);
      ribbonGrad.addColorStop(0, "rgba(87, 240, 255, 0)");
      ribbonGrad.addColorStop(0.32, "rgba(255, 212, 128, 0.11)");
      ribbonGrad.addColorStop(0.68, "rgba(87, 240, 255, 0.08)");
      ribbonGrad.addColorStop(1, "rgba(255, 212, 128, 0)");
      ctx.strokeStyle = ribbonGrad;
      ctx.lineWidth = 26;
      ctx.beginPath();
      ctx.moveTo(80, 112);
      ctx.bezierCurveTo(
        390, 38 + Math.sin(this.time * 0.25) * 14,
        890, 165 + Math.cos(this.time * 0.22) * 14,
        1210, 68
      );
      ctx.stroke();
      ctx.restore();

      // Twinkling desert night stars
      ctx.save();
      for (const s of this.stars) {
        const a = 0.22 + (Math.sin(this.time * 1.9 + s.twinkle) * 0.5 + 0.5) * 0.62;
        ctx.fillStyle = `rgba(255, 242, 208, ${a})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Distant crescent desert moon (fantasy dual-sky feel)
      ctx.save();
      ctx.translate(215, 76);
      const mGlow = ctx.createRadialGradient(0, 0, 8, 0, 0, 44);
      mGlow.addColorStop(0, "rgba(255, 232, 178, 0.45)");
      mGlow.addColorStop(1, "rgba(255, 232, 178, 0)");
      ctx.fillStyle = mGlow;
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffe8b8";
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c0;
      ctx.beginPath();
      ctx.arc(7, -4, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Radiant Solar Eclipse Sun & rotating golden astrolabe rings
      const sx = 640;
      const sy = 144;
      const sunHalo = ctx.createRadialGradient(sx, sy, 26, sx, sy, 225);
      sunHalo.addColorStop(0, "rgba(255, 236, 170, 0.78)");
      sunHalo.addColorStop(0.35, "rgba(244, 160, 74, 0.34)");
      sunHalo.addColorStop(0.7, "rgba(210, 102, 52, 0.11)");
      sunHalo.addColorStop(1, "rgba(240, 150, 72, 0)");
      ctx.fillStyle = sunHalo;
      ctx.beginPath();
      ctx.arc(sx, sy, 225, 0, Math.PI * 2);
      ctx.fill();

      // Soft sunbeam rays descending onto the monolith court
      ctx.save();
      ctx.translate(sx, sy);
      for (let i = -3; i <= 3; i++) {
        ctx.save();
        ctx.rotate(i * 0.24 + Math.sin(this.time * 0.22 + i) * 0.025);
        const ray = ctx.createLinearGradient(0, 42, 0, 260);
        ray.addColorStop(0, "rgba(255, 234, 168, 0.16)");
        ray.addColorStop(1, "rgba(255, 210, 120, 0)");
        ctx.fillStyle = ray;
        ctx.beginPath();
        ctx.moveTo(-10, 44);
        ctx.lineTo(10, 44);
        ctx.lineTo(36, 265);
        ctx.lineTo(-36, 265);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Rotating astrolabe geometry
      ctx.strokeStyle = "rgba(255, 224, 150, 0.28)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 96, 0, Math.PI * 2);
      ctx.stroke();

      ctx.rotate(this.time * 0.07);
      ctx.setLineDash([8, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, 118, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Eclipse disc
      ctx.fillStyle = "#ffebb4";
      ctx.beginPath();
      ctx.arc(sx, sy, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.arc(sx + 2, sy - 1, 39, 0, Math.PI * 2);
      ctx.fill();

      // Subtle floating fantasy sun-shards orbiting the horizon
      const shards = [
        { x: 430, y: 118, s: 12, off: 0 },
        { x: 850, y: 112, s: 14, off: 2.1 },
        { x: 1030, y: 86, s: 9, off: 4.0 }
      ];
      for (const sh of shards) {
        const fy = sh.y + Math.sin(this.time * 1.1 + sh.off) * 7;
        ctx.save();
        ctx.translate(sh.x, fy);
        ctx.fillStyle = "rgba(64, 34, 36, 0.86)";
        ctx.strokeStyle = "rgba(255, 214, 118, 0.48)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, -sh.s * 1.5);
        ctx.lineTo(sh.s * 0.55, 0);
        ctx.lineTo(0, sh.s * 1.1);
        ctx.lineTo(-sh.s * 0.55, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Faint cyan-gold core
        ctx.fillStyle = "rgba(255, 224, 130, 0.7)";
        ctx.fillRect(-1.5, -sh.s * 0.55, 3, sh.s * 0.8);
        ctx.restore();
      }
    }

    _drawHorizonArchitecture(ctx) {
      // Distant mesa plateaus
      ctx.fillStyle = "#361e22";
      ctx.beginPath();
      ctx.moveTo(0, 228);
      ctx.lineTo(0, 168);
      ctx.lineTo(75, 162);
      ctx.lineTo(106, 198);
      ctx.lineTo(128, 228);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(1140, 228);
      ctx.lineTo(1168, 174);
      ctx.lineTo(1228, 162);
      ctx.lineTo(CONFIG.WIDTH, 166);
      ctx.lineTo(CONFIG.WIDTH, 228);
      ctx.closePath();
      ctx.fill();

      // Distant silhouetted pyramids (warm sunset edge light)
      this._drawPyramid(ctx, 185, 228, 168, 94);
      this._drawPyramid(ctx, 318, 228, 102, 60);
      this._drawPyramid(ctx, 1025, 228, 194, 110);
      this._drawPyramid(ctx, 882, 228, 92, 54);

      // Distant ruined sandstone temple gate framing the walkway vanish point
      ctx.save();
      ctx.fillStyle = "#472524";
      // Left & right temple pylons
      ctx.beginPath();
      ctx.moveTo(525, 228);
      ctx.lineTo(542, 160);
      ctx.lineTo(582, 160);
      ctx.lineTo(594, 228);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(686, 228);
      ctx.lineTo(698, 160);
      ctx.lineTo(738, 160);
      ctx.lineTo(755, 228);
      ctx.closePath();
      ctx.fill();

      // Sunlit pylon edge trim
      ctx.strokeStyle = "rgba(255, 212, 130, 0.25)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(542, 160);
      ctx.lineTo(582, 160);
      ctx.moveTo(698, 160);
      ctx.lineTo(738, 160);
      ctx.stroke();

      // Distant ruined colonnade arches flanking the gate
      for (const ax of [410, 466, 814, 870]) {
        ctx.fillStyle = "#4c2824";
        ctx.fillRect(ax - 7, 182, 14, 46);
        ctx.fillRect(ax - 11, 178, 22, 6);
      }

      // Far dune ridge
      ctx.fillStyle = "#77412b";
      ctx.beginPath();
      ctx.moveTo(0, 238);
      ctx.quadraticCurveTo(210, 198, 465, 226);
      ctx.quadraticCurveTo(640, 240, 815, 222);
      ctx.quadraticCurveTo(1060, 194, CONFIG.WIDTH, 226);
      ctx.lineTo(CONFIG.WIDTH, 320);
      ctx.lineTo(0, 320);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    _drawDesertFloorAndDunes(ctx) {
      // Sweeping desert floor beneath the court
      const sandGrad = ctx.createLinearGradient(0, 215, 0, CONFIG.HEIGHT);
      sandGrad.addColorStop(0, "#bd7c44");
      sandGrad.addColorStop(0.28, "#a26132");
      sandGrad.addColorStop(0.75, "#744023");
      sandGrad.addColorStop(1, "#412216");
      ctx.fillStyle = sandGrad;
      ctx.fillRect(0, 215, CONFIG.WIDTH, CONFIG.HEIGHT - 215);

      // Gentle dune ripples on outer sands
      ctx.save();
      ctx.strokeStyle = "rgba(255, 214, 146, 0.14)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const y = 246 + i * 78;
        ctx.beginPath();
        ctx.moveTo(-20, y);
        ctx.bezierCurveTo(320, y - 34, 840, y + 36, CONFIG.WIDTH + 20, y - 10);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawSandstoneCourt(ctx) {
      const x = CONFIG.ARENA.left;
      const y = CONFIG.ARENA.top;
      const w = CONFIG.ARENA.right - CONFIG.ARENA.left;
      const h = CONFIG.ARENA.bottom - CONFIG.ARENA.top;
      const r = 22;

      // Cast drop shadow around the raised court perimeter
      ctx.save();
      ctx.fillStyle = "rgba(22, 10, 8, 0.42)";
      this._roundRect(ctx, x - 14, y - 8, w + 28, h + 28, r + 8);
      ctx.fill();

      // Outer stepped sandstone curbing
      const rimGrad = ctx.createLinearGradient(0, y - 12, 0, y + h + 14);
      rimGrad.addColorStop(0, "#d79e5e");
      rimGrad.addColorStop(0.45, "#a66d3c");
      rimGrad.addColorStop(1, "#583320");
      ctx.fillStyle = rimGrad;
      this._roundRect(ctx, x - 12, y - 10, w + 24, h + 22, r + 6);
      ctx.fill();

      // Inner paved sandstone courtyard deck
      const courtGrad = ctx.createRadialGradient(
        CONFIG.ARENA.cx, CONFIG.ARENA.cy - 20, 60,
        CONFIG.ARENA.cx, CONFIG.ARENA.cy, 620
      );
      courtGrad.addColorStop(0, "#b97f4a");
      courtGrad.addColorStop(0.5, "#9c6336");
      courtGrad.addColorStop(1, "#6f4124");
      ctx.fillStyle = courtGrad;
      this._roundRect(ctx, x, y, w, h, r);
      ctx.fill();

      // Subtle clipped sandstone flagstone grid inside the court
      ctx.save();
      this._roundRect(ctx, x, y, w, h, r);
      ctx.clip();

      ctx.strokeStyle = "rgba(42, 22, 14, 0.24)";
      ctx.lineWidth = 1.4;
      const tileW = 82;
      const tileH = 54;
      for (let row = 0; row <= Math.ceil(h / tileH); row++) {
        const ty = y + row * tileH;
        ctx.beginPath();
        ctx.moveTo(x, ty);
        ctx.lineTo(x + w, ty);
        ctx.stroke();

        const offset = (row % 2) * (tileW * 0.5);
        for (let col = -1; col <= Math.ceil(w / tileW); col++) {
          const tx = x + col * tileW + offset;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(tx, ty + tileH);
          ctx.stroke();
        }
      }

      // Scattered weathered sandstone slabs for organic texture
      for (const p of this.courtPavers) {
        ctx.fillStyle = p.dark
          ? `rgba(48, 25, 16, ${p.alpha})`
          : `rgba(255, 222, 158, ${p.alpha})`;
        ctx.fillRect(p.x, p.y, p.w, p.h);
      }

      // East-West ceremonial stone causeway wings meeting the central walkway
      const wingY = CONFIG.ARENA.cy - 26;
      const wingH = 52;
      const wingGrad = ctx.createLinearGradient(0, wingY, 0, wingY + wingH);
      wingGrad.addColorStop(0, "rgba(232, 184, 118, 0.34)");
      wingGrad.addColorStop(0.5, "rgba(205, 148, 86, 0.24)");
      wingGrad.addColorStop(1, "rgba(116, 68, 36, 0.34)");
      ctx.fillStyle = wingGrad;
      ctx.fillRect(x, wingY, w, wingH);

      ctx.strokeStyle = "rgba(255, 214, 134, 0.24)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, wingY);
      ctx.lineTo(x + w, wingY);
      ctx.moveTo(x, wingY + wingH);
      ctx.lineTo(x + w, wingY + wingH);
      ctx.stroke();

      // Subtle golden sand drifts creeping gently over the court corners
      const drifts = [
        { cx: x + 40, cy: y + 18, rx: 140, ry: 48 },
        { cx: x + w - 40, cy: y + 20, rx: 150, ry: 52 },
        { cx: x + 28, cy: y + h - 8, rx: 165, ry: 54 },
        { cx: x + w - 24, cy: y + h - 10, rx: 155, ry: 50 }
      ];
      for (const d of drifts) {
        const dg = ctx.createRadialGradient(d.cx, d.cy, 8, d.cx, d.cy, d.rx);
        dg.addColorStop(0, "rgba(232, 178, 108, 0.42)");
        dg.addColorStop(1, "rgba(232, 178, 108, 0)");
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.ellipse(d.cx, d.cy, d.rx, d.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Recessed carved golden-brass inlay border around court
      ctx.strokeStyle = "rgba(255, 216, 128, 0.38)";
      ctx.lineWidth = 2;
      this._roundRect(ctx, x, y, w, h, r);
      ctx.stroke();

      ctx.strokeStyle = "rgba(62, 34, 20, 0.65)";
      ctx.lineWidth = 2;
      this._roundRect(ctx, x - 12, y - 10, w + 24, h + 22, r + 6);
      ctx.stroke();
      ctx.restore();
    }

    _drawCentralStoneWalkway(ctx) {
      const cx = CONFIG.ARENA.cx;
      const topY = CONFIG.ARENA.top;
      const botY = CONFIG.ARENA.bottom;
      const topHalf = 48;
      const botHalf = 92;

      ctx.save();

      // Outer curb shadow
      ctx.fillStyle = "rgba(28, 14, 10, 0.38)";
      ctx.beginPath();
      ctx.moveTo(cx - topHalf - 10, topY);
      ctx.lineTo(cx + topHalf + 10, topY);
      ctx.lineTo(cx + botHalf + 14, botY);
      ctx.lineTo(cx - botHalf - 14, botY);
      ctx.closePath();
      ctx.fill();

      // Sunlit raised sandstone walkway curb frame
      const curbGrad = ctx.createLinearGradient(cx - botHalf, 0, cx + botHalf, 0);
      curbGrad.addColorStop(0, "#6d4026");
      curbGrad.addColorStop(0.15, "#e2ad68");
      curbGrad.addColorStop(0.5, "#c58749");
      curbGrad.addColorStop(0.85, "#b3733b");
      curbGrad.addColorStop(1, "#4e2b1a");
      ctx.fillStyle = curbGrad;
      ctx.beginPath();
      ctx.moveTo(cx - topHalf - 6, topY);
      ctx.lineTo(cx + topHalf + 6, topY);
      ctx.lineTo(cx + botHalf + 10, botY);
      ctx.lineTo(cx - botHalf - 10, botY);
      ctx.closePath();
      ctx.fill();

      // Main perspective stone flagstone walkway body
      const walkGrad = ctx.createLinearGradient(0, topY, 0, botY);
      walkGrad.addColorStop(0, "#e5b371");
      walkGrad.addColorStop(0.35, "#cc9152");
      walkGrad.addColorStop(0.75, "#a96e3c");
      walkGrad.addColorStop(1, "#87522b");
      ctx.fillStyle = walkGrad;
      ctx.beginPath();
      ctx.moveTo(cx - topHalf + 4, topY);
      ctx.lineTo(cx + topHalf - 4, topY);
      ctx.lineTo(cx + botHalf - 4, botY);
      ctx.lineTo(cx - botHalf + 4, botY);
      ctx.closePath();
      ctx.fill();

      // Individual perspective stone slabs + carved mortar lines
      const rows = 14;
      for (let i = 0; i < rows; i++) {
        // Non-linear t gives authentic gentle depth compression
        const t0 = Math.pow(i / rows, 1.18);
        const t1 = Math.pow((i + 1) / rows, 1.18);
        const y0 = Utils.lerp(topY, botY, t0);
        const y1 = Utils.lerp(topY, botY, t1);
        const hw0 = Utils.lerp(topHalf - 5, botHalf - 5, t0);
        const hw1 = Utils.lerp(topHalf - 5, botHalf - 5, t1);

        // Alternating subtle stone tone per slab
        ctx.fillStyle = i % 2 === 0 ? "rgba(255, 228, 172, 0.12)" : "rgba(62, 32, 18, 0.12)";
        ctx.beginPath();
        ctx.moveTo(cx - hw0, y0);
        ctx.lineTo(cx + hw0, y0);
        ctx.lineTo(cx + hw1, y1);
        ctx.lineTo(cx - hw1, y1);
        ctx.closePath();
        ctx.fill();

        // Mortar joint & sunlit lip highlight
        ctx.strokeStyle = "rgba(48, 24, 14, 0.44)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx - hw0, y0);
        ctx.lineTo(cx + hw0, y0);
        ctx.stroke();

        ctx.strokeStyle = "rgba(255, 228, 170, 0.22)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - hw0, y0 + 1.5);
        ctx.lineTo(cx + hw0, y0 + 1.5);
        ctx.stroke();

        // Staggered center slab seam
        if (i % 2 === 0) {
          ctx.strokeStyle = "rgba(48, 24, 14, 0.28)";
          ctx.beginPath();
          ctx.moveTo(cx, y0);
          ctx.lineTo(cx, y1);
          ctx.stroke();
        } else {
          ctx.strokeStyle = "rgba(48, 24, 14, 0.24)";
          ctx.beginPath();
          ctx.moveTo(cx - hw0 * 0.48, y0);
          ctx.lineTo(cx - hw1 * 0.48, y1);
          ctx.moveTo(cx + hw0 * 0.48, y0);
          ctx.lineTo(cx + hw1 * 0.48, y1);
          ctx.stroke();
        }

        // Gently pulsing carved golden rune chevrons down the walkway center
        const pulse = 0.24 + (Math.sin(this.time * 2.4 - i * 0.65) * 0.5 + 0.5) * 0.42;
        if (i % 2 === 1) {
          const ym = (y0 + y1) / 2;
          const cw = Utils.lerp(12, 22, (t0 + t1) / 2);
          ctx.strokeStyle = `rgba(255, 224, 128, ${pulse})`;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(cx - cw, ym - 4);
          ctx.lineTo(cx, ym + 4);
          ctx.lineTo(cx + cw, ym - 4);
          ctx.stroke();
        }
      }

      // Golden inlay runner strips along the walkway edges
      ctx.strokeStyle = "rgba(255, 218, 122, 0.52)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - topHalf + 6, topY);
      ctx.lineTo(cx - botHalf + 6, botY);
      ctx.moveTo(cx + topHalf - 6, topY);
      ctx.lineTo(cx + botHalf - 6, botY);
      ctx.stroke();

      // Subtle glowing center energy vein along the stone seam
      const veinPulse = 0.18 + Math.sin(this.time * 2.0) * 0.08;
      ctx.strokeStyle = `rgba(87, 240, 255, ${veinPulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx, botY);
      ctx.stroke();

      // Foreground sandstone threshold stairs below the court
      for (let s = 0; s < 3; s++) {
        const sy = botY + 8 + s * 10;
        const shw = botHalf + 8 + s * 14;
        ctx.fillStyle = s === 0 ? "#8a5630" : s === 1 ? "#6c4023" : "#4f2d1a";
        ctx.strokeStyle = "rgba(255, 212, 136, 0.2)";
        ctx.lineWidth = 1;
        ctx.fillRect(cx - shw, sy, shw * 2, 8);
        ctx.strokeRect(cx - shw, sy, shw * 2, 8);
      }

      ctx.restore();
    }

    _drawSanctumMedallion(ctx) {
      ctx.save();
      ctx.translate(CONFIG.ARENA.cx, CONFIG.ARENA.cy + 4);
      ctx.scale(1, 0.54);

      // Outer sunken stone ring
      ctx.fillStyle = "rgba(74, 42, 24, 0.42)";
      ctx.beginPath();
      ctx.arc(0, 0, 368, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 218, 146, 0.26)";
      ctx.lineWidth = 4;
      ctx.stroke();

      // Inner mosaic dais directly on the walkway intersection
      const dais = ctx.createRadialGradient(0, 0, 14, 0, 0, 132);
      dais.addColorStop(0, "rgba(255, 224, 134, 0.34)");
      dais.addColorStop(0.55, "rgba(182, 122, 62, 0.45)");
      dais.addColorStop(1, "rgba(86, 48, 26, 0.15)");
      ctx.fillStyle = dais;
      ctx.beginPath();
      ctx.arc(0, 0, 132, 0, Math.PI * 2);
      ctx.fill();

      // Compass brass rings
      ctx.strokeStyle = "rgba(255, 220, 136, 0.48)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 232, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "rgba(87, 240, 255, 0.22)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 122, 0, Math.PI * 2);
      ctx.stroke();

      // 8-point carved solar star mosaic
      ctx.strokeStyle = "rgba(255, 224, 146, 0.28)";
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 34, Math.sin(a) * 34);
        ctx.lineTo(Math.cos(a) * 365, Math.sin(a) * 365);
        ctx.stroke();
      }

      // Slowly rotating golden rune seal at heart of the court
      ctx.rotate(this.time * 0.16);
      ctx.strokeStyle = "rgba(255, 218, 120, 0.42)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const r = 74;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.stroke();

      // Soft pulsing center core
      const coreGlow = 0.26 + Math.sin(this.time * 2.5) * 0.12;
      ctx.fillStyle = `rgba(255, 232, 152, ${coreGlow})`;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _drawCourtBraziersAndPillars(ctx) {
      for (let i = 0; i < this.braziers.length; i++) {
        const b = this.braziers[i];
        const flicker = Math.sin(this.time * 9 + i * 2.3) * 0.14 + Math.cos(this.time * 13 + i) * 0.08;

        ctx.save();
        // Warm firelight pool on sandstone
        const pool = ctx.createRadialGradient(b.x, b.y, 4, b.x, b.y, 78 + flicker * 14);
        pool.addColorStop(0, "rgba(255, 198, 92, 0.34)");
        pool.addColorStop(0.5, "rgba(235, 128, 42, 0.12)");
        pool.addColorStop(1, "rgba(235, 128, 42, 0)");
        ctx.fillStyle = pool;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 78 + flicker * 14, 0, Math.PI * 2);
        ctx.fill();

        // Sandstone plinth base
        ctx.fillStyle = "#3f2419";
        ctx.strokeStyle = "#d9a25e";
        ctx.lineWidth = 1.4;
        ctx.fillRect(b.x - 13, b.y - 4, 26, 16);
        ctx.strokeRect(b.x - 13, b.y - 4, 26, 16);

        // Bronze fire bowl
        ctx.fillStyle = "#5c3420";
        ctx.beginPath();
        ctx.moveTo(b.x - 14, b.y - 4);
        ctx.lineTo(b.x + 14, b.y - 4);
        ctx.lineTo(b.x + 10, b.y + 4);
        ctx.lineTo(b.x - 10, b.y + 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Flickering golden flame
        const fh = 15 + flicker * 8;
        ctx.fillStyle = "#ff9d3b";
        ctx.beginPath();
        ctx.moveTo(b.x - 8, b.y - 4);
        ctx.quadraticCurveTo(b.x, b.y - 4 - fh * 1.4, b.x + 8, b.y - 4);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#fff1b0";
        ctx.beginPath();
        ctx.moveTo(b.x - 4, b.y - 4);
        ctx.quadraticCurveTo(b.x, b.y - 4 - fh * 0.9, b.x + 4, b.y - 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    _drawForegroundAtmosphere(ctx) {
      // Translucent wind-blown desert sand veils
      ctx.save();
      for (const s of this.sandStreaks) {
        const g = ctx.createLinearGradient(s.x - s.len, s.y, s.x, s.y);
        g.addColorStop(0, "rgba(255, 214, 146, 0)");
        g.addColorStop(0.5, `rgba(255, 214, 146, ${s.alpha})`);
        g.addColorStop(1, "rgba(255, 214, 146, 0)");
        ctx.strokeStyle = g;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(s.x - s.len, s.y);
        ctx.quadraticCurveTo(s.x - s.len * 0.5, s.y - 8, s.x, s.y);
        ctx.stroke();
      }
      ctx.restore();

      // Drifting golden dust motes
      ctx.save();
      for (const m of this.dustMotes) {
        ctx.fillStyle = m.gold
          ? `rgba(255, 224, 148, ${m.alpha})`
          : `rgba(87, 240, 255, ${m.alpha * 0.55})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Soft warm-obsidian vignette framing
      const vig = ctx.createRadialGradient(
        CONFIG.WIDTH / 2,
        CONFIG.HEIGHT / 2,
        355,
        CONFIG.WIDTH / 2,
        CONFIG.HEIGHT / 2,
        800
      );
      vig.addColorStop(0, "rgba(0, 0, 0, 0)");
      vig.addColorStop(1, "rgba(18, 8, 12, 0.58)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);
    }

    _roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }

    _drawPyramid(ctx, cx, baseY, width, height) {
      ctx.beginPath();
      ctx.moveTo(cx, baseY - height);
      ctx.lineTo(cx - width / 2, baseY);
      ctx.lineTo(cx + width / 2, baseY);
      ctx.closePath();
      ctx.fill();

      // Moonlit edge highlight
      ctx.fillStyle = "rgba(255, 208, 132, 0.12)";
      ctx.beginPath();
      ctx.moveTo(cx, baseY - height);
      ctx.lineTo(cx - width / 2, baseY);
      ctx.lineTo(cx - width * 0.08, baseY);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#3f2224";
    }
  }

  /* ========================================================================
     11b. POTENTIOMETER DIVIDER — Exact Voltage Division & Glowing Wiper
     ======================================================================== */
  class PotentiometerDivider {
    constructor(canvas, totalKOhm = 10, onChange = null) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext("2d") : null;
      this.onChange = typeof onChange === "function" ? onChange : null;
      this.totalKOhm = totalKOhm; // R_total = 10.00 kΩ (10,000 Ω)
      this.alpha = 0.55;          // Wiper tap ratio: 0.00 (GND) .. 1.00 (+Vin)
      this.dragging = false;
      this.hovering = false;
      this.clampedEdge = 0;       // -1 = hit GND stop, +1 = hit +Vin stop, 0 = free
      this.edgeFlash = 0;
      this.sparks = [];
      this.flowOffset = 0;
      this.prevAlpha = this.alpha;
      this.wiperSpeed = 0;
      this.noiseLevel = 0;        // 0..1 acoustic signature from fast wiper drags

      // Track geometry inside logical 380x44 canvas (with end-stop bumper clearance)
      this.leftX = 40;
      this.rightX = 340;
      this.railY = 23;

      // Exact live calculated outputs
      this.r1KOhm = 5.0; // Upper resistor: Wiper -> +Vin
      this.r2KOhm = 5.0; // Lower resistor: GND -> Wiper
      this.vInKv = 0.0;
      this.vOutKv = 0.0;
      this.currentA = 0.0;
      this.powerKw = 0.0;
      this.mode = "optimal"; // low | optimal | overdrive

      if (this.canvas) {
        this._bindEvents();
      }
      this.recalculate(0);
    }

    static formatResistance(kOhm) {
      const clamped = Math.max(0, kOhm);
      if (clamped < 1.0) {
        return `${Math.round(clamped * 1000)} \u03A9`;
      }
      return `${clamped.toFixed(2)} k\u03A9`;
    }

    _toLocalX(clientX) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0) return this.leftX;
      return ((clientX - rect.left) / rect.width) * this.canvas.width;
    }

    _setAlphaFromClientX(clientX) {
      const lx = this._toLocalX(clientX);
      const raw = (lx - this.leftX) / (this.rightX - this.leftX);
      if (raw <= 0) {
        this.clampedEdge = -1;
        this.edgeFlash = 0.25;
      } else if (raw >= 1) {
        this.clampedEdge = 1;
        this.edgeFlash = 0.25;
      } else {
        this.clampedEdge = 0;
      }
      // Strictly clamp wiper position to [0, 1] so it can never leave the track
      this.setAlpha(Utils.clamp(raw, 0, 1), true);
    }

    setAlpha(val, emitLive = false) {
      const prev = this.alpha;
      const safe = Number.isFinite(val) ? val : 0.5;
      this.alpha = Utils.clamp(safe, 0, 1);

      // Immediately recalculate voltage division values live
      this.recalculate(this.vInKv);

      if (Math.abs(this.alpha - prev) > 0.001) {
        const wx = this.getWiperX();
        for (let i = 0; i < 3; i++) {
          this.sparks.push({
            x: wx,
            y: this.railY,
            vx: Utils.rand(-45, 45),
            vy: Utils.rand(-55, -14),
            life: Utils.rand(0.18, 0.34),
            maxLife: 0.34,
            color: this.isOptimal() ? "#57f0ff" : "#ffe38f"
          });
        }
      }

      if (emitLive && this.onChange) {
        this.onChange(this);
      }
    }

    adjustBy(delta) {
      this.setAlpha(this.alpha + delta, true);
    }

    _bindEvents() {
      let activePointerId = null;

      const startDrag = (clientX, pointerId = null) => {
        this.dragging = true;
        activePointerId = pointerId;
        this.canvas.classList.add("is-dragging");
        if (pointerId !== null && this.canvas.setPointerCapture) {
          try { this.canvas.setPointerCapture(pointerId); } catch { }
        }
        this._setAlphaFromClientX(clientX);
      };

      const moveDrag = (clientX) => {
        if (!this.dragging) return;
        this._setAlphaFromClientX(clientX);
      };

      const endDrag = () => {
        if (!this.dragging) return;
        this.dragging = false;
        this.clampedEdge = 0;
        activePointerId = null;
        this.canvas.classList.remove("is-dragging");
      };

      // Pointer events (handles mouse, pen, and touch smoothly)
      this.canvas.addEventListener("pointerdown", (e) => {
        if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
        e.preventDefault();
        e.stopPropagation();
        startDrag(e.clientX, e.pointerId);
      });

      this.canvas.addEventListener("pointermove", (e) => {
        const lx = this._toLocalX(e.clientX);
        this.hovering = lx >= this.leftX - 14 && lx <= this.rightX + 14;
        if (this.dragging && (activePointerId === null || e.pointerId === activePointerId)) {
          e.preventDefault();
          moveDrag(e.clientX);
        }
      });

      // Window-level tracking keeps dragging live even when the mouse leaves the track!
      window.addEventListener("pointermove", (e) => {
        if (this.dragging && (activePointerId === null || e.pointerId === activePointerId)) {
          moveDrag(e.clientX);
        }
      });
      window.addEventListener("pointerup", endDrag);
      window.addEventListener("pointercancel", endDrag);
      window.addEventListener("mouseup", endDrag);
      window.addEventListener("blur", endDrag);

      this.canvas.addEventListener("pointerleave", () => {
        if (!this.dragging) this.hovering = false;
      });
    }

    isOptimal() {
      return this.alpha >= 0.45 && this.alpha <= 0.65;
    }

    getWiperX() {
      // Double-clamp pixel coordinate strictly within track end-stops [leftX, rightX]
      const rawX = Utils.lerp(this.leftX, this.rightX, Utils.clamp(this.alpha, 0, 1));
      return Utils.clamp(rawX, this.leftX, this.rightX);
    }

    getOutputMultiplier() {
      // 0.78x at 0% (cool/fast dash) -> 1.00x at 50% (optimal) -> 1.22x at 100% (overdrive)
      return 0.78 + 0.44 * this.alpha;
    }

    recalculate(vInKv) {
      this.vInKv = Math.max(0, vInKv);
      // Exact unloaded voltage divider equations:
      //   R2 (GND -> Wiper)   = R_total * alpha
      //   R1 (Wiper -> +Vin)  = R_total * (1 - alpha)
      //   R1 + R2             = R_total (exact conservation)
      //   Vout                = Vin * R2 / (R1 + R2)
      //   I                   = Vin / (R1 + R2)  [kV / kΩ = A]
      //   P                   = Vin * I          [kV * A  = kW]
      const rTotal = this.totalKOhm;
      this.r2KOhm = rTotal * this.alpha;
      this.r1KOhm = rTotal - this.r2KOhm;
      const denom = this.r1KOhm + this.r2KOhm;
      this.vOutKv = denom > 0 ? this.vInKv * (this.r2KOhm / denom) : 0;
      this.currentA = denom > 0 ? this.vInKv / denom : 0;
      this.powerKw = this.vInKv * this.currentA;

      if (this.isOptimal()) this.mode = "optimal";
      else if (this.alpha > 0.75) this.mode = "overdrive";
      else this.mode = "low";
    }

    update(dt, vInKv) {
      this.recalculate(vInKv);
      if (this.edgeFlash > 0) this.edgeFlash = Math.max(0, this.edgeFlash - dt);
      // Track wiper slide speed to generate acoustic noise when moved quickly
      const safeDt = Math.max(dt, 0.016);
      const delta = Math.abs(this.alpha - this.prevAlpha);
      this.prevAlpha = this.alpha;
      this.wiperSpeed = delta / safeDt;
      if (this.wiperSpeed > 0.65) {
        this.noiseLevel = Utils.clamp(this.noiseLevel + (this.wiperSpeed - 0.5) * dt * 2.2, 0, 1);
      } else {
        this.noiseLevel = Math.max(0, this.noiseLevel - dt * 0.9);
      }
      // Electron/current drift proportional to real current I
      this.flowOffset = (this.flowOffset + dt * (14 + this.currentA * 8)) % 18;
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const s = this.sparks[i];
        s.life -= dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.life <= 0) this.sparks.splice(i, 1);
      }
    }

    draw(targetKv = null, inTarget = false, stabilized = false) {
      const ctx = this.ctx;
      if (!ctx) return;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const y = this.railY;
      const wx = this.getWiperX();

      ctx.clearRect(0, 0, w, h);

      // Subtle optimal Resonance Zone highlight (45% - 65%)
      const z0 = Utils.lerp(this.leftX, this.rightX, 0.45);
      const z1 = Utils.lerp(this.leftX, this.rightX, 0.65);
      ctx.fillStyle = "rgba(87, 240, 255, 0.09)";
      ctx.fillRect(z0, 4, z1 - z0, h - 8);
      ctx.strokeStyle = "rgba(87, 240, 255, 0.24)";
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(z0, 5); ctx.lineTo(z0, h - 5);
      ctx.moveTo(z1, 5); ctx.lineTo(z1, h - 5);
      ctx.stroke();
      ctx.setLineDash([]);

      // Target Voltage Marker Bracket on the resistor track
      if (targetKv !== null && this.vInKv > 2) {
        const targetAlpha = Utils.clamp(targetKv / this.vInKv, 0.05, 0.95);
        const tx = Utils.lerp(this.leftX, this.rightX, targetAlpha);
        const tolWidth = Utils.clamp((2.0 / this.vInKv) * (this.rightX - this.leftX), 6, 28);
        ctx.save();
        ctx.fillStyle = stabilized
          ? "rgba(73, 245, 124, 0.28)"
          : inTarget
            ? "rgba(73, 245, 124, 0.2)"
            : "rgba(255, 212, 59, 0.16)";
        ctx.fillRect(tx - tolWidth, 3, tolWidth * 2, h - 6);

        ctx.strokeStyle = (inTarget || stabilized) ? "#49f57c" : "#ffd43b";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(tx, 3);
        ctx.lineTo(tx, h - 3);
        ctx.stroke();

        ctx.fillStyle = (inTarget || stabilized) ? "#8affaa" : "#ffe27a";
        ctx.beginPath();
        ctx.moveTo(tx - 4, 2);
        ctx.lineTo(tx + 4, 2);
        ctx.lineTo(tx, 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Draw zig-zag wound resistor coil:
      // Left side (GND -> Wiper) = R2 in glowing cyan
      // Right side (Wiper -> +Vin) = R1 in warm copper-amber
      const teeth = 26;
      const span = this.rightX - this.leftX;
      const step = span / teeth;

      const drawCoilSegment = (startX, endX, color, glowColor) => {
        ctx.save();
        ctx.beginPath();
        let started = false;
        for (let i = 0; i <= teeth; i++) {
          const tx = this.leftX + i * step;
          if (tx < startX - step || tx > endX + step) continue;
          const clampedX = Utils.clamp(tx, startX, endX);
          const peak = i === 0 || i === teeth ? 0 : (i % 2 === 1 ? -7 : 7);
          const ty = tx >= startX && tx <= endX ? y + peak : y;
          if (!started) { ctx.moveTo(clampedX, ty); started = true; }
          else ctx.lineTo(clampedX, ty);
        }
        ctx.strokeStyle = glowColor;
        ctx.lineWidth = 5;
        ctx.lineJoin = "round";
        ctx.stroke();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      };

      if (wx > this.leftX + 1) {
        drawCoilSegment(this.leftX, wx, "#57f0ff", "rgba(87, 240, 255, 0.26)");
      }
      if (wx < this.rightX - 1) {
        drawCoilSegment(wx, this.rightX, "#f0a957", "rgba(240, 169, 87, 0.24)");
      }

      // Animated current-flow pulse beads along resistor rail
      const flowCount = Math.floor(span / 18);
      for (let i = 0; i < flowCount; i++) {
        const bx = this.rightX - ((i * 18 + this.flowOffset) % span);
        const onR2 = bx <= wx;
        ctx.fillStyle = onR2 ? "rgba(220, 255, 255, 0.72)" : "rgba(255, 232, 168, 0.65)";
        ctx.beginPath();
        ctx.arc(bx, y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Mechanical brass end-stop bumpers preventing wiper from leaving track
      ctx.save();
      const leftStopGlow = this.clampedEdge === -1 && this.edgeFlash > 0;
      const rightStopGlow = this.clampedEdge === 1 && this.edgeFlash > 0;
      ctx.fillStyle = leftStopGlow ? "#ffe599" : "#b8823c";
      ctx.fillRect(this.leftX - 3, 6, 3, h - 16);
      ctx.fillStyle = rightStopGlow ? "#98f8ff" : "#37b5d8";
      ctx.fillRect(this.rightX, 6, 3, h - 16);
      ctx.restore();

      // Terminals: GND (left) & +Vin (right)
      ctx.save();
      ctx.font = '700 8.5px "Consolas", monospace';
      ctx.textAlign = "center";
      // GND left
      ctx.fillStyle = "#2b1d18";
      ctx.strokeStyle = "#f0be68";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(this.leftX - 8, y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffd98c";
      ctx.fillText("GND", this.leftX - 16, y + 17);

      // +Vin right
      ctx.fillStyle = "#102836";
      ctx.strokeStyle = "#57f0ff";
      ctx.beginPath();
      ctx.arc(this.rightX + 8, y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#57f0ff";
      ctx.fillText("+Vin", this.rightX + 16, y + 17);

      // Tiny R2 & R1 segment labels along bottom rail
      ctx.font = '700 8px "Consolas", monospace';
      if (wx - this.leftX > 36) {
        ctx.fillStyle = "rgba(135, 245, 255, 0.9)";
        ctx.fillText("R2", (this.leftX + wx) / 2, h - 4);
      }
      if (this.rightX - wx > 36) {
        ctx.fillStyle = "rgba(255, 200, 120, 0.9)";
        ctx.fillText("R1", (wx + this.rightX) / 2, h - 4);
      }
      ctx.restore();

      // Movable Glowing Wiper Contact + Tap Needle
      const glowRadius = this.dragging ? 24 : this.hovering ? 20 : 16;
      const corona = ctx.createRadialGradient(wx, y - 5, 2, wx, y - 5, glowRadius);
      if (this.isOptimal()) {
        corona.addColorStop(0, "rgba(255, 255, 240, 0.95)");
        corona.addColorStop(0.4, "rgba(87, 240, 255, 0.65)");
        corona.addColorStop(1, "rgba(87, 240, 255, 0)");
      } else {
        corona.addColorStop(0, "rgba(255, 250, 210, 0.95)");
        corona.addColorStop(0.45, "rgba(255, 204, 82, 0.6)");
        corona.addColorStop(1, "rgba(255, 180, 50, 0)");
      }
      ctx.fillStyle = corona;
      ctx.beginPath();
      ctx.arc(wx, y - 5, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      // Vertical tap needle line
      ctx.strokeStyle = this.isOptimal() ? "#8bf8ff" : "#ffe699";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wx, 3);
      ctx.lineTo(wx, y - 1);
      ctx.stroke();

      // Sculpted glowing diamond wiper arrow
      ctx.fillStyle = this.isOptimal() ? "#eaffff" : "#fff4cc";
      ctx.strokeStyle = this.isOptimal() ? "#25c4e8" : "#d9922c";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(wx, y + 1);       // contact tip touching coil
      ctx.lineTo(wx - 7, y - 10);
      ctx.lineTo(wx, y - 17);
      ctx.lineTo(wx + 7, y - 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Contact sparks when sliding
      for (const s of this.sparks) {
        ctx.save();
        ctx.globalAlpha = Utils.clamp(s.life / s.maxLife, 0, 1);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  /* ========================================================================
     11c. TWIN MOTOR MECHANISM — Spinning Turbines & Required V / I Physics
     ======================================================================== */
  class TwinMotorMechanism {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext("2d") : null;

      // Exact motor electrical ratings (Ohm's Law: Rm = Vreq / Ireq = 10.0 kΩ)
      this.reqVoltageKv = 20.0;
      this.reqCurrentA = 2.0;
      this.windingKOhm = 10.0;

      this.leftAngle = 0;
      this.rightAngle = 0.52;
      this.leftSpeed = 0;
      this.rightSpeed = 0;
      this.leftKv = 0;
      this.rightKv = 0;
      this.leftCurrentA = 0;
      this.rightCurrentA = 0;
      this.leftPowered = false;
      this.rightPowered = false;
      this.flowOffset = 0;
      this.time = 0;
    }

    update(dt, vOutKv, leftLoad, rightLoad, isBoosting) {
      this.time += dt;
      // Differential bus distribution: steering/dash slightly trims torque between L and R
      const boostKv = isBoosting ? 12.0 : 0;
      const diffBiasL = Utils.clamp(0.94 + leftLoad * 0.14, 0.9, 1.14);
      const diffBiasR = Utils.clamp(0.94 + rightLoad * 0.14, 0.9, 1.14);

      this.leftKv = Math.max(0, vOutKv * diffBiasL + boostKv);
      this.rightKv = Math.max(0, vOutKv * diffBiasR + boostKv);

      // Exact Ohm's Law motor winding current: I = V / R_m (kV / kΩ = A)
      this.leftCurrentA = this.leftKv / this.windingKOhm;
      this.rightCurrentA = this.rightKv / this.windingKOhm;

      this.leftPowered = this.leftKv >= this.reqVoltageKv && this.leftCurrentA >= this.reqCurrentA;
      this.rightPowered = this.rightKv >= this.reqVoltageKv && this.rightCurrentA >= this.reqCurrentA;

      // Rotor angular velocity scales smoothly with supplied voltage ratio
      const ratioL = Utils.clamp(this.leftKv / this.reqVoltageKv, 0, 1.65);
      const ratioR = Utils.clamp(this.rightKv / this.reqVoltageKv, 0, 1.65);
      const targetSpeedL = this.leftKv < 1.5 ? 0 : (3.5 + ratioL * 11.5) * (isBoosting ? 1.55 : 1);
      const targetSpeedR = this.rightKv < 1.5 ? 0 : (3.5 + ratioR * 11.5) * (isBoosting ? 1.55 : 1);

      this.leftSpeed = Utils.lerp(this.leftSpeed, targetSpeedL, Math.min(1, dt * 6.5));
      this.rightSpeed = Utils.lerp(this.rightSpeed, targetSpeedR, Math.min(1, dt * 6.5));

      // Counter-rotating balanced desert drive turbines
      this.leftAngle = (this.leftAngle + this.leftSpeed * dt) % (Math.PI * 2);
      this.rightAngle = (this.rightAngle - this.rightSpeed * dt) % (Math.PI * 2);

      const avgCurr = (this.leftCurrentA + this.rightCurrentA) * 0.5;
      this.flowOffset = (this.flowOffset + dt * (12 + avgCurr * 14)) % 14;
    }

    draw(isBoosting, leftWarm, rightWarm) {
      const ctx = this.ctx;
      if (!ctx) return;
      const w = this.canvas.width;
      const h = this.canvas.height;
      ctx.clearRect(0, 0, w, h);

      const lx = 64;
      const rx = 184;
      const cy = 32;
      const busY = h - 7;

      // Power bus conduit linking Potentiometer Vout to BOTH twin motors
      const busPowered = this.leftPowered && this.rightPowered;
      const busColor = isBoosting ? "#ffe48f" : busPowered ? "#57f0ff" : (this.leftKv > 2 ? "#f0a957" : "#5a4236");

      ctx.save();
      ctx.strokeStyle = "rgba(0,0,0,0.5)";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(lx, cy + 20);
      ctx.lineTo(lx, busY);
      ctx.lineTo(rx, busY);
      ctx.lineTo(rx, cy + 20);
      ctx.stroke();

      ctx.strokeStyle = busColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(lx, cy + 20);
      ctx.lineTo(lx, busY);
      ctx.lineTo(rx, busY);
      ctx.lineTo(rx, cy + 20);
      ctx.stroke();

      // Animated current pulse beads feeding L and R motors from center junction
      if (this.leftKv > 2 || this.rightKv > 2) {
        const cx = w / 2;
        ctx.fillStyle = isBoosting ? "#fff8d6" : "#d8fdff";
        for (let i = 0; i < 4; i++) {
          const d = (i * 14 + this.flowOffset) % 60;
          ctx.beginPath();
          ctx.arc(cx - d, busY, 1.8, 0, Math.PI * 2);
          ctx.arc(cx + d, busY, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Center bus junction badge
      ctx.fillStyle = "#1c1318";
      ctx.strokeStyle = busColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(w / 2, busY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Draw tiny gear linkage bridge between both motor housings
      ctx.strokeStyle = "rgba(224, 169, 87, 0.28)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(lx + 28, cy);
      ctx.lineTo(rx - 28, cy);
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw center status glyph
      ctx.font = '700 7.5px "Consolas", monospace';
      ctx.textAlign = "center";
      ctx.fillStyle = busColor;
      ctx.fillText(isBoosting ? "BOOST" : busPowered ? "DUAL PWR" : "LOW BUS", w / 2, cy - 10);
      ctx.fillStyle = "#e0c292";
      ctx.fillText(`${(this.leftCurrentA + this.rightCurrentA).toFixed(2)}A TOT`, w / 2, cy + 12);

      // Render both spinning turbine motor mechanisms
      this._drawMotorUnit(ctx, lx, cy, this.leftAngle, this.leftPowered, isBoosting, leftWarm, this.leftKv, "L");
      this._drawMotorUnit(ctx, rx, cy, this.rightAngle, this.rightPowered, isBoosting, rightWarm, this.rightKv, "R");
      ctx.restore();
    }

    _drawMotorUnit(ctx, cx, cy, angle, powered, boosting, warm, kv, label) {
      const rOuter = 24;
      const rRotor = 16;

      // Ambient stator glow
      if (kv > 2) {
        const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rOuter + 12);
        const col = boosting
          ? "rgba(255, 224, 128, 0.55)"
          : powered
            ? "rgba(87, 240, 255, 0.45)"
            : warm
              ? "rgba(255, 110, 82, 0.35)"
              : "rgba(240, 169, 87, 0.28)";
        g.addColorStop(0, col);
        g.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, rOuter + 12, 0, Math.PI * 2);
        ctx.fill();
      }

      // Outer brass stator housing
      ctx.fillStyle = "#221619";
      ctx.strokeStyle = boosting ? "#ffe599" : powered ? "#57f0ff" : warm ? "#ff7b6b" : "#b58344";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 6 copper stator field coil poles
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const px = cx + Math.cos(a) * (rOuter - 4);
        const py = cy + Math.sin(a) * (rOuter - 4);
        ctx.fillStyle = powered ? (i % 2 === 0 ? "#4be8ff" : "#f0a957") : "#7a4c2a";
        ctx.beginPath();
        ctx.arc(px, py, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Inner spinning rotor mechanism (6 turbine blades + armature spokes)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);

      const bladeColor = boosting ? "#fff5c4" : powered ? "#9af8ff" : kv > 2 ? "#f4c278" : "#6b5446";
      ctx.fillStyle = bladeColor;
      ctx.strokeStyle = "rgba(18, 12, 16, 0.7)";
      ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i / 6) * Math.PI * 2);
        ctx.beginPath();
        ctx.moveTo(0, -3.2);
        ctx.lineTo(rRotor - 2, -5.2);
        ctx.lineTo(rRotor, 0);
        ctx.lineTo(rRotor - 4, 3.2);
        ctx.lineTo(0, 3.2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Inner rotor ring
      ctx.strokeStyle = boosting ? "#ffd15c" : powered ? "#18a8d8" : "#5c4230";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
      ctx.stroke();

      // Rotating commutator spark arcs when running at full power
      if (powered && Math.sin(this.time * 28 + (label === "L" ? 0 : 1.7)) > 0.35) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(rRotor - 1, -2);
        ctx.lineTo(rRotor + 3, 0);
        ctx.lineTo(rRotor - 1, 2);
        ctx.stroke();
      }
      ctx.restore();

      // Center axle hub with motor tag
      ctx.fillStyle = "#191117";
      ctx.strokeStyle = "#f2c67c";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 7.5px "Consolas", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = boosting ? "#ffe699" : powered ? "#57f0ff" : "#f0cb88";
      ctx.fillText(label, cx, cy + 0.5);
    }
  }

  /* ========================================================================
     11d. SOUND SENTRY — Patrol Sentinel with Visible Detection Radius
     ======================================================================== */
  class SoundSentry {
    constructor(waypoints, baseRadius = 152, id = 0) {
      this.id = id;
      this.waypoints = waypoints;
      this.targetIdx = 1 % waypoints.length;
      this.x = waypoints[0].x;
      this.y = waypoints[0].y;
      this.speed = 68;
      this.baseRadius = baseRadius;
      this.radius = baseRadius;
      this.alertness = 0;      // 0..1
      this.state = "PATROL";   // PATROL | SUSPICIOUS | ALERT
      this.sweepAngle = Math.random() * Math.PI * 2;
      this.pulsePhase = Math.random() * Math.PI * 2;
      this.cooldown = 0;
      this.waveRing = 0;
    }

    update(dt, wiperNoise, wiperSpeed, player, onAlert, onFullDetect, alertMult = 1.0) {
      this.pulsePhase += dt * 3.4;
      this.sweepAngle = (this.sweepAngle + dt * (this.state === "ALERT" ? 3.2 : 1.15)) % (Math.PI * 2);
      if (this.cooldown > 0) this.cooldown -= dt;
      if (this.waveRing > 0) this.waveRing = Math.max(0, this.waveRing - dt * 1.4);

      // Patrol between waypoints (slows down when suspicious/alerted)
      const wp = this.waypoints[this.targetIdx];
      const dx = wp.x - this.x;
      const dy = wp.y - this.y;
      const d = Math.hypot(dx, dy) || 1;
      const moveScale = this.state === "ALERT" ? 0.35 : this.state === "SUSPICIOUS" ? 0.65 : 1.0;
      if (d < 10) {
        this.targetIdx = (this.targetIdx + 1) % this.waypoints.length;
      } else {
        this.x += (dx / d) * this.speed * moveScale * dt;
        this.y += (dy / d) * this.speed * moveScale * dt;
      }

      // Calculate Sentry Alert Level using:
      // 1. Noise (wiper acoustic scrape + dash burst)
      // 2. Distance (closer player increases sensitivity)
      // 3. Speed (player velocity + wiper slide speed)
      const distPlayer = Utils.dist(this.x, this.y, player.x, player.y);
      const distFactor = Utils.clamp(1.25 - distPlayer / (this.radius * 1.5), 0.15, 1.25);

      const playerSpeedNorm = Utils.clamp(Math.hypot(player.vx, player.vy) / CONFIG.PLAYER.maxSpeed, 0, 1);
      const wiperSpeedNorm = Utils.clamp(wiperSpeed / 1.8, 0, 1);
      const speedFactor = Math.max(playerSpeedNorm * 0.65, wiperSpeedNorm);

      const noiseFactor = Utils.clamp(
        wiperNoise + (player.dashTimer > 0 && distPlayer < this.radius + 60 ? 0.75 : 0),
        0,
        1
      );

      const triggered = noiseFactor > 0.22 || (distPlayer < this.radius && speedFactor > 0.55);
      if (triggered) {
        const gain = (noiseFactor * 0.55 + speedFactor * 0.38) * distFactor * alertMult;
        this.alertness = Utils.clamp(this.alertness + gain * dt, 0, 1);
        this.waveRing = Math.max(this.waveRing, 0.85);
      } else {
        this.alertness = Math.max(0, this.alertness - dt * 0.3);
      }

      // Smoothly expand detection radius as alertness rises
      this.radius = Utils.lerp(this.baseRadius, this.baseRadius + 52, this.alertness);

      const prevState = this.state;
      if (this.alertness >= 0.7) this.state = "ALERT";
      else if (this.alertness >= 0.2) this.state = "SUSPICIOUS";
      else this.state = "PATROL";

      if (this.state === "ALERT" && (prevState !== "ALERT" || this.cooldown <= 0)) {
        this.cooldown = 3.6;
        if (onAlert) onAlert(this);
      }

      // Lose condition: 100% sentry alert level!
      if (this.alertness >= 1.0 && onFullDetect) {
        onFullDetect(this);
      }
    }

    draw(ctx) {
      ctx.save();
      const isAlert = this.state === "ALERT";
      const isSusp = this.state === "SUSPICIOUS";
      const mainColor = isAlert ? "#ff5e5b" : isSusp ? "#ffbe4f" : "#f0be68";
      const fillTint = isAlert
        ? "rgba(255, 94, 91, 0.14)"
        : isSusp
          ? "rgba(255, 190, 79, 0.11)"
          : "rgba(240, 190, 104, 0.06)";

      // Visible Detection Radius Circle
      ctx.fillStyle = fillTint;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isAlert
        ? "rgba(255, 94, 91, 0.78)"
        : isSusp
          ? "rgba(255, 200, 92, 0.62)"
          : "rgba(240, 190, 104, 0.3)";
      ctx.lineWidth = isAlert ? 2.4 : 1.5;
      ctx.setLineDash(isAlert ? [] : [7, 6]);
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Rotating radar sweep cone inside detection radius
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.sweepAngle);
      const cone = ctx.createRadialGradient(0, 0, 8, 0, 0, this.radius);
      cone.addColorStop(0, isAlert ? "rgba(255, 94, 91, 0.34)" : isSusp ? "rgba(255, 196, 78, 0.25)" : "rgba(255, 214, 128, 0.16)");
      cone.addColorStop(1, "rgba(255, 214, 128, 0)");
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, this.radius, -0.34, 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Expanding acoustic wave ring when detecting fast wiper noise
      if (this.waveRing > 0.05) {
        const wr = (1 - this.waveRing) * this.radius;
        ctx.strokeStyle = mainColor;
        ctx.globalAlpha = this.waveRing * 0.75;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(this.x, this.y, Math.max(12, wr), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Sentry floating body
      const hover = Math.sin(this.pulsePhase) * 2.5;
      ctx.fillStyle = "rgba(18, 10, 8, 0.45)";
      ctx.beginPath();
      ctx.ellipse(this.x, this.y + 18, 13, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(this.x, this.y + hover);
      ctx.fillStyle = "#2b1c1f";
      ctx.strokeStyle = mainColor;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(13, 0);
      ctx.lineTo(0, 14);
      ctx.lineTo(-13, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Central acoustic eye iris
      ctx.fillStyle = mainColor;
      ctx.beginPath();
      ctx.arc(0, -1, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff8dc";
      ctx.beginPath();
      ctx.arc(-1, -2.2, 2, 0, Math.PI * 2);
      ctx.fill();

      // Alertness percentage bar & label above sentry
      const pct = Math.round(this.alertness * 100);
      if (pct > 0 || isAlert || isSusp) {
        const bw = 42;
        ctx.fillStyle = "rgba(18, 10, 14, 0.8)";
        ctx.fillRect(-bw / 2, -28, bw, 5);
        ctx.fillStyle = mainColor;
        ctx.fillRect(-bw / 2, -28, bw * this.alertness, 5);

        ctx.font = '700 9px "Consolas", monospace';
        ctx.textAlign = "center";
        ctx.fillStyle = mainColor;
        ctx.fillText(isAlert ? `ALERT ${pct}%` : `${pct}%`, 0, -32);
      }

      ctx.restore();
    }
  }

  /* ========================================================================
     12. GAME ENGINE — Main loop, state machine, collision, arcs, HUD sync
     ======================================================================== */
  class GameEngine {
    constructor() {
      this.canvas = document.getElementById("gameCanvas");
      this.ctx = this.canvas.getContext("2d");

      this.audio = new AudioEngine();
      this.assets = new AssetManager();
      this.input = new InputManager(this.canvas);
      this.particles = new ParticleSystem();
      this.background = new BackgroundRenderer();
      this.player = new PlayerSkimmer();

      // State
      this.state = "MENU"; // MENU | PLAYING | PAUSED | SECTOR_CLEAR | VICTORY | GAME_OVER
      this.score = 0;
      this.highScore = Storage.getHighScore();
      this.combo = 1;
      this.comboTimer = 0;
      this.maxCombo = 1;
      this.totalKills = 0;
      this.totalOverloads = 0;

      this.sectorNum = 1;
      this.selectedStartSector = 1;
      this.difficultyKey = Storage.getDifficulty();
      this.difficulty = DIFFICULTIES[this.difficultyKey];
      this.fxEnabled = Storage.getFxEnabled();
      this.menuSubview = "main"; // main | sectors | grimoire | options
      this.resetConfirmTimer = 0;
      this.menuSparkTimer = 0;
      this.sector = SectorManager.getDefinition(1);
      this.sectorKills = 0;
      this.spawnTimer = 0.8;
      this.stormTimer = 4;

      this.obelisks = [];
      this.links = [];
      this.prevLinkKeys = new Set();
      this.projectiles = [];
      this.enemies = [];
      this.shards = [];
      this.hazards = [];
      this.boss = null;

      this.overloadCharge = 35;
      this.overloadActiveTimer = 0;
      this.shakeMag = 0;
      this.hitStopTimer = 0;
      this.screenFlash = 0;

      // Dynamic Voltage, Twin Motor & Alert Timer Telemetry State
      this.voltageKv = 0;
      this.voltageHistory = new Array(22).fill(0);
      this.waveSampleTimer = 0;
      this.motors = {
        leftLoad: 0,
        rightLoad: 0,
        leftHeat: 0,
        rightHeat: 0,
        prevAngle: -Math.PI / 2
      };
      this.alertDuration = 12;
      this.alertTimer = 12;
      this.alertPaused = false;
      this.alertFlashTimer = 0;

      // Precise Target Voltage & 3.0s Stability State
      this.targetVoltageKv = 24.0;
      this.targetToleranceKv = 2.0;
      this.stabilityTimer = 0;
      this.stabilityRequired = 3.0;
      this.stabilityLockFlash = 0;
      this.stabilityLocksCount = 0;

      // Saved Level Unlock Progression & Per-Level Metrics
      this.progress = Storage.getProgress();
      this.sectorElapsedSec = 0;
      this.precisionInTime = 0;
      this.precisionTotalTime = 0;
      this.sectorMaxAlertPct = 0;

      // Sound-sensitive patrol sentries guarding the Sandstone Monolith Court
      this.sentries = [
        new SoundSentry([
          { x: 245, y: 240 },
          { x: 245, y: 530 },
          { x: 430, y: 530 },
          { x: 430, y: 240 }
        ], 148, 0),
        new SoundSentry([
          { x: 1035, y: 530 },
          { x: 1035, y: 240 },
          { x: 850, y: 240 },
          { x: 850, y: 530 }
        ], 148, 1)
      ];

      // Eroding desert wind gust state (pushes wiper & reduces visibility with sand)
      this.wind = {
        active: false,
        dir: 1,         // +1 = blowing right, -1 = blowing left
        strength: 0,    // 0..1 smooth gust envelope
        timer: 8.5,     // seconds until next gust
        elapsed: 0,
        duration: 4.5,
        grains: Array.from({ length: 38 }, () => ({
          x: Math.random() * CONFIG.WIDTH,
          y: Math.random() * CONFIG.HEIGHT,
          len: Utils.rand(18, 52),
          spd: Utils.rand(360, 740),
          alpha: Utils.rand(0.22, 0.55),
          w: Utils.rand(1.1, 2.4)
        }))
      };

      this.lastTime = 0;
      this.accumulator = 0;
      this.dpr = 1;

      this._cacheDOM();
      this.twinMotors = new TwinMotorMechanism(this.dom.motorsCanvas);
      this.potentiometer = new PotentiometerDivider(this.dom.potCanvas, 10, () => {
        this.input.mouseDown = false;
        this._syncPotentiometerHUD();
      });
      this._buildSectorGrid();
      this._rebuildHullPips();
      this._bindUI();
      this._setupCanvasResolution();
      this._applyFxSetting();
      this._loadSector(this.selectedStartSector, true);
      this._syncMenuState();
      this._syncAudioIcon();

      window.addEventListener("resize", () => this._setupCanvasResolution());
      requestAnimationFrame((t) => this._loop(t));
    }

    _cacheDOM() {
      this.dom = {
        stageFrame: document.getElementById("stageFrame"),
        hud: document.getElementById("hud"),
        scoreVal: document.getElementById("scoreVal"),
        highScoreVal: document.getElementById("highScoreVal"),
        comboBadge: document.getElementById("comboBadge"),
        sectorLabel: document.getElementById("sectorLabel"),
        linkStatus: document.getElementById("linkStatus"),
        waveProgressFill: document.getElementById("waveProgressFill"),
        muteBtn: document.getElementById("muteBtn"),
        muteIcon: document.getElementById("muteIcon"),
        volumeSlider: document.getElementById("volumeSlider"),
        restartHudBtn: document.getElementById("restartHudBtn"),
        pauseBtn: document.getElementById("pauseBtn"),
        pauseIcon: document.getElementById("pauseIcon"),
        bossBar: document.getElementById("bossBar"),
        bossFill: document.getElementById("bossFill"),
        hullPips: document.getElementById("hullPips"),
        capacitorPanel: document.getElementById("capacitorPanel"),
        capacitorFill: document.getElementById("capacitorFill"),
        overloadHint: document.getElementById("overloadHint"),
        dashFill: document.getElementById("dashFill"),
        touchControls: document.getElementById("touchControls"),

        voltagePanel: document.getElementById("voltagePanel"),
        voltageState: document.getElementById("voltageState"),
        voltageVal: document.getElementById("voltageVal"),
        voltageWaveLine: document.getElementById("voltageWaveLine"),
        voltageFill: document.getElementById("voltageFill"),

        motorsPanel: document.getElementById("motorsPanel"),
        motorsCanvas: document.getElementById("motorsCanvas"),
        motorSyncBadge: document.getElementById("motorSyncBadge"),
        motorLeftFill: document.getElementById("motorLeftFill"),
        motorLeftVal: document.getElementById("motorLeftVal"),
        motorLeftState: document.getElementById("motorLeftState"),
        motorLeftVI: document.getElementById("motorLeftVI"),
        motorRightFill: document.getElementById("motorRightFill"),
        motorRightVal: document.getElementById("motorRightVal"),
        motorRightState: document.getElementById("motorRightState"),
        motorRightVI: document.getElementById("motorRightVI"),

        alertPanel: document.getElementById("alertPanel"),
        alertStatus: document.getElementById("alertStatus"),
        alertTimeVal: document.getElementById("alertTimeVal"),
        alertDecBtn: document.getElementById("alertDecBtn"),
        alertIncBtn: document.getElementById("alertIncBtn"),
        alertToggleBtn: document.getElementById("alertToggleBtn"),
        alertTriggerBtn: document.getElementById("alertTriggerBtn"),
        alertFill: document.getElementById("alertFill"),

        potPanel: document.getElementById("potPanel"),
        potTotalVal: document.getElementById("potTotalVal"),
        potModeChip: document.getElementById("potModeChip"),
        potDecBtn: document.getElementById("potDecBtn"),
        potCenterBtn: document.getElementById("potCenterBtn"),
        potIncBtn: document.getElementById("potIncBtn"),
        potCanvas: document.getElementById("potCanvas"),
        potR1Val: document.getElementById("potR1Val"),
        potR2Val: document.getElementById("potR2Val"),
        potVoutVal: document.getElementById("potVoutVal"),
        potCurrVal: document.getElementById("potCurrVal"),
        potPctVal: document.getElementById("potPctVal"),

        potStabilityRow: document.getElementById("potStabilityRow"),
        targetVoltVal: document.getElementById("targetVoltVal"),
        stabStateText: document.getElementById("stabStateText"),
        stabilityTimerVal: document.getElementById("stabilityTimerVal"),
        stabilityFill: document.getElementById("stabilityFill"),
        stabYellowLed: document.getElementById("stabYellowLed"),
        stabGreenLed: document.getElementById("stabGreenLed"),

        menuOverlay: document.getElementById("menuOverlay"),
        menuMainView: document.getElementById("menuMainView"),
        sectorsView: document.getElementById("sectorsView"),
        grimoireView: document.getElementById("grimoireView"),
        optionsView: document.getElementById("optionsView"),
        menuHighScore: document.getElementById("menuHighScore"),
        menuSelectedSector: document.getElementById("menuSelectedSector"),
        menuDifficultyBadge: document.getElementById("menuDifficultyBadge"),
        playBtn: document.getElementById("playBtn"),
        playBtnLabel: document.getElementById("playBtnLabel"),
        sectorsBtn: document.getElementById("sectorsBtn"),
        sectorsBackBtn: document.getElementById("sectorsBackBtn"),
        sectorsLaunchBtn: document.getElementById("sectorsLaunchBtn"),
        sectorGrid: document.getElementById("sectorGrid"),
        howToBtn: document.getElementById("howToBtn"),
        grimoireBackBtn: document.getElementById("grimoireBackBtn"),
        optionsBtn: document.getElementById("optionsBtn"),
        optionsBackBtn: document.getElementById("optionsBackBtn"),
        menuAudioBtn: document.getElementById("menuAudioBtn"),
        menuAudioRune: document.getElementById("menuAudioRune"),
        menuAudioLabel: document.getElementById("menuAudioLabel"),
        difficultyGrid: document.getElementById("difficultyGrid"),
        fxToggleBtn: document.getElementById("fxToggleBtn"),
        optAudioToggleBtn: document.getElementById("optAudioToggleBtn"),
        optHighScoreText: document.getElementById("optHighScoreText"),
        resetBestBtn: document.getElementById("resetBestBtn"),

        pauseOverlay: document.getElementById("pauseOverlay"),
        resumeBtn: document.getElementById("resumeBtn"),
        restartBtn: document.getElementById("restartBtn"),
        menuBtn: document.getElementById("menuBtn"),

        sectorClearOverlay: document.getElementById("sectorClearOverlay"),
        clearTitle: document.getElementById("clearTitle"),
        clearStats: document.getElementById("clearStats"),
        nextSectorBtn: document.getElementById("nextSectorBtn"),

        victoryOverlay: document.getElementById("victoryOverlay"),
        victoryStats: document.getElementById("victoryStats"),
        endlessBtn: document.getElementById("endlessBtn"),
        victoryMenuBtn: document.getElementById("victoryMenuBtn"),

        gameOverOverlay: document.getElementById("gameOverOverlay"),
        gameOverStats: document.getElementById("gameOverStats"),
        retryBtn: document.getElementById("retryBtn"),
        gameOverMenuBtn: document.getElementById("gameOverMenuBtn")
      };
    }

    _rebuildHullPips() {
      this.dom.hullPips.innerHTML = "";
      this.hullPipEls = [];
      for (let i = 0; i < this.difficulty.maxHull; i++) {
        const pip = document.createElement("div");
        pip.className = "hull-pip active";
        this.dom.hullPips.appendChild(pip);
        this.hullPipEls.push(pip);
      }
    }

    _buildSectorGrid() {
      this.dom.sectorGrid.innerHTML = "";
      this.sectorCardEls = [];
      const unlocked = this.progress ? this.progress.unlockedLevel : 1;
      for (let i = 1; i <= 5; i++) {
        const def = SectorManager.getDefinition(i);
        const locked = i > unlocked;
        const stats = this.progress && this.progress.levels ? this.progress.levels[String(i)] : null;
        const metaLine = locked
          ? "LOCKED"
          : stats && stats.cleared
            ? `${Math.round(stats.bestTime)}s \u00B7 ${Math.round(stats.bestPrecision)}% \u00B7 !${Math.round(stats.minMaxAlert)}%`
            : (def.boss ? "BOSS" : def.obelisks.length + " OBELISKS");

        const btn = document.createElement("button");
        btn.type = "button";
        btn.disabled = locked;
        btn.className = "sector-card" + (i === this.selectedStartSector ? " selected" : "");
        if (locked) btn.style.opacity = "0.45";
        btn.innerHTML = `
          <span class="sector-roman">${Utils.toRoman(i)}</span>
          <span class="sector-title-sm">${def.name}</span>
          <span class="sector-meta">${metaLine}</span>
        `;
        btn.addEventListener("mouseenter", () => { if (!locked) this.audio.playMenuHover(); });
        btn.addEventListener("click", () => {
          if (locked) return;
          this.audio.unlock();
          this.audio.playMenuClick();
          this.selectedStartSector = i;
          this._loadSector(i, true);
          this._syncMenuState();
        });
        this.dom.sectorGrid.appendChild(btn);
        this.sectorCardEls.push(btn);
      }
    }

    _setMenuSubview(view) {
      this.menuSubview = view;
      this.dom.menuMainView.classList.toggle("hidden", view !== "main");
      this.dom.sectorsView.classList.toggle("hidden", view !== "sectors");
      this.dom.grimoireView.classList.toggle("hidden", view !== "grimoire");
      this.dom.optionsView.classList.toggle("hidden", view !== "options");
      this._resetBestCancel();
      this._syncMenuState();
    }

    _applyFxSetting() {
      this.dom.stageFrame.classList.toggle("fx-reduced", !this.fxEnabled);
      this.dom.fxToggleBtn.textContent = this.fxEnabled ? "ON" : "OFF";
      this.dom.fxToggleBtn.classList.toggle("active", this.fxEnabled);
    }

    _resetBestCancel() {
      this.resetConfirmTimer = 0;
      this.dom.resetBestBtn.textContent = "RESET";
      this.dom.resetBestBtn.classList.remove("confirm");
    }

    _bindUI() {
      // Subtle hover chimes across fantasy buttons
      document.querySelectorAll(".rune-btn, .diff-card, .toggle-chip").forEach((el) => {
        el.addEventListener("mouseenter", () => {
          if (this.audio.ctx && !this.audio.muted) this.audio.playMenuHover();
        });
      });

      this.dom.playBtn.addEventListener("click", () => {
        this.audio.unlock();
        this.audio.playMenuClick();
        this.startNewRun(this.selectedStartSector);
      });

      this.dom.sectorsBtn.addEventListener("click", () => {
        this.audio.unlock();
        this.audio.playMenuClick();
        this._setMenuSubview("sectors");
      });

      this.dom.sectorsBackBtn.addEventListener("click", () => {
        this.audio.unlock();
        this.audio.playMenuClick();
        this._setMenuSubview("main");
      });

      this.dom.sectorsLaunchBtn.addEventListener("click", () => {
        this.audio.unlock();
        this.audio.playMenuClick();
        this.startNewRun(this.selectedStartSector);
      });

      this.dom.howToBtn.addEventListener("click", () => {
        this.audio.unlock();
        this.audio.playMenuClick();
        this._setMenuSubview("grimoire");
      });

      this.dom.grimoireBackBtn.addEventListener("click", () => {
        this.audio.unlock();
        this.audio.playMenuClick();
        this._setMenuSubview("main");
      });

      this.dom.optionsBtn.addEventListener("click", () => {
        this.audio.unlock();
        this.audio.playMenuClick();
        this._setMenuSubview("options");
      });

      this.dom.optionsBackBtn.addEventListener("click", () => {
        this.audio.unlock();
        this.audio.playMenuClick();
        this._setMenuSubview("main");
      });

      const handleAudioToggle = (btn) => {
        this.audio.unlock();
        this.audio.toggleMute();
        this._syncAudioIcon();
        if (!this.audio.muted) this.audio.playMenuClick();
        if (btn) btn.blur();
      };

      this.dom.menuAudioBtn.addEventListener("click", () => handleAudioToggle(this.dom.menuAudioBtn));
      this.dom.optAudioToggleBtn.addEventListener("click", () => handleAudioToggle(this.dom.optAudioToggleBtn));
      this.dom.muteBtn.addEventListener("click", () => handleAudioToggle(this.dom.muteBtn));

      if (this.dom.volumeSlider) {
        this.dom.volumeSlider.value = String(Math.round(this.audio.volume * 100));
        this.dom.volumeSlider.addEventListener("input", () => {
          this.audio.unlock();
          this.audio.setVolume(parseFloat(this.dom.volumeSlider.value) / 100);
          this._syncAudioIcon();
        });
      }

      // Difficulty selection
      this.dom.difficultyGrid.querySelectorAll(".diff-card").forEach((card) => {
        card.addEventListener("click", () => {
          const key = card.dataset.diff;
          if (!DIFFICULTIES[key]) return;
          this.audio.unlock();
          this.audio.playMenuClick();
          this.difficultyKey = key;
          this.difficulty = DIFFICULTIES[key];
          Storage.setDifficulty(key);
          this._rebuildHullPips();
          this._syncMenuState();
        });
      });

      // Golden runes FX toggle
      this.dom.fxToggleBtn.addEventListener("click", () => {
        this.audio.unlock();
        this.audio.playMenuClick();
        this.fxEnabled = !this.fxEnabled;
        Storage.setFxEnabled(this.fxEnabled);
        this._applyFxSetting();
      });

      // Two-step safe Reset High Score button (no native confirm popup)
      this.dom.resetBestBtn.addEventListener("click", () => {
        this.audio.unlock();
        this.audio.playMenuClick();
        if (this.resetConfirmTimer > 0) {
          this.highScore = 0;
          Storage.setHighScore(0);
          this._resetBestCancel();
          this._syncMenuState();
          this._syncHUD();
        } else {
          this.resetConfirmTimer = 3.2;
          this.dom.resetBestBtn.textContent = "CONFIRM?";
          this.dom.resetBestBtn.classList.add("confirm");
        }
      });

      // Enter key launches game directly from main menu
      window.addEventListener("keydown", (e) => {
        if (this.state !== "MENU") return;
        if (e.code === "Enter" && this.menuSubview === "main") {
          e.preventDefault();
          this.audio.unlock();
          this.audio.playMenuClick();
          this.startNewRun(this.selectedStartSector);
        } else if (e.code === "Enter" && this.menuSubview === "sectors") {
          e.preventDefault();
          this.audio.unlock();
          this.audio.playMenuClick();
          this.startNewRun(this.selectedStartSector);
        }
      });

      this.dom.pauseBtn.addEventListener("click", () => {
        this.togglePause();
        this.dom.pauseBtn.blur();
      });

      this.dom.restartHudBtn.addEventListener("click", () => {
        this.audio.unlock();
        this.audio.playMenuClick();
        this.startNewRun(this.selectedStartSector);
        this.dom.restartHudBtn.blur();
      });

      // Potentiometer fine-adjustment click controls (-1% / 50% / +1%)
      this.dom.potDecBtn.addEventListener("click", () => {
        this.audio.unlock();
        this.potentiometer.adjustBy(-0.01);
        this.dom.potDecBtn.blur();
      });
      this.dom.potCenterBtn.addEventListener("click", () => {
        this.audio.unlock();
        this.potentiometer.setAlpha(0.5, true);
        this.dom.potCenterBtn.blur();
      });
      this.dom.potIncBtn.addEventListener("click", () => {
        this.audio.unlock();
        this.potentiometer.adjustBy(0.01);
        this.dom.potIncBtn.blur();
      });

      // Alert Timer Controls (-5s / +5s / HOLD-RUN / manual trigger !)
      this.dom.alertDecBtn.addEventListener("click", () => {
        this.audio.unlock();
        this.audio.playMenuClick();
        this.alertDuration = Math.max(5, this.alertDuration - 5);
        this.alertTimer = Math.min(this.alertTimer, this.alertDuration);
        this._syncHUD();
        this.dom.alertDecBtn.blur();
      });

      this.dom.alertIncBtn.addEventListener("click", () => {
        this.audio.unlock();
        this.audio.playMenuClick();
        this.alertDuration = Math.min(30, this.alertDuration + 5);
        this._syncHUD();
        this.dom.alertIncBtn.blur();
      });

      this.dom.alertToggleBtn.addEventListener("click", () => {
        this.audio.unlock();
        this.audio.playMenuClick();
        this.alertPaused = !this.alertPaused;
        this.dom.alertToggleBtn.textContent = this.alertPaused ? "RUN" : "HOLD";
        this._syncHUD();
        this.dom.alertToggleBtn.blur();
      });

      this.dom.alertTriggerBtn.addEventListener("click", () => {
        this.audio.unlock();
        this._triggerAlertEvent();
        this._syncHUD();
        this.dom.alertTriggerBtn.blur();
      });

      this.dom.resumeBtn.addEventListener("click", () => this.togglePause());
      this.dom.restartBtn.addEventListener("click", () => this.startNewRun(this.selectedStartSector));
      this.dom.menuBtn.addEventListener("click", () => this.returnToMenu());

      this.dom.nextSectorBtn.addEventListener("click", () => {
        this.audio.unlock();
        this.audio.playMenuClick();
        this._loadSector(this.sectorNum + 1, false);
        this._setState("PLAYING");
      });

      this.dom.endlessBtn.addEventListener("click", () => {
        this.audio.unlock();
        this.audio.playMenuClick();
        this._loadSector(this.sectorNum + 1, false);
        this._setState("PLAYING");
      });

      this.dom.victoryMenuBtn.addEventListener("click", () => this.returnToMenu());
      this.dom.retryBtn.addEventListener("click", () => {
        this.audio.unlock();
        this.audio.playMenuClick();
        this.startNewRun(this.sectorNum);
      });
      this.dom.gameOverMenuBtn.addEventListener("click", () => this.returnToMenu());
    }

    _setupCanvasResolution() {
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(CONFIG.WIDTH * this.dpr);
      this.canvas.height = Math.round(CONFIG.HEIGHT * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    _syncAudioIcon() {
      const on = !this.audio.muted;
      this.dom.muteIcon.innerHTML = on ? "&#128266;" : "&#128263;";
      this.dom.menuAudioLabel.textContent = on ? "AUDIO: ON" : "AUDIO: OFF";
      this.dom.menuAudioRune.textContent = on ? "\u16CB" : "\u2715";
      this.dom.optAudioToggleBtn.textContent = on ? "ON" : "OFF";
      this.dom.optAudioToggleBtn.classList.toggle("active", on);
    }

    _syncMenuState() {
      this.dom.menuHighScore.textContent = Utils.formatNum(this.highScore);
      this.dom.optHighScoreText.textContent = `Current record: ${Utils.formatNum(this.highScore)}`;
      this.dom.menuSelectedSector.textContent = Utils.toRoman(this.selectedStartSector);
      this.dom.menuDifficultyBadge.textContent = this.difficulty.label;
      this.dom.playBtnLabel.textContent = this.selectedStartSector === 1
        ? "AWAKEN THE BASIN"
        : `PLAY SECTOR ${Utils.toRoman(this.selectedStartSector)}`;

      if (this.sectorCardEls) {
        this.sectorCardEls.forEach((el, idx) => {
          el.classList.toggle("selected", idx + 1 === this.selectedStartSector);
        });
      }

      this.dom.difficultyGrid.querySelectorAll(".diff-card").forEach((card) => {
        card.classList.toggle("active", card.dataset.diff === this.difficultyKey);
      });
    }

    _syncMenuHighScore() {
      this._syncMenuState();
    }

    _setState(newState) {
      this.state = newState;
      this.dom.menuOverlay.classList.toggle("hidden", newState !== "MENU");
      this.dom.pauseOverlay.classList.toggle("hidden", newState !== "PAUSED");
      this.dom.sectorClearOverlay.classList.toggle("hidden", newState !== "SECTOR_CLEAR");
      this.dom.victoryOverlay.classList.toggle("hidden", newState !== "VICTORY");
      this.dom.gameOverOverlay.classList.toggle("hidden", newState !== "GAME_OVER");
      this.dom.hud.classList.toggle("hidden", newState === "MENU");
      this.dom.touchControls.classList.toggle("hidden", !(this.input.hasTouch && newState === "PLAYING"));
      this.audio.setWindActive(newState === "PLAYING");
      this._syncHUD();
    }

    startNewRun(startSector = 1) {
      this.score = 0;
      this.combo = 1;
      this.comboTimer = 0;
      this.maxCombo = 1;
      this.totalKills = 0;
      this.totalOverloads = 0;
      this.overloadCharge = 50;
      this.stabilityTimer = 0;
      this.stabilityLockFlash = 0;
      this.stabilityLocksCount = 0;
      this.targetVoltageKv = 24.0;
      this.hitStopTimer = 0;
      this.shakeMag = 0;
      this.screenFlash = 0;
      this.alertTimer = this.alertDuration;
      this.alertPaused = false;
      this.alertFlashTimer = 0;
      this.sectorElapsedSec = 0;
      this.precisionInTime = 0;
      this.precisionTotalTime = 0;
      this.sectorMaxAlertPct = 0;
      this.voltageKv = 0;
      this.voltageHistory.fill(0);
      this.motors.leftLoad = 0;
      this.motors.rightLoad = 0;
      this.motors.leftHeat = 0;
      this.motors.rightHeat = 0;
      if (this.wind) {
        this.wind.active = false;
        this.wind.strength = 0;
        this.wind.elapsed = 0;
        this.wind.timer = 8.5;
      }
      if (this.potentiometer) {
        this.potentiometer.dragging = false;
        this.potentiometer.noiseLevel = 0;
        this.potentiometer.wiperSpeed = 0;
        this.potentiometer.setAlpha(0.55, false);
        this.potentiometer.prevAlpha = 0.55;
      }
      if (this.sentries) {
        for (const s of this.sentries) {
          s.alertness = 0;
          s.state = "PATROL";
          s.radius = s.baseRadius;
          s.cooldown = 0;
          s.waveRing = 0;
        }
      }
      // Clear any stale held input flags so restart is completely instant and clean
      this.input.mouseDown = false;
      this.input.dashQueued = false;
      this.input.overloadQueued = false;
      this.input.rightClickQueued = false;
      this.input.wiperStepQueue = 0;
      this.input.wiperJump = null;
      this.player.reset();
      this.player.maxHull = this.difficulty.maxHull;
      this.player.hull = this.difficulty.maxHull;
      this._rebuildHullPips();
      this._loadSector(startSector, false);
      this._setState("PLAYING");
      this.particles.spawnRing(this.player.x, this.player.y, 12, 110, CONFIG.COLORS.goldBright, 3, 0.45);
    }

    returnToMenu() {
      this._setMenuSubview("main");
      this._loadSector(this.selectedStartSector, true);
      this._syncMenuHighScore();
      this._setState("MENU");
    }

    togglePause() {
      if (this.state === "PLAYING") {
        this._setState("PAUSED");
      } else if (this.state === "PAUSED") {
        this._setState("PLAYING");
      }
    }

    _loadSector(num, isMenuDemo = false) {
      this.sectorNum = num;
      this.sector = SectorManager.getDefinition(num);
      this.sectorKills = 0;
      this.sectorElapsedSec = 0;
      this.precisionInTime = 0;
      this.precisionTotalTime = 0;
      this.sectorMaxAlertPct = 0;
      this.spawnTimer = 0.7;
      this.stormTimer = this.sector.stormRate || 99;
      this.overloadActiveTimer = 0;
      this.projectiles.length = 0;
      this.enemies.length = 0;
      this.shards.length = 0;
      this.hazards.length = 0;
      this.particles.clear();
      this.boss = null;
      this.prevLinkKeys.clear();

      // Apply per-sector voltage precision & sentry difficulty tuning
      this.targetToleranceKv = this.sector.voltageToleranceKv || 2.0;
      if (this.sentries) {
        const spdMult = this.sector.sentrySpeedMult || 1.0;
        const rBonus = this.sector.sentryRadiusBonus || 0;
        for (const s of this.sentries) {
          s.speed = 68 * spdMult;
          s.baseRadius = 148 + rBonus;
          s.radius = s.baseRadius;
          s.alertness = 0;
          s.state = "PATROL";
        }
      }

      this.obelisks = this.sector.obelisks.map((o, i) => new Obelisk(o.x, o.y, o.glyph, i));

      if (isMenuDemo) {
        // Charge monoliths in menu scene so the live desert background crackles!
        this.obelisks.forEach((ob) => {
          ob.charge = 100;
          ob.charged = true;
        });
      } else {
        // Slight hull repair between sectors
        if (num > 1 && this.player.hull < this.player.maxHull) {
          this.player.hull = Math.min(this.player.maxHull, this.player.hull + 1);
        }
        this.player.x = CONFIG.ARENA.cx;
        this.player.y = CONFIG.ARENA.cy + 14;
        this.player.vx = 0;
        this.player.vy = 0;
        this.player.invulnTimer = 0.85;

        if (this.sector.boss) {
          const bossScale = (1 + (num - 5) * 0.22) * this.difficulty.hpScale;
          this.boss = new Enemy("boss", CONFIG.ARENA.cx, CONFIG.ARENA.top + 88, Math.max(0.8, bossScale));
          this.enemies.push(this.boss);
          this.particles.spawnText(CONFIG.ARENA.cx, CONFIG.ARENA.cy - 40, "STORM LEVIATHAN AWAKENS", "#ff9d8a", 24, 1.5);
        } else {
          this.particles.spawnText(
            CONFIG.ARENA.cx,
            CONFIG.ARENA.cy - 30,
            `SECTOR ${Utils.toRoman(num)}`,
            CONFIG.COLORS.goldBright,
            28,
            1.25
          );
        }
      }

      this._rebuildLinks(isMenuDemo);
    }

    _rebuildLinks(silent = false) {
      this.links.length = 0;
      for (const ob of this.obelisks) ob.linkedCount = 0;

      const newKeys = new Set();
      const range = this.sector.linkRange || 400;

      for (let i = 0; i < this.obelisks.length; i++) {
        for (let j = i + 1; j < this.obelisks.length; j++) {
          const a = this.obelisks[i];
          const b = this.obelisks[j];
          if (!a.charged || !b.charged) continue;
          const d = Utils.dist(a.x, a.y, b.x, b.y);
          if (d <= range) {
            const key = `${a.id}-${b.id}`;
            newKeys.add(key);
            this.links.push({ a, b, key });
            a.linkedCount++;
            b.linkedCount++;

            if (!silent && !this.prevLinkKeys.has(key)) {
              this.audio.playLink();
              this.shakeMag = Math.max(this.shakeMag, 4.5);
              this._addOverloadCharge(CONFIG.OVERLOAD.chargeFromLink);
              const mx = (a.x + b.x) / 2;
              const my = (a.y + b.y) / 2 - 58;
              this.particles.spawnText(mx, my, "ARC LINKED!", CONFIG.COLORS.voltCyan, 17, 0.9);
              this.particles.spawnRing(mx, my, 8, 72, CONFIG.COLORS.voltCyan, 3, 0.35);
            }
          }
        }
      }
      this.prevLinkKeys = newKeys;
    }

    _addScore(points, x, y, showText = false, labelPrefix = "+") {
      const gained = Math.round(points * this.combo * this.difficulty.scoreMult);
      this.score += gained;
      if (this.score > this.highScore) {
        this.highScore = this.score;
        Storage.setHighScore(this.highScore);
      }
      if (showText && x != null && y != null) {
        this.particles.spawnText(x, y, `${labelPrefix}${gained}`, "#ffe69e", 15, 0.72);
      }
    }

    _bumpCombo(amount = 1) {
      this.combo = Math.min(12, this.combo + amount);
      this.comboTimer = CONFIG.COMBO_DURATION;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    }

    _addOverloadCharge(amount) {
      this.overloadCharge = Utils.clamp(this.overloadCharge + amount, 0, 100);
    }

    _triggerOverload() {
      if (this.overloadCharge < 100) return;
      this.overloadCharge = 0;
      this.overloadActiveTimer = CONFIG.OBELISK.overloadBurstDuration;
      this.totalOverloads++;
      this.hitStopTimer = 0.055;
      this.screenFlash = 0.42;
      this.shakeMag = Math.max(this.shakeMag, this.links.length >= 2 ? 15 : 10);
      this.audio.playOverload(this.links.length);

      // Clear hostile projectiles in a thunderous pulse
      for (const proj of this.projectiles) {
        if (!proj.isPlayer) {
          this.particles.burst(proj.x, proj.y, 4, CONFIG.COLORS.voltCyan, 40, 140, 2.5, 0.28);
          proj.dead = true;
        }
      }

      // Boost nearby obelisks & spawn radiating shockwaves
      for (const ob of this.obelisks) {
        if (ob.charged) {
          this.particles.spawnRing(ob.x, ob.y - 45, 16, 175, CONFIG.COLORS.goldBright, 5, 0.52);
          this.particles.burst(ob.x, ob.y - 50, 16, CONFIG.COLORS.voltCyan, 80, 280, 3.8, 0.48);
        } else if (Utils.dist(ob.x, ob.y, this.player.x, this.player.y) < 340) {
          ob.addCharge(45, this.audio, this.particles);
        }
      }

      this.particles.spawnRing(this.player.x, this.player.y, 18, 290, CONFIG.COLORS.voltCyan, 6, 0.55);

      let kills = 0;
      const superLinked = this.links.length >= 2;
      const damageAmt = superLinked ? 210 : 120;

      for (const enemy of this.enemies) {
        if (enemy.dead) continue;
        let hit = Utils.dist(this.player.x, this.player.y, enemy.x, enemy.y) < (superLinked ? 310 : 230);
        if (!hit && this.links.length > 0) {
          for (const link of this.links) {
            const aa = link.a.getArcAnchor();
            const bb = link.b.getArcAnchor();
            if (Utils.distToSegment(enemy.x, enemy.y, aa.x, aa.y, bb.x, bb.y) < 120 + enemy.radius) {
              hit = true;
              break;
            }
          }
        }
        if (hit) {
          const killed = enemy.damage(enemy.kind === "boss" ? damageAmt * 0.72 : damageAmt, this.particles, true);
          this.particles.burst(enemy.x, enemy.y, 12, CONFIG.COLORS.voltWhite, 60, 260, 3.2, 0.35);
          if (killed) {
            this._handleEnemyDeath(enemy, true);
            kills++;
          }
        }
      }

      if (superLinked && this.links.length >= 4 && this.player.hull < this.player.maxHull) {
        this.player.hull++;
        this.particles.spawnText(this.player.x, this.player.y - 38, "+1 HULL", "#7dffb3", 17, 1.0);
      }

      this._bumpCombo(superLinked ? 2 : 1);
      const banner = superLinked
        ? `CHAIN OVERLOAD! ${kills > 0 ? kills + " VAPORIZED" : ""}`
        : "ARC NOVA!";
      this.particles.spawnText(CONFIG.ARENA.cx, CONFIG.ARENA.cy - 92, banner, CONFIG.COLORS.goldBright, 24, 1.15);
    }

    _spawnEnemy(forcedKind = null, x = null, y = null) {
      const kind = forcedKind || Utils.pick(this.sector.pool);
      let sx = x;
      let sy = y;
      if (sx == null || sy == null) {
        const edge = Utils.randInt(0, 3);
        if (edge === 0) {
          sx = Utils.rand(CONFIG.ARENA.left, CONFIG.ARENA.right);
          sy = CONFIG.ARENA.top - 12;
        } else if (edge === 1) {
          sx = CONFIG.ARENA.right + 12;
          sy = Utils.rand(CONFIG.ARENA.top, CONFIG.ARENA.bottom);
        } else if (edge === 2) {
          sx = Utils.rand(CONFIG.ARENA.left, CONFIG.ARENA.right);
          sy = CONFIG.ARENA.bottom + 12;
        } else {
          sx = CONFIG.ARENA.left - 12;
          sy = Utils.rand(CONFIG.ARENA.top, CONFIG.ARENA.bottom);
        }
      }
      const scale = (1 + (this.sectorNum - 1) * 0.14) * this.difficulty.hpScale;
      this.enemies.push(new Enemy(kind, sx, sy, scale));
    }

    _handleEnemyDeath(enemy, fromChain = false) {
      this.totalKills++;
      if (enemy.kind !== "boss") this.sectorKills++;
      this.audio.playEnemyDeath(enemy.kind);
      this._bumpCombo(1);
      if (fromChain) this.comboTimer = CONFIG.COMBO_DURATION;
      this._addScore(enemy.score * (fromChain ? 1.5 : 1), enemy.x, enemy.y - 14, true);
      this._addOverloadCharge(CONFIG.OVERLOAD.chargeFromKill * (fromChain ? 0.45 : 1));

      const burstColor = enemy.kind === "weaver"
        ? CONFIG.COLORS.violet
        : fromChain
          ? CONFIG.COLORS.voltCyan
          : "#ff9e5e";
      this.particles.burst(enemy.x, enemy.y, enemy.kind === "boss" ? 55 : 14, burstColor, 65, enemy.kind === "boss" ? 360 : 210, 3.6, 0.42);
      this.particles.spawnRing(enemy.x, enemy.y, 6, enemy.radius * 2.4, burstColor, 3, 0.32);

      if (enemy.kind === "boss") {
        this.boss = null;
        this.shakeMag = 20;
        this.screenFlash = 0.6;
        this.hitStopTimer = 0.08;
      }

      for (let i = 0; i < enemy.shards; i++) {
        this.shards.push(new VoltageShard(enemy.x + Utils.rand(-12, 12), enemy.y + Utils.rand(-12, 12)));
      }
    }

    _damagePlayer() {
      if (this.player.invulnTimer > 0 || this.state !== "PLAYING") return;
      this.player.hull--;
      this.player.invulnTimer = CONFIG.PLAYER.invulnDuration;
      this.combo = 1;
      this.comboTimer = 0;
      this.shakeMag = Math.max(this.shakeMag, 12);
      this.screenFlash = 0.28;
      this.audio.playPlayerHit();
      this.particles.burst(this.player.x, this.player.y, 20, CONFIG.COLORS.crimson, 90, 260, 3.6, 0.45);
      this.particles.spawnRing(this.player.x, this.player.y, 12, 84, CONFIG.COLORS.crimson, 4, 0.38);

      if (this.player.hull <= 0) {
        this.audio.playGameOver();
        this._populateSummary(this.dom.gameOverStats);
        this._setState("GAME_OVER");
      }
    }

    _populateSummary(container) {
      const precisionPct = this.precisionTotalTime > 0
        ? Math.round((this.precisionInTime / this.precisionTotalTime) * 100)
        : 0;
      const elapsedSec = Math.round(this.sectorElapsedSec);
      const mm = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
      const ss = String(elapsedSec % 60).padStart(2, "0");
      container.innerHTML = `
        <div class="summary-cell"><span class="s-label">SCORE</span><span class="s-val">${Utils.formatNum(this.score)}</span></div>
        <div class="summary-cell"><span class="s-label">BEST</span><span class="s-val s-cyan">${Utils.formatNum(this.highScore)}</span></div>
        <div class="summary-cell"><span class="s-label">SECTOR</span><span class="s-val">${Utils.toRoman(this.sectorNum)}</span></div>
        <div class="summary-cell"><span class="s-label">TIME</span><span class="s-val">${mm}:${ss}</span></div>
        <div class="summary-cell"><span class="s-label">PRECISION</span><span class="s-val s-cyan">${precisionPct}%</span></div>
        <div class="summary-cell"><span class="s-label">PEAK ALERT</span><span class="s-val">${this.sectorMaxAlertPct}%</span></div>
      `;
    }

    _loop(now) {
      if (!this.lastTime) this.lastTime = now;
      const dt = Math.min(CONFIG.MAX_DT, Math.max(0, (now - this.lastTime) / 1000));
      this.lastTime = now;

      this._handleGlobalKeys();
      this._update(dt);
      this._render();

      requestAnimationFrame((t) => this._loop(t));
    }

    _handleGlobalKeys() {
      if (this.input.consume("muteQueued")) {
        this.audio.unlock();
        this.audio.toggleMute();
        this._syncAudioIcon();
      }
      if (this.input.consume("pauseQueued")) {
        if (this.state === "MENU" && this.menuSubview !== "main") {
          this.audio.playMenuClick();
          this._setMenuSubview("main");
        } else if (this.state === "PLAYING" || this.state === "PAUSED") {
          this.togglePause();
        }
      }
      if (this.input.consume("restartQueued")) {
        if (this.state !== "MENU") {
          this.audio.unlock();
          this.audio.playMenuClick();
          this.startNewRun(this.state === "GAME_OVER" ? this.sectorNum : this.selectedStartSector);
        }
      }
      // Fine potentiometer wiper adjustments (-/+, 0, Home/End) work during PLAYING and PAUSED
      if (this.state === "PLAYING" || this.state === "PAUSED") {
        if (this.input.wiperStepQueue !== 0) {
          const steps = this.input.wiperStepQueue;
          this.input.wiperStepQueue = 0;
          this.potentiometer.adjustBy(steps * 0.01);
        }
        if (this.input.wiperJump !== null) {
          const target = this.input.wiperJump;
          this.input.wiperJump = null;
          this.potentiometer.setAlpha(target, true);
        }
      } else {
        this.input.wiperStepQueue = 0;
        this.input.wiperJump = null;
      }
    }

    _update(dt) {
      this.background.update(dt);

      if (this.resetConfirmTimer > 0) {
        this.resetConfirmTimer -= dt;
        if (this.resetConfirmTimer <= 0) this._resetBestCancel();
      }

      if (this.shakeMag > 0) this.shakeMag = Math.max(0, this.shakeMag - dt * 36);
      if (this.screenFlash > 0) this.screenFlash = Math.max(0, this.screenFlash - dt * 1.9);

      if (this.state === "MENU") {
        // Gentle idle obelisk pulse & glowing golden rune sparks in live menu backdrop
        for (const ob of this.obelisks) ob.update(dt, false);
        if (this.fxEnabled) {
          this.menuSparkTimer -= dt;
          if (this.menuSparkTimer <= 0) {
            this.menuSparkTimer = 0.085;
            this.particles.spawnSpark(
              Utils.rand(80, CONFIG.WIDTH - 80),
              Utils.rand(CONFIG.HEIGHT - 40, CONFIG.HEIGHT - 160),
              Utils.rand(-18, 18),
              Utils.rand(-52, -24),
              Math.random() < 0.78 ? "#ffd875" : "#57f0ff",
              Utils.rand(2.1, 3.8),
              Utils.rand(1.1, 2.0)
            );
          }
        }
        this.particles.update(dt);
        return;
      }

      if (this.state !== "PLAYING") {
        // Keep continuous keyboard wiper slide working even while paused
        if (this.state === "PAUSED") {
          if (this.input.keys.has("BracketLeft") || this.input.keys.has("KeyZ")) {
            this.potentiometer.adjustBy(-0.42 * dt);
          }
          if (this.input.keys.has("BracketRight") || this.input.keys.has("KeyC")) {
            this.potentiometer.adjustBy(0.42 * dt);
          }
          this.potentiometer.update(dt, this.voltageKv);
          this._syncPotentiometerHUD();
        }
        this.particles.update(dt * 0.5);
        return;
      }

      if (this.hitStopTimer > 0) {
        this.hitStopTimer -= dt;
        return;
      }

      // Combo decay
      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.combo = 1;
      }

      if (this.overloadActiveTimer > 0) {
        this.overloadActiveTimer -= dt;
      } else {
        const resBonus = this.potentiometer.isOptimal() ? 1.55 : 1.0;
        this._addOverloadCharge(CONFIG.OVERLOAD.passiveRate * resBonus * dt);
      }

      // Keyboard fine-tuning for potentiometer wiper ([ / ] or Z / C)
      if (this.input.keys.has("BracketLeft") || this.input.keys.has("KeyZ")) {
        this.potentiometer.adjustBy(-0.52 * dt);
      }
      if (this.input.keys.has("BracketRight") || this.input.keys.has("KeyC")) {
        this.potentiometer.adjustBy(0.52 * dt);
      }

      // Faster dash recharge when running cool (low wiper position)
      if (this.potentiometer.alpha < 0.3 && this.player.dashCooldown > 0) {
        this.player.dashCooldown = Math.max(0, this.player.dashCooldown - dt * 0.25);
      }

      // Player input & movement
      const moveVec = this.input.getMoveVector();
      if (this.input.consume("dashQueued") && this.player.startDash(moveVec)) {
        this.audio.playDash();
        this.particles.spawnRing(this.player.x, this.player.y, 8, 46, CONFIG.COLORS.voltCyan, 3, 0.25);
      }
      if (this.input.consume("overloadQueued")) {
        this._triggerOverload();
      }

      // Touch auto-aim at nearest enemy if using touch stick
      let aimX = this.input.mouseX;
      let aimY = this.input.mouseY;
      let shouldFire = this.input.mouseDown;
      if (this.input.hasTouch && this.input.touchMove.active && this.enemies.length > 0) {
        let closest = null;
        let bestD = Infinity;
        for (const e of this.enemies) {
          const d = Utils.dist(this.player.x, this.player.y, e.x, e.y);
          if (d < bestD) { bestD = d; closest = e; }
        }
        if (closest) {
          aimX = closest.x;
          aimY = closest.y;
          shouldFire = true;
        }
      }

      this.player.update(dt, moveVec, aimX, aimY, this.particles);

      // Firing electric arc bolts (suppress when dragging potentiometer wiper)
      if (shouldFire && !this.potentiometer.dragging && this.player.fireTimer <= 0) {
        this.audio.unlock();
        this.player.fireTimer = CONFIG.PLAYER.fireCooldown;
        const speed = 760;
        const angle = Math.atan2(aimY - this.player.y, aimX - this.player.x);
        const boltDamage = Math.round(20 * this.potentiometer.getOutputMultiplier());
        this.projectiles.push(new Projectile(
          this.player.x + Math.cos(angle) * 20,
          this.player.y + Math.sin(angle) * 20,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed,
          true,
          boltDamage,
          5.5
        ));
        this.audio.playShot();
        this.particles.spawnSpark(
          this.player.x + Math.cos(angle) * 22,
          this.player.y + Math.sin(angle) * 22,
          Math.cos(angle) * 90,
          Math.sin(angle) * 90,
          CONFIG.COLORS.voltWhite,
          2.8,
          0.14
        );
      }

      // Proximity tether charges nearest uncharged obelisk when flying near it
      const chargeMult = this.potentiometer.getOutputMultiplier();
      for (const ob of this.obelisks) {
        const d = Utils.dist(this.player.x, this.player.y, ob.x, ob.y);
        if (!ob.charged && d < CONFIG.PLAYER.tetherRange) {
          ob.addCharge(CONFIG.PLAYER.tetherChargeRate * chargeMult * dt, this.audio, this.particles);
        }
        if (ob.update(dt, true)) {
          this.audio.playObeliskCharged();
          this.particles.spawnRing(ob.x, ob.y - 36, 14, 92, CONFIG.COLORS.voltCyan, 4, 0.45);
        }
      }

      this._rebuildLinks(false);

      // Spawn enemies
      const needMore = this.sector.boss ? this.boss !== null : this.sectorKills < this.sector.targetKills;
      const maxActive = this.sector.boss ? 9 : 15 + Math.floor(this.sectorNum * 1.4);
      if (needMore && this.enemies.length < maxActive) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          this.spawnTimer = this.sector.spawnInterval * Utils.rand(0.82, 1.18);
          this._spawnEnemy();
        }
      }

      // Desert storm / Alert Timer countdown cycle
      if (this.alertFlashTimer > 0) this.alertFlashTimer -= dt;
      if (!this.alertPaused) {
        this.alertTimer -= dt;
        if (this.alertTimer <= 0) {
          this._triggerAlertEvent();
        }
      }

      // Live Voltage & Twin Motor telemetry update
      this._updateTelemetry(dt, shouldFire && !this.potentiometer.dragging);
      this.potentiometer.update(dt, this.voltageKv);
      this._updateStability(dt);

      // Track per-sector elapsed time, precision %, and peak sentry alert %
      this.sectorElapsedSec += dt;
      this.precisionTotalTime += dt;
      if (Math.abs(this.potentiometer.vOutKv - this.targetVoltageKv) <= this.targetToleranceKv) {
        this.precisionInTime += dt;
      }

      // Patrol sound-sensitive sentries (calculate alert from noise, distance & speed; lose at 100%)
      let detectedLost = false;
      for (const s of this.sentries) {
        s.update(
          dt,
          this.potentiometer.noiseLevel,
          this.potentiometer.wiperSpeed,
          this.player,
          () => {
            this.audio.playSentryAlert();
            this.shakeMag = Math.max(this.shakeMag, 5);
            this.alertFlashTimer = Math.max(this.alertFlashTimer, 0.9);
            this.stabilityTimer = Math.max(0, this.stabilityTimer - 0.75);
            this.particles.spawnText(
              CONFIG.ARENA.cx,
              CONFIG.ARENA.top + 72,
              "SENTRY ALERT! SLOW DOWN",
              "#ff8e88",
              17,
              1.15
            );
          },
          () => {
            detectedLost = true;
          },
          this.sector.sentryAlertMult || 1.0
        );
        const pctNow = Math.round(s.alertness * 100);
        if (pctNow > this.sectorMaxAlertPct) this.sectorMaxAlertPct = pctNow;
      }
      if (detectedLost && this.state === "PLAYING") {
        this.audio.playGameOver();
        this.shakeMag = 16;
        this.screenFlash = 0.45;
        this.particles.spawnText(CONFIG.ARENA.cx, CONFIG.ARENA.cy - 40, "DETECTED — 100% ALERT!", "#ff6b6b", 26, 1.5);
        this._populateSummary(this.dom.gameOverStats);
        this._setState("GAME_OVER");
        return;
      }

      // Update hazards
      for (let i = this.hazards.length - 1; i >= 0; i--) {
        const h = this.hazards[i];
        const didStrike = h.update(dt);
        if (didStrike) {
          this.audio.playThunder();
          this.shakeMag = Math.max(this.shakeMag, 6.5);
          this.particles.spawnRing(h.x, h.y, 10, h.radius * 1.25, CONFIG.COLORS.voltWhite, 4, 0.35);
          this.particles.burst(h.x, h.y, 14, CONFIG.COLORS.voltCyan, 70, 220, 3, 0.35);
          if (Utils.dist(this.player.x, this.player.y, h.x, h.y) < h.radius - 6) {
            this._damagePlayer();
          }
          for (const e of this.enemies) {
            if (Utils.dist(e.x, e.y, h.x, h.y) < h.radius + e.radius) {
              if (e.damage(65, this.particles, true)) this._handleEnemyDeath(e, true);
            }
          }
        }
        if (h.dead) this.hazards.splice(i, 1);
      }

      // Update projectiles & collisions
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        p.update(dt);
        if (p.dead) {
          this.projectiles.splice(i, 1);
          continue;
        }

        if (p.isPlayer) {
          // Check obelisk charging hit (shots pass freely through already-charged monoliths)
          let hitObelisk = false;
          for (const ob of this.obelisks) {
            if (!ob.charged && Utils.dist(p.x, p.y, ob.x, ob.y - 26) < 30) {
              ob.addCharge(CONFIG.OBELISK.shotCharge, this.audio, this.particles);
              this.particles.burst(p.x, p.y, 5, CONFIG.COLORS.voltCyan, 40, 120, 2.2, 0.22);
              p.dead = true;
              hitObelisk = true;
              break;
            }
          }
          if (hitObelisk) {
            this.projectiles.splice(i, 1);
            continue;
          }

          // Check enemy hit
          for (const e of this.enemies) {
            if (e.dead) continue;
            if (Utils.dist(p.x, p.y, e.x, e.y) < e.radius + p.radius) {
              const killed = e.damage(p.damage, this.particles, false);
              if (killed) this._handleEnemyDeath(e, false);
              else this.audio.playHit(e.kind === "bastion" || e.kind === "boss");
              p.dead = true;
              break;
            }
          }
        } else {
          // Enemy projectile vs player
          if (Utils.dist(p.x, p.y, this.player.x, this.player.y) < this.player.radius + p.radius - 3) {
            p.dead = true;
            this._damagePlayer();
          }
        }

        if (p.dead) this.projectiles.splice(i, 1);
      }

      // Update enemies & active arc damage
      const arcDps = CONFIG.OBELISK.arcDamagePerSec * (this.overloadActiveTimer > 0 ? 2.5 : 1);
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (e.dead) {
          this.enemies.splice(i, 1);
          continue;
        }
        e.update(dt, this.player, this.obelisks, this.projectiles, (k, sx, sy) => this._spawnEnemy(k, sx, sy), this.particles);

        // Contact with active obelisk voltage arcs
        for (const link of this.links) {
          const aa = link.a.getArcAnchor();
          const bb = link.b.getArcAnchor();
          const dSeg = Utils.distToSegment(e.x, e.y, aa.x, aa.y, bb.x, bb.y);
          // Also check ground-projection line so arcs feel forgiving & super satisfying
          const dGround = Utils.distToSegment(e.x, e.y, link.a.x, link.a.y - 18, link.b.x, link.b.y - 18);
          if (Math.min(dSeg, dGround) < e.radius + (this.overloadActiveTimer > 0 ? 26 : 12)) {
            const killed = e.damage(arcDps * dt, this.particles, true);
            if (Math.random() < 0.35) {
              this.particles.spawnSpark(e.x, e.y, Utils.rand(-120, 120), Utils.rand(-120, 120), CONFIG.COLORS.voltCyan, 2.5, 0.2);
            }
            this.audio.playArcSizzle();
            if (killed) {
              this._handleEnemyDeath(e, true);
              break;
            }
          }
        }

        if (e.dead) {
          this.enemies.splice(i, 1);
          continue;
        }

        // Player collision
        if (Utils.dist(e.x, e.y, this.player.x, this.player.y) < e.radius + this.player.radius - 4) {
          this._damagePlayer();
          if (e.kind !== "boss") {
            const nx = (e.x - this.player.x) || 1;
            const ny = (e.y - this.player.y) || 1;
            const len = Math.hypot(nx, ny);
            e.vx += (nx / len) * 260;
            e.vy += (ny / len) * 260;
          }
        }
      }

      // Voltage shards pickup
      for (let i = this.shards.length - 1; i >= 0; i--) {
        const s = this.shards[i];
        const picked = s.update(dt, this.player);
        if (picked) {
          this.audio.playShard(Math.floor(this.combo));
          this._addScore(25, s.x, s.y - 8, false);
          this._addOverloadCharge(CONFIG.OVERLOAD.chargeFromShard);
          this.particles.burst(s.x, s.y, 4, CONFIG.COLORS.voltCyan, 35, 110, 2, 0.2);
        }
        if (s.dead) this.shards.splice(i, 1);
      }

      this.particles.update(dt);
      this._updateDesertWind(dt);

      // Check sector clear condition
      const sectorCleared = this.sector.boss
        ? this.boss === null && this.enemies.length === 0
        : this.sectorKills >= this.sector.targetKills && this.enemies.length === 0;

      if (sectorCleared) {
        this.audio.playSectorClear();
        this._addScore(500 * this.sectorNum, null, null, false);
        const precisionPct = this.precisionTotalTime > 0
          ? Math.round((this.precisionInTime / this.precisionTotalTime) * 100)
          : 0;
        this.progress = Storage.recordSectorClear(
          this.sectorNum,
          this.sectorElapsedSec,
          precisionPct,
          this.sectorMaxAlertPct
        );
        this._buildSectorGrid();
        if (this.sectorNum === 5) {
          this._populateSummary(this.dom.victoryStats);
          this._setState("VICTORY");
        } else {
          this.dom.clearTitle.textContent = `SECTOR ${Utils.toRoman(this.sectorNum)} CLEAR`;
          this._populateSummary(this.dom.clearStats);
          this._setState("SECTOR_CLEAR");
        }
        return;
      }

      this._syncHUD();
    }

    _syncHUD() {
      this.dom.scoreVal.textContent = Utils.formatNum(this.score);
      this.dom.highScoreVal.textContent = Utils.formatNum(this.highScore);
      this.dom.sectorLabel.textContent = `SECTOR ${Utils.toRoman(this.sectorNum)}`;
      this.dom.linkStatus.textContent = `${this.links.length} LINK${this.links.length === 1 ? "" : "S"}`;

      if (this.combo > 1) {
        this.dom.comboBadge.classList.remove("hidden");
        this.dom.comboBadge.textContent = `x${Math.floor(this.combo)}`;
      } else {
        this.dom.comboBadge.classList.add("hidden");
      }

      const progress = this.sector.boss && this.boss
        ? 1 - this.boss.hp / this.boss.maxHp
        : Utils.clamp(this.sectorKills / Math.max(1, this.sector.targetKills), 0, 1);
      this.dom.waveProgressFill.style.width = `${Math.round(progress * 100)}%`;

      // Boss health bar
      if (this.boss && !this.boss.dead) {
        this.dom.bossBar.classList.remove("hidden");
        this.dom.bossFill.style.width = `${Math.round(Utils.clamp(this.boss.hp / this.boss.maxHp, 0, 1) * 100)}%`;
      } else {
        this.dom.bossBar.classList.add("hidden");
      }

      // Hull pips
      const crit = this.player.hull <= 1;
      for (let i = 0; i < this.hullPipEls.length; i++) {
        const el = this.hullPipEls[i];
        el.classList.toggle("active", i < this.player.hull);
        el.classList.toggle("critical", crit && i < this.player.hull);
      }

      // Overload Capacitor
      this.dom.capacitorFill.style.width = `${Math.round(this.overloadCharge)}%`;
      const ready = this.overloadCharge >= 100;
      this.dom.capacitorPanel.classList.toggle("ready", ready);
      this.dom.overloadHint.textContent = ready
        ? (this.links.length >= 2 ? "[E / RMB] CHAIN OVERLOAD!" : "[E / RMB] ARC NOVA!")
        : `${Math.round(this.overloadCharge)}%`;

      // Dash cooldown gauge
      const dashReady = Utils.clamp(1 - this.player.dashCooldown / CONFIG.PLAYER.dashCooldown, 0, 1);
      this.dom.dashFill.style.width = `${Math.round(dashReady * 100)}%`;

      // Dynamic Voltage HUD
      const vRatio = Utils.clamp(this.voltageKv / 120, 0, 1);
      this.dom.voltageVal.textContent = this.voltageKv.toFixed(1);
      this.dom.voltageFill.style.width = `${Math.round(vRatio * 100)}%`;

      let vState = "NOMINAL";
      const isVoltCrit = this.player.hull <= 1 || this.alertFlashTimer > 0.25;
      const isOverload = this.overloadActiveTimer > 0 || this.voltageKv >= 96;
      const isSurge = this.voltageKv >= 55 || this.links.length >= 2;
      if (this.voltageKv < 10) vState = "DORMANT";
      else if (isOverload) vState = "OVERLOAD";
      else if (isVoltCrit) vState = "CRITICAL";
      else if (isSurge) vState = "SURGE";

      this.dom.voltageState.textContent = vState;
      this.dom.voltagePanel.classList.toggle("overload", isOverload);
      this.dom.voltagePanel.classList.toggle("surge", !isOverload && !isVoltCrit && isSurge);
      this.dom.voltagePanel.classList.toggle("critical", !isOverload && isVoltCrit);

      // Update live oscilloscope waveform SVG polyline
      const w = 88;
      const h = 22;
      const pts = this.voltageHistory.map((val, idx) => {
        const px = (idx / (this.voltageHistory.length - 1)) * w;
        const norm = Utils.clamp(val / 120, 0, 1);
        const py = h - 3 - norm * (h - 6);
        return `${px.toFixed(1)},${py.toFixed(1)}`;
      }).join(" ");
      this.dom.voltageWaveLine.setAttribute("points", pts);
      this.dom.voltageWaveLine.setAttribute(
        "stroke",
        isOverload ? "#ffe38f" : isVoltCrit ? "#ff6b6b" : "#57f0ff"
      );

      // Twin Motor Status (powered live by Potentiometer Vout!)
      const tm = this.twinMotors;
      const lPct = Math.round(this.motors.leftLoad * 100);
      const rPct = Math.round(this.motors.rightLoad * 100);
      const boosting = this.player.dashTimer > 0;
      const lWarm = this.motors.leftHeat > 0.68;
      const rWarm = this.motors.rightHeat > 0.68;
      const bothPowered = tm.leftPowered && tm.rightPowered;

      this.dom.motorsPanel.classList.toggle("powered", !boosting && bothPowered);
      this.dom.motorsPanel.classList.toggle("boost", boosting);

      this.dom.motorLeftFill.style.width = `${lPct}%`;
      this.dom.motorRightFill.style.width = `${rPct}%`;
      this.dom.motorLeftVal.textContent = `${lPct}%`;
      this.dom.motorRightVal.textContent = `${rPct}%`;
      this.dom.motorLeftVI.textContent = `${tm.leftKv.toFixed(1)}kV \u00B7 ${tm.leftCurrentA.toFixed(2)}A`;
      this.dom.motorRightVI.textContent = `${tm.rightKv.toFixed(1)}kV \u00B7 ${tm.rightCurrentA.toFixed(2)}A`;

      this.dom.motorLeftFill.classList.toggle("boost", boosting);
      this.dom.motorRightFill.classList.toggle("boost", boosting);
      this.dom.motorLeftFill.classList.toggle("warm", !boosting && lWarm);
      this.dom.motorRightFill.classList.toggle("warm", !boosting && rWarm);

      const lState = boosting ? "BOOST" : tm.leftKv < 1.5 ? "OFF" : tm.leftPowered ? "PWR" : "LOW";
      const rState = boosting ? "BOOST" : tm.rightKv < 1.5 ? "OFF" : tm.rightPowered ? "PWR" : "LOW";
      this.dom.motorLeftState.textContent = lState;
      this.dom.motorRightState.textContent = rState;
      this.dom.motorLeftState.className = boosting ? "boost" : tm.leftPowered ? "powered" : tm.leftKv >= 1.5 ? "low" : "";
      this.dom.motorRightState.className = boosting ? "boost" : tm.rightPowered ? "powered" : tm.rightKv >= 1.5 ? "low" : "";

      if (boosting) {
        this.dom.motorSyncBadge.textContent = "BOOST";
        this.dom.motorSyncBadge.className = "motor-sync boost";
      } else if (bothPowered) {
        this.dom.motorSyncBadge.textContent = "BOTH ON";
        this.dom.motorSyncBadge.className = "motor-sync";
      } else if (tm.leftKv < 1.5 && tm.rightKv < 1.5) {
        this.dom.motorSyncBadge.textContent = "OFF";
        this.dom.motorSyncBadge.className = "motor-sync diff";
      } else {
        this.dom.motorSyncBadge.textContent = "LOW V";
        this.dom.motorSyncBadge.className = "motor-sync diff";
      }

      tm.draw(boosting, lWarm, rWarm);

      // Alert Timer Control
      const secsLeft = Math.max(0, Math.ceil(this.alertTimer));
      const mm = String(Math.floor(secsLeft / 60)).padStart(2, "0");
      const ss = String(secsLeft % 60).padStart(2, "0");
      this.dom.alertTimeVal.textContent = `${mm}:${ss}`;
      const aRatio = Utils.clamp(this.alertTimer / Math.max(1, this.alertDuration), 0, 1);
      this.dom.alertFill.style.width = `${Math.round(aRatio * 100)}%`;

      const alertCrit = this.alertFlashTimer > 0 || (!this.alertPaused && this.alertTimer <= 2.2);
      const alertWarn = !alertCrit && !this.alertPaused && this.alertTimer <= 5.0;
      this.dom.alertPanel.classList.toggle("paused", this.alertPaused);
      this.dom.alertPanel.classList.toggle("warning", alertWarn);
      this.dom.alertPanel.classList.toggle("critical", alertCrit);
      this.dom.alertStatus.textContent = this.alertPaused
        ? "HOLD"
        : this.alertFlashTimer > 0
          ? "SURGE!"
          : alertCrit
            ? "IMMINENT"
            : alertWarn
              ? "ALERT"
              : "LIVE";
      this.dom.alertToggleBtn.textContent = this.alertPaused ? "RUN" : "HOLD";

      // Update pause button icon cleanly between Pause and Resume
      if (this.dom.pauseIcon) {
        this.dom.pauseIcon.innerHTML = this.state === "PAUSED" ? "&#9654;" : "&#10074;&#10074;";
      }

      // Potentiometer Voltage Divider HUD Sync (exact resistance & divider readouts)
      this._syncPotentiometerHUD();
    }

    _syncPotentiometerHUD() {
      const pot = this.potentiometer;
      if (!pot) return;
      this.dom.potTotalVal.textContent = `${pot.totalKOhm.toFixed(2)} k\u03A9`;
      this.dom.potR1Val.textContent = PotentiometerDivider.formatResistance(pot.r1KOhm);
      this.dom.potR2Val.textContent = PotentiometerDivider.formatResistance(pot.r2KOhm);
      this.dom.potVoutVal.textContent = `${pot.vOutKv.toFixed(1)} kV`;
      this.dom.potCurrVal.textContent = `${pot.currentA.toFixed(2)} A`;
      this.dom.potPctVal.textContent = `${Math.round(pot.alpha * 100)}%`;

      const modeLabel = pot.mode === "optimal" ? "OPTIMAL" : pot.mode === "overdrive" ? "OVERDRIVE" : "COOLING";
      this.dom.potModeChip.textContent = modeLabel;
      this.dom.potModeChip.className = "pot-mode-chip" + (pot.mode === "optimal" ? " optimal" : pot.mode === "overdrive" ? " overdrive" : "");
      this.dom.potPanel.classList.toggle("optimal", pot.mode === "optimal");
      this.dom.potPanel.classList.toggle("overdrive", pot.mode === "overdrive");

      // Precise Target Voltage & 3.0s Stability Indicator Lights (Green / Yellow)
      const inTarget = Math.abs(pot.vOutKv - this.targetVoltageKv) <= this.targetToleranceKv;
      const stabilized = this.stabilityLockFlash > 0;
      const stabPct = stabilized ? 100 : Utils.clamp((this.stabilityTimer / this.stabilityRequired) * 100, 0, 100);

      this.dom.targetVoltVal.textContent = `${this.targetVoltageKv.toFixed(1)} kV`;
      this.dom.stabilityTimerVal.textContent = stabilized
        ? "3.0 / 3.0s"
        : `${this.stabilityTimer.toFixed(1)} / ${this.stabilityRequired.toFixed(1)}s`;
      this.dom.stabilityFill.style.width = `${Math.round(stabPct)}%`;

      // Green & Yellow Light states:
      // - Stabilized (3.0s completed): Green SOLID ON, Yellow OFF
      // - Holding inside ±2.0 kV (< 3.0s): Green PULSING + Yellow ON (stabilizing)
      // - Outside target: Yellow SOLID ON, Green OFF
      this.dom.stabGreenLed.classList.toggle("active", stabilized || inTarget);
      this.dom.stabGreenLed.classList.toggle("pulse", !stabilized && inTarget);
      this.dom.stabYellowLed.classList.toggle("active", !stabilized);

      this.dom.stabStateText.textContent = stabilized
        ? "STABILIZED!"
        : inTarget
          ? "HOLDING..."
          : "TUNING";
      this.dom.potPanel.classList.toggle("in-target", !stabilized && inTarget);
      this.dom.potPanel.classList.toggle("stabilized", stabilized);

      pot.draw(this.targetVoltageKv, inTarget, stabilized);

      // Immediately refresh twin motor supplied V/I when wiper moves (even while paused)
      if (this.twinMotors && this.state === "PAUSED") {
        this.twinMotors.update(0, pot.vOutKv, this.motors.leftLoad, this.motors.rightLoad, false);
        this.dom.motorLeftVI.textContent = `${this.twinMotors.leftKv.toFixed(1)}kV \u00B7 ${this.twinMotors.leftCurrentA.toFixed(2)}A`;
        this.dom.motorRightVI.textContent = `${this.twinMotors.rightKv.toFixed(1)}kV \u00B7 ${this.twinMotors.rightCurrentA.toFixed(2)}A`;
        this.twinMotors.draw(false, this.motors.leftHeat > 0.68, this.motors.rightHeat > 0.68);
      }
    }

    _updateTelemetry(dt, isFiring) {
      // Dynamic voltage derived from Sanctum baseline + obelisk charges, active links, firing draw & overload
      let chargeSum = 0;
      for (const ob of this.obelisks) chargeSum += ob.charge;
      const avgCharge = this.obelisks.length ? chargeSum / this.obelisks.length : 0;
      const baseKv = 18.0 + avgCharge * 0.42 + this.links.length * 11.5;
      const fireDraw = isFiring ? 6.5 : 0;
      const overloadBoost = this.overloadActiveTimer > 0 ? 48 : 0;
      const stormSpike = this.alertFlashTimer > 0 ? 18 : 0;
      const ripple = (this.links.length > 0 || isFiring) ? Math.sin(performance.now() * 0.028) * 3.8 + Utils.rand(-2.2, 2.2) : Math.sin(performance.now() * 0.01) * 0.8;
      const targetKv = Utils.clamp(baseKv + fireDraw + overloadBoost + stormSpike + ripple, 0, 125);
      this.voltageKv = Utils.lerp(this.voltageKv, targetKv, Math.min(1, dt * 10));

      this.waveSampleTimer -= dt;
      if (this.waveSampleTimer <= 0) {
        this.waveSampleTimer = 0.055;
        this.voltageHistory.shift();
        this.voltageHistory.push(this.voltageKv);
      }

      // Twin Motor differential load & thermal simulation from player skimmer physics
      const speedNorm = Utils.clamp(Math.hypot(this.player.vx, this.player.vy) / CONFIG.PLAYER.maxSpeed, 0, 1);
      let dAngle = this.player.angle - this.motors.prevAngle;
      while (dAngle > Math.PI) dAngle -= Math.PI * 2;
      while (dAngle < -Math.PI) dAngle += Math.PI * 2;
      this.motors.prevAngle = this.player.angle;
      const turnTorque = Utils.clamp((dAngle / Math.max(dt, 0.016)) * 0.08, -0.35, 0.35);

      const fireLoad = isFiring ? 0.14 : 0;
      let targetL = this.player.dashTimer > 0 ? 1.0 : Utils.clamp(0.1 + speedNorm * 0.72 + fireLoad + Math.max(0, turnTorque), 0.08, 1);
      let targetR = this.player.dashTimer > 0 ? 1.0 : Utils.clamp(0.1 + speedNorm * 0.72 + fireLoad + Math.max(0, -turnTorque), 0.08, 1);

      this.motors.leftLoad = Utils.lerp(this.motors.leftLoad, targetL, Math.min(1, dt * 12));
      this.motors.rightLoad = Utils.lerp(this.motors.rightLoad, targetR, Math.min(1, dt * 12));

      const heatRateL = (this.motors.leftLoad > 0.78 || this.potentiometer.alpha > 0.75) ? 0.34 : -0.22;
      const heatRateR = (this.motors.rightLoad > 0.78 || this.potentiometer.alpha > 0.75) ? 0.34 : -0.22;
      this.motors.leftHeat = Utils.clamp(this.motors.leftHeat + heatRateL * dt, 0, 1);
      this.motors.rightHeat = Utils.clamp(this.motors.rightHeat + heatRateR * dt, 0, 1);

      // Update spinning twin motor turbine mechanisms powered by live potentiometer Vout
      this.twinMotors.update(
        dt,
        this.potentiometer.vOutKv,
        this.motors.leftLoad,
        this.motors.rightLoad,
        this.player.dashTimer > 0
      );
    }

    _pickNextTargetVoltage() {
      // Pick an achievable target inside 35%-75% of current bus Vin so it's always reachable
      const vIn = Math.max(36, this.voltageKv);
      const minV = Math.max(16, vIn * 0.35);
      const maxV = Math.min(48, vIn * 0.78);
      let next = Math.round(Utils.rand(minV, maxV) * 2) / 2;
      if (Math.abs(next - this.targetVoltageKv) < 3.5) {
        next = Math.round(((minV + maxV) * 0.5) * 2) / 2;
      }
      this.targetVoltageKv = Utils.clamp(next, 16.0, 48.0);
    }

    _updateStability(dt) {
      if (this.stabilityLockFlash > 0) {
        this.stabilityLockFlash -= dt;
        if (this.stabilityLockFlash <= 0) {
          this.stabilityLockFlash = 0;
          this.stabilityTimer = 0;
          this._pickNextTargetVoltage();
        }
        return;
      }

      const err = Math.abs(this.potentiometer.vOutKv - this.targetVoltageKv);
      if (err <= this.targetToleranceKv) {
        this.stabilityTimer = Math.min(this.stabilityRequired, this.stabilityTimer + dt);
        if (this.stabilityTimer >= this.stabilityRequired) {
          // 3.0 seconds of precise target voltage stability achieved!
          this.stabilityLocksCount++;
          this.stabilityLockFlash = 1.25;
          this.audio.playStabilityLock();
          this._addScore(250, this.player.x, this.player.y - 38, true, "STABLE +");
          this._addOverloadCharge(25);
          this._bumpCombo(1);
          this.particles.spawnRing(this.player.x, this.player.y, 14, 96, "#49f57c", 4, 0.45);
          this.particles.spawnText(CONFIG.ARENA.cx, CONFIG.ARENA.cy - 68, "VOLTAGE STABILIZED! (3.0s)", "#7dff9e", 21, 1.2);
        }
      } else {
        // Gentle decay if wiper drifts outside ±2.0 kV tolerance
        this.stabilityTimer = Math.max(0, this.stabilityTimer - dt * 1.35);
      }
    }

    _triggerAlertEvent() {
      this.alertTimer = this.alertDuration;
      this.alertFlashTimer = 1.4;
      this.audio.playWarning();
      this.shakeMag = Math.max(this.shakeMag, 4);

      if (this.state !== "PLAYING") return;

      // Spawn a telegraphed storm strike hazard (and in early sectors a voltage surge pulse)
      const hx = Utils.clamp(this.player.x + Utils.rand(-150, 150), CONFIG.ARENA.left + 60, CONFIG.ARENA.right - 60);
      const hy = Utils.clamp(this.player.y + Utils.rand(-110, 110), CONFIG.ARENA.top + 60, CONFIG.ARENA.bottom - 60);
      this.hazards.push(new StormHazard(hx, hy));
      this._addOverloadCharge(10);
      this.particles.spawnText(CONFIG.ARENA.cx, CONFIG.ARENA.top + 48, "STORM SURGE ALERT!", "#ffbe6b", 18, 1.15);
    }

    _render() {
      const ctx = this.ctx;
      ctx.save();

      // Screen shake offset
      if (this.shakeMag > 0.2) {
        const sx = (Math.random() * 2 - 1) * this.shakeMag;
        const sy = (Math.random() * 2 - 1) * this.shakeMag;
        ctx.translate(sx, sy);
      }

      // Layered desert backdrop
      this.background.draw(ctx, this.sector.sky);

      // Storm lightning telegraphs
      for (const h of this.hazards) h.draw(ctx);

      // Sound-sensitive patrol sentries & visible detection radii
      for (const s of this.sentries) s.draw(ctx);

      // Proximity charging tether from player to nearest uncharged obelisk
      if (this.state === "PLAYING") {
        for (const ob of this.obelisks) {
          if (!ob.charged && Utils.dist(this.player.x, this.player.y, ob.x, ob.y) < CONFIG.PLAYER.tetherRange) {
            const anchor = ob.getArcAnchor();
            LightningRenderer.drawArc(ctx, this.player.x, this.player.y, anchor.x, anchor.y + 18, {
              outerColor: "rgba(87, 240, 255, 0.22)",
              midColor: "#57f0ff",
              coreColor: "#ffffff",
              width: 2.1,
              jitter: 12,
              segments: 6,
              strands: 1
            });
          }
        }
      }

      // Depth-sorted obelisks, player, enemies, shards
      const drawables = [];
      for (const ob of this.obelisks) drawables.push({ y: ob.y + 10, draw: () => ob.draw(ctx, this.assets, this.overloadActiveTimer > 0) });
      for (const s of this.shards) drawables.push({ y: s.y, draw: () => s.draw(ctx) });
      for (const e of this.enemies) drawables.push({ y: e.y + e.radius * 0.4, draw: () => e.draw(ctx) });
      if (this.state !== "MENU") {
        drawables.push({ y: this.player.y + 12, draw: () => this.player.draw(ctx) });
      }
      drawables.sort((a, b) => a.y - b.y);
      for (const d of drawables) d.draw();

      // Active Voltage Arcs linking charged monolith capstones!
      const superArc = this.overloadActiveTimer > 0;
      for (const link of this.links) {
        const aa = link.a.getArcAnchor();
        const bb = link.b.getArcAnchor();
        LightningRenderer.drawArc(ctx, aa.x, aa.y, bb.x, bb.y, {
          outerColor: superArc ? "rgba(255, 240, 165, 0.42)" : "rgba(87, 240, 255, 0.26)",
          midColor: superArc ? "#ffe28a" : "#57f0ff",
          coreColor: "#ffffff",
          width: superArc ? 6.5 : 3.1,
          jitter: superArc ? 32 : 18,
          segments: 9,
          strands: superArc ? 3 : 2
        });
      }

      // Projectiles & particles
      for (const p of this.projectiles) p.draw(ctx);
      this.particles.draw(ctx);

      // Eroding desert wind sandstorm veil & streaks (reduces visibility during gusts)
      if (this.wind && this.wind.strength > 0.02) {
        this._drawSandstormOverlay(ctx);
      }

      // Silent Monolith voltage division teaching banner
      if (this.state === "PLAYING" && this.sector && this.sector.isTutorial) {
        this._drawTutorialBanner(ctx);
      }

      // Brief impact / Overload screen flash
      if (this.screenFlash > 0.01) {
        ctx.fillStyle = `rgba(220, 250, 255, ${this.screenFlash * 0.55})`;
        ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);
      }

      // Custom glowing reticle during gameplay
      if (this.state === "PLAYING" && !this.input.hasTouch) {
        this._drawReticle(ctx, this.input.mouseX, this.input.mouseY);
      }

      ctx.restore();
    }

    _updateDesertWind(dt) {
      const w = this.wind;
      if (!w) return;

      // Completely disable wind hazard on Silent Monolith (and any sector with windEnabled: false)
      if (this.sector && this.sector.windEnabled === false) {
        w.active = false;
        w.strength = 0;
        return;
      }

      const windMult = (this.sector && this.sector.windMult) ? this.sector.windMult : 1.0;

      if (!w.active) {
        w.strength = Math.max(0, w.strength - dt * 0.8);
        w.timer -= dt;
        if (w.timer <= 0) {
          w.active = true;
          w.elapsed = 0;
          w.duration = Utils.rand(4.0, 5.4);
          w.dir = Math.random() < 0.5 ? 1 : -1;
          this.audio.playWindGust();
          this.particles.spawnText(
            CONFIG.ARENA.cx,
            CONFIG.ARENA.top + 32,
            w.dir > 0 ? "DESERT GUST \u2192" : "\u2190 DESERT GUST",
            "#f5c878",
            17,
            1.1
          );
        }
      } else {
        w.elapsed += dt;
        const t = w.elapsed / w.duration;
        if (t >= 1) {
          w.active = false;
          w.strength = 0;
          w.timer = Utils.rand(7.5, 11.5) / windMult;
        } else {
          // Smooth bell-shaped gust envelope: rises, peaks, fades
          w.strength = Math.sin(t * Math.PI);
          // Physically push the potentiometer wiper during gusts (unless player is dragging it)
          if (this.potentiometer && !this.potentiometer.dragging && w.strength > 0.18) {
            this.potentiometer.adjustBy(w.dir * w.strength * 0.085 * windMult * dt);
          }
        }
      }

      // Move wind-blown sand grain streaks
      if (w.strength > 0.02) {
        const speedMult = 0.4 + w.strength * 1.1;
        for (const g of w.grains) {
          g.x += w.dir * g.spd * speedMult * dt;
          g.y += g.spd * 0.12 * speedMult * dt;
          if (w.dir > 0 && g.x - g.len > CONFIG.WIDTH) {
            g.x = -g.len;
            g.y = Math.random() * CONFIG.HEIGHT;
          } else if (w.dir < 0 && g.x + g.len < 0) {
            g.x = CONFIG.WIDTH + g.len;
            g.y = Math.random() * CONFIG.HEIGHT;
          }
          if (g.y > CONFIG.HEIGHT + 20) {
            g.y = -10;
          }
        }
      }
    }

    _drawSandstormOverlay(ctx) {
      const w = this.wind;
      const s = w.strength;
      ctx.save();

      // Sandstorm haze reducing visibility proportionally to gust strength
      const haze = ctx.createLinearGradient(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);
      haze.addColorStop(0, `rgba(186, 126, 62, ${(s * 0.34).toFixed(3)})`);
      haze.addColorStop(0.5, `rgba(218, 162, 92, ${(s * 0.42).toFixed(3)})`);
      haze.addColorStop(1, `rgba(148, 92, 46, ${(s * 0.36).toFixed(3)})`);
      ctx.fillStyle = haze;
      ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

      // Angled wind-driven sand grain streaks
      ctx.lineCap = "round";
      for (const g of w.grains) {
        ctx.strokeStyle = `rgba(255, 224, 168, ${(g.alpha * s).toFixed(3)})`;
        ctx.lineWidth = g.w;
        ctx.beginPath();
        ctx.moveTo(g.x, g.y);
        ctx.lineTo(g.x - w.dir * g.len, g.y - g.len * 0.12);
        ctx.stroke();
      }

      // Subtle gust direction chip near top-center
      ctx.globalAlpha = Math.min(1, s * 1.4);
      ctx.font = '700 11px "Consolas", monospace';
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(28, 18, 14, 0.72)";
      ctx.fillRect(CONFIG.ARENA.cx - 64, CONFIG.ARENA.top - 24, 128, 18);
      ctx.strokeStyle = "rgba(245, 200, 120, 0.65)";
      ctx.lineWidth = 1;
      ctx.strokeRect(CONFIG.ARENA.cx - 64, CONFIG.ARENA.top - 24, 128, 18);
      ctx.fillStyle = "#ffe5a2";
      ctx.fillText(w.dir > 0 ? "WIND GUST \u2192" : "\u2190 WIND GUST", CONFIG.ARENA.cx, CONFIG.ARENA.top - 11);

      ctx.restore();
    }

    _drawTutorialBanner(ctx) {
      const cx = CONFIG.ARENA.cx;
      const y = CONFIG.ARENA.top - 24;
      const done = this.stabilityLocksCount > 0;
      const msg = done
        ? "SILENT MONOLITH  \u2022  RESONANCE LEARNED  \u2022  NO WIND HAZARD"
        : "SILENT MONOLITH  \u2022  Vout = Vin \u00D7 R2 / (R1 + R2)  \u2022  ALIGN WIPER [ / ] & HOLD 3.0s";

      ctx.save();
      ctx.font = '700 10.5px "Consolas", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const tw = ctx.measureText(msg).width + 26;
      ctx.fillStyle = "rgba(18, 12, 20, 0.78)";
      ctx.fillRect(cx - tw / 2, y, tw, 20);
      ctx.strokeStyle = done ? "rgba(73, 245, 124, 0.7)" : "rgba(243, 190, 104, 0.65)";
      ctx.lineWidth = 1.2;
      ctx.strokeRect(cx - tw / 2, y, tw, 20);
      ctx.fillStyle = done ? "#8affaa" : "#ffe6a3";
      ctx.fillText(msg, cx, y + 10.5);
      ctx.restore();
    }

    _drawReticle(ctx, x, y) {
      ctx.save();
      ctx.translate(x, y);
      ctx.strokeStyle = this.overloadCharge >= 100 ? "rgba(255, 232, 130, 0.9)" : "rgba(87, 240, 255, 0.85)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
        ctx.lineTo(Math.cos(a) * 14, Math.sin(a) * 14);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /* ========================================================================
     Bootstrap
     ======================================================================== */
  window.addEventListener("DOMContentLoaded", () => {
    window.ObeliskVoltageGame = new GameEngine();
  });
})();
