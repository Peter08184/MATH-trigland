const regionConfig = {
  woods: { title: "The Whispering Woods", letter: "T", accent: "#6cf5a6", emoji: "🌲" },
  reef: { title: "The Siren's Reef", letter: "R", accent: "#7bdcff", emoji: "🌊" },
  peaks: { title: "The Obsidian Peaks", letter: "I", accent: "#ff8f5c", emoji: "⛰️" },
  citadel: { title: "The Clockwork Citadel", letter: "G", accent: "#f4c96d", emoji: "🏰" },
  vault: { title: "The Ethereal Vault", letter: "N", accent: "#bb80ff", emoji: "🗝️" }
};

const puzzleData = {
  1: { region: "woods", prompt: "Find the amplitude and period of y = A cos(Bt) which has a maximum of 4 at t = 0 and a minimum of -4 at t = 3.", type: "wave" },
  2: { region: "woods", prompt: "Given g(x) = 3 sin(x - π/2) + 1, what is g(π)?", type: "text", answers: ["4"] },
  3: { region: "reef", prompt: "Solve sin(7π/6) + cos(2π/3).", type: "text", answers: ["-1", "- 1"] },
  4: { region: "reef", prompt: "Solve csc(-π/4) · cot(4π/3).", type: "text", answers: ["-sqrt(6)/3", "-sqrt6/3", "-√6/3", "-sqrt(6)/3"] },
  5: { region: "peaks", prompt: "Solve 2sin^2(x) - sin(x) - 1 = 0 on [0, 2π).", type: "lever" },
  6: { region: "peaks", prompt: "If sin(θ) = 3/5 in Quadrant II, find cos(2θ).", type: "text", answers: ["7/25"] },
  7: { region: "citadel", prompt: "For θ = 11π/6, give the coordinate (X1, Y1).", type: "text", answers: ["(sqrt(3)/2, -1/2)", "(√3/2, -1/2)", "(0.866,-0.5)"] },
  8: { region: "citadel", prompt: "Use Y1 from Puzzle 7 to find the phase shift of y = 5 sin(2x - |Y1|π).", type: "text", answers: ["pi/4", "π/4", "0.785", "0.785398"] },
  9: { region: "vault", prompt: "A tower is seen at 30° elevation from a point 30 m away. With eye level 2 m, what is the tower height?", type: "scope", answers: ["10sqrt(3)+2", "10√3+2", "30/sqrt(3)+2", "10*sqrt(3)+2"] },
  10: { region: "vault", prompt: "If cos(α) = 1/8 and 0 < α < π/2, find sin(α/2).", type: "text", answers: ["sqrt(7)/4", "√7/4"] }
};

const state = {
  currentScreen: "intro",
  solved: {},
  letters: {},
  p7Solved: false,
  dialAngle: 0,
  leverSelection: new Set(),
  waveAmplitude: 4,
  wavePeriod: 6,
  scopeValue: 0
};

const regionOrder = ["woods", "reef", "peaks", "citadel", "vault"];
const regionPuzzles = {
  woods: [1, 2],
  reef: [3, 4],
  peaks: [5, 6],
  citadel: [7, 8],
  vault: [9, 10]
};

const introScreen = document.getElementById("intro-screen");
const mapScreen = document.getElementById("map-screen");
const puzzleScreen = document.getElementById("puzzle-screen");
const vaultScreen = document.getElementById("vault-screen");
const puzzleGrid = document.getElementById("puzzle-grid");
const regionTitle = document.getElementById("region-title");
const regionLetter = document.getElementById("region-letter");
const toast = document.getElementById("toast");
const letterCount = document.getElementById("letter-count");
const statusPanel = document.querySelector(".status-panel");
const letterAward = document.getElementById("letter-award");
const letterAwardText = document.getElementById("letter-award-text");
const bgCanvas = document.getElementById("bg-canvas");
const ctx = bgCanvas.getContext("2d");
const characterToken = document.getElementById("character-token");

function showToast(message) {
  toast.textContent = message;
  toast.style.opacity = 1;
  clearTimeout(showToast.timeout);
  showToast.timeout = setTimeout(() => {
    toast.style.opacity = 0;
  }, 1800);
}

function playTone(freq, duration = 0.12, type = "sine") {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  const audio = new AudioContext();
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = type;
  oscillator.frequency.value = freq;
  gain.gain.value = 0.04;
  oscillator.connect(gain);
  gain.connect(audio.destination);
  oscillator.start();
  gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + duration);
  oscillator.stop(audio.currentTime + duration);
  setTimeout(() => audio.close(), duration * 1000 + 50);
}

