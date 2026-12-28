/**
 * GTA Kanpur v4 — Realistic Open World (Soft Shadows + Curbs + Trees + On-Foot + Hijack + UP-112)
 */
(function () {
  const qs = new URLSearchParams(location.search);
  const dom = {
    container: document.getElementById("gameContainer"),
    fallbackCanvas: document.getElementById("fallbackCanvas"),
    startOverlay: document.getElementById("startOverlay"),
    startBtn: document.getElementById("startBtn"),
    loadStatus: document.getElementById("loadStatus"),
    qualitySelect: document.getElementById("qualitySelect"),
    timeSelect: document.getElementById("timeSelect"),
    hud: document.getElementById("hud"),
    minimap: document.getElementById("minimap"),
    zoneLabel: document.getElementById("zoneLabel"),
    missionTitle: document.getElementById("missionTitle"),
    missionSub: document.getElementById("missionSub"),
    cashHud: document.getElementById("cashHud"),
    starsHud: document.getElementById("starsHud"),
    speedHud: document.getElementById("speedHud"),
    speedUnit: document.getElementById("speedUnit"),
    vehicleHud: document.getElementById("vehicleHud"),
    radioHud: document.getElementById("radioHud"),
    engineHud: document.getElementById("engineHud"),
    gameToast: document.getElementById("gameToast"),
    touchControls: document.getElementById("touchControls"),
    pauseModal: document.getElementById("pauseModal"),
    pauseStats: document.getElementById("pauseStats"),
    pauseQuality: document.getElementById("pauseQuality"),
    btnEnterExit: document.getElementById("btnEnterExit")
  };

  const SAVE_KEY = "gta_kanpur_save_v4";
  const defaultSave = { cash: 5000, missionsDone: 0, vehicleIdx: 0, bestSpeed: 0 };
  let save = { ...defaultSave };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) save = { ...defaultSave, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  function persistSave() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* ignore */ }
  }

  const VEHICLES = [
    { id: "suv", name: "UP-78 Black Scorpio SUV", maxSpeed: 40, accel: 23, turn: 2.35, color: 0x11141c, bodyW: 2.15, bodyH: 1.52, bodyL: 4.75, sirenAllowed: true },
    { id: "sedan", name: "Red UP-78 Sport Sedan", maxSpeed: 45, accel: 26, turn: 2.55, color: 0x991b1b, bodyW: 2.0, bodyH: 1.25, bodyL: 4.6, sirenAllowed: false },
    { id: "scooter", name: "Kanpur Commuter Scooter", maxSpeed: 32, accel: 24, turn: 3.15, color: 0x0369a1, bodyW: 0.95, bodyH: 1.1, bodyL: 2.2, sirenAllowed: false },
    { id: "eride", name: "Vikram E-Rickshaw", maxSpeed: 24, accel: 15, turn: 2.8, color: 0xca8a04, bodyW: 1.65, bodyH: 1.75, bodyL: 3.1, sirenAllowed: false }
  ];

  const GARAGE_COLORS = [0x11141c, 0x7f1d1d, 0x1e3a8a, 0x14532d, 0xd4d4d8, 0xb45309];
  const KANPUR_LINES = [
    "Arre bhaiya, side do!",
    "Dheere chalao, Barra Chowk hai!",
    "UP-112 peeche pad gayi!",
    "Z Square ke aage traffic jam hai!",
    "Chai pi ke jana bhaiya!"
  ];

  const MISSIONS = [
    { name: "Barra Chai Express", reward: 2500, time: 48, start: { x: -16, z: 16 },
      points: [{ x: 0, z: -120, label: "Govind Nagar" }, { x: -120, z: -120, label: "Market Crossing" }] },
    { name: "Ganga Barrage Sunset Drift", reward: 5000, time: 58, start: { x: -110, z: -240 },
      points: [{ x: -120, z: -285, label: "Barrage West" }, { x: 0, z: -285, label: "Ganga Gate" }, { x: 120, z: -285, label: "Barrage East" }] },
    { name: "Z Square Night Loop", reward: 4000, time: 50, start: { x: 18, z: -225 },
      points: [{ x: 120, z: -240, label: "Mall Road East" }, { x: 120, z: -120, label: "Central Link" }, { x: 0, z: -240, label: "Z Square" }] },
    { name: "UP-112 Breakout", reward: 7500, time: 65, start: { x: 118, z: 110 }, wantedStart: 2,
      points: [{ x: 0, z: 0, label: "Barra Chowk" }, { x: -24, z: 22, label: "Barra Garage" }] }
  ];

  const RADIO_STATIONS = [
    { name: "Off", notes: [] },
    { name: "Kanpur Masala FM", notes: [262, 330, 392, 330, 440, 392, 330, 294] },
    { name: "Ganga Lo-Fi", notes: [220, 261, 329, 293, 246, 261, 329, 392] },
    { name: "UP-112 Scanner", notes: [520, 0, 520, 680, 0, 460, 0, 600] }
  ];

  const input = { left: false, right: false, up: false, down: false, drift: false, boost: false };
  let paused = false, running = false;
  let timeMode = qs.get("time") || "sunset";
  let camMode = 0, radioIdx = 0, sirenOn = false;
  let qualityChoice = qs.get("mode") === "2d" ? "2d" : (qs.get("quality") || "auto");
  if (dom.qualitySelect) dom.qualitySelect.value = qualityChoice;
  if (dom.timeSelect) dom.timeSelect.value = timeMode;

  // Web Audio Synth
  let audioCtx = null, engineOsc = null, engineGain = null, radioTimer = null, radioStep = 0, sirenTimer = null;
  function ensureAudio() {
    if (audioCtx) { if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      audioCtx = new AC();
      engineOsc = audioCtx.createOscillator();
      engineGain = audioCtx.createGain();
      engineOsc.type = "sawtooth"; engineOsc.frequency.value = 55; engineGain.gain.value = 0;
      const filter = audioCtx.createBiquadFilter(); filter.type = "lowpass"; filter.frequency.value = 220;
      engineOsc.connect(filter); filter.connect(engineGain); engineGain.connect(audioCtx.destination);
      engineOsc.start();
    } catch { /* optional */ }
  }
  function updateEngineSound(speedAbs) {
    if (!audioCtx || !engineOsc || !engineGain) return;
    const t = audioCtx.currentTime;
    const active = !paused && running && state.inCar;
    engineOsc.frequency.setTargetAtTime(46 + speedAbs * 2.9, t, 0.06);
    engineGain.gain.setTargetAtTime(active ? Math.min(0.055, 0.015 + speedAbs * 0.0012) : 0, t, 0.08);
  }
  function playHorn() {
    ensureAudio(); if (!audioCtx) return;
    const now = audioCtx.currentTime;
    [390, 495].forEach(freq => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = "triangle"; o.frequency.value = freq;
      g.gain.setValueAtTime(0.08, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      o.connect(g); g.connect(audioCtx.destination); o.start(now); o.stop(now + 0.3);
    });
  }
  function playBlip(freq = 660, dur = 0.14) {
    ensureAudio(); if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.08, now); g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    o.connect(g); g.connect(audioCtx.destination); o.start(now); o.stop(now + dur + 0.02);
  }
  function startRadioLoop() {
    clearInterval(radioTimer);
    const st = RADIO_STATIONS[radioIdx];
    dom.radioHud.textContent = "FM: " + st.name;
    if (!st.notes.length) return;
    ensureAudio(); radioStep = 0;
    radioTimer = setInterval(() => {
      if (paused || !running || !audioCtx) return;
      const n = st.notes[radioStep++ % st.notes.length]; if (!n) return;
      const now = audioCtx.currentTime;
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = radioIdx === 3 ? "square" : "triangle"; o.frequency.value = n;
      g.gain.setValueAtTime(0.03, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      o.connect(g); g.connect(audioCtx.destination); o.start(now); o.stop(now + 0.24);
    }, 320);
  }
  function updateSirenLoop(active) {
    if (active && !sirenTimer) {
      let hi = true;
      sirenTimer = setInterval(() => {
        if (paused || !running || !audioCtx) return;
        const now = audioCtx.currentTime;
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = "sawtooth"; o.frequency.value = hi ? 780 : 580; hi = !hi;
        g.gain.setValueAtTime(0.018, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        o.connect(g); g.connect(audioCtx.destination); o.start(now); o.stop(now + 0.3);
      }, 360);
    } else if (!active && sirenTimer) {
      clearInterval(sirenTimer); sirenTimer = null;
    }
  }

  let toastTimer = null;
  function toast(msg) {
    dom.gameToast.textContent = msg; dom.gameToast.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => (dom.gameToast.hidden = true), 2600);
  }

  const state = {
    x: 0, z: 22, y: 0, vy: 0, angle: Math.PI, speed: 0,
    carX: 0, carZ: 22, carAngle: Math.PI, carColor: VEHICLES[0].color,
    inCar: true, punchCooldown: 0, walkCycle: 0,
    steerVisual: 0, boostFuel: 100, wanted: 0, wantedTimer: 0,
    missionIdx: -1, checkpointIdx: 0, missionTimer: 0,
    vehicleIdx: Math.min(VEHICLES.length - 1, Math.max(0, save.vehicleIdx || 0))
  };

  function getDistrict(x, z) {
    if (z < -255) return "Ganga Barrage";
    if (z < -180) return "Mall Road / Z Square";
    if (z < -60) return "Govind Nagar";
    if (z > 90) return "Barra Bypass / Univ Link";
    if (Math.abs(x) < 60 && Math.abs(z) < 60) return "Barra 2 / Yadav Market";
    if (x > 60) return "Kanpur Central Link";
    return "South Kanpur Streets";
  }
  const formatCash = v => "₹" + Math.floor(v).toLocaleString("en-IN");

  function updateHUD() {
    dom.cashHud.textContent = formatCash(save.cash);
    dom.starsHud.textContent = "★".repeat(state.wanted) + "☆".repeat(5 - state.wanted);
    dom.starsHud.classList.toggle("alert", state.wanted >= 2);
    const kmh = state.inCar ? Math.round(Math.abs(state.speed) * 3.1) : Math.round(Math.abs(state.speed) * 1.4);
    dom.speedHud.textContent = String(kmh);
    dom.speedUnit.textContent = state.inCar ? "km/h" : "on foot";
    if (state.inCar && kmh > save.bestSpeed) save.bestSpeed = kmh;
    dom.vehicleHud.textContent = state.inCar ? VEHICLES[state.vehicleIdx].name : "On Foot — Walk near any car & press E";
    if (dom.btnEnterExit) dom.btnEnterExit.textContent = state.inCar ? "Exit" : "Enter";
    dom.zoneLabel.textContent = getDistrict(state.x, state.z);
    if (state.missionIdx >= 0) {
      const m = MISSIONS[state.missionIdx], pt = m.points[state.checkpointIdx];
      dom.missionTitle.textContent = `${m.name} • ${Math.max(0, state.missionTimer).toFixed(0)}s`;
      dom.missionSub.textContent = `Go to ${pt.label} (${Math.round(Math.hypot(pt.x - state.x, pt.z - state.z))}m) • ${formatCash(m.reward)}`;
    } else {
      dom.missionTitle.textContent = state.inCar ? "Free Roam — E to exit/hijack car" : "On Foot — Space: Punch • E: Hijack Car";
      dom.missionSub.textContent = "Green Garage at Barra 2 repaints car & clears stars";
    }
    dom.pauseStats.textContent = `Cash: ${formatCash(save.cash)} • Missions: ${save.missionsDone} • Top Speed: ${save.bestSpeed} km/h`;
  }

  const mmCtx = dom.minimap.getContext("2d");
  const ROAD_COORDS = [-240, -120, 0, 120, 240];
  function drawMinimap(trafficList, policeList, npcsList) {
    const W = dom.minimap.width, H = dom.minimap.height, scale = 0.22;
    mmCtx.clearRect(0, 0, W, H);
    mmCtx.fillStyle = "#0b1018"; mmCtx.fillRect(0, 0, W, H);
    mmCtx.save(); mmCtx.translate(W / 2, H / 2);
    const toMM = (wx, wz) => [(wx - state.x) * scale, (wz - state.z) * scale];
    const [, rz] = toMM(0, -340);
    mmCtx.fillStyle = "#0c4a6e"; mmCtx.fillRect(-W, rz - 10, W * 2, 22);
    mmCtx.strokeStyle = "#334155"; mmCtx.lineWidth = 4;
    ROAD_COORDS.forEach(rc => {
      const [rx] = toMM(rc, 0); mmCtx.beginPath(); mmCtx.moveTo(rx, -H); mmCtx.lineTo(rx, H); mmCtx.stroke();
      const [, ry] = toMM(0, rc); mmCtx.beginPath(); mmCtx.moveTo(-W, ry); mmCtx.lineTo(W, ry); mmCtx.stroke();
    });
    const [gx, gz] = toMM(-24, 22); mmCtx.fillStyle = "#10b981"; mmCtx.fillRect(gx - 4, gz - 4, 8, 8);
    if (!state.inCar) {
      const [cx, cz] = toMM(state.carX, state.carZ); mmCtx.fillStyle = "#facc15"; mmCtx.fillRect(cx - 3, cz - 3, 6, 6);
    }
    if (state.missionIdx >= 0) {
      const pt = MISSIONS[state.missionIdx].points[state.checkpointIdx];
      const [mx, mz] = toMM(pt.x, pt.z);
      mmCtx.fillStyle = "#facc15"; mmCtx.beginPath(); mmCtx.arc(mx, mz, 5, 0, Math.PI * 2); mmCtx.fill();
    } else {
      MISSIONS.forEach(m => {
        const [mx, mz] = toMM(m.start.x, m.start.z);
        mmCtx.fillStyle = "#f97316"; mmCtx.beginPath(); mmCtx.arc(mx, mz, 4, 0, Math.PI * 2); mmCtx.fill();
      });
    }
    mmCtx.fillStyle = "#cbd5e1";
    npcsList.forEach(n => { const [nx, nz] = toMM(n.x, n.z); mmCtx.fillRect(nx - 1, nz - 1, 2, 2); });
    mmCtx.fillStyle = "#94a3b8";
    trafficList.forEach(t => { const [tx, tz] = toMM(t.x, t.z); mmCtx.fillRect(tx - 1.5, tz - 1.5, 3, 3); });
    policeList.forEach(p => {
      if (!p.active) return;
      const [px, pz] = toMM(p.x, p.z);
      mmCtx.fillStyle = Math.floor(performance.now() / 160) % 2 === 0 ? "#ef4444" : "#3b82f6";
      mmCtx.beginPath(); mmCtx.arc(px, pz, 4, 0, Math.PI * 2); mmCtx.fill();
    });
    mmCtx.rotate(-state.angle + Math.PI);
    mmCtx.fillStyle = "#10b981"; mmCtx.beginPath();
    mmCtx.moveTo(0, -6); mmCtx.lineTo(4.5, 5); mmCtx.lineTo(-4.5, 5); mmCtx.closePath(); mmCtx.fill();
    mmCtx.restore();
  }

  const traffic = [], police = [], npcs = [], WORLD_LIMIT = 295;
  function initEntities() {
    traffic.length = 0; police.length = 0; npcs.length = 0;
    for (let i = 0; i < 16; i++) {
      const onZ = i % 2 === 0, road = ROAD_COORDS[i % ROAD_COORDS.length], dir = Math.random() > 0.5 ? 1 : -1;
      const pos = (Math.random() - 0.5) * 440;
      traffic.push({
        axis: onZ ? "z" : "x", road, dir,
        x: onZ ? road - dir * 4.2 : pos, z: onZ ? pos : road + dir * 4.2,
        speed: 8 + Math.random() * 7,
        color: [0xeab308, 0x16a34a, 0x2563eb, 0xd97706, 0xe5e7eb, 0x991b1b][i % 6],
        mesh: null
      });
    }
    for (let i = 0; i < 24; i++) {
      const onZ = i % 2 === 0, road = ROAD_COORDS[i % ROAD_COORDS.length];
      const side = i % 4 < 2 ? -10.8 : 10.8;
      const pos = (Math.random() - 0.5) * 320;
      npcs.push({
        axis: onZ ? "z" : "x", dir: Math.random() > 0.5 ? 1 : -1,
        x: onZ ? road + side : pos, z: onZ ? pos : road + side,
        speed: 1.8 + Math.random() * 1.4,
        shirt: [0xe11d48, 0x2563eb, 0x0d9488, 0xd97706, 0x475569, 0x7c3aed][i % 6],
        fleeTimer: 0, mesh: null
      });
    }
    for (let i = 0; i < 3; i++) police.push({ x: -200 + i * 200, z: -200, angle: 0, active: false, mesh: null });
  }

  function resolveQuality(choice) {
    if (choice === "2d") return "2d";
    if (choice !== "auto") return choice;
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    const ram = navigator.deviceMemory || 6;
    if (isMobile || ram <= 3) return "low";
    return ram <= 6 ? "medium" : "high";
  }
  function webglAvailable() {
    try {
      const c = document.createElement("canvas");
      return Boolean(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
    } catch { return false; }
  }

  function toggleEnterExitCar() {
    if (!running || paused) return;
    if (state.inCar) {
      state.inCar = false;
      state.carX = state.x; state.carZ = state.z; state.carAngle = state.angle;
      state.x += Math.cos(state.angle) * 2.6;
      state.z -= Math.sin(state.angle) * 2.6;
      state.speed = 0;
      toast("Stepped out! Space: Punch • E: Enter any car");
      playBlip(520, 0.12);
    } else {
      if (Math.hypot(state.carX - state.x, state.carZ - state.z) < 5.2) {
        state.inCar = true; state.x = state.carX; state.z = state.carZ; state.angle = state.carAngle;
        toast("Entered " + VEHICLES[state.vehicleIdx].name); playBlip(640, 0.12); return;
      }
      for (const t of traffic) {
        if (Math.hypot(t.x - state.x, t.z - state.z) < 5.8) {
          state.inCar = true; state.x = t.x; state.z = t.z;
          state.angle = t.axis === "z" ? (t.dir > 0 ? 0 : Math.PI) : (t.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
          state.carX = state.x; state.carZ = state.z; state.carAngle = state.angle; state.carColor = t.color;
          state.wanted = Math.min(5, state.wanted + 1); state.wantedTimer = 18;
          t.x = (Math.random() > 0.5 ? 200 : -200);
          toast("Car hijacked! " + KANPUR_LINES[2]); playBlip(260, 0.2); return;
        }
      }
      toast("No vehicle nearby — walk closer to a car!");
    }
  }

  function doPunch() {
    if (state.inCar || state.punchCooldown > 0) return;
    state.punchCooldown = 0.45;
    playBlip(170, 0.08);
    for (const n of npcs) {
      if (Math.hypot(n.x - state.x, n.z - state.z) < 3.2) {
        n.fleeTimer = 8;
        state.wanted = Math.min(5, state.wanted + 1); state.wantedTimer = 16;
        toast(KANPUR_LINES[Math.floor(Math.random() * 2)]);
        return;
      }
    }
  }

  function stepLogic(dt) {
    if (state.punchCooldown > 0) state.punchCooldown -= dt;
    if (!state.inCar && input.drift) doPunch();

    const steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    state.steerVisual += (steer - state.steerVisual) * Math.min(1, dt * 10);
    const throttle = (input.up ? 1 : 0) - (input.down ? 1 : 0);

    if (state.inCar) {
      const veh = VEHICLES[state.vehicleIdx];
      const boostMult = (input.boost && state.boostFuel > 5 && throttle > 0) ? 1.38 : 1;
      state.boostFuel = boostMult > 1 ? Math.max(0, state.boostFuel - 32 * dt) : Math.min(100, state.boostFuel + 16 * dt);
      if (throttle > 0) state.speed += veh.accel * boostMult * dt;
      else if (throttle < 0) state.speed -= veh.accel * 1.15 * dt;
      else { state.speed *= Math.pow(0.28, dt); if (Math.abs(state.speed) < 0.25) state.speed = 0; }
      if (input.drift) state.speed *= Math.pow(0.48, dt);
      state.speed = Math.max(-14, Math.min(veh.maxSpeed * boostMult, state.speed));
      const turnFactor = Math.min(1, Math.abs(state.speed) / 6) * (state.speed >= 0 ? 1 : -1);
      state.angle += steer * veh.turn * (input.drift ? 1.35 : 1) * turnFactor * dt;
      state.carX = state.x; state.carZ = state.z; state.carAngle = state.angle;
    } else {
      const walkSpeed = input.boost ? 9.5 : 5.2;
      state.angle += steer * 3.1 * dt;
      state.speed = throttle * walkSpeed;
      if (Math.abs(state.speed) > 0.2) state.walkCycle += dt * (input.boost ? 14 : 9);
    }

    const nx = state.x + Math.sin(state.angle) * state.speed * dt;
    const nz = state.z + Math.cos(state.angle) * state.speed * dt;
    if (Math.abs(nx) < WORLD_LIMIT) state.x = nx; else state.speed *= -0.35;
    if (nz < WORLD_LIMIT && nz > -296) state.z = nz; else state.speed *= -0.35;

    if (state.inCar) {
      const onRamp = (Math.abs(state.x - 4) < 3.4 && state.z > 50 && state.z < 64) ||
                     (Math.abs(state.x + 120) < 3.4 && state.z > -268 && state.z < -252);
      if (onRamp && Math.abs(state.speed) > 15 && state.y < 0.3) { state.vy = 8.8; toast("Kanpur Stunt Jump!"); }
    }
    state.y += state.vy * dt;
    if (state.y > 0) state.vy -= 21 * dt; else { state.y = 0; state.vy = 0; }

    traffic.forEach(t => {
      if (t.axis === "z") { t.z += t.dir * t.speed * dt; if (t.z > 280) t.z = -280; if (t.z < -280) t.z = 280; }
      else { t.x += t.dir * t.speed * dt; if (t.x > 280) t.x = -280; if (t.x < -280) t.x = 280; }
      if (state.inCar) {
        const dist = Math.hypot(t.x - state.x, t.z - state.z);
        if (dist < 2.8 && state.y < 1.2) {
          if (Math.abs(state.speed) > 10) {
            state.wanted = Math.min(5, state.wanted + 1); state.wantedTimer = 18;
            toast(KANPUR_LINES[Math.floor(Math.random() * 3)]); playBlip(220, 0.2);
          }
          state.speed *= -0.3;
          state.x += ((state.x - t.x) / (dist || 1)) * 1.4;
          state.z += ((state.z - t.z) / (dist || 1)) * 1.4;
        }
      }
    });

    npcs.forEach(n => {
      const spd = n.fleeTimer > 0 ? 5.8 : n.speed;
      if (n.fleeTimer > 0) n.fleeTimer -= dt;
      if (n.axis === "z") { n.z += n.dir * spd * dt; if (n.z > 260) n.dir = -1; if (n.z < -260) n.dir = 1; }
      else { n.x += n.dir * spd * dt; if (n.x > 260) n.dir = -1; if (n.x < -260) n.dir = 1; }
      if (state.inCar && Math.hypot(n.x - state.x, n.z - state.z) < 2.2 && Math.abs(state.speed) > 6) {
        n.fleeTimer = 6; state.wanted = Math.min(5, state.wanted + 1); state.wantedTimer = 18;
        toast(KANPUR_LINES[0]);
      }
    });

    if (Math.hypot(state.x + 24, state.z - 22) < 9 && state.wanted > 0) {
      state.wanted = 0; state.wantedTimer = 0;
      state.carColor = GARAGE_COLORS[Math.floor(Math.random() * GARAGE_COLORS.length)];
      if (threeApp && threeApp.setCarColor) threeApp.setCarColor(state.carColor);
      toast("Repainted at Barra Garage — UP-112 Cleared!"); playBlip(880, 0.22);
    }

    const activeCount = Math.min(police.length, state.wanted);
    police.forEach((p, idx) => {
      p.active = idx < activeCount; if (!p.active) return;
      const dx = state.x - p.x, dz = state.z - p.z, dist = Math.hypot(dx, dz);
      if (dist > 140) { p.x = state.x + (Math.random() > 0.5 ? 75 : -75); p.z = state.z + (Math.random() > 0.5 ? 75 : -75); }
      p.angle = Math.atan2(dx, dz);
      const pSpeed = 16 + state.wanted * 3.1;
      p.x += Math.sin(p.angle) * pSpeed * dt; p.z += Math.cos(p.angle) * pSpeed * dt;
      if (dist < 2.9 && state.y < 1.2) {
        if (Math.abs(state.speed) < 3) {
          save.cash = Math.max(0, save.cash - 500); state.wanted = 0;
          state.inCar = true; state.x = 0; state.z = 22; state.carX = 0; state.carZ = 22; state.speed = 0; persistSave();
          toast("Caught by UP-112! -₹500 challan"); playBlip(190, 0.35);
        } else state.speed *= 0.65;
      }
    });

    if (state.wanted > 0) {
      state.wantedTimer -= dt;
      if (state.wantedTimer <= 0) {
        state.wanted = Math.max(0, state.wanted - 1); state.wantedTimer = 14;
        if (state.wanted === 0) toast("Police chase escaped!");
      }
    }
    updateSirenLoop(state.wanted >= 1 || sirenOn);

    if (state.missionIdx < 0) {
      for (let i = 0; i < MISSIONS.length; i++) {
        const m = MISSIONS[i];
        if (Math.hypot(m.start.x - state.x, m.start.z - state.z) < 7) {
          state.missionIdx = i; state.checkpointIdx = 0; state.missionTimer = m.time;
          if (m.wantedStart) { state.wanted = Math.max(state.wanted, m.wantedStart); state.wantedTimer = 25; }
          toast("Mission Started: " + m.name); playBlip(740, 0.2); break;
        }
      }
    } else {
      const m = MISSIONS[state.missionIdx]; state.missionTimer -= dt;
      const pt = m.points[state.checkpointIdx];
      if (Math.hypot(pt.x - state.x, pt.z - state.z) < 9.5) {
        state.checkpointIdx++; playBlip(920, 0.14);
        if (state.checkpointIdx >= m.points.length) {
          save.cash += m.reward; save.missionsDone++; persistSave();
          toast(`Mission Complete! +${formatCash(m.reward)}`); state.missionIdx = -1; state.wanted = 0; playBlip(1040, 0.25);
        } else toast("Checkpoint! Next: " + m.points[state.checkpointIdx].label);
      } else if (state.missionTimer <= 0) {
        toast("Time up! Mission failed."); state.missionIdx = -1; playBlip(240, 0.25);
      }
    }

    updateEngineSound(Math.abs(state.speed));
    updateHUD();
  }

  // Realistic Procedural Textures
  function makeAsphaltTexture() {
    const c = document.createElement("canvas"); c.width = 512; c.height = 512;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#22252c"; ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) {
      const v = 24 + Math.floor(Math.random() * 34);
      ctx.fillStyle = `rgb(${v},${v},${v + 3})`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }
    // Subtle dark tire wear tracks
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(110, 0, 48, 512); ctx.fillRect(354, 0, 48, 512);
    // Dashed yellow center line
    ctx.fillStyle = "rgba(250,204,21,0.88)";
    for (let y = 18; y < 512; y += 128) ctx.fillRect(249, y, 14, 66);
    // White edge lines
    ctx.fillStyle = "rgba(226,232,240,0.48)";
    ctx.fillRect(12, 0, 9, 512); ctx.fillRect(491, 0, 9, 512);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function makeCurbTexture() {
    const c = document.createElement("canvas"); c.width = 128; c.height = 32;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#18181b"; ctx.fillRect(0, 0, 64, 32);
    ctx.fillStyle = "#eab308"; ctx.fillRect(64, 0, 64, 32);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(90, 1);
    return tex;
  }

  function makeBuildingTexture(baseHex, litRatio) {
    const c = document.createElement("canvas"); c.width = 256; c.height = 256;
    const ctx = c.getContext("2d");
    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    for (let y = 0; y < 256; y += 32) ctx.fillRect(0, y, 256, 4);
    for (let y = 10; y < 248; y += 32) {
      for (let x = 14; x < 244; x += 28) {
        ctx.fillStyle = Math.random() < litRatio ? (Math.random() > 0.25 ? "#fde68a" : "#bae6fd") : "#0f172a";
        ctx.fillRect(x, y, 16, 16);
      }
    }
    ctx.fillStyle = "#334155"; ctx.fillRect(0, 224, 256, 32);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function makeSignTexture(title, subtitle, bg, fg) {
    const c = document.createElement("canvas"); c.width = 512; c.height = 128;
    const ctx = c.getContext("2d");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = fg; ctx.lineWidth = 8; ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = fg; ctx.font = "bold 42px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(title, 256, 62);
    ctx.font = "24px sans-serif"; ctx.fillText(subtitle, 256, 100);
    return new THREE.CanvasTexture(c);
  }

  function buildPersonMesh(shirtColor) {
    const g = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: 0xc68642, roughness: 0.7 });
    const shirt = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.8 });
    const pant = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), skin);
    head.position.y = 1.62; head.castShadow = true; g.add(head);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 0.28), shirt);
    torso.position.y = 1.12; torso.castShadow = true; g.add(torso);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.72, 0.22), pant);
    legL.position.set(-0.13, 0.42, 0); legL.castShadow = true; g.add(legL);
    const legR = legL.clone(); legR.position.x = 0.13; g.add(legR);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.18), shirt);
    armL.position.set(-0.34, 1.1, 0); g.add(armL);
    const armR = armL.clone(); armR.position.x = 0.34; g.add(armR);
    return { group: g, legL, legR, armL, armR };
  }

  function buildVehicleMesh(spec, isPolice) {
    const root = new THREE.Group(), body = new THREE.Group();
    root.add(body);

    // Grounded Contact Shadow
    const blobShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(spec.bodyW * 1.38, spec.bodyL * 1.24),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false })
    );
    blobShadow.rotation.x = -Math.PI / 2; blobShadow.position.y = 0.04;
    root.add(blobShadow);

    const paint = new THREE.MeshStandardMaterial({
      color: isPolice ? 0xf1f5f9 : spec.color, metalness: 0.62, roughness: 0.28
    });
    const glass = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.92, roughness: 0.1 });
    const trim = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(spec.bodyW, spec.bodyH * 0.46, spec.bodyL), paint);
    chassis.position.y = 0.68; chassis.castShadow = true; body.add(chassis);
    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(spec.bodyW * 1.03, 0.28, 0.28), trim);
    bumperF.position.set(0, 0.45, spec.bodyL / 2 + 0.05); body.add(bumperF);
    const bumperR = bumperF.clone(); bumperR.position.z = -spec.bodyL / 2 - 0.05; body.add(bumperR);

    const cabL = spec.id === "scooter" ? spec.bodyL * 0.32 : spec.bodyL * 0.56;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(spec.bodyW * 0.88, spec.bodyH * 0.42, cabL),
      spec.id === "eride" ? new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.6 }) : paint);
    cabin.position.set(0, 1.24, spec.id === "sedan" ? -0.18 : -0.12); cabin.castShadow = true; body.add(cabin);
    const wind = new THREE.Mesh(new THREE.BoxGeometry(spec.bodyW * 0.89, spec.bodyH * 0.30, cabL * 0.92), glass);
    wind.position.set(0, 1.22, cabin.position.z); body.add(wind);

    if (spec.id === "suv" || isPolice) {
      [-0.78, 0.78].forEach(ox => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, cabL * 0.85),
          new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.3 }));
        rail.position.set(ox, 1.59, cabin.position.z); body.add(rail);
      });
      if (!isPolice) {
        const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 16), trim);
        spare.rotation.x = Math.PI / 2; spare.position.set(0, 0.96, -spec.bodyL / 2 - 0.1);
        body.add(spare);
      } else {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(spec.bodyW + 0.04, 0.22, spec.bodyL * 0.96),
          new THREE.MeshBasicMaterial({ color: 0x1d4ed8 }));
        stripe.position.y = 0.72; body.add(stripe);
      }
    }

    const pMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const plateF = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.22), pMat);
    plateF.position.set(0, 0.48, spec.bodyL / 2 + 0.2); body.add(plateF);
    const plateR = plateF.clone(); plateR.rotation.y = Math.PI; plateR.position.z = -spec.bodyL / 2 - 0.2; body.add(plateR);

    const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });
    const tlMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
    [-0.62, 0.62].forEach(ox => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.08), hlMat);
      hl.position.set(ox * (spec.bodyW / 2.1), 0.76, spec.bodyL / 2 + 0.04); body.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.08), tlMat);
      tl.position.set(ox * (spec.bodyW / 2.1), 0.78, -spec.bodyL / 2 - 0.04); body.add(tl);
    });

    const wheels = [];
    const wGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 16); wGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.20, 0.20, 0.30, 8); rimGeo.rotateZ(Math.PI / 2);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.25 });
    const wx = spec.bodyW / 2, wz = spec.bodyL * 0.34;
    const wPos = spec.id === "scooter"
      ? [[0, 0.38, wz], [0, 0.38, -wz]]
      : [[-wx, 0.38, wz], [wx, 0.38, wz], [-wx, 0.38, -wz], [wx, 0.38, -wz]];
    wPos.forEach(([x, y, z]) => {
      const wg = new THREE.Group();
      wg.add(new THREE.Mesh(wGeo, trim), new THREE.Mesh(rimGeo, rimMat));
      wg.position.set(x, y, z); root.add(wg); wheels.push(wg);
    });

    let beaconL = null, beaconR = null;
    if (isPolice || spec.sirenAllowed) {
      beaconL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.24), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      beaconR = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.24), new THREE.MeshBasicMaterial({ color: 0x3b82f6 }));
      beaconL.position.set(-0.26, 1.68, 0); beaconR.position.set(0.26, 1.68, 0);
      beaconL.visible = Boolean(isPolice); beaconR.visible = Boolean(isPolice);
      body.add(beaconL, beaconR);
    }
    return { group: root, body, wheels, beaconL, beaconR, paint };
  }

  let threeApp = null;
  function start3D(tier) {
    dom.fallbackCanvas.hidden = true; dom.container.hidden = false; dom.container.innerHTML = "";
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.5, tier === "low" ? 280 : 500);
    const renderer = new THREE.WebGLRenderer({ antialias: tier !== "low", powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tier === "low" ? 1.15 : tier === "medium" ? 1.5 : 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = tier !== "low";
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    dom.container.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x3f3f46, 0.9); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff1d6, 1.8);
    sun.position.set(70, 120, 80);
    if (tier !== "low") {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 20; sun.shadow.camera.far = 320;
      const d = 140;
      sun.shadow.camera.left = -d; sun.shadow.camera.right = d;
      sun.shadow.camera.top = d; sun.shadow.camera.bottom = -d;
    }
    scene.add(sun);

    function applySky(mode) {
      if (mode === "day") {
        scene.background = new THREE.Color(0x6bb1e8);
        scene.fog = new THREE.Fog(0x9bc7eb, 85, tier === "low" ? 240 : 420);
        hemi.intensity = 1.15; sun.color.setHex(0xfff8eb); sun.intensity = 1.85;
      } else if (mode === "night") {
        scene.background = new THREE.Color(0x060812);
        scene.fog = new THREE.Fog(0x0a0f1f, 50, tier === "low" ? 200 : 340);
        hemi.intensity = 0.55; sun.color.setHex(0x60a5fa); sun.intensity = 0.55;
      } else {
        scene.background = new THREE.Color(0x361f2e);
        scene.fog = new THREE.Fog(0xc4603c, 70, tier === "low" ? 220 : 390);
        hemi.intensity = 0.9; sun.color.setHex(0xffa452); sun.intensity = 1.75;
      }
    }
    applySky(timeMode);
    // Realistic Sky/Sun Reflection (car paint & glass par chamak ke liye)
