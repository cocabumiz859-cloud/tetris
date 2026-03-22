const COLS = 10;
const ROWS = 20;
const BLOCK_SIZE = 30;
const PREVIEW_BLOCK_SIZE = 24;

const COLORS = {
  I: "#38bdf8",
  O: "#facc15",
  T: "#c084fc",
  S: "#4ade80",
  Z: "#f87171",
  J: "#60a5fa",
  L: "#fb923c",
};

const SHAPES = {
  I: [[1, 1, 1, 1]],
  O: [
    [1, 1],
    [1, 1],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
  ],
};

const scoreEl = document.getElementById("score");
const levelEl = document.getElementById("level");
const linesEl = document.getElementById("lines");
const statusMessageEl = document.getElementById("status-message");
const startButton = document.getElementById("start-button");

const boardCanvas = document.getElementById("game-board");
const boardCtx = boardCanvas.getContext("2d");
const nextCanvas = document.getElementById("next-board");
const nextCtx = nextCanvas.getContext("2d");

let board = [];
let currentPiece = null;
let nextPiece = null;
let animationId = null;
let lastDropTime = 0;
let score = 0;
let lines = 0;
let level = 1;
let isPlaying = false;
let isPaused = false;
let isGameOver = false;

function createBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

function randomPiece() {
  const types = Object.keys(SHAPES);
  const type = types[Math.floor(Math.random() * types.length)];
  return {
    type,
    shape: SHAPES[type].map((row) => [...row]),
    x: Math.floor((COLS - SHAPES[type][0].length) / 2),
    y: 0,
  };
}

function drawCell(ctx, x, y, color, size, inset = 1) {
  const px = x * size;
  const py = y * size;

  ctx.fillStyle = color;
  ctx.fillRect(px + inset, py + inset, size - inset * 2, size - inset * 2);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
  ctx.strokeRect(px + inset, py + inset, size - inset * 2, size - inset * 2);
}

function drawBoard() {
  boardCtx.clearRect(0, 0, boardCanvas.width, boardCanvas.height);

  board.forEach((row, y) => {
    row.forEach((cell, x) => {
      if (cell) {
        drawCell(boardCtx, x, y, cell, BLOCK_SIZE);
      }
    });
  });

  drawGrid(boardCtx, boardCanvas.width, boardCanvas.height, BLOCK_SIZE);

  if (currentPiece) {
    drawGhostPiece();
    drawPiece(boardCtx, currentPiece, BLOCK_SIZE);
  }
}

function drawGrid(ctx, width, height, size) {
  ctx.save();
  ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= width; x += size) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y <= height; y += size) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPiece(ctx, piece, size, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  piece.shape.forEach((row, dy) => {
    row.forEach((value, dx) => {
      if (value) {
        drawCell(ctx, piece.x + dx, piece.y + dy, COLORS[piece.type], size);
      }
    });
  });
  ctx.restore();
}

function drawGhostPiece() {
  const ghost = {
    ...currentPiece,
    shape: currentPiece.shape.map((row) => [...row]),
    y: currentPiece.y,
  };
  while (!collides(ghost, 0, 1)) {
    ghost.y += 1;
  }
  drawPiece(boardCtx, ghost, BLOCK_SIZE, 0.18);
}

function drawNextPiece() {
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  if (!nextPiece) {
    return;
  }

  const shapeWidth = nextPiece.shape[0].length;
  const shapeHeight = nextPiece.shape.length;
  const offsetX = Math.floor((nextCanvas.width / PREVIEW_BLOCK_SIZE - shapeWidth) / 2);
  const offsetY = Math.floor((nextCanvas.height / PREVIEW_BLOCK_SIZE - shapeHeight) / 2);

  drawGrid(nextCtx, nextCanvas.width, nextCanvas.height, PREVIEW_BLOCK_SIZE);
  drawPiece(
    nextCtx,
    {
      ...nextPiece,
      x: offsetX,
      y: offsetY,
    },
    PREVIEW_BLOCK_SIZE
  );
}

function collides(piece, moveX = 0, moveY = 0, candidateShape = piece.shape) {
  return candidateShape.some((row, dy) =>
    row.some((value, dx) => {
      if (!value) {
        return false;
      }
      const newX = piece.x + dx + moveX;
      const newY = piece.y + dy + moveY;
      return (
        newX < 0 ||
        newX >= COLS ||
        newY >= ROWS ||
        (newY >= 0 && board[newY][newX])
      );
    })
  );
}

function mergePiece() {
  currentPiece.shape.forEach((row, dy) => {
    row.forEach((value, dx) => {
      if (value) {
        board[currentPiece.y + dy][currentPiece.x + dx] = COLORS[currentPiece.type];
      }
    });
  });
}