function switchScreen(screenName) {
  state.currentScreen = screenName;
  [introScreen, mapScreen, puzzleScreen, vaultScreen].forEach((screen) => {
    screen.classList.toggle("active", screen.id === `${screenName}-screen`);
  });

  const hideSystemUI = screenName === "puzzle" || screenName === "vault";
  statusPanel.style.display = hideSystemUI ? "none" : "flex";
}

function normalize(text) {
  return text
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/π/g, "pi")
    .replace(/√/g, "sqrt")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/\^/g, "**")
    .replace(/\*/g, "");
}

function evaluateExpression(expr) {
  const safeExpr = normalize(expr)
    .replace(/\bpi\b/g, "Math.PI")
    .replace(/sqrt\(([^)]+)\)/g, "Math.sqrt($1)");
  return Function(`"use strict"; return (${safeExpr});`)();
}

function isClose(a, b, epsilon = 0.05) {
  return Math.abs(a - b) <= epsilon;
}

function isPuzzle2Answer(input) {
  const raw = normalize(input);
  const accepted = [
    "3sin(x-pi/2)+1",
    "3sin(x-pi/2)+1",
    "-3cos(x)+1",
    "3*sin(x-pi/2)+1",
    "-3*cos(x)+1"
  ].map(normalize);
  return accepted.includes(raw) || raw === normalize("3sin(x-1pi/2)+1") || raw === normalize("3sin(x-(pi/2))+1");
}

function matchesAnswer(input, answers) {
  const raw = normalize(input);
  if (!answers || !answers.length) return false;

  return answers.some((answer) => {
    const target = normalize(answer);
    if (target === raw) return true;
    if (target === normalize("3sin(x-pi/2)+1") && isPuzzle2Answer(input)) return true;

    const rawParts = raw.replace(/[()]/g, "").split(",");
    const targetParts = target.replace(/[()]/g, "").split(",");

    if (rawParts.length === 2 && targetParts.length === 2) {
      const [rawX, rawY] = rawParts;
      const [targetX, targetY] = targetParts;
      try {
        return isClose(evaluateExpression(rawX), evaluateExpression(targetX), 0.04) &&
          isClose(evaluateExpression(rawY), evaluateExpression(targetY), 0.04);
      } catch (e) {
        return false;
      }
    }

    try {
      const rawValue = evaluateExpression(raw);
      const targetValue = evaluateExpression(target);
      if (Number.isFinite(rawValue) && Number.isFinite(targetValue)) {
        return isClose(rawValue, targetValue, 0.02);
      }
    } catch (e) {
      // Ignore evaluation errors and fall through.
    }

    return false;
  });
}

function updateLetterCount() {
  const count = Object.keys(state.letters).length;
  letterCount.textContent = `Letters: ${count}/5`;
}

function grantLetter(regionKey) {
  const letter = regionConfig[regionKey].letter;
  if (!state.letters[regionKey]) {
    state.letters[regionKey] = letter;
    updateLetterCount();
    letterAwardText.textContent = letter;
    letterAward.classList.remove("show");
    void letterAward.offsetWidth;
    letterAward.classList.add("show");
    showToast(`Letter collected: ${letter}`);
    playTone(880, 0.18, "triangle");
  }
}

function regionComplete(regionKey) {
  return regionPuzzles[regionKey].every((id) => state.solved[id]);
}

function isRegionUnlocked(regionKey) {
  const index = regionOrder.indexOf(regionKey);
  if (index === 0) return true;
  return regionComplete(regionOrder[index - 1]);
}

function updateMapStates() {
  document.querySelectorAll(".map-region").forEach((node) => {
    const key = node.dataset.region;
    node.classList.toggle("locked", !isRegionUnlocked(key));
    node.classList.toggle("unlocked", isRegionUnlocked(key));
  });
}

function markSolved(puzzleId) {
  state.solved[puzzleId] = true;
  const regionKey = puzzleData[puzzleId].region;
  if (regionComplete(regionKey)) {
    grantLetter(regionKey);
    if (regionKey === "vault") {
      setTimeout(() => {
        if (state.currentScreen === "puzzle") {
          showToast("The vault door opens.");
          switchScreen("vault");
        }
      }, 650);
    }
  }
  updateMapStates();
}

function setPuzzleCardCorrect(card) {
  card.classList.add("correct");
  setTimeout(() => card.classList.remove("correct"), 1000);
}