if (THREE.PMREMGenerator) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(
    timeMode === "night" ? 0x0b1120 : timeMode === "day" ? 0x8ec5fc : 0xe07a5f
  );
  const sunGlow = new THREE.Mesh(
    new THREE.SphereGeometry(4, 16, 16),
    new THREE.MeshBasicMaterial({ color: timeMode === "night" ? 0x60a5fa : 0xfff3c4 })
  );
  sunGlow.position.set(10, 12, 8);
  envScene.add(sunGlow);
  scene.environment = pmrem.fromScene(envScene).texture;
}

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(780, 780),
      new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.95 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

    const river = new THREE.Mesh(new THREE.PlaneGeometry(820, 100),
      new THREE.MeshStandardMaterial({ color: 0x0b4f75, metalness: 0.65, roughness: 0.25 }));
    river.rotation.x = -Math.PI / 2; river.position.set(0, -0.15, -342); scene.add(river);

    const roadTexNS = makeAsphaltTexture(); roadTexNS.repeat.set(1, 22);
    const roadTexEW = makeAsphaltTexture(); roadTexEW.repeat.set(1, 22);
    const roadMatNS = new THREE.MeshStandardMaterial({ map: roadTexNS, roughness: 0.72, metalness: 0.14 });
    const roadMatEW = new THREE.MeshStandardMaterial({ map: roadTexEW, roughness: 0.72, metalness: 0.14 });
    const curbMat = new THREE.MeshStandardMaterial({ map: makeCurbTexture(), roughness: 0.85 });

    ROAD_COORDS.forEach(rc => {
      const rNS = new THREE.Mesh(new THREE.PlaneGeometry(18, 600), roadMatNS);
      rNS.rotation.x = -Math.PI / 2; rNS.position.set(rc, 0.04, 0); rNS.receiveShadow = true; scene.add(rNS);
      const rEW = new THREE.Mesh(new THREE.PlaneGeometry(18, 600), roadMatEW);
      rEW.rotation.x = -Math.PI / 2; rEW.rotation.z = Math.PI / 2; rEW.position.set(0, 0.05, rc); rEW.receiveShadow = true; scene.add(rEW);
      // Black-Yellow Indian Road Curbs along central avenues
      if (rc === 0) {
        [-9.3, 9.3].forEach(ox => {
          const c = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.35, 600), curbMat);
          c.position.set(ox, 0.18, 0); c.receiveShadow = true; scene.add(c);
        });
      }
    });

    const bRoad = new THREE.Mesh(new THREE.PlaneGeometry(18, 620), roadMatEW);
    bRoad.rotation.x = -Math.PI / 2; bRoad.rotation.z = Math.PI / 2; bRoad.position.set(0, 0.06, -285); bRoad.receiveShadow = true; scene.add(bRoad);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(620, 1.4, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 }));
    rail.position.set(0, 0.7, -295); scene.add(rail);

    const bMats = [
      new THREE.MeshStandardMaterial({ map: makeBuildingTexture("#2a2626", 0.36), roughness: 0.8 }),
      new THREE.MeshStandardMaterial({ map: makeBuildingTexture("#242936", 0.42), roughness: 0.75 }),
      new THREE.MeshStandardMaterial({ map: makeBuildingTexture("#352c26", 0.30), roughness: 0.85 })
    ];
    let seed = 42;
    const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (let bx = -200; bx <= 200; bx += 60) {
      for (let bz = -210; bz <= 210; bz += 60) {
        if (ROAD_COORDS.some(rc => Math.abs(bx - rc) < 18) || ROAD_COORDS.some(rc => Math.abs(bz - rc) < 18)) continue;
        const w = 18 + rand() * 14, d = 18 + rand() * 14;
        const h = (bz < -170 ? 22 : 10) + rand() * (bz < -170 ? 30 : 18);
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bMats[Math.floor(rand() * bMats.length)]);
        b.position.set(bx, h / 2, bz); b.castShadow = true; b.receiveShadow = true; scene.add(b);
      }
    }

    // 3D Trees & Sodium Streetlamps along Central Road
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x452c1e, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x1f4d2e, roughness: 0.85 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, metalness: 0.6, roughness: 0.5 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    for (let z = -260; z <= 220; z += 48) {
      [-10.4, 10.4].forEach(ox => {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 8.5, 6), poleMat);
        p.position.set(ox, 4.25, z); p.castShadow = true; scene.add(p);
        const b = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.25, 0.45), bulbMat);
        b.position.set(ox - Math.sign(ox) * 1.1, 8.4, z); scene.add(b);
      });
      if (Math.abs(z) > 20) {
        [-13.5, 13.5].forEach(tx => {
          const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 4.2, 6), trunkMat);
          tr.position.set(tx, 2.1, z + 18); tr.castShadow = true; scene.add(tr);
          const lf = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6, 1), leafMat);
          lf.position.set(tx, 5.2, z + 18); lf.castShadow = true; scene.add(lf);
        });
      }
    }

    [
      { x: 0, z: -14, t: "BARRA 2 CHOWK", s: "Yadav Market • Safe Zone", bg: "#0f172a", fg: "#facc15" },
      { x: 0, z: -136, t: "GOVIND NAGAR", s: "Market Road • Keep Left", bg: "#1e1b4b", fg: "#38bdf8" },
      { x: 0, z: -254, t: "Z SQUARE / MALL RD", s: "Kanpur Night Strip", bg: "#3b0764", fg: "#f59e0b" },
      { x: 0, z: -292, t: "GANGA BARRAGE", s: "Drift & Riverfront Zone", bg: "#0c4a6e", fg: "#fde047" }
    ].forEach(sg => {
      const board = new THREE.Mesh(new THREE.PlaneGeometry(16, 4),
        new THREE.MeshBasicMaterial({ map: makeSignTexture(sg.t, sg.s, sg.bg, sg.fg), side: THREE.DoubleSide }));
      board.position.set(sg.x, 7.6, sg.z); scene.add(board);
    });

    const garagePad = new THREE.Mesh(new THREE.RingGeometry(4.5, 6.2, 24),
      new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide }));
    garagePad.rotation.x = -Math.PI / 2; garagePad.position.set(-24, 0.14, 22); scene.add(garagePad);

    const rampGeo = new THREE.BoxGeometry(7, 1.5, 12);
    const rampMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.7 });
    const r1 = new THREE.Mesh(rampGeo, rampMat); r1.position.set(4, 0.35, 57); r1.rotation.x = -0.18; scene.add(r1);
    const r2 = new THREE.Mesh(rampGeo, rampMat); r2.position.set(-120, 0.35, -260); r2.rotation.x = -0.18; scene.add(r2);

    const missionMarkers = MISSIONS.map(m => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.4, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0xf97316 }));
      ring.rotation.x = Math.PI / 2; ring.position.set(m.start.x, 1.2, m.start.z); scene.add(ring); return ring;
    });
    const cpRing = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.5, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    cpRing.rotation.x = Math.PI / 2; cpRing.visible = false; scene.add(cpRing);

    let playerCar = buildVehicleMesh(VEHICLES[state.vehicleIdx], false);
    scene.add(playerCar.group);
    // Real .glb 3D Car Model Loader
