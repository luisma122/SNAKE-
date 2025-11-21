// Estado global seguro para evitar referencias indefinidas
const Game = {
  config: {
    gridSize: 20, // celdas por lado (se ajusta por tamaño)
    cellPx: 24,   // tamaño en px de cada celda (se ajusta por canvas)
    speedMs: 110, // velocidad básica
    targetScore: 200,
  },
  running: false,
  timerId: null,
  rafId: null,
  lastTick: 0,
  direction: { x: 1, y: 0 },
  nextDirection: { x: 1, y: 0 },
  snake: [],
  apple: { x: 10, y: 10 },
  score: 0,
  canvas: null,
  ctx: null,
  swipe: { startX: 0, startY: 0 },
};

// Utilidad: selección segura
function $(selector) {
  return document.querySelector(selector);
}

// Mostrar/Ocultar elementos
function show(el) {
  if (el) el.style.display = "block";
}
function hide(el) {
  if (el) el.style.display = "none";
}

// Inicializar interfaz y eventos
function initUI() {
  const startScreen = $("#start-screen");
  const gamePanel = $("#game-panel");
  const btnPlay = $("#btn-play");
  const btnInstructions = $("#btn-instructions");
  const btnCloseInstructions = $("#btn-close-instructions");
  const btnStart = $("#btn-start");
  const btnRestart = $("#btn-restart");
  const btnExit = $("#btn-exit");

  const winModal = $("#win-modal");
  const loseModal = $("#lose-modal");
  const instructionsModal = $("#instructions-modal");
  const btnWinRestart = $("#btn-win-restart");
  const btnWinExit = $("#btn-win-exit");
  const btnLoseRestart = $("#btn-lose-restart");
  const btnLoseExit = $("#btn-lose-exit");

  Game.canvas = $("#board");
  Game.ctx = Game.canvas.getContext("2d");

  // Pantalla de inicio
  btnPlay.addEventListener("click", () => {
    // Leer tamaño del tablero
    const selected = document.querySelector('input[name="board-size"]:checked')?.value || "small";
    applyBoardSize(selected);
    startScreen.classList.remove("visible");
    gamePanel.classList.add("visible");
    resetGame();
  });

  // Instrucciones
  btnInstructions.addEventListener("click", () => show(instructionsModal));
  btnCloseInstructions.addEventListener("click", () => hide(instructionsModal));

  // Botones del HUD
  btnStart.addEventListener("click", startGame);
  btnRestart.addEventListener("click", () => {
    resetGame();
    startGame();
  });
  btnExit.addEventListener("click", exitToStart);

  // Modales fin de juego
  btnWinRestart.addEventListener("click", () => {
    hide(winModal);
    resetGame();
    startGame();
  });
  btnWinExit.addEventListener("click", () => {
    hide(winModal);
    exitToStart();
  });
  btnLoseRestart.addEventListener("click", () => {
    hide(loseModal);
    resetGame();
    startGame();
  });
  btnLoseExit.addEventListener("click", () => {
    hide(loseModal);
    exitToStart();
  });

  // Controles táctiles
  $("#touch-up").addEventListener("click", () => setDirection(0, -1));
  $("#touch-down").addEventListener("click", () => setDirection(0, 1));
  $("#touch-left").addEventListener("click", () => setDirection(-1, 0));
  $("#touch-right").addEventListener("click", () => setDirection(1, 0));

  // Gestos: swipe
  Game.canvas.addEventListener("touchstart", (e) => {
    const t = e.touches[0];
    Game.swipe.startX = t.clientX;
    Game.swipe.startY = t.clientY;
  }, { passive: true });

  Game.canvas.addEventListener("touchmove", (e) => {
    // Evitar scroll accidental en el lienzo
    e.preventDefault();
  }, { passive: false });

  Game.canvas.addEventListener("touchend", (e) => {
    const t = e.changedTouches[0];
    const dx = t.clientX - Game.swipe.startX;
    const dy = t.clientY - Game.swipe.startY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    const threshold = 20; // sensible pero evita falsos positivos

    if (absX < threshold && absY < threshold) return; // ignorar pequeñas variaciones

    if (absX > absY) {
      setDirection(dx > 0 ? 1 : -1, 0);
    } else {
      setDirection(0, dy > 0 ? 1 : -1);
    }
  });

  // Controles de teclado
  window.addEventListener("keydown", (e) => {
    // Evita desplazamiento de la página con flechas
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) {
      e.preventDefault();
    }
    switch (e.key) {
      case "ArrowUp": setDirection(0, -1); break;
      case "ArrowDown": setDirection(0, 1); break;
      case "ArrowLeft": setDirection(-1, 0); break;
      case "ArrowRight": setDirection(1, 0); break;
      case " ": // espacio: pausar/continuar
        if (Game.running) pauseGame(); else startGame();
        break;
    }
  });

  // Responsivo: ajustar tamaño de celda según canvas
  window.addEventListener("resize", fitCanvasToCell);
  fitCanvasToCell();
  resetGame();
  draw(); // dibuja estado inicial
}

