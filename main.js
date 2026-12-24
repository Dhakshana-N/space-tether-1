const canvas = document.getElementById("scene");
const ctx = canvas.getContext("2d");

const distanceReadout = document.getElementById("distance-readout");
const routeProgressEl = document.getElementById("route-progress");
const switchesReadout = document.getElementById("switches-readout");
const hudScoreEl = document.getElementById("hud-score");
const hudTimeEl = document.getElementById("hud-time");
const energyReadout = document.getElementById("energy-readout");
const energyBarFill = document.getElementById("energy-bar-fill");
const dockStatusEl = document.getElementById("dock-status");
const promptBanner = document.getElementById("prompt-banner");
const completeOverlay = document.getElementById("complete-overlay");
const overlayTitle = document.getElementById("overlay-title");
const overlayMessage = document.getElementById("overlay-message");
const overlayStats = document.getElementById("overlay-stats");
const scoreReadout = document.getElementById("score-readout");
const timeReadout = document.getElementById("time-readout");
const restartBtn = document.getElementById("restart-btn");
const hudRestartBtn = document.getElementById("hud-restart-btn");
const nextLevelBtn = document.getElementById("next-level-btn");
const levelSubtitleEl = document.getElementById("level-subtitle");
const lvlButtons = document.querySelectorAll(".lvl-btn");

let currentLevel = 1;
let levelStartTime = performance.now();

const LEVEL_NAMES = {
  1: "Opening Route",
  2: "Wider Crossing",
  3: "Moving Target",
  4: "Debris & Switches",
  5: "Final Crossing",
};

const keys = new Set();
window.addEventListener("keydown", (e) => {
  keys.add(e.code);
  if (e.code === "KeyF") {
    latchTargetedAnchor();
  } else if (e.code === "KeyR") {
    releaseTether();
  }
});
window.addEventListener("keyup", (e) => {
  keys.delete(e.code);
});

const aim = {
  angle: 0,
  mouseX: 0,
  mouseY: 0,
  usingMouse: false,
};

const TETHER_MAX_RANGE = 320;
const MAX_TETHER_ENERGY = 100;
let tetherEnergy = MAX_TETHER_ENERGY;
const camera = { x: 0, y: 0 };

window.addEventListener("mousemove", (e) => {
  aim.mouseX = e.clientX;
  aim.mouseY = e.clientY;
  aim.usingMouse = true;
});

window.addEventListener("mousedown", (e) => {
  if (e.button === 0) {
    aim.mouseX = e.clientX;
    aim.mouseY = e.clientY;
    aim.usingMouse = true;
    latchTargetedAnchor();
  } else if (e.button === 2) {
    releaseTether();
  }
});

window.addEventListener("contextmenu", (e) => e.preventDefault());

restartBtn.addEventListener("click", resetLevel);
hudRestartBtn.addEventListener("click", resetLevel);
nextLevelBtn.addEventListener("click", () => {
  if (currentLevel < 5) {
    loadLevel(currentLevel + 1);
  }
});

lvlButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    loadLevel(Number(btn.dataset.level));
  });
});

function loadLevel(levelNum) {
  currentLevel = levelNum;
  levelSubtitleEl.textContent = `Level ${levelNum} / 5 — ${LEVEL_NAMES[levelNum]}`;
  lvlButtons.forEach((b) => {
    b.classList.toggle("active", Number(b.dataset.level) === levelNum);
  });

  // Scale hazard speed slightly per level while keeping controls consistent
  hazards[0].speed = 0.8 + levelNum * 0.14;
  hazards[1].speed = 0.65 + levelNum * 0.12;
  resetLevel();
}

let width = 0;
let height = 0;

// Starfield layers for subtle depth
const stars = [];
const STAR_COUNT = 240;

function initStars() {
  stars.length = 0;
  for (let i = 0; i < STAR_COUNT; i++) {
    const layer = Math.random();
    stars.push({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: 0.6 + layer * 1.5,
      alpha: 0.35 + Math.random() * 0.65,
      twinkleSpeed: 0.8 + Math.random() * 2.2,
      phase: Math.random() * Math.PI * 2,
      tint: Math.random() > 0.82 ? "#9ecbff" : "#ffffff",
    });
  }
}

function resize() {
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = width;
  canvas.height = height;
  initStars();
  layoutScene();
}