function rotate(shape) {
  return shape[0].map((_, index) => shape.map((row) => row[index]).reverse());
}

function rotatePiece() {
  if (!isPlaying || isPaused || isGameOver) {
    return;
  }

  const rotated = rotate(currentPiece.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const offset of kicks) {
    if (!collides(currentPiece, offset, 0, rotated)) {
      currentPiece.x += offset;
      currentPiece.shape = rotated;
      drawBoard();
      return;
    }
  }
}

function movePiece(direction) {
  if (!isPlaying || isPaused || isGameOver) {
    return;
  }

  if (!collides(currentPiece, direction, 0)) {
    currentPiece.x += direction;
    drawBoard();
  }
}

function softDrop() {
  if (!isPlaying || isPaused || isGameOver) {
    return;
  }

  if (!collides(currentPiece, 0, 1)) {
    currentPiece.y += 1;
  } else {
    lockPiece();
  }
  drawBoard();
}

function hardDrop() {
  if (!isPlaying || isPaused || isGameOver) {
    return;
  }

  while (!collides(currentPiece, 0, 1)) {
    currentPiece.y += 1;
    score += 2;
  }
  lockPiece();
  updateStats();
  drawBoard();
}

function clearLines() {
  let cleared = 0;

  for (let y = ROWS - 1; y >= 0; y -= 1) {
    if (board[y].every(Boolean)) {
      board.splice(y, 1);
      board.unshift(Array(COLS).fill(null));
      cleared += 1;
      y += 1;
    }
  }

  if (cleared > 0) {
    const points = [0, 100, 300, 500, 800];
    score += points[cleared] * level;
    lines += cleared;
    level = Math.floor(lines / 10) + 1;
    statusMessageEl.textContent = `${cleared}줄 제거! 계속 진행하세요.`;
  }
}

function spawnPiece() {
  currentPiece = nextPiece ?? randomPiece();
  nextPiece = randomPiece();
  currentPiece.x = Math.floor((COLS - currentPiece.shape[0].length) / 2);
  currentPiece.y = 0;
  drawNextPiece();

  if (collides(currentPiece, 0, 0)) {
    gameOver();
  }
}

function lockPiece() {
  mergePiece();
  clearLines();
  updateStats();
  spawnPiece();
}

function updateStats() {
  scoreEl.textContent = String(score);
  linesEl.textContent = String(lines);
  levelEl.textContent = String(level);
}

function getDropInterval() {
  return Math.max(120, 900 - (level - 1) * 70);
}

function update(timestamp = 0) {
  if (!isPlaying || isPaused || isGameOver) {
    return;
  }

  if (timestamp - lastDropTime > getDropInterval()) {
    softDrop();
    lastDropTime = timestamp;
  }

  drawBoard();
  animationId = window.requestAnimationFrame(update);
}

function resetGame() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = 1;
  currentPiece = null;
  nextPiece = randomPiece();
  lastDropTime = 0;
  isGameOver = false;
  isPaused = false;
  isPlaying = true;
  updateStats();
  statusMessageEl.textContent = "게임이 시작되었습니다. 행을 채워 제거하세요!";
  startButton.textContent = "다시 시작";
  spawnPiece();
  drawBoard();
  if (animationId) {
    window.cancelAnimationFrame(animationId);
  }
  animationId = window.requestAnimationFrame(update);
}

function gameOver() {
  isGameOver = true;
  isPlaying = false;
  statusMessageEl.textContent = `게임 오버! 최종 점수 ${score}점`;
  if (animationId) {
    window.cancelAnimationFrame(animationId);
  }
  drawBoard();
}

function togglePause() {
  if (!isPlaying || isGameOver) {
    return;
  }

  isPaused = !isPaused;
  statusMessageEl.textContent = isPaused ? "일시정지됨" : "게임 재개";
  if (!isPaused) {
    lastDropTime = performance.now();
    animationId = window.requestAnimationFrame(update);
  } else if (animationId) {
    window.cancelAnimationFrame(animationId);
  }
}

startButton.addEventListener("click", resetGame);

document.addEventListener("keydown", (event) => {
  switch (event.code) {
    case "ArrowLeft":
      event.preventDefault();
      movePiece(-1);
      break;
    case "ArrowRight":
      event.preventDefault();
      movePiece(1);
      break;
    case "ArrowUp":
      event.preventDefault();
      rotatePiece();
      break;
    case "ArrowDown":
      event.preventDefault();
      softDrop();
      break;
    case "Space":
      event.preventDefault();
      hardDrop();
      break;
    case "KeyP":
      event.preventDefault();
      togglePause();
      break;
    default:
      break;
  }
});

board = createBoard();
drawBoard();
drawGrid(nextCtx, nextCanvas.width, nextCanvas.height, PREVIEW_BLOCK_SIZE);
