(() => {
  "use strict";

  const canvas = document.querySelector("#city");
  const ctx = canvas.getContext("2d");
  const welcome = document.querySelector("#welcome");
  const hud = document.querySelector("#hud");
  const touchControls = document.querySelector("#touch-controls");
  const completePanel = document.querySelector("#complete");
  const characterList = document.querySelector("#character-list");
  const keys = new Set();
  const WORLD = { width: 2800, height: 2200 };
  const ROAD_W = 152;
  const ROAD_X = [120, 520, 920, 1320, 1720, 2120, 2520, 2920];
  const ROAD_Y = [100, 500, 900, 1300, 1700, 2100, 2500];

  const characters = [
    {
      name: "Mara Reyes", initials: "MR", role: "THE GETAWAY DRIVER",
      color: "#ff9a67", car: "#e9764c",
      bio: "A former stunt driver rebuilding her family garage, one impossible job at a time.",
      ending: "Mara turns the old garage into a neighborhood co-op—and finally gets to drive for herself.",
      missions: [
        ["The Last Run", "A midnight parts run is the only thing keeping the family garage open.", [920, 500]],
        ["No Loose Ends", "Beat the clock to pick up a box that could save the shop.", [1720, 1300]],
        ["Home Stretch", "One final drive. Bring the whole crew back to where it started.", [520, 500]]
      ]
    },
    {
      name: "Ivo Chen", initials: "IC", role: "THE NIGHT COURIER",
      color: "#79d7ce", car: "#48bdb0",
      bio: "A bike messenger turned wheelman, carrying a pirate radio signal across the city.",
      ending: "Ivo gets the neighborhood back on air, and the whole city hears the truth.",
      missions: [
        ["Dead Air", "The signal is fading. Reach the rooftop relay before the broadcast drops.", [2120, 500]],
        ["Pass It On", "A field recorder is waiting on the east side. Keep the signal moving.", [2520, 1300]],
        ["Open Frequency", "Take the final recording to the old radio station downtown.", [1320, 900]]
      ]
    },
    {
      name: "Nia Okafor", initials: "NO", role: "THE FIXER",
      color: "#d0a6ff", car: "#a77be2",
      bio: "A resourceful community organizer connecting tenants before a developer locks them out.",
      ending: "Nia brings the tenants together, saves their homes, and makes Vesper listen.",
      missions: [
        ["Paper Trail", "Pick up the first set of documents before the eviction hearing.", [520, 1300]],
        ["A Quiet Favor", "A witness is waiting by the waterfront. Get there before sundown.", [2120, 1700]],
        ["All Together", "Bring the evidence to the neighborhood meeting in the old square.", [920, 900]]
      ]
    }
  ];

  let selected = 0;
  let playing = false;
  let currentMission = 0;
  let toastTimer;
  let previousTime = 0;
  let player = { x: 520, y: 500, angle: -Math.PI / 2, speed: 0 };
  let buildings = [];
  let traffic = [];
  let viewWidth = 0;
  let viewHeight = 0;

  function seeded(seed) {
    let value = seed;
    return () => {
      value = (value * 16807) % 2147483647;
      return (value - 1) / 2147483646;
    };
  }

  function createCity() {
    const random = seeded(7049);
    buildings = [];
    for (let row = 0; row < ROAD_Y.length - 1; row++) {
      for (let col = 0; col < ROAD_X.length - 1; col++) {
        const left = ROAD_X[col] + ROAD_W / 2 + 17;
        const top = ROAD_Y[row] + ROAD_W / 2 + 17;
        const width = ROAD_X[col + 1] - ROAD_X[col] - ROAD_W - 34;
        const height = ROAD_Y[row + 1] - ROAD_Y[row] - ROAD_W - 34;
        if (width < 50 || height < 50) continue;
        const count = random() > .58 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const inset = i === 0 ? 0 : width * .48;
          const bw = count === 1 ? width : width * .43;
          const bh = height * (.62 + random() * .28);
          const bx = left + inset + (count === 1 ? 0 : random() * 8);
          const by = top + (height - bh) * (.25 + random() * .45);
          buildings.push({
            x: bx, y: by, w: bw, h: bh, floors: 2 + Math.floor(random() * 7),
            hue: Math.floor(random() * 24), shade: Math.floor(random() * 12)
          });
        }
      }
    }
    traffic = Array.from({ length: 14 }, (_, i) => ({
      x: 190 + (i * 197) % 2500, y: ROAD_Y[(i * 3 + 1) % (ROAD_Y.length - 1)] + (i % 2 ? 26 : -26),
      angle: i % 2 ? Math.PI : 0, color: ["#c4c6ad", "#e7a65a", "#78a3b8", "#db776c"][i % 4],
      phase: i * .47
    }));
  }

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    viewWidth = canvas.clientWidth;
    viewHeight = canvas.clientHeight;
    canvas.width = Math.round(viewWidth * ratio);
    canvas.height = Math.round(viewHeight * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  function renderCharacterCards() {
    characterList.innerHTML = "";
    characters.forEach((character, index) => {
      const card = document.createElement("button");
      card.className = `character-card${index === selected ? " selected" : ""}`;
      card.type = "button";
      card.setAttribute("aria-pressed", String(index === selected));
      card.innerHTML = `<span class="avatar" style="--avatar:${character.color}">${character.initials}</span><span><span class="character-name">${character.name}</span><span class="character-role">${character.role}</span><span class="character-bio">${character.bio}</span></span><span class="character-arrow">↗</span>`;
      card.addEventListener("click", () => {
        selected = index;
        renderCharacterCards();
      });
      characterList.append(card);
    });
  }

  function startGame() {
    playing = true;
    currentMission = 0;
    player = { x: 520, y: 500, angle: -Math.PI / 2, speed: 0 };
    welcome.hidden = true;
    completePanel.hidden = true;
    hud.hidden = false;
    document.querySelector("#menu-button").hidden = false;
    touchControls.hidden = false;
    updateMissionCard();
  }

  function updateMissionCard() {
    const character = characters[selected];
    const mission = character.missions[currentMission];
    document.querySelector("#hud-character").textContent = `${character.initials}  /  ${character.name.toUpperCase()}`;
    document.querySelector("#hud-character").style.color = character.color;
    document.querySelector("#mission-title").textContent = mission[0];
    document.querySelector("#mission-copy").textContent = mission[1];
    document.querySelector("#progress-bar").style.width = `${(currentMission / character.missions.length) * 100}%`;
    document.querySelector("#progress-copy").textContent = `STORY ${String(currentMission + 1).padStart(2, "0")} / 0${character.missions.length}`;
    document.querySelector("#destination-copy").textContent = `${Math.round(distanceToTarget() / 10) * 10} M  •  FOLLOW THE GOLD MARKER`;
  }

  function distanceToTarget() {
    const target = characters[selected].missions[currentMission][2];
    return Math.hypot(player.x - target[0], player.y - target[1]);
  }

  function showToast(message) {
    const toast = document.querySelector("#toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2300);
  }

  function returnToMenu() {
    playing = false;
    hud.hidden = true;
    touchControls.hidden = true;
    completePanel.hidden = true;
    welcome.hidden = false;
    document.querySelector("#menu-button").hidden = true;
    keys.clear();
  }

  function reachDestination() {
    const character = characters[selected];
    currentMission++;
    if (currentMission >= character.missions.length) {
      playing = false;
      hud.hidden = true;
      touchControls.hidden = true;
      document.querySelector("#complete-title").textContent = `${character.name}'s story, complete.`;
      document.querySelector("#complete-copy").textContent = character.ending;
      completePanel.hidden = false;
      return;
    }
    updateMissionCard();
    showToast(`MISSION COMPLETE  ·  ${character.missions[currentMission - 1][0].toUpperCase()}`);
  }

  function drawWorld(cameraX, cameraY, time) {
    ctx.fillStyle = "#29343a";
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    ctx.fillStyle = "#34413f";
    for (let y = 0; y < WORLD.height; y += 84) {
      for (let x = 0; x < WORLD.width; x += 84) ctx.fillRect(x + 2, y + 2, 1, 1);
    }
    for (const x of ROAD_X) {
      ctx.fillStyle = "#69716d";
      ctx.fillRect(x - ROAD_W / 2 - 11, 0, ROAD_W + 22, WORLD.height);
      ctx.fillStyle = "#252e33";
      ctx.fillRect(x - ROAD_W / 2, 0, ROAD_W, WORLD.height);
      ctx.fillStyle = "rgba(228,211,148,.32)";
      for (let y = -30; y < WORLD.height; y += 70) ctx.fillRect(x - 2, y, 4, 33);
      ctx.fillStyle = "rgba(228,235,215,.12)";
      ctx.fillRect(x - ROAD_W / 2 + 10, 0, 2, WORLD.height);
      ctx.fillRect(x + ROAD_W / 2 - 12, 0, 2, WORLD.height);
    }
    for (const y of ROAD_Y) {
      ctx.fillStyle = "#69716d";
      ctx.fillRect(0, y - ROAD_W / 2 - 11, WORLD.width, ROAD_W + 22);
      ctx.fillStyle = "#252e33";
      ctx.fillRect(0, y - ROAD_W / 2, WORLD.width, ROAD_W);
      ctx.fillStyle = "rgba(228,211,148,.32)";
      for (let x = -30; x < WORLD.width; x += 70) ctx.fillRect(x, y - 2, 33, 4);
      ctx.fillStyle = "rgba(228,235,215,.12)";
      ctx.fillRect(0, y - ROAD_W / 2 + 10, WORLD.width, 2);
      ctx.fillRect(0, y + ROAD_W / 2 - 12, WORLD.width, 2);
    }
    for (const b of buildings) {
      if (b.x + b.w < cameraX - 100 || b.x > cameraX + viewWidth + 100 || b.y + b.h < cameraY - 100 || b.y > cameraY + viewHeight + 100) continue;
      ctx.fillStyle = "rgba(0,0,0,.28)";
      ctx.fillRect(b.x + 8, b.y + 9, b.w, b.h);
      ctx.fillStyle = `hsl(${195 + b.hue}, ${9 + b.shade}%, ${20 + b.shade}%)`;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = "rgba(255,255,255,.08)";
      ctx.fillRect(b.x, b.y, b.w, 4);
      const floorHeight = Math.max(19, b.h / b.floors);
      const winW = Math.max(5, Math.min(12, b.w / 9));
      for (let wy = b.y + 12; wy < b.y + b.h - 10; wy += floorHeight) {
        for (let wx = b.x + 12; wx < b.x + b.w - 8; wx += winW + 12) {
          const lit = ((Math.floor(wx + wy) + b.floors) % 5) === 0;
          ctx.fillStyle = lit ? "rgba(245,194,119,.4)" : "rgba(119,163,165,.23)";
          ctx.fillRect(wx, wy, winW, 5);
        }
      }
      if (b.w > 105) {
        ctx.fillStyle = "rgba(214,255,79,.42)";
        ctx.fillRect(b.x + b.w * .34, b.y + b.h - 10, b.w * .32, 2);
      }
    }
    traffic.forEach((car) => {
      const drift = ((time / 70 + car.phase * 100) % 700);
      const x = ((car.x + drift) % 2690) + 60;
      if (x < cameraX - 70 || x > cameraX + viewWidth + 70 || car.y < cameraY - 70 || car.y > cameraY + viewHeight + 70) return;
      drawCar(x, car.y, car.angle, car.color, .8);
    });
  }

  function drawCar(x, y, angle, color, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.fillStyle = "rgba(0,0,0,.35)";
    ctx.fillRect(-18, -8, 41, 22);
    ctx.fillStyle = color;
    ctx.fillRect(-20, -10, 40, 20);
    ctx.fillStyle = "rgba(17,29,34,.86)";
    ctx.fillRect(-8, -8, 15, 16);
    ctx.fillStyle = "rgba(255,246,196,.8)";
    ctx.fillRect(16, -7, 3, 5);
    ctx.fillRect(16, 2, 3, 5);
    ctx.fillStyle = "rgba(239,92,77,.8)";
    ctx.fillRect(-20, -7, 3, 5);
    ctx.fillRect(-20, 2, 3, 5);
    ctx.restore();
  }

  function drawTarget(time) {
    const target = characters[selected].missions[currentMission][2];
    const pulse = 14 + Math.sin(time / 180) * 4;
    ctx.save();
    ctx.translate(target[0], target[1]);
    ctx.strokeStyle = "rgba(214,255,79,.46)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, pulse + 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(214,255,79,.15)";
    ctx.beginPath();
    ctx.arc(0, 0, pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#d6ff4f";
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function update(delta) {
    if (!playing) return;
    const forward = keys.has("ArrowUp") || keys.has("w") || keys.has("W");
    const reverse = keys.has("ArrowDown") || keys.has("s") || keys.has("S");
    const left = keys.has("ArrowLeft") || keys.has("a") || keys.has("A");
    const right = keys.has("ArrowRight") || keys.has("d") || keys.has("D");
    const boost = keys.has(" ") || keys.has("boost");
    const dt = Math.min(delta / 16.67, 2);
    if (forward) player.speed += (boost ? .19 : .115) * dt;
    if (reverse) player.speed -= .095 * dt;
    player.speed *= Math.pow(.982, dt);
    player.speed = Math.max(-2.2, Math.min(boost ? 8.5 : 6.5, player.speed));
    if (Math.abs(player.speed) > .12) player.angle += (right ? 1 : 0) * .043 * dt * Math.sign(player.speed) - (left ? 1 : 0) * .043 * dt * Math.sign(player.speed);
    const nextX = player.x + Math.cos(player.angle) * player.speed * dt;
    const nextY = player.y + Math.sin(player.angle) * player.speed * dt;
    if (!buildings.some((b) => nextX > b.x - 17 && nextX < b.x + b.w + 17 && nextY > b.y - 17 && nextY < b.y + b.h + 17)) {
      player.x = Math.max(18, Math.min(WORLD.width - 18, nextX));
      player.y = Math.max(18, Math.min(WORLD.height - 18, nextY));
    } else {
      player.speed *= -.25;
    }
    if (distanceToTarget() < 60) reachDestination();
    if (!playing) return;
    document.querySelector("#speed-value").textContent = String(Math.round(Math.abs(player.speed) * 22));
    document.querySelector("#destination-copy").textContent = `${Math.round(distanceToTarget() / 10) * 10} M  •  FOLLOW THE GOLD MARKER`;
  }

  function frame(time) {
    const delta = previousTime ? time - previousTime : 16.67;
    previousTime = time;
    update(delta);
    const cameraX = Math.max(0, Math.min(WORLD.width - viewWidth, player.x - viewWidth / 2));
    const cameraY = Math.max(0, Math.min(WORLD.height - viewHeight, player.y - viewHeight / 2));
    ctx.clearRect(0, 0, viewWidth, viewHeight);
    ctx.save();
    ctx.translate(-cameraX, -cameraY);
    drawWorld(cameraX, cameraY, time);
    if (playing) drawTarget(time);
    drawCar(player.x, player.y, player.angle, characters[selected].car, 1);
    ctx.restore();
    requestAnimationFrame(frame);
  }

  document.querySelector("#start-button").addEventListener("click", startGame);
  document.querySelector("#menu-button").addEventListener("click", returnToMenu);
  document.querySelector("#replay-button").addEventListener("click", returnToMenu);
  window.addEventListener("keydown", (event) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(event.key)) event.preventDefault();
    keys.add(event.key);
  });
  window.addEventListener("keyup", (event) => keys.delete(event.key));
  window.addEventListener("blur", () => keys.clear());
  document.querySelectorAll("[data-key]").forEach((button) => {
    const key = button.dataset.key;
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      keys.add(key);
    });
    const release = () => keys.delete(key);
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", release);
  });
  const boostButton = document.querySelector("#boost-button");
  boostButton.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    boostButton.setPointerCapture(event.pointerId);
    keys.add("boost");
  });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((name) => boostButton.addEventListener(name, () => keys.delete("boost")));
  window.addEventListener("resize", resize);
  createCity();
  resize();
  renderCharacterCards();
  requestAnimationFrame(frame);
})();