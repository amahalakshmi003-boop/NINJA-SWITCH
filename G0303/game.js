(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const startOverlay = document.getElementById("start-overlay");
  const gameoverOverlay = document.getElementById("gameover-overlay");
  const startBtn = document.getElementById("start-btn");
  const nextBtn = document.getElementById("next-btn");
  const restartBtn = document.getElementById("restart-btn");
  const retryBtn = document.getElementById("retry-btn");
  const muteBtn = document.getElementById("mute-btn");

  const hpFill = document.getElementById("hp-fill");
  const hpText = document.getElementById("hp-text");
  const stanceBadge = document.getElementById("stance-badge");
  const goalText = document.getElementById("goal-text");
  const waveText = document.getElementById("wave-text");
  const timeText = document.getElementById("time-text");
  const scoreText = document.getElementById("score-text");
  const finalScore = document.getElementById("final-score");
  const finalTime = document.getElementById("final-time");
  const endEyebrow = document.getElementById("end-eyebrow");
  const endTitle = document.getElementById("end-title");
  const endReason = document.getElementById("end-reason");

  const W = canvas.width;
  const H = canvas.height;
  const prefersReducedMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const keys = new Set();
  const mouse = { x: W / 2, y: H / 2, down: false };

  let state = "menu"; // "menu" | "playing" | "gameover" | "win"
  let audioCtx = null;
  let muted = false;

  function ensureAudio() {
    if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  }

  function playCue(type) {
    if (muted || !audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (type === "valid") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.07);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (type === "warning") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(150, now + 0.12);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.start(now);
      osc.stop(now + 0.13);
    } else if (type === "completion") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.08);
      osc.frequency.setValueAtTime(783.99, now + 0.16);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.start(now);
      osc.stop(now + 0.32);
    }
  }

  function toggleMute() {
    muted = !muted;
    muteBtn.textContent = muted ? "SOUND: OFF" : "SOUND: ON";
  }
  let lastTime = 0;
  let score = 0;
  let currentLevel = 1;
  let wave = 1;
  let elapsedTime = 0;
  let waveTimer = 0;
  let spawnQueue = 0;
  let spawnCooldown = 0;
  let tutorialStep = 1; // 1 = melee Iron Ronin, 2 = ranged Volt Tengu, 0 = Level 2+
  let hintText = "";
  let level2Targets = { melee: "active", ranged: "active" };

  const LEVEL_OBSTACLES = {
    1: [
      { x: 250, y: 150, w: 68, h: 68, shape: "rect", state: "solid" },
      { x: 642, y: 150, w: 68, h: 68, shape: "rect", state: "solid" },
      { x: 250, y: 322, w: 68, h: 68, shape: "rect", state: "solid" },
      { x: 642, y: 322, w: 68, h: 68, shape: "rect", state: "solid" },
    ],
    2: [
      { x: 320, y: 90, w: 56, h: 120, shape: "rect", state: "solid" },
      { x: 320, y: 330, w: 56, h: 120, shape: "rect", state: "solid" },
      { x: 584, y: 205, w: 56, h: 130, shape: "rect", state: "solid" },
    ],
  };

  const LEVEL_RULES = {
    1: { dualTargets: false, dynamicHazards: false, precisionSwitch: false },
    2: {
      dualTargets: true,
      dynamicHazards: true,
      precisionSwitch: true,
      hazardSpeed: 115,
      hazardWindup: 0.35,
      ironRoninSpeed: 68,
      voltTenguSpeed: 65,
      shadowSpeed: 110,
    },
  };

  let obstacles = LEVEL_OBSTACLES[1].map((o) => ({ ...o }));
  let hazards = [];

  const player = {
    x: 140,
    y: H / 2,
    shape: "circle",
    r: 16,
    speed: 250,
    hp: 100,
    maxHp: 100,
    state: "idle", // "idle" | "moving" | "dashing" | "attacking"
    stance: "melee", // "melee" | "ranged"
    aimAngle: 0,
    attackCooldown: 0,
    slashTimer: 0,
    slashAngle: 0,
    dashCooldown: 0,
    dashTimer: 0,
    dashVx: 0,
    dashVy: 0,
    invulnTimer: 0,
  };

  let shurikens = [];
  let enemies = [];
  let particles = [];
  let floatingTexts = [];

  function resetGame(level = 1) {
    currentLevel = level;
    score = level === 1 ? 0 : score;
    wave = level;
    elapsedTime = 0;
    waveTimer = 0;
    spawnQueue = 0;
    spawnCooldown = 0.6;
    obstacles = LEVEL_OBSTACLES[level].map((o) => ({ ...o }));
    hazards = [];

    player.x = 140;
    player.y = H / 2;
    player.hp = 100;
    player.state = "idle";
    player.stance = "melee";
    player.aimAngle = 0;
    player.attackCooldown = 0;
    player.slashTimer = 0;
    player.dashCooldown = 0;
    player.dashTimer = 0;
    player.invulnTimer = 0;

    shurikens = [];
    particles = [];
    floatingTexts = [];
    keys.clear();
    mouse.down = false;

    if (level === 1) {
      tutorialStep = 1;
      hintText = "STEP 1: Hit Iron Ronin with KATANA (Left-Click)";
      enemies = [
        {
          type: "armored",
          x: 430,
          y: H / 2,
          shape: "circle",
          r: 20,
          hp: 40,
          maxHp: 40,
          speed: 45,
          color: "#f97316",
          damage: 14,
          points: 120,
          state: "active",
          threatState: "idle",
          threatTimer: 0,
        },
        {
          type: "spirit",
          x: 780,
          y: H / 2,
          shape: "circle",
          r: 17,
          hp: 36,
          maxHp: 36,
          speed: 0,
          color: "#38bdf8",
          damage: 14,
          auraRadius: 52,
          auraTimer: 0,
          points: 130,
          state: "inactive", // Later hazard stays inactive until Step 1 succeeds
          threatState: "idle",
          threatTimer: 0,
        },
      ];
    } else {
      tutorialStep = 0;
      hintText = "";
      level2Targets = { melee: "active", ranged: "active" };
      const r2 = LEVEL_RULES[2];
      enemies = [
        {
          type: "armored",
          x: 460,
          y: 130,
          shape: "circle",
          r: 20,
          hp: 55,
          maxHp: 55,
          speed: r2.ironRoninSpeed,
          color: "#f97316",
          damage: 16,
          points: 150,
          state: "active",
          threatState: "idle",
          threatTimer: 0,
        },
        {
          type: "spirit",
          x: 790,
          y: 410,
          shape: "circle",
          r: 17,
          hp: 48,
          maxHp: 48,
          speed: r2.voltTenguSpeed,
          color: "#38bdf8",
          damage: 14,
          auraRadius: 54,
          auraTimer: 0,
          points: 160,
          state: "active",
          threatState: "idle",
          threatTimer: 0,
        },
        {
          type: "shadow",
          x: 760,
          y: 130,
          shape: "circle",
          r: 14,
          hp: 36,
          maxHp: 36,
          speed: r2.shadowSpeed,
          color: "#c084fc",
          damage: 12,
          points: 120,
          state: "active",
          threatState: "idle",
          threatTimer: 0,
        },
      ];
      hazards = [
        {
          x: 480,
          y: 120,
          vy: r2.hazardSpeed,
          r: 12,
          minY: 70,
          maxY: 470,
          shape: "circle",
          state: "active",
          threatState: "idle",
          threatTimer: 0,
        },
        {
          x: 700,
          y: 420,
          vy: -r2.hazardSpeed,
          r: 12,
          minY: 70,
          maxY: 470,
          shape: "circle",
          state: "active",
          threatState: "idle",
          threatTimer: 0,
        },
      ];
    }

    updateHud();
  }

  function startGame(level = 1) {
    resetGame(level);
    state = "playing";
    startOverlay.classList.remove("active");
    gameoverOverlay.classList.remove("active");
  }

  function endGame(won = false, reason = "HP reached 0.") {
    if (state !== "playing") return;
    state = won ? "win" : "gameover";
    if (won) playCue("completion");
    endEyebrow.textContent = won ? `LEVEL ${currentLevel} COMPLETE` : "MISSION FAILED";
    endTitle.textContent = won
      ? currentLevel === 1
        ? "DOJO MASTERED"
        : "SHADOWS CLEARED"
      : "FALLEN IN THE DOJO";
    endReason.textContent = reason;
    finalScore.textContent = String(score);
    finalTime.textContent = `${elapsedTime.toFixed(1)}s`;
    nextBtn.style.display = won && currentLevel === 1 ? "inline-block" : "none";
    updateHud();
    gameoverOverlay.classList.add("active");
  }

  function switchStance() {
    if (state !== "playing") return;
    ensureAudio();
    player.stance = player.stance === "melee" ? "ranged" : "melee";
    playCue("valid");
    spawnFloatingText(
      player.x,
      player.y - 26,
      player.stance === "melee" ? "KATANA!" : "SHURIKEN!",
      player.stance === "melee" ? "#ff5c5c" : "#38bdf8"
    );
    updateHud();
  }

  function updateHud() {
    const hpPct = Math.max(0, (player.hp / player.maxHp) * 100);
    hpFill.style.width = `${hpPct}%`;
    hpText.textContent = String(Math.ceil(player.hp));
    const goalTotal = currentLevel === 1 ? 2 : 3;
    const goalDone =
      currentLevel === 1
        ? tutorialStep === 1
          ? 0
          : tutorialStep === 2
          ? 1
          : 2
        : Math.max(0, 3 - enemies.length);
    goalText.textContent = `${goalDone}/${goalTotal}`;
    waveText.textContent = String(wave);
    timeText.textContent = `${elapsedTime.toFixed(1)}s`;
    scoreText.textContent = String(score);

    stanceBadge.textContent =
      player.stance === "melee" ? "KATANA (MELEE)" : "SHURIKEN (RANGED)";
    stanceBadge.className = `stance-badge ${player.stance}`;
  }

  function spawnFloatingText(x, y, text, color) {
    floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 0.75,
      maxLife: 0.75,
    });
  }

  function spawnParticles(x, y, color, count = 10) {
    if (prefersReducedMotion) return;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 180;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: 2 + Math.random() * 3,
        color,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
      });
    }
  }

  function spawnEnemy() {
    const edge = Math.floor(Math.random() * 4);
    let x = 0;
    let y = 0;
    if (edge === 0) {
      x = Math.random() * W;
      y = -24;
    } else if (edge === 1) {
      x = W + 24;
      y = Math.random() * H;
    } else if (edge === 2) {
      x = Math.random() * W;
      y = H + 24;
    } else {
      x = -24;
      y = Math.random() * H;
    }

    const roll = Math.random();
    let type = "shadow";
    if (roll < 0.38) type = "armored";
    else if (roll < 0.76) type = "spirit";

    if (type === "armored") {
      enemies.push({
        type,
        x,
        y,
        r: 20,
        hp: 50 + wave * 8,
        maxHp: 50 + wave * 8,
        speed: 75 + Math.min(40, wave * 4),
        color: "#f97316",
        damage: 18,
        points: 120,
      });
    } else if (type === "spirit") {
      enemies.push({
        type,
        x,
        y,
        r: 17,
        hp: 35 + wave * 6,
        maxHp: 35 + wave * 6,
        speed: 90 + Math.min(50, wave * 5),
        color: "#38bdf8",
        damage: 14,
        auraRadius: 52,
        auraTimer: 0,
        points: 130,
      });
    } else {
      enemies.push({
        type,
        x,
        y,
        r: 14,
        hp: 28 + wave * 5,
        maxHp: 28 + wave * 5,
        speed: 135 + Math.min(70, wave * 6),
        color: "#c084fc",
        damage: 12,
        points: 100,
      });
    }
  }

  function performAttack() {
    if (player.attackCooldown > 0 || state !== "playing") return;

    if (player.stance === "melee") {
      player.attackCooldown = 0.28;
      player.slashTimer = 0.16;
      player.slashAngle = player.aimAngle;

      const reach = 74;
      const arc = Math.PI * 0.65;
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        const dx = e.x - player.x;
        const dy = e.y - player.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= reach + e.r) {
          let angleDiff = Math.atan2(dy, dx) - player.slashAngle;
          while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
          while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
          if (Math.abs(angleDiff) <= arc / 2) {
            const dmg = e.type === "armored" ? 42 : 30;
            damageEnemy(i, dmg, "melee");
          }
        }
      }
    } else {
      player.attackCooldown = 0.2;
      const speed = 560;
      shurikens.push({
        x: player.x + Math.cos(player.aimAngle) * 18,
        y: player.y + Math.sin(player.aimAngle) * 18,
        shape: "circle",
        vx: Math.cos(player.aimAngle) * speed,
        vy: Math.sin(player.aimAngle) * speed,
        r: 6,
        spin: 0,
        state: "flying",
      });
    }
  }

  function resolveCircleRect(entity) {
    for (const obs of obstacles) {
      const closestX = Math.max(obs.x, Math.min(entity.x, obs.x + obs.w));
      const closestY = Math.max(obs.y, Math.min(entity.y, obs.y + obs.h));
      const dx = entity.x - closestX;
      const dy = entity.y - closestY;
      const distSq = dx * dx + dy * dy;
      if (distSq < entity.r * entity.r) {
        const dist = Math.sqrt(distSq) || 0.001;
        const overlap = entity.r - dist;
        entity.x += (dx / dist) * overlap;
        entity.y += (dy / dist) * overlap;
      }
    }
  }

  function pointInObstacle(x, y, r = 0) {
    for (const obs of obstacles) {
      if (
        x + r > obs.x &&
        x - r < obs.x + obs.w &&
        y + r > obs.y &&
        y - r < obs.y + obs.h
      ) {
        return true;
      }
    }
    return false;
  }

  function damageEnemy(index, amount, sourceType) {
    const e = enemies[index];
    if (!e || e.state === "inactive" || e.state === "defeated" || e.hp <= 0) return;

    if (e.type === "armored" && sourceType === "ranged") {
      e.hitFlashTimer = 0.22;
      e.hitCue = "invalid";
      playCue("warning");
      spawnParticles(e.x, e.y, "#fde047", 6);
      spawnFloatingText(e.x, e.y - 22, "BLOCKED! USE MELEE", "#fde047");
      return;
    }

    e.hp -= amount;
    e.hitFlashTimer = 0.14;
    e.hitCue = "success";
    playCue("valid");
    spawnParticles(e.x, e.y, e.color, 8);

    if (e.hp <= 0) {
      e.state = "defeated";
      score += e.points;
      spawnParticles(e.x, e.y, e.color, 16);
      spawnFloatingText(e.x, e.y - 14, `+${e.points}`, "#ffffff");
      enemies.splice(index, 1);

      if (tutorialStep === 1 && e.type === "armored") {
        tutorialStep = 2;
        hintText = "STEP 2: Press Q for SHURIKEN & shoot Volt Tengu";
        for (const other of enemies) {
          if (other.type === "spirit") {
            other.state = "active";
            other.speed = 65;
          }
        }
      } else if (tutorialStep === 2 && e.type === "spirit") {
        tutorialStep = 0;
        hintText = "";
        updateHud();
        endGame(true, "Cleared both enemies using Katana (Melee) and Shuriken (Ranged).");
        return;
      } else if (currentLevel === 2) {
        if (e.type === "armored") level2Targets.melee = "cleared";
        if (e.type === "spirit") level2Targets.ranged = "cleared";
        if (
          level2Targets.melee === "cleared" &&
          level2Targets.ranged === "cleared" &&
          enemies.length === 0
        ) {
          updateHud();
          endGame(true, "Cleared all dual targets while dodging dynamic hazards!");
          return;
        }
      }

      updateHud();
    }
  }

  function damagePlayer(amount, reason = "HP reached 0.") {
    if (player.invulnTimer > 0 || state !== "playing") return;
    player.hp = Math.max(0, player.hp - amount);
    player.invulnTimer = 0.55;
    spawnParticles(player.x, player.y, "#ef4444", 12);
    updateHud();
    if (player.hp <= 0) {
      endGame(false, reason);
    }
  }

  function update(dt) {
    if (state !== "playing") return;

    elapsedTime += dt;
    timeText.textContent = `${elapsedTime.toFixed(1)}s`;

    // Timers
    if (player.attackCooldown > 0) player.attackCooldown -= dt;
    if (player.slashTimer > 0) player.slashTimer -= dt;
    if (player.dashCooldown > 0) player.dashCooldown -= dt;
    if (player.invulnTimer > 0) player.invulnTimer -= dt;

    // Aim
    player.aimAngle = Math.atan2(mouse.y - player.y, mouse.x - player.x);

    // Movement
    let mx = 0;
    let my = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp")) my -= 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) my += 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) mx -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) mx += 1;

    if (player.dashTimer > 0) {
      player.dashTimer -= dt;
      player.x += player.dashVx * dt;
      player.y += player.dashVy * dt;
    } else if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my);
      player.x += (mx / len) * player.speed * dt;
      player.y += (my / len) * player.speed * dt;
    }

    player.x = Math.max(player.r, Math.min(W - player.r, player.x));
    player.y = Math.max(player.r, Math.min(H - player.r, player.y));
    resolveCircleRect(player);

    if (mouse.down) {
      performAttack();
    }

    // Wave spawning (only after two-step training is complete)
    if (tutorialStep === 0) {
      if (spawnQueue > 0) {
        spawnCooldown -= dt;
        if (spawnCooldown <= 0) {
          spawnEnemy();
          spawnQueue -= 1;
          spawnCooldown = Math.max(0.35, 1.15 - wave * 0.07);
        }
      } else if (enemies.length === 0) {
        waveTimer += dt;
        if (waveTimer >= 1.2) {
          wave += 1;
          waveTimer = 0;
          spawnQueue = 4 + wave * 2;
          spawnFloatingText(W / 2, H / 2 - 40, `WAVE ${wave}`, "#facc15");
          updateHud();
        }
      }
    }

    // Dynamic hazards
    for (const h of hazards) {
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      ctx.fillStyle = "#f43f5e";
      ctx.fill();
      ctx.strokeStyle = "#fda4af";
      ctx.lineWidth = 2;
      ctx.stroke();

      if (h.threatState === "windup") {
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.r + 7, 0, Math.PI * 2);
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (h.threatState === "active") {
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.r + 10, 0, Math.PI * 2);
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else if (h.threatState === "recovery") {
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.r + 5, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // Shurikens
    for (let i = shurikens.length - 1; i >= 0; i--) {
      const s = shurikens[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.spin += dt * 18;

      if (s.x < -20 || s.x > W + 20 || s.y < -20 || s.y > H + 20 || pointInObstacle(s.x, s.y, s.r)) {
        spawnParticles(s.x, s.y, "#94a3b8", 4);
        shurikens.splice(i, 1);
        continue;
      }

      let hit = false;
      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        if (e.state === "inactive") continue;
        if (Math.hypot(e.x - s.x, e.y - s.y) <= e.r + s.r) {
          damageEnemy(j, e.type === "spirit" ? 36 : 24, "ranged");
          shurikens.splice(i, 1);
          hit = true;
          break;
        }
      }
      if (hit) continue;
    }

    // Enemies
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.state === "inactive") continue;
      if (e.hitFlashTimer > 0) e.hitFlashTimer -= dt;
      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const triggerRange = e.type === "spirit" ? e.auraRadius + player.r : e.r + player.r + 18;

      if (e.threatState === undefined) {
        e.threatState = "idle";
        e.threatTimer = 0;
      }

      if (e.threatState === "idle") {
        e.x += (dx / dist) * e.speed * dt;
        e.y += (dy / dist) * e.speed * dt;
        resolveCircleRect(e);
        if (dist <= triggerRange) {
          e.threatState = "windup";
          e.threatTimer = 0.35;
        }
      } else if (e.threatState === "windup") {
        e.threatTimer -= dt;
        if (e.threatTimer <= 0) {
          e.threatState = "active";
          e.threatTimer = 0.15;
          if (dist <= triggerRange + 8) {
            const reason =
              e.type === "spirit"
                ? "Defeated by Volt Tengu Shock Aura (use Ranged)."
                : "Defeated by Iron Ronin strike.";
            damagePlayer(e.damage, reason);
            if (e.type === "spirit") {
              spawnFloatingText(player.x, player.y - 24, "SHOCK AURA! USE RANGED", "#38bdf8");
            }
          }
        }
      } else if (e.threatState === "active") {
        e.threatTimer -= dt;
        if (e.threatTimer <= 0) {
          e.threatState = "recovery";
          e.threatTimer = 0.65;
        }
      } else if (e.threatState === "recovery") {
        e.threatTimer -= dt;
        if (e.threatTimer <= 0) {
          e.threatState = "idle";
        }
      }
    }

    // Dynamic hazards (Level 2 only)
    if (LEVEL_RULES[currentLevel]?.dynamicHazards) {
      for (const h of hazards) {
        h.y += h.vy * dt;
        if (h.y <= h.minY || h.y >= h.maxY) {
          h.vy *= -1;
          h.y = Math.max(h.minY, Math.min(h.maxY, h.y));
        }
        const dist = Math.hypot(player.x - h.x, player.y - h.y);
        const triggerRange = player.r + h.r + 12;

        if (h.threatState === "idle") {
          if (dist <= triggerRange) {
            h.threatState = "windup";
            h.threatTimer = LEVEL_RULES[currentLevel].hazardWindup;
          }
        } else if (h.threatState === "windup") {
          h.threatTimer -= dt;
          if (h.threatTimer <= 0) {
            h.threatState = "active";
            h.threatTimer = 0.15;
            if (dist <= triggerRange + 6) {
              damagePlayer(15, "Hit by a dynamic dojo hazard.");
            }
          }
        } else if (h.threatState === "active") {
          h.threatTimer -= dt;
          if (h.threatTimer <= 0) {
            h.threatState = "recovery";
            h.threatTimer = 0.55;
          }
        } else if (h.threatState === "recovery") {
          h.threatTimer -= dt;
          if (h.threatTimer <= 0) {
            h.threatState = "idle";
          }
        }
      }
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Floating texts
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      if (!prefersReducedMotion) ft.y -= 32 * dt;
      ft.life -= dt;
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }
  }

  function drawArena() {
    // Low-contrast dojo floor background
    ctx.fillStyle = "#0b0f17";
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.03)";
    ctx.lineWidth = 1;
    const step = 48;
    for (let x = step; x < W; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = step; y < H; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Static obstacles (high-contrast dojo pillars)
    for (const obs of obstacles) {
      ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
      ctx.fillRect(obs.x + 5, obs.y + 7, obs.w, obs.h);

      ctx.fillStyle = "#283347";
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);

      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 2;
      ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);

      ctx.fillStyle = "#3b4a63";
      ctx.fillRect(obs.x + 6, obs.y + 6, obs.w - 12, obs.h - 12);
    }
  }

  function draw() {
    drawArena();

    // Enemies
    for (const e of enemies) {
      const isInactive = e.state === "inactive";
      ctx.save();
      if (isInactive) ctx.globalAlpha = 0.35;

      if (e.type === "spirit" && !isInactive) {
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.auraRadius, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "rgba(56, 189, 248, 0.08)";
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fillStyle = e.color;
      ctx.fill();

      if (e.type === "armored") {
        ctx.strokeStyle = "#fed7aa";
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // Clear success outline or distinct invalid-action cue
      if (e.hitFlashTimer > 0) {
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r + 4, 0, Math.PI * 2);
        ctx.strokeStyle = e.hitCue === "invalid" ? "#ef4444" : "#22c55e";
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // Threat state telegraph (windup / active / recovery)
      if (e.threatState === "windup") {
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r + 8, 0, Math.PI * 2);
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else if (e.threatState === "active") {
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r + 12, 0, Math.PI * 2);
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if (e.threatState === "recovery") {
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r + 6, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // HP bar
      const bw = e.r * 2;
      const pct = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
      ctx.fillRect(e.x - e.r, e.y - e.r - 10, bw, 4);
      ctx.fillStyle = e.color;
      ctx.fillRect(e.x - e.r, e.y - e.r - 10, bw * pct, 4);
      ctx.restore();
    }

    // Dynamic hazards
    for (const h of hazards) {
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      ctx.fillStyle = "#f43f5e";
      ctx.fill();
      ctx.strokeStyle = "#fda4af";
      ctx.lineWidth = 2;
      ctx.stroke();

      if (h.threatState === "windup") {
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.r + 7, 0, Math.PI * 2);
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (h.threatState === "active") {
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.r + 10, 0, Math.PI * 2);
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else if (h.threatState === "recovery") {
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.r + 5, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // Shurikens
    for (const s of shurikens) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.spin);
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(-5, -2, 10, 4);
      ctx.fillRect(-2, -5, 4, 10);
      ctx.restore();
    }

    // Melee slash arc
    if (player.slashTimer > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(
        player.x,
        player.y,
        70,
        player.slashAngle - Math.PI * 0.32,
        player.slashAngle + Math.PI * 0.32
      );
      ctx.strokeStyle = "rgba(255, 92, 92, 0.85)";
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.restore();
    }

    // Player
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.aimAngle);
    ctx.beginPath();
    ctx.arc(0, 0, player.r, 0, Math.PI * 2);
    ctx.fillStyle = player.invulnTimer > 0 ? "#fca5a5" : "#f8fafc";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = player.stance === "melee" ? "#ff5c5c" : "#38bdf8";
    ctx.stroke();

    // Direction indicator
    ctx.fillStyle = player.stance === "melee" ? "#ff5c5c" : "#38bdf8";
    ctx.fillRect(player.r - 2, -3, 10, 6);
    ctx.restore();

    // Dynamic hazards (Level 2 only)
    if (LEVEL_RULES[currentLevel]?.dynamicHazards) {
      for (const h of hazards) {
        h.y += h.vy * dt;
        if (h.y <= h.minY || h.y >= h.maxY) {
          h.vy *= -1;
          h.y = Math.max(h.minY, Math.min(h.maxY, h.y));
        }
        const dist = Math.hypot(player.x - h.x, player.y - h.y);
        const triggerRange = player.r + h.r + 12;

        if (h.threatState === "idle") {
          if (dist <= triggerRange) {
            h.threatState = "windup";
            h.threatTimer = LEVEL_RULES[currentLevel].hazardWindup;
          }
        } else if (h.threatState === "windup") {
          h.threatTimer -= dt;
          if (h.threatTimer <= 0) {
            h.threatState = "active";
            h.threatTimer = 0.15;
            if (dist <= triggerRange + 6) {
              damagePlayer(15, "Hit by a dynamic dojo hazard.");
            }
          }
        } else if (h.threatState === "active") {
          h.threatTimer -= dt;
          if (h.threatTimer <= 0) {
            h.threatState = "recovery";
            h.threatTimer = 0.55;
          }
        } else if (h.threatState === "recovery") {
          h.threatTimer -= dt;
          if (h.threatTimer <= 0) {
            h.threatState = "idle";
          }
        }
      }
    }

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating texts
    ctx.font = "bold 13px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    for (const ft of floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    // First-interaction / two-step hint banner (removed after success)
    if (state === "playing" && hintText) {
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.fillRect(W / 2 - 250, 16, 500, 32);
      ctx.strokeStyle = tutorialStep === 1 ? "#ff5c5c" : "#38bdf8";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(W / 2 - 250, 16, 500, 32);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 13px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(hintText, W / 2, 37);
    }

    // Level 2 dual-target overlap window
    if (state === "playing" && currentLevel === 2) {
      const mLabel = level2Targets.melee === "active" ? "MELEE: ACTIVE" : "MELEE: CLEARED";
      const rLabel = level2Targets.ranged === "active" ? "RANGED: ACTIVE" : "RANGED: CLEARED";
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.fillRect(W / 2 - 190, 14, 380, 28);
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(W / 2 - 190, 14, 380, 28);
      ctx.font = "bold 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = level2Targets.melee === "active" ? "#ff5c5c" : "#22c55e";
      ctx.fillText(mLabel, W / 2 - 88, 32);
      ctx.fillStyle = "#94a3b8";
      ctx.fillText("|", W / 2, 32);
      ctx.fillStyle = level2Targets.ranged === "active" ? "#38bdf8" : "#22c55e";
      ctx.fillText(rLabel, W / 2 + 88, 32);
    }
  }

  function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min(0.05, (timestamp - lastTime) / 1000);
    lastTime = timestamp;

    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  // Input listeners (keyboard and pointer mapped to identical actions)
  window.addEventListener("keydown", (e) => {
    keys.add(e.code);
    if ((e.code === "KeyQ" || e.code === "Tab") && !e.repeat) {
      e.preventDefault();
      switchStance();
    }
    if ((e.code === "KeyJ" || e.code === "Enter") && !e.repeat) {
      e.preventDefault();
      performAttack();
    }
    if (e.code === "KeyM" && !e.repeat) {
      e.preventDefault();
      toggleMute();
    }
    if (e.code === "KeyR" && !e.repeat) {
      e.preventDefault();
      startGame(currentLevel);
    }
    if (e.code === "Space" && !e.repeat && state === "playing" && player.dashCooldown <= 0) {
      e.preventDefault();
      let dx = 0;
      let dy = 0;
      if (keys.has("KeyW") || keys.has("ArrowUp")) dy -= 1;
      if (keys.has("KeyS") || keys.has("ArrowDown")) dy += 1;
      if (keys.has("KeyA") || keys.has("ArrowLeft")) dx -= 1;
      if (keys.has("KeyD") || keys.has("ArrowRight")) dx += 1;
      if (dx === 0 && dy === 0) {
        dx = Math.cos(player.aimAngle);
        dy = Math.sin(player.aimAngle);
      } else {
        const len = Math.hypot(dx, dy);
        dx /= len;
        dy /= len;
      }
      player.dashVx = dx * 650;
      player.dashVy = dy * 650;
      player.dashTimer = 0.14;
      player.dashCooldown = 0.9;
      player.invulnTimer = 0.18;
      spawnParticles(player.x, player.y, "#e2e8f0", 8);
    }
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  function mapPointerToCanvas(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * W;
    const y = ((clientY - rect.top) / rect.height) * H;
    return {
      x: Math.max(0, Math.min(W, x)),
      y: Math.max(0, Math.min(H, y)),
    };
  }

  canvas.addEventListener("mousemove", (e) => {
    const pt = mapPointerToCanvas(e.clientX, e.clientY);
    mouse.x = pt.x;
    mouse.y = pt.y;
  });

  canvas.addEventListener("mousedown", (e) => {
    const pt = mapPointerToCanvas(e.clientX, e.clientY);
    mouse.x = pt.x;
    mouse.y = pt.y;
    if (e.button === 0) {
      mouse.down = true;
      performAttack();
    } else if (e.button === 2) {
      switchStance();
    }
  });

  window.addEventListener("mouseup", (e) => {
    if (e.button === 0) mouse.down = false;
  });

  window.addEventListener("blur", () => {
    keys.clear();
    mouse.down = false;
  });

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  startBtn.addEventListener("click", () => {
    ensureAudio();
    startGame(1);
  });
  nextBtn.addEventListener("click", () => {
    ensureAudio();
    startGame(2);
  });
  restartBtn.addEventListener("click", () => {
    ensureAudio();
    startGame(currentLevel);
  });
  retryBtn.addEventListener("click", () => {
    ensureAudio();
    startGame(currentLevel);
  });
  muteBtn.addEventListener("click", toggleMute);

  updateHud();
  requestAnimationFrame(loop);
})();