function checkPuzzle(puzzleId, value) {
  const puzzle = puzzleData[puzzleId];
  const card = document.querySelector(`[data-puzzle="${puzzleId}"]`);
  if (!card) return;

  if (puzzle.type === "text") {
    const answer = value.trim();
    const valid = puzzleId === 2 ? isPuzzle2Answer(answer) : matchesAnswer(answer, puzzle.answers);
    if (valid) {
      playTone(523, 0.16, "sawtooth");
      setPuzzleCardCorrect(card);
      markSolved(puzzleId);
      if (puzzleId === 7) state.p7Solved = true;
      if (puzzleId === 8 && state.p7Solved) {
        showToast("Sequence unlocked.");
      }
      return true;
    }
  }

  if (puzzle.type === "wave") {
    const amp = Number(state.waveAmplitude);
    const period = Number(state.wavePeriod);
    if (isClose(amp, 4, 0.15) && isClose(period, 6, 0.25)) {
      playTone(659, 0.18, "triangle");
      setPuzzleCardCorrect(card);
      markSolved(puzzleId);
      return true;
    }
  }

  if (puzzle.type === "lever") {
    const correct = ["pi/2", "7pi/6", "11pi/6"];
    const selected = Array.from(state.leverSelection);
    if (selected.length === 3 && correct.every((a) => selected.includes(a)) && selected.every((a) => correct.includes(a))) {
      playTone(392, 0.18, "triangle");
      setPuzzleCardCorrect(card);
      markSolved(puzzleId);
      return true;
    }
  }

  if (puzzle.type === "scope") {
    const answer = value.trim();
    if (matchesAnswer(answer, puzzle.answers)) {
      playTone(698, 0.16, "square");
      setPuzzleCardCorrect(card);
      markSolved(puzzleId);
      return true;
    }
  }

  playTone(220, 0.1, "square");
  showToast("Not quite — try again.");
  return false;
}

function moveCharacterToRegion(regionKey, callback) {
  const region = document.querySelector(`.map-region[data-region="${regionKey}"]`);
  if (!region || !characterToken) return;

  const regionLeft = parseFloat(getComputedStyle(region).left);
  const regionTop = parseFloat(getComputedStyle(region).top);
  const mapPanel = document.querySelector(".map-panel");
  const panelRect = mapPanel.getBoundingClientRect();
  const tokenRect = characterToken.getBoundingClientRect();

  const targetX = regionLeft;
  const targetY = regionTop;

  characterToken.style.left = `${targetX}px`;
  characterToken.style.top = `${targetY}px`;

  setTimeout(() => {
    if (callback) callback();
  }, 900);
}

function renderMap() {
  const regions = document.querySelectorAll(".map-region");
  regions.forEach((region) => {
    region.addEventListener("click", () => {
      const key = region.dataset.region;
      if (!isRegionUnlocked(key)) {
        showToast("This realm is still sealed.");
        return;
      }
      moveCharacterToRegion(key, () => openRegion(key));
    });
  });
  updateMapStates();
}