window.addEventListener("resize", resize);

// Scene entities positioned in screen-relative coordinates so the starting route is always clear
const originCraft = {
  x: 0,
  y: 0,
  width: 150,
  height: 76,
  dockOffsetX: 88,
  dockOffsetY: 0,
  dockRadius: 28,
  label: "USCSS HELIOS",
  anchors: [
    { id: "origin-dock", ox: 88, oy: 0 },
    { id: "origin-top", ox: 20, oy: -38 },
    { id: "origin-bottom", ox: 20, oy: 38 },
  ],
};

const targetCraft = {
  x: 0,
  y: 0,
  width: 164,
  height: 82,
  dockOffsetX: -94,
  dockOffsetY: 0,
  dockRadius: 30,
  label: "RELAY-04",
  anchors: [
    { id: "target-dock", ox: -94, oy: 0 },
    { id: "target-top", ox: -24, oy: -41 },
    { id: "target-bottom", ox: -24, oy: 41 },
  ],
};

const relayBuoy = {
  x: 0,
  y: 0,
  width: 44,
  height: 44,
  label: "RELAY BUOY",
  anchors: [{ id: "buoy-center", ox: 0, oy: 0 }],
};

const relayNorth = {
  x: 0,
  y: 0,
  width: 44,
  height: 44,
  label: "RELAY-NORTH",
  anchors: [{ id: "buoy-north", ox: 0, oy: 0 }],
};

const relaySouth = {
  x: 0,
  y: 0,
  width: 44,
  height: 44,
  label: "RELAY-SOUTH",
  anchors: [{ id: "buoy-south", ox: 0, oy: 0 }],
};

const routeBuoys = [relayNorth, relayBuoy, relaySouth];

const waypoint1 = {
  x: 0,
  y: 0,
  width: 136,
  height: 70,
  dockOffsetX: -78,
  dockOffsetY: 0,
  dockRadius: 26,
  label: "WAYPOINT-01",
  anchors: [
    { id: "wp1-dock", ox: -78, oy: 0 },
    { id: "wp1-top", ox: 0, oy: -35 },
    { id: "wp1-bottom", ox: 0, oy: 35 },
  ],
};

const waypoint2 = {
  x: 0,
  y: 0,
  width: 136,
  height: 70,
  dockOffsetX: -78,
  dockOffsetY: 0,
  dockRadius: 26,
  label: "WAYPOINT-02",
  anchors: [
    { id: "wp2-dock", ox: -78, oy: 0 },
    { id: "wp2-top", ox: 0, oy: -35 },
    { id: "wp2-bottom", ox: 0, oy: 35 },
  ],
};

const routeShips = [originCraft, waypoint1, waypoint2, targetCraft];
let currentGoalIndex = 1;

let activeAnchor = { craft: originCraft, anchor: originCraft.anchors[0] };

function getAllAnchors() {
  const list = [];
  for (const craft of [...routeShips, ...routeBuoys]) {
    for (const anchor of craft.anchors) {
      const wx = craft.x + anchor.ox;
      const wy = craft.y + anchor.oy;
      const dist = Math.hypot(wx - astronaut.x, wy - astronaut.y);
      list.push({
        craft,
        anchor,
        x: wx,
        y: wy,
        dist,
        reachable: dist <= TETHER_MAX_RANGE,
      });
    }
  }
  return list;
}