// Aplicar tamaño de tablero
function applyBoardSize(size) {
  // gridSize: cantidad de celdas
  if (size === "small") Game.config.gridSize = 18;
  else if (size === "medium") Game.config.gridSize = 22;
  else Game.config.gridSize = 26;

  // ajustar velocidad ligeramente a tamaño
  Game.config.speedMs = Math.max(85, 130 - (Game.config.gridSize - 18) * 2);

  fitCanvasToCell();
}

// Ajuste responsivo del canvas a las celdas
function fitCanvasToCell() {
  const maxPx = Math.min(600, Math.floor(document.body.clientWidth * 0.92));
  Game.canvas.width = maxPx;
  Game.canvas.height = maxPx;
  Game.config.cellPx = Math.floor(maxPx / Game.config.gridSize);
}

// Reiniciar estado del juego
function resetGame() {
  Game.running = false;
  Game.score = 0;
  updateScore(0);
  Game.direction = { x: 1, y: 0 };
  Game.nextDirection = { x: 1, y: 0 };

  // Serpiente inicial centrada
  const mid = Math.floor(Game.config.gridSize / 2);
  Game.snake = [
    { x: mid - 1, y: mid },
    { x: mid - 2, y: mid },
    { x: mid - 3, y: mid },
  ];

  placeApple();
  clearTimers();
  draw();
}

// Iniciar juego
function startGame() {
  if (Game.running) return;
  Game.running = true;
  Game.lastTick = performance.now();
  scheduleTick();
}

// Pausar juego
function pauseGame() {
  Game.running = false;
  clearTimers();
}

// Salir al inicio
function exitToStart() {
  pauseGame();
  $("#game-panel").classList.remove("visible");
  $("#start-screen").classList.add("visible");
}

// Programar ticks con rAF y control de velocidad
function scheduleTick() {
  clearTimers();
  const loop = (now) => {
    if (!Game.running) return;
    if (now - Game.lastTick >= Game.config.speedMs) {
      Game.lastTick = now;
      step();
    }
    Game.rafId = requestAnimationFrame(loop);
  };
  Game.rafId = requestAnimationFrame(loop);
}

// Limpiar temporizadores
function clearTimers() {
  if (Game.timerId) {
    clearInterval(Game.timerId);
    Game.timerId = null;
  }
  if (Game.rafId) {
    cancelAnimationFrame(Game.rafId);
    Game.rafId = null;
  }
}

// Cambiar dirección (evita reversa 180° y múltiples cambios por frame)
function setDirection(x, y) {
  const nd = { x, y };
  const cur = Game.direction;
  // Evita reversa inmediata
  if (nd.x === -cur.x && nd.y === -cur.y) return;
  Game.nextDirection = nd;
}

// Lógica de un paso
function step() {
  // Aplicar dirección pendiente
  Game.direction = { ...Game.nextDirection };

  const head = Game.snake[0];
  if (!head) return; // seguridad

  const newHead = { x: head.x + Game.direction.x, y: head.y + Game.direction.y };

  // Colisión con paredes
  if (
    newHead.x < 0 ||
    newHead.y < 0 ||
    newHead.x >= Game.config.gridSize ||
    newHead.y >= Game.config.gridSize
  ) {
    return onLose();
  }

  // Colisión con cuerpo
  for (let i = 0; i < Game.snake.length; i++) {
    const seg = Game.snake[i];
    if (seg && seg.x === newHead.x && seg.y === newHead.y) {
      return onLose();
    }
  }

  // Insertar nueva cabeza
  Game.snake.unshift(newHead);

  // Comer manzana
  if (Game.apple && newHead.x === Game.apple.x && newHead.y === Game.apple.y) {
    updateScore(Game.score + 10);
    if (Game.score >= Game.config.targetScore) {
      return onWin();
    }
    placeApple();
    // No quitar cola (crece)
  } else {
    // Quitar cola
    Game.snake.pop();
  }

  draw();
}

// Actualizar puntuación
function updateScore(val) {
  Game.score = val;
  const scoreEl = $("#score-value");
  if (scoreEl) scoreEl.textContent = String(Game.score);
}

// Colocar manzana en una celda libre
function placeApple() {
  const grid = Game.config.gridSize;
  let x, y, safe = false;
  let attempts = 0;
  do {
    x = Math.floor(Math.random() * grid);
    y = Math.floor(Math.random() * grid);
    safe = !Game.snake.some(seg => seg && seg.x === x && seg.y === y);
    attempts++;
    if (attempts > 1000) break; // seguridad extrema
  } while (!safe);

  Game.apple = { x, y };
}