function openRegion(regionKey) {
  if (!isRegionUnlocked(regionKey)) {
    showToast("This realm is still sealed.");
    return;
  }
  const config = regionConfig[regionKey];
  regionTitle.textContent = config.title;
  regionLetter.textContent = config.letter;
  regionLetter.style.color = config.accent;
  regionLetter.style.borderColor = `${config.accent}66`;
  puzzleGrid.innerHTML = "";

  Object.entries(puzzleData)
    .filter(([, puzzle]) => puzzle.region === regionKey)
    .forEach(([id, puzzle]) => {
      const puzzleCard = document.createElement("section");
      puzzleCard.className = "puzzle-card";
      puzzleCard.dataset.puzzle = id;
      const isLocked = puzzle.region === "citadel" && Number(id) === 8 && !state.p7Solved;
      let content = `
        <h3>Puzzle ${id}</h3>
        <p>${puzzle.prompt}</p>
      `;

      if (puzzle.type === "wave") {
        content += `
          <div class="wave-controls">
            <label>Amplitude <span id="amp-value">${state.waveAmplitude}</span></label>
            <input type="range" min="1" max="6" step="0.1" value="${state.waveAmplitude}" id="amp-slider" />
            <label>Period <span id="period-value">${state.wavePeriod}</span></label>
            <input type="range" min="3" max="9" step="0.1" value="${state.wavePeriod}" id="period-slider" />
            <canvas class="wave-canvas" id="wave-canvas"></canvas>
            <button class="puzzle-btn" data-action="check-wave">Check Wave</button>
          </div>
        `;
      } else if (puzzle.type === "lever") {
        content += `
          <div class="lever-grid">
            <button class="lever-btn" data-angle="pi/2">π/2</button>
            <button class="lever-btn" data-angle="7pi/6">7π/6</button>
            <button class="lever-btn" data-angle="11pi/6">11π/6</button>
            <button class="lever-btn" data-angle="pi/3">π/3</button>
            <button class="lever-btn" data-angle="pi">π</button>
            <button class="lever-btn" data-angle="0">0</button>
          </div>
          <button class="puzzle-btn" data-action="check-lever">Confirm Levers</button>
        `;
      } else if (puzzle.type === "scope") {
        content += `
          <div class="scope-panel">
            <div class="scope-preview">
              <div class="scope-hook"></div>
            </div>
            <div>
              <label>Height (m)</label>
              <input class="puzzle-input" id="scope-input" placeholder="e.g. 19.32" />
              <button class="puzzle-btn" data-action="check-scope">Align Hook</button>
            </div>
          </div>
        `;
      } else {
        content += `
          <input class="puzzle-input" data-puzzle-input="${id}" placeholder="Type your answer" />
          <button class="puzzle-btn" data-action="check-text">Submit</button>
        `;
      }

      if (isLocked) {
        puzzleCard.classList.add("correct");
        content = `
          <h3>Puzzle 8</h3>
          <p>Unlock Puzzle 7 first to reveal the phase-shift clue.</p>
        `;
      }

      puzzleCard.innerHTML = content;
      puzzleGrid.appendChild(puzzleCard);

      if (puzzle.type === "wave") {
        const ampSlider = puzzleCard.querySelector("#amp-slider");
        const periodSlider = puzzleCard.querySelector("#period-slider");
        const ampValue = puzzleCard.querySelector("#amp-value");
        const periodValue = puzzleCard.querySelector("#period-value");
        const waveCanvas = puzzleCard.querySelector("#wave-canvas");
        const ctxWave = waveCanvas.getContext("2d");
        const updateWave = () => {
          state.waveAmplitude = Number(ampSlider.value);
          state.wavePeriod = Number(periodSlider.value);
          ampValue.textContent = state.waveAmplitude.toFixed(1);
          periodValue.textContent = state.wavePeriod.toFixed(1);
          drawWaveCanvas(ctxWave, waveCanvas, state.waveAmplitude, state.wavePeriod);
        };
        ampSlider.addEventListener("input", updateWave);
        periodSlider.addEventListener("input", updateWave);
        updateWave();
        puzzleCard.querySelector("[data-action='check-wave']").addEventListener("click", () => {
          checkPuzzle(Number(id), "");
        });
      }

      if (puzzle.type === "lever") {
        puzzleCard.querySelectorAll(".lever-btn").forEach((btn) => {
          btn.addEventListener("click", () => {
            const choice = btn.dataset.angle;
            if (state.leverSelection.has(choice)) {
              state.leverSelection.delete(choice);
              btn.classList.remove("active");
            } else {
              state.leverSelection.add(choice);
              btn.classList.add("active");
            }
          });
        });
        puzzleCard.querySelector("[data-action='check-lever']").addEventListener("click", () => {
          checkPuzzle(Number(id), "");
        });
      }

      if (puzzle.type === "scope") {
        puzzleCard.querySelector("[data-action='check-scope']").addEventListener("click", () => {
          checkPuzzle(Number(id), puzzleCard.querySelector("#scope-input").value);
        });
      }

      if (!isLocked && puzzle.type !== "wave" && puzzle.type !== "lever" && puzzle.type !== "scope") {
        const input = puzzleCard.querySelector(`[data-puzzle-input="${id}"]`);
        const button = puzzleCard.querySelector("[data-action='check-text']");
        if (input && button) {
          button.addEventListener("click", () => {
            checkPuzzle(Number(id), input.value);
          });
        }
      }
    });

  if (regionKey === "vault" && regionComplete(regionKey)) {
    const accessCard = document.createElement("section");
    accessCard.className = "puzzle-card vault-access-card";
    accessCard.innerHTML = `
      <h3>Vault Door</h3>
      <p>You have all the clues. Open the final door.</p>
      <button class="puzzle-btn" data-action="open-vault">Open Vault</button>
    `;
    accessCard.querySelector("[data-action='open-vault']").addEventListener("click", () => {
      switchScreen("vault");
    });
    puzzleGrid.appendChild(accessCard);
  }

  switchScreen("puzzle");
}