function getTargetedAnchor() {
  const aimDirX = Math.cos(aim.angle);
  const aimDirY = Math.sin(aim.angle);
  let best = null;
  let bestScore = Infinity;

  for (const item of getAllAnchors()) {
    if (!item.reachable) continue;
    const dx = item.x - astronaut.x;
    const dy = item.y - astronaut.y;
    const len = Math.hypot(dx, dy) || 1;
    const dot = (dx / len) * aimDirX + (dy / len) * aimDirY;
    if (dot < 0.75) continue; // Must be roughly in the aimed direction (~41 deg cone)

    const anglePenalty = (1 - dot) * 200;
    const score = anglePenalty + item.dist * 0.25;
    if (score < bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return best;
}

function latchTargetedAnchor() {
  if (astronaut.docked || astronaut.lost) return;
  if (tetherEnergy < 10) {
    promptBanner.textContent = "Out of tether energy!";
    return;
  }
  const target = getTargetedAnchor();
  if (target) {
    tetherEnergy = Math.max(0, tetherEnergy - 10);
    activeAnchor = { craft: target.craft, anchor: target.anchor };
  }
}

function releaseTether() {
  if (astronaut.docked) return;
  activeAnchor = null;
}

function resetLevel() {
  astronaut.x = originCraft.x + originCraft.dockOffsetX + 42;
  astronaut.y = originCraft.y + originCraft.dockOffsetY;
  astronaut.vx = 0;
  astronaut.vy = 0;
  astronaut.angle = 0;
  astronaut.docked = false;
  astronaut.lost = false;
  currentGoalIndex = 1;
  tetherEnergy = MAX_TETHER_ENERGY;
  for (const sw of switches) sw.active = false;
  activeAnchor = { craft: originCraft, anchor: originCraft.anchors[0] };
  levelStartTime = performance.now();
  overlayStats.classList.add("hidden");
  nextLevelBtn.classList.add("hidden");
  completeOverlay.classList.add("hidden");
}

function triggerLoss(reason) {
  astronaut.lost = true;
  astronaut.vx = 0;
  astronaut.vy = 0;
  activeAnchor = null;
  dockStatusEl.textContent = "COLLISION";
  dockStatusEl.className = "status-active";
  promptBanner.textContent = reason;
  overlayTitle.textContent = "MISSION FAILED";
  overlayTitle.style.color = "#f87171";
  overlayMessage.textContent = reason;
  overlayStats.classList.add("hidden");
  nextLevelBtn.classList.add("hidden");
  restartBtn.textContent = "Restart Level";
  completeOverlay.classList.remove("hidden");
}

function hitsCraftHull(craft) {
  const halfW = craft.width / 2;
  const halfH = craft.height / 2;
  const closestX = Math.max(craft.x - halfW, Math.min(astronaut.x, craft.x + halfW));
  const closestY = Math.max(craft.y - halfH, Math.min(astronaut.y, craft.y + halfH));
  return Math.hypot(astronaut.x - closestX, astronaut.y - closestY) < astronaut.radius;
}

const astronaut = {
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  angle: 0,
  radius: 13,
  thrusting: false,
  docked: false,
  lost: false,
};

const hazards = [
  { x: 520, y: 0, baseY: 0, radius: 22, amp: 55, speed: 1.2 },
  { x: 980, y: 0, baseY: 0, radius: 24, amp: 65, speed: 1.0 },
];

const switches = [
  { id: "sw-a", label: "DOCK SWITCH A", x: 470, y: 0, baseY: 0, radius: 18, active: false },
  { id: "sw-b", label: "GATE SWITCH B", x: 940, y: 0, baseY: 0, radius: 18, active: false },
];

const particles = [];

function layoutScene() {
  originCraft.x = 180;
  originCraft.y = height * 0.56;

  waypoint1.x = 580;
  waypoint1.y = height * 0.36;

  relayNorth.x = 760;
  relayNorth.y = height * 0.28;

  relayBuoy.x = 840;
  relayBuoy.y = height * 0.52;

  relaySouth.x = 780;
  relaySouth.y = height * 0.74;

  waypoint2.x = 1100;
  waypoint2.baseY = height * 0.64;
  waypoint2.y = waypoint2.baseY;

  targetCraft.x = 1480;
  targetCraft.baseY = height * 0.44;
  targetCraft.y = targetCraft.baseY;

  hazards[0].baseY = height * 0.36;
  hazards[0].y = hazards[0].baseY;
  hazards[1].baseY = height * 0.62;
  hazards[1].y = hazards[1].baseY;

  switches[0].y = height * 0.24;
  switches[1].y = height * 0.28;

  // Place astronaut just outside the origin spacecraft's docking area
  if (!astronaut.docked && astronaut.x === 0 && astronaut.y === 0) {
    astronaut.x = originCraft.x + originCraft.dockOffsetX + 42;
    astronaut.y = originCraft.y + originCraft.dockOffsetY;
    camera.x = astronaut.x - width * 0.35;
    camera.y = astronaut.y - height * 0.5;
  }
}

function getDockWorldPos(craft) {
  return {
    x: craft.x + craft.dockOffsetX,
    y: craft.y + craft.dockOffsetY,
  };
}

function spawnThrusterParticle(x, y, dirX, dirY) {
  particles.push({
    x,
    y,
    vx: dirX * (40 + Math.random() * 45) + (Math.random() - 0.5) * 18,
    vy: dirY * (40 + Math.random() * 45) + (Math.random() - 0.5) * 18,
    life: 0.45,
    maxLife: 0.45,
    size: 2 + Math.random() * 2,
  });
}

function update(dt, time) {
  // Move destination and waypoint-02 spacecraft along smooth, readable patrol paths
  waypoint2.y = waypoint2.baseY + Math.sin(time * 0.7) * 70;
  targetCraft.y = targetCraft.baseY + Math.sin(time * 0.9) * 130;

  for (const h of hazards) {
    h.y = h.baseY + Math.sin(time * h.speed) * h.amp;
  }

  if (astronaut.lost || astronaut.docked) return;

  const accel = 180;
  const maxSpeed = 240;
  let ax = 0;
  let ay = 0;

  if (keys.has("KeyW") || keys.has("ArrowUp")) ay -= 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) ay += 1;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) ax -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) ax += 1;

  astronaut.thrusting = ax !== 0 || ay !== 0;

  if (astronaut.thrusting) {
    const len = Math.hypot(ax, ay);
    ax /= len;
    ay /= len;
    astronaut.vx += ax * accel * dt;
    astronaut.vy += ay * accel * dt;

    // Smoothly rotate toward thrust direction
    const targetAngle = Math.atan2(ay, ax);
    const angleDiff = Math.atan2(
      Math.sin(targetAngle - astronaut.angle),
      Math.cos(targetAngle - astronaut.angle)
    );
    astronaut.angle += angleDiff * Math.min(1, 10 * dt);

    if (Math.random() < 0.7) {
      spawnThrusterParticle(
        astronaut.x - ax * 12,
        astronaut.y - ay * 12,
        -ax,
        -ay
      );
    }
  }

  if (keys.has("Space")) {
    astronaut.vx *= Math.pow(0.06, dt);
    astronaut.vy *= Math.pow(0.06, dt);
  } else {
    // Light zero-G drag so momentum carries the astronaut smoothly after release
    astronaut.vx *= Math.pow(0.86, dt);
    astronaut.vy *= Math.pow(0.86, dt);
  }

  // Tether reel-in (Shift) and max-range constraint when attached
  if (activeAnchor) {
    const axPos = activeAnchor.craft.x + activeAnchor.anchor.ox;
    const ayPos = activeAnchor.craft.y + activeAnchor.anchor.oy;
    const dx = axPos - astronaut.x;
    const dy = ayPos - astronaut.y;
    const dist = Math.hypot(dx, dy) || 1;

    if ((keys.has("ShiftLeft") || keys.has("ShiftRight")) && tetherEnergy > 0) {
      const reelAccel = 260;
      astronaut.vx += (dx / dist) * reelAccel * dt;
      astronaut.vy += (dy / dist) * reelAccel * dt;
      tetherEnergy = Math.max(0, tetherEnergy - 18 * dt);
    }

    if (dist > TETHER_MAX_RANGE) {
      const nx = dx / dist;
      const ny = dy / dist;
      astronaut.x = axPos - nx * TETHER_MAX_RANGE;
      astronaut.y = ayPos - ny * TETHER_MAX_RANGE;
    }
  }

  // Cap maximum drift speed
  const speed = Math.hypot(astronaut.vx, astronaut.vy);
  if (speed > maxSpeed) {
    const scale = maxSpeed / speed;
    astronaut.vx *= scale;
    astronaut.vy *= scale;
  }

  astronaut.x += astronaut.vx * dt;
  astronaut.y += astronaut.vy * dt;

  // Smooth camera follow
  const targetCamX = astronaut.x - width * 0.45;
  const targetCamY = astronaut.y - height * 0.5;
  camera.x += (targetCamX - camera.x) * Math.min(1, 5 * dt);
  camera.y += (targetCamY - camera.y) * Math.min(1, 5 * dt);

  // Keyboard aiming (Q / E) or mouse aiming
  if (keys.has("KeyQ")) {
    aim.usingMouse = false;
    aim.angle -= 2.6 * dt;
  }
  if (keys.has("KeyE")) {
    aim.usingMouse = false;
    aim.angle += 2.6 * dt;
  }
  if (aim.usingMouse) {
    const worldMouseX = aim.mouseX + camera.x;
    const worldMouseY = aim.mouseY + camera.y;
    aim.angle = Math.atan2(worldMouseY - astronaut.y, worldMouseX - astronaut.x);
  }

  // Update thruster particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
    }
  }

  // Check environmental switches
  for (const sw of switches) {
    if (!sw.active && Math.hypot(astronaut.x - sw.x, astronaut.y - sw.y) < sw.radius + astronaut.radius) {
      sw.active = true;
      promptBanner.textContent = `${sw.label} activated!`;
    }
  }

  // Check distance to current goal ship's docking area
  const currentGoalShip = routeShips[currentGoalIndex];
  const targetDock = getDockWorldPos(currentGoalShip);
  const dist = Math.hypot(targetDock.x - astronaut.x, targetDock.y - astronaut.y);
  const impactSpeed = Math.hypot(astronaut.vx, astronaut.vy);
  distanceReadout.textContent = `${Math.max(0, Math.round(dist - currentGoalShip.dockRadius))} m (${currentGoalShip.label})`;
  routeProgressEl.textContent = `${currentGoalIndex} / ${routeShips.length - 1}`;
  const activeSwitchCount = switches.filter((s) => s.active).length;
  switchesReadout.textContent = `${activeSwitchCount} / ${switches.length}`;
  const liveElapsed = (performance.now() - levelStartTime) / 1000;
  const liveScore = Math.max(100, Math.round(2500 - liveElapsed * 35));
  hudScoreEl.textContent = `${liveScore}`;
  hudTimeEl.textContent = `${liveElapsed.toFixed(1)}s`;
  const energyPct = Math.round((tetherEnergy / MAX_TETHER_ENERGY) * 100);
  energyReadout.textContent = `${energyPct}%`;
  energyBarFill.style.width = `${energyPct}%`;
  energyBarFill.style.backgroundColor = energyPct > 25 ? "#38bdf8" : "#f87171";

  if (dist <= currentGoalShip.dockRadius + 6) {
    if (currentGoalShip === waypoint2 && !switches[0].active) {
      promptBanner.textContent = "WAYPOINT-02 dock locked! Activate DOCK SWITCH A first.";
      return;
    }
    if (impactSpeed <= 120) {
      if (currentGoalIndex < routeShips.length - 1) {
        currentGoalIndex++;
        const nextShip = routeShips[currentGoalIndex];
        promptBanner.textContent = `Waypoint cleared! Next target: ${nextShip.label}`;
      } else {
        const elapsedSeconds = (performance.now() - levelStartTime) / 1000;
        const score = Math.max(100, Math.round(2500 - elapsedSeconds * 35));
        astronaut.docked = true;
        astronaut.vx = 0;
        astronaut.vy = 0;
        dockStatusEl.textContent = "DOCKED";
        dockStatusEl.className = "status-docked";
        promptBanner.textContent = "Controlled docking complete!";
        overlayTitle.textContent = "LEVEL COMPLETE";
        overlayTitle.style.color = "#4ade80";
        overlayMessage.textContent = "All ships cleared — Docked at RELAY-04";
        scoreReadout.textContent = `${score}`;
        timeReadout.textContent = `${elapsedSeconds.toFixed(1)}s`;
        overlayStats.classList.remove("hidden");
        if (currentLevel < 5) {
          nextLevelBtn.classList.remove("hidden");
          nextLevelBtn.textContent = `Continue to Level ${currentLevel + 1}`;
        } else {
          nextLevelBtn.classList.add("hidden");
        }
        restartBtn.textContent = "Restart Level";
        completeOverlay.classList.remove("hidden");
      }
    } else {
      triggerLoss("Docked too fast! Slow down before entering the docking zone.");
    }
    return;
  }

  // Check blocked route barrier (opened by GATE SWITCH B)
  if (!switches[1].active && Math.abs(astronaut.x - 1220) < astronaut.radius + 8) {
    astronaut.x = 1220 - (astronaut.radius + 8);
    astronaut.vx = Math.min(0, astronaut.vx);
    promptBanner.textContent = "Route blocked! Activate GATE SWITCH B to open barrier.";
  }

  // Check hazard collisions
  for (const h of hazards) {
    if (Math.hypot(astronaut.x - h.x, astronaut.y - h.y) < h.radius + astronaut.radius) {
      triggerLoss("Hit space debris! Avoid hazards along the crossing.");
      return;
    }
  }

  // Check dangerous hull collisions outside docking zones
  const originDock = getDockWorldPos(originCraft);
  const nearOriginDock =
    Math.hypot(astronaut.x - originDock.x, astronaut.y - originDock.y) <= originCraft.dockRadius + 10;
  if ((!nearOriginDock && hitsCraftHull(originCraft)) || hitsCraftHull(targetCraft)) {
    if (impactSpeed > 90) {
      triggerLoss("Dangerous hull collision! Approach spacecraft gently.");
      return;
    }
  }

  astronaut.docked = false;
  dockStatusEl.textContent = "EN ROUTE";
  dockStatusEl.className = "status-active";
  if (tetherEnergy <= 0) {
    triggerLoss("Out of tether energy before reaching RELAY-04!");
    return;
  }
  if (activeAnchor) {
    promptBanner.textContent =
      "Hold Shift to reel in • R or Right-Click to release";
    promptBanner.style.borderColor = "rgba(94, 234, 212, 0.35)";
    promptBanner.style.color = "#e2f5ff";
  } else {
    promptBanner.textContent =
      "Aim at a glowing anchor and Click / F to attach tether";
    promptBanner.style.borderColor = "rgba(94, 234, 212, 0.35)";
    promptBanner.style.color = "#e2f5ff";
  }
}

