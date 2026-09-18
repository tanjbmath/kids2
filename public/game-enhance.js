/* Pip Adventure presentation layer — does not change scoring, banks, or game rules. */
(function () {
  "use strict";

  const RK = "pip-word-adventure-rewards-v1";
  const AK = "pip-word-adventure-audio-v1";

  const WORLD_BY_SCREEN = {
    welcome: "world-map",
    language: "world-castle",
    level: "world-castle",
    instructions: "world-castle",
    game: "world-castle",
    "fillblank-mode": "world-castle",
    "fillblank-instructions": "world-castle",
    "fillblank-game": "world-castle",
    "vocab-base": "world-mountain",
    "vocab-target": "world-mountain",
    "vocab-instructions": "world-mountain",
    "vocab-game": "world-mountain",
    "story-language": "world-forest",
    "story-level": "world-forest",
    "story-instructions": "world-forest",
    "story-game": "world-forest",
    "ringgit-role": "world-market",
    "ringgit-difficulty": "world-market",
    "ringgit-instructions": "world-market",
    "ringgit-buyer-game": "world-market",
    "ringgit-handoff": "world-market",
    "ringgit-seller-game": "world-market",
    "math-language": "world-lab",
    "math-year": "world-lab",
    "math-instructions": "world-lab",
    "math-game": "world-lab",
    results: "world-victory",
  };

  const AMBIENT = {
    "world-map": { notes: [523.25, 659.25, 783.99, 987.77], tempo: 0.55, type: "sine", gain: 0.035 },
    "world-castle": { notes: [392, 493.88, 587.33, 659.25], tempo: 0.7, type: "triangle", gain: 0.03 },
    "world-mountain": { notes: [523.25, 698.46, 830.61], tempo: 0.85, type: "sine", gain: 0.028 },
    "world-forest": { notes: [349.23, 440, 523.25, 659.25], tempo: 0.9, type: "triangle", gain: 0.03 },
    "world-market": { notes: [392, 493.88, 587.33, 739.99], tempo: 0.42, type: "square", gain: 0.018 },
    "world-lab": { notes: [440, 554.37, 659.25, 880], tempo: 0.5, type: "sine", gain: 0.025 },
    "world-victory": { notes: [523.25, 659.25, 783.99, 1046.5], tempo: 0.38, type: "triangle", gain: 0.04 },
  };

  function loadRewards() {
    try {
      return Object.assign(
        { xp: 0, gems: 0, coins: 0, streak: 0, lastDay: "", badges: [] },
        JSON.parse(localStorage.getItem(RK) || "{}")
      );
    } catch {
      return { xp: 0, gems: 0, coins: 0, streak: 0, lastDay: "", badges: [] };
    }
  }
  function saveRewards() {
    try { localStorage.setItem(RK, JSON.stringify(window.pipRewards)); } catch {}
  }

  window.pipRewards = loadRewards();
  (function tickStreak() {
    const today = new Date().toISOString().slice(0, 10);
    const r = window.pipRewards;
    if (r.lastDay !== today) {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      const ymd = y.toISOString().slice(0, 10);
      r.streak = r.lastDay === ymd ? (r.streak || 0) + 1 : 1;
      r.lastDay = today;
      saveRewards();
    }
  })();

  const audioPrefs = { master: 0.85, music: 0.28, sfx: 0.8 };
  try { Object.assign(audioPrefs, JSON.parse(localStorage.getItem(AK) || "{}")); } catch {}

  let masterGain = null;
  let sfxGain = null;
  let musicGain = null;
  let ambientTimer = null;
  let ambientOsc = [];
  let currentWorld = "world-map";

  function curve(v) {
    const x = Math.max(0, Math.min(1, Number(v) || 0));
    return x * x;
  }

  function mixerReady() {
    const ctx = typeof getAudioCtx === "function" ? getAudioCtx() : null;
    if (!ctx) return null;
    if (!masterGain) {
      masterGain = ctx.createGain();
      sfxGain = ctx.createGain();
      musicGain = ctx.createGain();
      sfxGain.connect(masterGain);
      musicGain.connect(masterGain);
      masterGain.connect(ctx.destination);
      applyGains();
    }
    return ctx;
  }

  window.getSfxBus = function getSfxBus() {
    mixerReady();
    return sfxGain;
  };

  function applyGains() {
    const ctx = mixerReady();
    if (!ctx || !masterGain) return;
    const muted = window.state && state.soundOn === false;
    const t = ctx.currentTime;
    masterGain.gain.setTargetAtTime(muted ? 0.0001 : curve(audioPrefs.master), t, 0.03);
    sfxGain.gain.setTargetAtTime(curve(audioPrefs.sfx), t, 0.03);
    musicGain.gain.setTargetAtTime(curve(audioPrefs.music), t, 0.03);
    try { localStorage.setItem(AK, JSON.stringify(audioPrefs)); } catch {}
  }

  function stopAmbient() {
    if (ambientTimer) {
      clearInterval(ambientTimer);
      ambientTimer = null;
    }
    ambientOsc.forEach((n) => {
      try { n.stop(); } catch {}
    });
    ambientOsc = [];
  }

  function startAmbient(world) {
    stopAmbient();
    const spec = AMBIENT[world];
    if (!spec) return;
    const ctx = mixerReady();
    if (!ctx || !musicGain) return;
    if (window.state && state.soundOn === false) return;
    let i = 0;
    const ping = () => {
      if (window.state && state.soundOn === false) return;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = spec.type;
      osc.frequency.value = spec.notes[i % spec.notes.length];
      const now = ctx.currentTime;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(spec.gain, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + spec.tempo * 0.9);
      osc.connect(g);
      g.connect(musicGain);
      osc.start(now);
      osc.stop(now + spec.tempo + 0.05);
      ambientOsc = [osc];
      i++;
    };
    ping();
    ambientTimer = setInterval(ping, spec.tempo * 1000);
  }

  function setWorld(screen) {
    const world = WORLD_BY_SCREEN[screen] || "world-map";
    document.body.classList.remove(
      "world-map", "world-castle", "world-mountain", "world-forest",
      "world-market", "world-lab", "world-victory"
    );
    document.body.classList.add(world);
    if (world !== currentWorld) {
      currentWorld = world;
      startAmbient(world);
    }
  }

  function renderHud() {
    const r = window.pipRewards;
    const xp = document.getElementById("hud-xp");
    const gems = document.getElementById("hud-gems");
    const coins = document.getElementById("hud-coins");
    const streak = document.getElementById("hud-streak");
    if (xp) xp.textContent = String(r.xp | 0);
    if (gems) gems.textContent = String(r.gems | 0);
    if (coins) coins.textContent = String(r.coins | 0);
    if (streak) streak.textContent = String(r.streak | 0);
  }

  function flyReward(text) {
    const layer = document.getElementById("reward-fly-layer");
    if (!layer) return;
    const el = document.createElement("div");
    el.className = "reward-fly";
    el.textContent = text;
    el.style.left = 40 + Math.random() * 20 + "vw";
    el.style.top = 48 + Math.random() * 12 + "vh";
    layer.appendChild(el);
    setTimeout(() => el.remove(), 950);
  }

  function burst(kind) {
    const n = kind === "success" ? 18 : 10;
    const colors = ["#FFD93D", "#FF7EB6", "#61DAFB", "#5BE7A9", "#B28DFF", "#FF9F43"];
    for (let i = 0; i < n; i++) {
      const p = document.createElement("div");
      p.className = "pip-burst";
      const ang = (Math.PI * 2 * i) / n;
      const dist = 40 + Math.random() * 70;
      p.style.left = "50vw";
      p.style.top = "42vh";
      p.style.background = colors[i % colors.length];
      p.style.setProperty("--dx", Math.cos(ang) * dist + "px");
      p.style.setProperty("--dy", Math.sin(ang) * dist + "px");
      document.body.appendChild(p);
      setTimeout(() => p.remove(), 720);
    }
  }

  window.pipAward = function pipAward(kind) {
    const r = window.pipRewards;
    if (kind === "correct") {
      r.xp += 10;
      r.coins += 1 + Math.floor(Math.random() * 3);
      if (Math.random() < 0.22) r.gems += 1;
      flyReward(["⭐ +10 XP", "🪙 coin!", "✨ nice!"][Math.floor(Math.random() * 3)]);
    } else if (kind === "victory") {
      r.xp += 40;
      r.coins += 8;
      r.gems += 2;
      flyReward("🏆 quest complete!");
      if (r.xp >= 100 && !r.badges.includes("starter")) r.badges.push("starter");
      if (r.xp >= 500 && !r.badges.includes("explorer")) r.badges.push("explorer");
    } else if (kind === "coin") {
      r.coins += 1;
    }
    saveRewards();
    renderHud();
  };

  function spawnFx() {
    const layer = document.getElementById("fx-layer");
    if (!layer || layer.dataset.ready) return;
    layer.dataset.ready = "1";
    for (let i = 0; i < 18; i++) {
      const s = document.createElement("span");
      s.className = "fx-star";
      s.style.left = Math.random() * 100 + "vw";
      s.style.top = Math.random() * 70 + "vh";
      s.style.animationDelay = -Math.random() * 4 + "s";
      layer.appendChild(s);
    }
    for (let i = 0; i < 10; i++) {
      const b = document.createElement("span");
      b.className = "fx-bubble";
      b.style.left = Math.random() * 100 + "vw";
      b.style.animationDuration = 9 + Math.random() * 8 + "s";
      b.style.animationDelay = -Math.random() * 10 + "s";
      layer.appendChild(b);
    }
  }

  function enterAdventure() {
    mixerReady();
    if (window.state) state.soundOn = true;
    applyGains();
    startAmbient(currentWorld);
    if (typeof playTapSound === "function") playTapSound();
    const gate = document.getElementById("start-gate");
    if (gate) gate.classList.add("hidden");
  }
  window.enterAdventure = enterAdventure;
  window.openSoundStudio = function () {
    const overlay = document.getElementById("settings-overlay");
    if (overlay) overlay.classList.add("open");
    const master = document.getElementById("vol-master");
    const music = document.getElementById("vol-music");
    const sfx = document.getElementById("vol-sfx");
    if (master) master.value = String(Math.round(audioPrefs.master * 100));
    if (music) music.value = String(Math.round(audioPrefs.music * 100));
    if (sfx) sfx.value = String(Math.round(audioPrefs.sfx * 100));
  };
  window.closeSoundStudio = function () {
    const overlay = document.getElementById("settings-overlay");
    if (overlay) overlay.classList.remove("open");
  };
  window.pipToggleMute = function () {
    if (typeof toggleSound === "function") toggleSound();
    applyGains();
    if (state.soundOn) startAmbient(currentWorld); else stopAmbient();
    const muteBtn = document.getElementById("btn-mute-all");
    if (muteBtn) muteBtn.textContent = state.soundOn ? "🔇 Mute" : "🔊 Unmute";
  };

  function bindSettings() {
    const overlay = document.getElementById("settings-overlay");
    const master = document.getElementById("vol-master");
    const music = document.getElementById("vol-music");
    const sfx = document.getElementById("vol-sfx");
    if (master) master.value = String(Math.round(audioPrefs.master * 100));
    if (music) music.value = String(Math.round(audioPrefs.music * 100));
    if (sfx) sfx.value = String(Math.round(audioPrefs.sfx * 100));
    if (overlay) overlay.addEventListener("click", (e) => {
      if (e.target === overlay) overlay.classList.remove("open");
    });
    const onSlide = () => {
      const m = document.getElementById("vol-master");
      const mu = document.getElementById("vol-music");
      const s = document.getElementById("vol-sfx");
      if (m) audioPrefs.master = Number(m.value) / 100;
      if (mu) audioPrefs.music = Number(mu.value) / 100;
      if (s) audioPrefs.sfx = Number(s.value) / 100;
      if (window.state && audioPrefs.master <= 0.01) state.soundOn = false;
      else if (window.state && audioPrefs.master > 0.01) state.soundOn = true;
      syncSoundButton();
      applyGains();
    };
    document.addEventListener("input", (e) => {
      const id = e.target && e.target.id;
      if (id === "vol-master" || id === "vol-music" || id === "vol-sfx") onSlide();
    });
  }

  function syncSoundButton() {
    document.querySelectorAll(".sound-toggle-btn").forEach((btn) => {
      btn.textContent = window.state && state.soundOn ? "🔊" : "🔇";
    });
  }

  function bindStartGate() {
    const gate = document.getElementById("start-gate");
    const btn = document.getElementById("btn-enter-adventure");
    const enter = () => {
      mixerReady();
      if (window.state) state.soundOn = true;
      applyGains();
      startAmbient(currentWorld);
      if (typeof playTapSound === "function") playTapSound();
      if (gate) gate.classList.add("hidden");
    };
    if (btn) btn.addEventListener("click", enter);
    document.addEventListener("pointerdown", function once() {
      mixerReady();
    }, { once: true });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) mixerReady();
    });
  }

  function wrap(name, after) {
    const orig = window[name];
    if (typeof orig !== "function") return;
    window[name] = function wrapped() {
      const result = orig.apply(this, arguments);
      try { after.apply(this, arguments); } catch (e) { console.warn(e); }
      return result;
    };
  }

  wrap("goTo", function (name) {
    setWorld(name);
    renderHud();
    if (name === "results") {
      const m = document.getElementById("mascot-results");
      if (m) m.classList.add("happy");
    }
  });

  wrap("toggleSound", function () {
    applyGains();
    syncSoundButton();
    if (state.soundOn) startAmbient(currentWorld);
    else stopAmbient();
  });

  wrap("playCorrectSound", function () {
    window.pipAward("correct");
    burst("success");
  });
  wrap("playMatchSound", function () {
    window.pipAward("correct");
  });
  wrap("playFanfare", function () {
    window.pipAward("victory");
    burst("success");
  });
  wrap("playCoinSound", function () {
    window.pipAward("coin");
  });
  wrap("playWrongSound", function () {
    burst("soft");
  });

  spawnFx();
  renderHud();
  bindSettings();
  setWorld("welcome");
  document.addEventListener("pointerdown", function once() {
    mixerReady();
  }, { once: true });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) mixerReady();
  });
})();