// Dibujo principal
function draw() {
  const ctx = Game.ctx;
  const size = Game.config.gridSize;
  const cell = Game.config.cellPx;

  // Fondo suave con cuadrícula sutil
  ctx.clearRect(0, 0, Game.canvas.width, Game.canvas.height);
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.fillRect(0, 0, Game.canvas.width, Game.canvas.height);

  // Cuadrícula sutil
  ctx.strokeStyle = "rgba(170, 190, 230, 0.25)";
  ctx.lineWidth = 1;
  for (let i = 1; i < size; i++) {
    const p = i * cell;
    ctx.beginPath();
    ctx.moveTo(p, 0); ctx.lineTo(p, size * cell); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p); ctx.lineTo(size * cell, p); ctx.stroke();
  }

  // Dibujar manzana
  if (Game.apple) drawApple(ctx, Game.apple.x, Game.apple.y, cell);

  // Dibujar serpiente mejorada
  drawSnake(ctx, cell);
}

// Serpiente visual mejorada con bordes redondeados y degradado
function drawSnake(ctx, cell) {
  const segments = Game.snake;
  if (!segments || segments.length === 0) return;

  for (let i = segments.length - 1; i >= 0; i--) {
    const seg = segments[i];
    if (!seg) continue;

    const x = seg.x * cell;
    const y = seg.y * cell;

    // Degradado sutil
    const grad = ctx.createLinearGradient(x, y, x + cell, y + cell);
    grad.addColorStop(0, i === 0 ? "#4aa5ff" : "#6ec0ff");
    grad.addColorStop(1, i === 0 ? "#2e84f2" : "#4aa5ff");

    ctx.fillStyle = grad;
    ctx.strokeStyle = "rgba(30, 80, 160, 0.5)";
    ctx.lineWidth = 2;

    const radius = Math.max(6, Math.floor(cell * 0.35));
    roundRect(ctx, x + 2, y + 2, cell - 4, cell - 4, radius, true, true);

    // Detalle brillo
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.beginPath();
    ctx.roundRect(x + 4, y + 4, Math.max(4, cell * 0.35), Math.max(4, cell * 0.35), 6);
    ctx.fill();

    // Ojos en la cabeza
    if (i === 0) {
      ctx.fillStyle = "#ffffff";
      const eyeSize = Math.max(2, Math.floor(cell * 0.12));
      const offset = Math.max(2, Math.floor(cell * 0.18));
      const hx = x + cell / 2;
      const hy = y + cell / 2;
      const dir = Game.direction;
      const ex = hx + (dir.x * offset) - eyeSize;
      const ey = hy + (dir.y * offset) - eyeSize;
      ctx.beginPath();
      ctx.arc(ex, ey, eyeSize, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#245";
      ctx.beginPath();
      ctx.arc(ex, ey, Math.max(1, eyeSize - 1), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Manzana vistosa con hoja
function drawApple(ctx, gx, gy, cell) {
  const x = gx * cell + cell / 2;
  const y = gy * cell + cell / 2;
  const r = Math.max(6, Math.floor(cell * 0.32));

  // cuerpo
  const grad = ctx.createRadialGradient(x, y - r * 0.6, r * 0.2, x, y, r);
  grad.addColorStop(0, "#ff7a7a");
  grad.addColorStop(0.5, "#ff5858");
  grad.addColorStop(1, "#e64545");
  ctx.fillStyle = grad;

  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.95, r, 0, 0, Math.PI * 2);
  ctx.fill();

  // brillo
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.ellipse(x - r * 0.35, y - r * 0.3, r * 0.25, r * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // tallo
  ctx.strokeStyle = "#6b3f2e";
  ctx.lineWidth = Math.max(2, Math.floor(cell * 0.08));
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * 0.2, y - r * 1.3, x + r * 0.2, y - r * 1.4);
  ctx.stroke();

  // hoja
  ctx.fillStyle = "#61d9a6";
  ctx.beginPath();
  ctx.moveTo(x + r * 0.2, y - r * 1.35);
  ctx.quadraticCurveTo(x + r * 0.65, y - r * 1.2, x + r * 0.4, y - r * 0.9);
  ctx.quadraticCurveTo(x + r * 0.1, y - r * 1.0, x + r * 0.2, y - r * 1.35);
  ctx.fill();
}

// Utilidad: rectángulo redondeado
function roundRect(ctx, x, y, w, h, r, fill, stroke) {
  const min = Math.min(w, h) / 2;
  r = Math.min(r, min);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  if (fill) ctx.fill();
  if (stroke) ctx.stroke();
}

// Eventos al ganar/perder
function onWin() {
  pauseGame();
  show($("#win-modal"));
}

function onLose() {
  pauseGame();
  show($("#lose-modal"));
}

// Iniciar al cargar
document.addEventListener("DOMContentLoaded", initUI);