if (THREE.GLTFLoader) {
  const gltfLoader = new THREE.GLTFLoader();
  gltfLoader.load(
    "assets/models/car.glb",
    (gltf) => {
      const realCar = gltf.scene;
      realCar.scale.set(1.1, 1.1, 1.1);
      realCar.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          if (obj.material) obj.material.envMapIntensity = 1.4;
        }
      });
      playerCar.body.visible = false;
      playerCar.wheels.forEach((w) => (w.visible = false));
      playerCar.group.add(realCar);
      toast("Realistic 3D Car Loaded!");
    },
    undefined,
    () => {
      // Agar car.glb nahi hai to fallback car chalti rahegi
    }
  );
}
    const playerPed = buildPersonMesh(0x0f172a);
    playerPed.group.visible = false; scene.add(playerPed.group);

    traffic.forEach(t => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(2, 1.4, 4.1),
        new THREE.MeshStandardMaterial({ color: t.color, metalness: 0.45, roughness: 0.4 }));
      b.position.y = 0.74; b.castShadow = true; t.mesh = b; scene.add(b);
    });
    npcs.forEach(n => { n.mesh = buildPersonMesh(n.shirt); scene.add(n.mesh.group); });
    police.forEach(p => {
      p.mesh = buildVehicleMesh(VEHICLES[0], true);
      p.mesh.group.visible = false; scene.add(p.mesh.group);
    });

    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener("resize", onResize);
    dom.engineHud.textContent = `3D WebGL • ${tier.toUpperCase()}`;

    let last = performance.now(), rafId = 0;
    function swapPlayerMesh() {
      scene.remove(playerCar.group);
      playerCar = buildVehicleMesh(VEHICLES[state.vehicleIdx], false);
      scene.add(playerCar.group);
    }
    function setCarColor(hex) { playerCar.paint.color.setHex(hex); }

    function frame(now) {
      if (!threeApp) return;
      rafId = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (paused) return;
      stepLogic(dt);

      playerCar.group.position.set(state.carX, state.inCar ? state.y : 0, state.carZ);
      playerCar.group.rotation.y = state.carAngle;
      if (state.inCar) {
        playerCar.body.rotation.z = -state.steerVisual * Math.min(1, Math.abs(state.speed) / 25) * 0.08;
        playerCar.body.rotation.x = input.up ? -0.02 : (input.down ? 0.025 : 0);
        playerCar.wheels.forEach(w => (w.rotation.x += state.speed * dt * 2.2));
        playerPed.group.visible = false;
      } else {
        playerPed.group.visible = true;
        playerPed.group.position.set(state.x, state.y, state.z);
        playerPed.group.rotation.y = state.angle;
        const swing = Math.abs(state.speed) > 0.2 ? Math.sin(state.walkCycle) * 0.6 : 0;
        playerPed.legL.rotation.x = swing; playerPed.legR.rotation.x = -swing;
        playerPed.armL.rotation.x = -swing;
        playerPed.armR.rotation.x = state.punchCooldown > 0.2 ? -1.4 : swing;
      }

      if (playerCar.beaconL && playerCar.beaconR) {
        const show = sirenOn && VEHICLES[state.vehicleIdx].sirenAllowed;
        const blink = Math.floor(now / 150) % 2 === 0;
        playerCar.beaconL.visible = show && blink; playerCar.beaconR.visible = show && !blink;
      }

      traffic.forEach(t => {
        t.mesh.position.set(t.x, 0.74, t.z);
        t.mesh.rotation.y = t.axis === "z" ? (t.dir > 0 ? 0 : Math.PI) : (t.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
      });
      npcs.forEach(n => {
        n.mesh.group.position.set(n.x, 0, n.z);
        n.mesh.group.rotation.y = n.axis === "z" ? (n.dir > 0 ? 0 : Math.PI) : (n.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
        const s = Math.sin(now / 180 + n.x) * (n.fleeTimer > 0 ? 0.8 : 0.4);
        n.mesh.legL.rotation.x = s; n.mesh.legR.rotation.x = -s;
      });
      const pBlink = Math.floor(now / 150) % 2 === 0;
      police.forEach(p => {
        p.mesh.group.visible = p.active;
        if (p.active) {
          p.mesh.group.position.set(p.x, 0, p.z); p.mesh.group.rotation.y = p.angle;
          p.mesh.beaconL.visible = pBlink; p.mesh.beaconR.visible = !pBlink;
        }
      });

      missionMarkers.forEach((rm, i) => { rm.visible = state.missionIdx < 0; rm.position.y = 1.2 + Math.sin(now / 260 + i) * 0.35; });
      if (state.missionIdx >= 0) {
        const pt = MISSIONS[state.missionIdx].points[state.checkpointIdx];
        cpRing.visible = true; cpRing.position.set(pt.x, 1.3 + Math.sin(now / 200) * 0.4, pt.z);
      } else cpRing.visible = false;

      const camBack = state.inCar ? (camMode === 0 ? 11.5 : camMode === 1 ? 7.2 : 0.1) : 5.8;
      const camUp = state.inCar ? (camMode === 0 ? 5.2 : camMode === 1 ? 3.2 : 34) : 3.2;
      camera.position.lerp(new THREE.Vector3(
        state.x - Math.sin(state.angle) * camBack, state.y + camUp, state.z - Math.cos(state.angle) * camBack
      ), 0.12);
      camera.lookAt(state.x + Math.sin(state.angle) * 4, state.y + 1.2, state.z + Math.cos(state.angle) * 4);

      renderer.render(scene, camera);
      drawMinimap(traffic, police, npcs);
    }

    threeApp = { swapPlayerMesh, applySky, setCarColor, dispose() { cancelAnimationFrame(rafId); window.removeEventListener("resize", onResize); renderer.dispose(); threeApp = null; } };
    rafId = requestAnimationFrame(frame);
  }

  // 2D Lite Fallback
  let app2D = null;
  function start2D() {
    dom.container.hidden = true; dom.fallbackCanvas.hidden = false;
    const c = dom.fallbackCanvas, ctx = c.getContext("2d");
    const resize = () => { c.width = window.innerWidth; c.height = window.innerHeight; };
    resize(); window.addEventListener("resize", resize);
    dom.engineHud.textContent = "2D Lite Mode";
    let last = performance.now(), rafId = 0;

    function frame(now) {
      if (!app2D) return;
      rafId = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (paused) return;
      stepLogic(dt);
      const W = c.width, H = c.height, sc = 6.2;
      ctx.fillStyle = timeMode === "night" ? "#091020" : timeMode === "day" ? "#263830" : "#241920";
      ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.translate(W / 2, H / 2);
      ctx.fillStyle = "#1c1f28";
      ROAD_COORDS.forEach(rc => {
        ctx.fillRect((rc - state.x) * sc - 54, -2200, 108, 4400);
        ctx.fillRect(-2200, (rc - state.z) * sc - 54, 4400, 108);
      });
      npcs.forEach(n => {
        ctx.fillStyle = "#e2e8f0";
        ctx.beginPath(); ctx.arc((n.x - state.x) * sc, (n.z - state.z) * sc, 5, 0, Math.PI * 2); ctx.fill();
      });
      traffic.forEach(t => {
        ctx.fillStyle = "#" + t.color.toString(16).padStart(6, "0");
        ctx.fillRect((t.x - state.x) * sc - 10, (t.z - state.z) * sc - 14, 20, 28);
      });
      ctx.save(); ctx.rotate(-state.angle + Math.PI);
      ctx.fillStyle = state.inCar ? ("#" + state.carColor.toString(16).padStart(6, "0")) : "#facc15";
      ctx.fillRect(state.inCar ? -10 : -6, state.inCar ? -18 : -6, state.inCar ? 20 : 12, state.inCar ? 36 : 12);
      ctx.restore(); ctx.restore();
      drawMinimap(traffic, police, npcs);
    }
    app2D = { dispose() { cancelAnimationFrame(rafId); window.removeEventListener("resize", resize); app2D = null; } };
    rafId = requestAnimationFrame(frame);
  }

  function bootEngine(choice) {
    if (threeApp) threeApp.dispose();
    if (app2D) app2D.dispose();
    const resolved = resolveQuality(choice);
    if (resolved !== "2d" && window.THREE && webglAvailable()) start3D(resolved);
    else { start2D(); if (resolved !== "2d") toast("Switched to 2D Lite Mode for smooth play"); }
    dom.pauseQuality.value = choice;
  }

  function swapRide() {
    state.vehicleIdx = (state.vehicleIdx + 1) % VEHICLES.length; save.vehicleIdx = state.vehicleIdx; persistSave();
    if (threeApp) threeApp.swapPlayerMesh();
    toast("Switched to " + VEHICLES[state.vehicleIdx].name); playBlip(580, 0.12);
  }
  const cycleCamera = () => { camMode = (camMode + 1) % 3; toast(["Chase Cam", "Close Cam", "Top-Down Cam"][camMode]); };
  const cycleTime = () => {
    const order = ["sunset", "day", "night"]; timeMode = order[(order.indexOf(timeMode) + 1) % order.length];
    if (threeApp) threeApp.applySky(timeMode); toast("Lighting: " + timeMode.toUpperCase());
  };
  const cycleRadio = () => { radioIdx = (radioIdx + 1) % RADIO_STATIONS.length; startRadioLoop(); toast("Radio: " + RADIO_STATIONS[radioIdx].name); };
  const toggleSiren = () => { sirenOn = !sirenOn; document.getElementById("btnSiren").classList.toggle("active", sirenOn); toast(sirenOn ? "VIP Beacon ON" : "VIP Beacon OFF"); };
  const togglePause = f => { paused = typeof f === "boolean" ? f : !paused; dom.pauseModal.hidden = !paused; updateHUD(); };

  const keyMap = { ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", Space: "drift", ShiftLeft: "boost", ShiftRight: "boost" };
  window.addEventListener("keydown", e => {
    if (keyMap[e.code]) { input[keyMap[e.code]] = true; e.preventDefault(); }
    if (!running || e.repeat) return;
    if (e.code === "KeyE") toggleEnterExitCar();
    else if (e.code === "KeyV") swapRide();
    else if (e.code === "KeyC") cycleCamera();
    else if (e.code === "KeyT") cycleTime();
    else if (e.code === "KeyR") cycleRadio();
    else if (e.code === "KeyH") playHorn();
    else if (e.code === "KeyF") toggleSiren();
    else if (e.code === "KeyP" || e.code === "Escape") togglePause();
  });
  window.addEventListener("keyup", e => { if (keyMap[e.code]) input[keyMap[e.code]] = false; });

  document.querySelectorAll("[data-control]").forEach(btn => {
    const k = btn.getAttribute("data-control");
    const on = e => { e.preventDefault(); ensureAudio(); input[k] = true; btn.classList.add("pressed"); };
    const off = e => { e.preventDefault(); input[k] = false; btn.classList.remove("pressed"); };
    btn.addEventListener("pointerdown", on); btn.addEventListener("pointerup", off);
    btn.addEventListener("pointercancel", off); btn.addEventListener("pointerleave", off);
  });

  const btnEE = document.getElementById("btnEnterExit"); if (btnEE) btnEE.addEventListener("click", toggleEnterExitCar);
  const tEE = document.getElementById("touchEnterExit"); if (tEE) tEE.addEventListener("click", e => { e.preventDefault(); toggleEnterExitCar(); });
  document.getElementById("btnRide").addEventListener("click", swapRide);
  document.getElementById("btnCam").addEventListener("click", cycleCamera);
  document.getElementById("btnTime").addEventListener("click", cycleTime);
  document.getElementById("btnRadio").addEventListener("click", cycleRadio);
  document.getElementById("btnHorn").addEventListener("click", playHorn);
  document.getElementById("btnSiren").addEventListener("click", toggleSiren);
  document.getElementById("btnPause").addEventListener("click", () => togglePause());
  document.getElementById("btnResume").addEventListener("click", () => togglePause(false));
  document.getElementById("btnRestartMission").addEventListener("click", () => { state.missionIdx = -1; toast("Mission cancelled"); togglePause(false); });
  document.getElementById("btnTeleportBarra").addEventListener("click", () => { state.inCar = true; state.x = 0; state.z = 22; state.carX = 0; state.carZ = 22; state.speed = 0; state.angle = Math.PI; toast("Reset to Barra 2 Chowk"); togglePause(false); });
  document.getElementById("btnToggleTouch").addEventListener("click", () => { dom.touchControls.classList.toggle("is-hidden"); togglePause(false); });
  document.getElementById("btnClearWanted").addEventListener("click", () => { swapRide(); togglePause(false); });
  dom.pauseQuality.addEventListener("change", e => { qualityChoice = e.target.value; bootEngine(qualityChoice); togglePause(false); });

  dom.loadStatus.textContent = webglAvailable() ? "Ready! Realistic Kanpur Open World v4 loaded." : "WebGL unavailable — 2D Lite Mode ready!";
  dom.startBtn.addEventListener("click", () => {
    ensureAudio(); qualityChoice = dom.qualitySelect.value; timeMode = dom.timeSelect.value;
    initEntities(); dom.startOverlay.hidden = true; dom.hud.hidden = false; running = true;
    bootEngine(qualityChoice);
    toast("Welcome to GTA Kanpur! E: Exit/Hijack • Space: Drift/Punch");
  });
})();