function drawStarfield(time) {
  // Subtle deep-space gradient
  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    80,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.8
  );
  grad.addColorStop(0, "#0b1428");
  grad.addColorStop(1, "#03060e");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  for (const s of stars) {
    const twinkle = 0.7 + 0.3 * Math.sin(time * s.twinkleSpeed + s.phase);
    ctx.globalAlpha = s.alpha * twinkle;
    ctx.fillStyle = s.tint;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawStartingRoute(time) {
  ctx.save();
  ctx.strokeStyle = "rgba(94, 234, 212, 0.28)";
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 10]);
  ctx.lineDashOffset = -time * 24;
  ctx.beginPath();
  for (let i = 0; i < routeShips.length; i++) {
    const pos = getDockWorldPos(routeShips[i]);
    if (i === 0) ctx.moveTo(pos.x, pos.y);
    else ctx.lineTo(pos.x, pos.y);
  }
  ctx.stroke();
  ctx.restore();
}

function drawTargetPath() {
  ctx.save();
  ctx.strokeStyle = "rgba(74, 222, 128, 0.2)";
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.moveTo(targetCraft.x, targetCraft.baseY - 130);
  ctx.lineTo(targetCraft.x, targetCraft.baseY + 130);
  ctx.stroke();
  ctx.restore();
}