function drawWaveCanvas(ctxWave, canvas, amp, period) {
  const w = canvas.width = canvas.clientWidth;
  const h = canvas.height = canvas.clientHeight;
  ctxWave.clearRect(0, 0, w, h);
  // background grid
  ctxWave.strokeStyle = "rgba(255,255,255,0.06)";
  for (let i = 0; i <= 6; i++) {
    const y = (h / 6) * i;
    ctxWave.beginPath();
    ctxWave.moveTo(0, y);
    ctxWave.lineTo(w, y);
    ctxWave.stroke();
  }
  // wave
  ctxWave.strokeStyle = "#7bdcff";
  ctxWave.lineWidth = 3;
  ctxWave.beginPath();
  for (let x = 0; x <= w; x++) {
    const t = (x / w) * 2 * Math.PI * (period / 3);
    const y = h / 2 - Math.sin(t) * (amp / 6) * (h * 0.32);
    if (x === 0) ctxWave.moveTo(x, y);
    else ctxWave.lineTo(x, y);
  }
  ctxWave.stroke();
  // tree marker
  const treeX = (w / 2) + Math.sin(Date.now() / 300) * 18;
  ctxWave.fillStyle = "#6cf5a6";
  ctxWave.fillRect(treeX - 5, h * 0.55, 10, h * 0.25);
  ctxWave.fillStyle = "#1b5d38";
  ctxWave.fillRect(treeX - 12, h * 0.5, 24, 18);
}

function animateWaveCanvas() {
  const canvases = document.querySelectorAll(".wave-canvas");
  canvases.forEach((canvas) => {
    const ctxWave = canvas.getContext("2d");
    if (ctxWave) {
      const amp = Number(document.getElementById("amp-slider")?.value || 4);
      const period = Number(document.getElementById("period-slider")?.value || 6);
      drawWaveCanvas(ctxWave, canvas, amp, period);
    }
  });
  requestAnimationFrame(animateWaveCanvas);
}

function renderVaultScreen() {
  const inputs = document.querySelectorAll(".vault-letter");
  inputs.forEach((input, index) => {
    input.addEventListener("input", () => {
      const value = input.value.toUpperCase().replace(/[^A-Z]/g, "");
      input.value = value;
      if (value && index < inputs.length - 1) inputs[index + 1].focus();
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Backspace" && !input.value && index > 0) {
        inputs[index - 1].focus();
      }
    });
  });
  document.getElementById("vault-submit").addEventListener("click", () => {
    const code = Array.from(inputs).map((input) => input.value).join("");
    if (code === "TRIGN") {
      showToast("The vault opens — you escaped with the exam code!");
      playTone(523, 0.22, "triangle");
      document.querySelector(".vault-door-core").style.boxShadow = "inset 0 0 60px rgba(108,245,166,0.18), 0 0 30px rgba(108,245,166,0.16)";
    } else {
      showToast("The runes resist. Try the correct sequence.");
      playTone(220, 0.1, "square");
    }
  });
}

function initBackground() {
  const stars = Array.from({ length: 80 }, () => ({
    x: Math.random() * bgCanvas.width,
    y: Math.random() * bgCanvas.height,
    r: Math.random() * 1.7 + 0.4,
    speed: Math.random() * 0.25 + 0.1,
    alpha: Math.random() * 0.7 + 0.15
  }));

  function drawBackground() {
    const { innerWidth, innerHeight } = window;
    bgCanvas.width = innerWidth;
    bgCanvas.height = innerHeight;
    ctx.clearRect(0, 0, bgCanvas.width, bgCanvas.height);
    const gradient = ctx.createLinearGradient(0, 0, 0, bgCanvas.height);
    gradient.addColorStop(0, "rgba(6, 18, 32, 0.9)");
    gradient.addColorStop(1, "rgba(12, 7, 30, 0.92)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, bgCanvas.width, bgCanvas.height);

    stars.forEach((star) => {
      star.y += star.speed;
      if (star.y > bgCanvas.height) {
        star.y = -2;
        star.x = Math.random() * bgCanvas.width;
      }
      ctx.beginPath();
      ctx.fillStyle = `rgba(255, 255, 255, ${star.alpha})`;
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fill();
    });
    requestAnimationFrame(drawBackground);
  }

  drawBackground();
}

function init() {
  renderMap();
  renderVaultScreen();
  document.getElementById("start-button").addEventListener("click", () => {
    switchScreen("map");
    showToast("The journey begins...");
  });
  document.getElementById("back-button").addEventListener("click", () => switchScreen("map"));
  document.getElementById("vault-back-button").addEventListener("click", () => switchScreen("map"));
  initBackground();
  animateWaveCanvas();
}

init();