function drawSwitches(time) {
  const pulse = 0.5 + 0.5 * Math.sin(time * 4);
  for (const sw of switches) {
    ctx.save();
    ctx.translate(sw.x, sw.y);

    ctx.fillStyle = sw.active ? "rgba(74, 222, 128, 0.2)" : "rgba(250, 204, 21, 0.16)";
    ctx.strokeStyle = sw.active ? "#4ade80" : `rgba(250, 204, 21, ${0.55 + pulse * 0.4})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, sw.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = sw.active ? "#4ade80" : "#facc15";
    ctx.font = "700 10px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${sw.label}: ${sw.active ? "ACTIVE" : "INACTIVE"}`, 0, -sw.radius - 8);
    ctx.restore();
  }

  // Draw laser barrier if GATE SWITCH B is inactive
  if (!switches[1].active) {
    ctx.save();
    ctx.strokeStyle = "rgba(248, 113, 113, 0.8)";
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.moveTo(1220, 40);
    ctx.lineTo(1220, height - 40);
    ctx.stroke();
    ctx.restore();
  }
}

function drawHazards(time) {
  for (const h of hazards) {
    // Draw readable drift trajectory so players can time their crossing
    ctx.save();
    ctx.strokeStyle = "rgba(248, 113, 113, 0.22)";
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 7]);
    ctx.beginPath();
    ctx.moveTo(h.x, h.baseY - h.amp);
    ctx.lineTo(h.x, h.baseY + h.amp);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.rotate(time * 0.6);

    ctx.fillStyle = "#7f1d1d";
    ctx.strokeStyle = "#f87171";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#fca5a5";
    ctx.font = "700 10px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("DEBRIS", 0, h.radius + 14);
    ctx.restore();
  }
}

function drawRelayBuoy() {
  for (const buoy of routeBuoys) {
    ctx.save();
    ctx.translate(buoy.x, buoy.y);
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 11px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(buoy.label, 0, 32);
    ctx.restore();
  }
}

function drawGoalIndicator() {
  const targetDock = getDockWorldPos(routeShips[currentGoalIndex]);
  const screenX = targetDock.x - camera.x;
  const screenY = targetDock.y - camera.y;
  if (screenX >= 40 && screenX <= width - 40 && screenY >= 40 && screenY <= height - 40) {
    return;
  }

  const angle = Math.atan2(screenY - height / 2, screenX - width / 2);
  const pad = 42;
  const ix = Math.max(pad, Math.min(width - pad, width / 2 + Math.cos(angle) * (width / 2 - pad)));
  const iy = Math.max(pad, Math.min(height - pad, height / 2 + Math.sin(angle) * (height / 2 - pad)));

  ctx.save();
  ctx.translate(ix, iy);
  ctx.rotate(angle);
  ctx.fillStyle = "#4ade80";
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(-8, -7);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-8, 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawDockingArea(craft, time, isTarget) {
  const dock = getDockWorldPos(craft);
  const pulse = 0.5 + 0.5 * Math.sin(time * 3.5);
  const color = isTarget ? "74, 222, 128" : "56, 189, 248";

  ctx.save();
  // Outer glowing ring
  ctx.strokeStyle = `rgba(${color}, ${0.45 + pulse * 0.4})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(dock.x, dock.y, craft.dockRadius + pulse * 4, 0, Math.PI * 2);
  ctx.stroke();

  // Inner docking pad
  ctx.fillStyle = `rgba(${color}, 0.14)`;
  ctx.beginPath();
  ctx.arc(dock.x, dock.y, craft.dockRadius - 4, 0, Math.PI * 2);
  ctx.fill();

  // Docking crosshairs
  ctx.strokeStyle = `rgba(${color}, 0.7)`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(dock.x - 10, dock.y);
  ctx.lineTo(dock.x + 10, dock.y);
  ctx.moveTo(dock.x, dock.y - 10);
  ctx.lineTo(dock.x, dock.y + 10);
  ctx.stroke();

  // Label
  ctx.fillStyle = `rgba(${color}, 0.9)`;
  ctx.font = "600 11px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(isTarget ? "DOCKING ZONE" : "LAUNCH DOCK", dock.x, dock.y - craft.dockRadius - 10);
  ctx.restore();
}

function drawSpacecraft(craft, isTarget, time) {
  ctx.save();
  ctx.translate(craft.x, craft.y);

  // Solar panels
  ctx.fillStyle = "#1d3557";
  ctx.strokeStyle = "#457b9d";
  ctx.lineWidth = 1.5;
  ctx.fillRect(-38, -craft.height * 0.95, 76, 20);
  ctx.strokeRect(-38, -craft.height * 0.95, 76, 20);
  ctx.fillRect(-38, craft.height * 0.95 - 20, 76, 20);
  ctx.strokeRect(-38, craft.height * 0.95 - 20, 76, 20);

  // Main hull
  ctx.fillStyle = isTarget ? "#2b3a55" : "#334155";
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-craft.width / 2, -craft.height / 2, craft.width, craft.height, 14);
  ctx.fill();
  ctx.stroke();

  // Cockpit / viewport
  ctx.fillStyle = "#38bdf8";
  ctx.beginPath();
  ctx.arc(isTarget ? -28 : 28, 0, 10, 0, Math.PI * 2);
  ctx.fill();

  // Craft name
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "700 12px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(craft.label, 0, craft.height / 2 + 38);

  ctx.restore();

  drawDockingArea(craft, time, isTarget);
}

function drawTether() {
  if (!activeAnchor) return;
  const anchorX = activeAnchor.craft.x + activeAnchor.anchor.ox;
  const anchorY = activeAnchor.craft.y + activeAnchor.anchor.oy;
  ctx.save();
  ctx.strokeStyle = "rgba(186, 230, 253, 0.55)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(anchorX, anchorY);
  ctx.lineTo(astronaut.x, astronaut.y);
  ctx.stroke();
  ctx.restore();
}

function drawAnchors(time) {
  const targeted = getTargetedAnchor();
  const pulse = 0.5 + 0.5 * Math.sin(time * 5);

  for (const item of getAllAnchors()) {
    const isActive =
      activeAnchor &&
      activeAnchor.craft === item.craft &&
      activeAnchor.anchor.id === item.anchor.id;
    const isTargeted =
      targeted &&
      targeted.craft === item.craft &&
      targeted.anchor.id === item.anchor.id;

    ctx.save();

    if (item.reachable) {
      // Highlight ring for reachable anchors
      ctx.strokeStyle = isTargeted
        ? "rgba(250, 204, 21, 0.95)"
        : `rgba(56, 189, 248, ${0.45 + pulse * 0.45})`;
      ctx.lineWidth = isTargeted ? 2.5 : 1.8;
      ctx.beginPath();
      ctx.arc(item.x, item.y, isTargeted ? 13 + pulse * 2 : 10, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Anchor node
    ctx.fillStyle = isActive
      ? "#4ade80"
      : item.reachable
      ? "#38bdf8"
      : "#475569";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(item.x, item.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}

function drawAimReticle() {
  const targeted = getTargetedAnchor();
  const endX = targeted
    ? targeted.x
    : astronaut.x + Math.cos(aim.angle) * 75;
  const endY = targeted
    ? targeted.y
    : astronaut.y + Math.sin(aim.angle) * 75;

  ctx.save();
  // Subtle tether max-range ring around the astronaut
  ctx.strokeStyle = "rgba(56, 189, 248, 0.14)";
  ctx.lineWidth = 1;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.arc(astronaut.x, astronaut.y, TETHER_MAX_RANGE, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = targeted
    ? "rgba(250, 204, 21, 0.7)"
    : "rgba(148, 163, 184, 0.4)";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  ctx.moveTo(astronaut.x, astronaut.y);
  ctx.lineTo(endX, endY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Small reticle at aim tip
  ctx.strokeStyle = targeted
    ? "rgba(250, 204, 21, 0.9)"
    : "rgba(148, 163, 184, 0.6)";
  ctx.beginPath();
  ctx.arc(endX, endY, 5, 0, Math.PI * 2);
  ctx.stroke();

  if (targeted) {
    ctx.fillStyle = "rgba(250, 204, 21, 0.95)";
    ctx.font = "700 10px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("IN RANGE", endX, endY - 18);
  }
  ctx.restore();
}

function drawParticles() {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = "#7dd3fc";
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawAstronaut() {
  ctx.save();
  ctx.translate(astronaut.x, astronaut.y);
  ctx.rotate(astronaut.angle);

  // Backpack
  ctx.fillStyle = "#64748b";
  ctx.fillRect(-13, -7, 7, 14);

  // Suit body
  ctx.fillStyle = "#f8fafc";
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-7, -9, 14, 18, 5);
  ctx.fill();
  ctx.stroke();

  // Helmet + visor
  ctx.fillStyle = "#e2e8f0";
  ctx.beginPath();
  ctx.arc(5, 0, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#0ea5e9";
  ctx.beginPath();
  ctx.arc(7, 0, 4.2, -Math.PI * 0.45, Math.PI * 0.45);
  ctx.fill();

  ctx.restore();
}

let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const time = now / 1000;

  update(dt, time);

  drawStarfield(time);

  ctx.save();
  ctx.translate(-camera.x, -camera.y);
  drawStartingRoute(time);
  drawTargetPath();
  drawSwitches(time);
  drawHazards(time);
  for (let i = 0; i < routeShips.length; i++) {
    drawSpacecraft(routeShips[i], i === currentGoalIndex, time);
  }
  drawRelayBuoy();
  drawAnchors(time);
  drawTether();
  drawAimReticle();
  drawParticles();
  drawAstronaut();
  ctx.restore();

  drawGoalIndicator();

  requestAnimationFrame(loop);
}

resize();
requestAnimationFrame(loop);
