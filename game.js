// ── CONSTANTS ──
const COLS = 15, ROWS = 9;
const EMPTY = 0, WALL_SOLID = 1, WALL_BRICK = 2, ITEM = 3;
const CELL_SIZE = 60;

// ── STATE ──
let gameState = {};
let gameLoopInterval = null, timerInterval = null, enemyInterval = null;
let currentPlayer = '';

// ── MAP LAYOUT ──
function buildBoard() {
  const b = [];
  for (let r = 0; r < ROWS; r++) {
    b[r] = [];
    for (let c = 0; c < COLS; c++) {
      if (r === 0 || r === ROWS-1 || c === 0 || c === COLS-1) { b[r][c] = WALL_SOLID; }
      else if (r % 2 === 0 && c % 2 === 0) { b[r][c] = WALL_SOLID; }
      else {
        const safe = (r<=2 && c<=2) || (r<=2 && c>=COLS-3) || (r>=ROWS-3 && c<=2);
        b[r][c] = (!safe && Math.random() < 0.35) ? WALL_BRICK : EMPTY;
      }
    }
  }
  [[1,1],[1,2],[2,1]].forEach(([r,c]) => b[r][c] = EMPTY);
  return b;
}

function buildEnemies() {
  const positions = [
    {x:COLS-2, y:ROWS-2}, {x:COLS-3, y:ROWS-2},
    {x:COLS-2, y:ROWS-3}, {x:COLS-4, y:1},
    {x:7, y:4}, {x:7, y:7}
  ];
  return positions.map((p,i) => ({...p, id: i, dir: Math.floor(Math.random()*4)}));
}

// ── START GAME ──
function startGame() {
  const nameInput = document.getElementById('player-name');
  const err = document.getElementById('name-error');
  const name = nameInput.value.trim();
  if (!name) { err.textContent = '⚠ Nama tidak boleh kosong!'; return; }
  err.textContent = '';
  currentPlayer = name;

  gameState = {
    player: { x:1, y:1, lives:3, items:0, bombsActive:0, blastRadius:2 },
    board: buildBoard(),
    enemies: buildEnemies(),
    bombs: [],
    items: [],
    isPlaying: true,
    timeElapsed: 0,
    score: 0,
    playerName: name
  };

  showScreen('game-screen');
  document.getElementById('hud-name').textContent = name;
  updateHUD();
  renderBoard();
  startLoops();
}

function startLoops() {
  stopLoops();
  gameLoopInterval = setInterval(gameLoop, 1000/60);
  timerInterval    = setInterval(() => {
    if (!gameState.isPlaying) return;
    gameState.timeElapsed++;
    document.getElementById('hud-time').textContent = gameState.timeElapsed + 's';
  }, 1000);
  enemyInterval = setInterval(moveEnemies, 800);
}

function stopLoops() {
  clearInterval(gameLoopInterval);
  clearInterval(timerInterval);
  clearInterval(enemyInterval);
}

// ── GAME LOOP ──
function gameLoop() {
  if (!gameState.isPlaying) return;
  checkPlayerEnemyCollision();
  checkPlayerItemCollision();
  renderBoard();
}

// ── KEYBOARD ──
document.addEventListener('keydown', e => {
  if (!gameState.isPlaying) return;
  const map = {
    'ArrowUp':    [0,-1], 'w':[0,-1],
    'ArrowDown':  [0, 1], 's':[0, 1],
    'ArrowLeft':  [-1,0], 'a':[-1,0],
    'ArrowRight': [1, 0], 'd':[1, 0],
  };
  if (map[e.key]) { e.preventDefault(); movePlayer(...map[e.key]); }
  if (e.key === ' ') { e.preventDefault(); placeBomb(); }
});

function mobileMove(dx, dy) { if (gameState.isPlaying) movePlayer(dx, dy); }

// ── MOVEMENT ──
function movePlayer(dx, dy) {
  const p = gameState.player;
  const nx = p.x + dx, ny = p.y + dy;
  if (nx<0||nx>=COLS||ny<0||ny>=ROWS) return;
  const cell = gameState.board[ny][nx];
  if (cell === WALL_SOLID || cell === WALL_BRICK) return;
  if (gameState.bombs.some(b => b.x===nx && b.y===ny)) return;
  p.x = nx; p.y = ny;
}

// ── ENEMY MOVEMENT ──
const DIRS = [[1,0],[-1,0],[0,1],[0,-1]];
function moveEnemies() {
  if (!gameState.isPlaying) return;
  gameState.enemies.forEach(en => {
    for (let attempt = 0; attempt < 4; attempt++) {
      const d = DIRS[(en.dir + attempt) % 4];
      const nx = en.x + d[0], ny = en.y + d[1];
      if (nx<0||nx>=COLS||ny<0||ny>=ROWS) { en.dir = Math.floor(Math.random()*4); continue; }
      const cell = gameState.board[ny][nx];
      if (cell === EMPTY || cell === ITEM) {
        if (gameState.bombs.some(b=>b.x===nx&&b.y===ny)) { en.dir=Math.floor(Math.random()*4); continue; }
        en.x = nx; en.y = ny;
        if (attempt > 0) en.dir = (en.dir + attempt) % 4;
        break;
      }
      en.dir = Math.floor(Math.random()*4);
    }
    if (Math.random() < 0.25) en.dir = Math.floor(Math.random()*4);
  });
}

// ── BOMB ──
function placeBomb() {
  if (!gameState.isPlaying) return;
  const p = gameState.player;
  if (gameState.bombs.some(b => b.x===p.x && b.y===p.y)) return;
  const bomb = { x: p.x, y: p.y, id: Date.now() };
  gameState.bombs.push(bomb);
  setTimeout(() => explodeBomb(bomb), 2500);
}

function explodeBomb(bomb) {
  if (!gameState.isPlaying && !gameState.board) return;
  gameState.bombs = gameState.bombs.filter(b => b.id !== bomb.id);

  const radius = gameState.player.blastRadius;
  const blastCells = [{x: bomb.x, y: bomb.y}];

  DIRS.forEach(([dx, dy]) => {
    for (let i = 1; i <= radius; i++) {
      const bx = bomb.x + dx*i, by = bomb.y + dy*i;
      if (bx<0||bx>=COLS||by<0||by>=ROWS) break;
      const cell = gameState.board[by][bx];
      if (cell === WALL_SOLID) break;
      blastCells.push({x:bx, y:by});
      if (cell === WALL_BRICK) {
        gameState.board[by][bx] = EMPTY;
        if (Math.random() < 0.5) {
          gameState.items.push({x:bx, y:by, type: Math.random()<0.5?'radius':'score'});
          gameState.board[by][bx] = ITEM;
        }
        break;
      }
    }
  });

  blastCells.forEach(({x,y}) => {
    const div = document.createElement('div');
    div.className = 'cell entity-explosion';
    div.style.left = (x * CELL_SIZE) + 'px';
    div.style.top  = (y * CELL_SIZE) + 'px';
    div.style.width = CELL_SIZE + 'px';
    div.style.height = CELL_SIZE + 'px';
    document.getElementById('game-board').appendChild(div);
    setTimeout(() => div.remove(), 500);
  });

  const p = gameState.player;
  if (blastCells.some(c => c.x===p.x && c.y===p.y)) playerDie();

  gameState.enemies = gameState.enemies.filter(en => {
    if (blastCells.some(c => c.x===en.x && c.y===en.y)) {
      gameState.score += 100;
      return false;
    }
    return true;
  });

  if (gameState.enemies.length === 0) triggerVictory();
}

// ── COLLISION DETECTION ──
function checkPlayerEnemyCollision() {
  const p = gameState.player;
  if (gameState.enemies.some(en => en.x===p.x && en.y===p.y)) playerDie();
}

function checkPlayerItemCollision() {
  const p = gameState.player;
  gameState.items = gameState.items.filter(item => {
    if (item.x===p.x && item.y===p.y) {
      if (item.type === 'radius') { p.blastRadius = Math.min(p.blastRadius+1, 5); }
      else { gameState.score += 50; }
      gameState.board[item.y][item.x] = EMPTY;
      return false;
    }
    return true;
  });
}

// ── PLAYER DEATH ──
function playerDie() {
  const p = gameState.player;
  p.lives--;
  updateHUD();
  if (p.lives <= 0) { triggerGameOver(); return; }
  p.x = 1; p.y = 1;
}

// ── RENDER ──
function renderBoard() {
  const board = document.getElementById('game-board');
  board.innerHTML = '';

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.style.left = (c * CELL_SIZE) + 'px';
      cell.style.top  = (r * CELL_SIZE) + 'px';
      cell.style.width = CELL_SIZE + 'px';
      cell.style.height = CELL_SIZE + 'px';
      const v = gameState.board[r][c];
      if (v === WALL_SOLID) { cell.classList.add('cell-wall-solid'); }
      else if (v === WALL_BRICK) { cell.classList.add('cell-wall-brick'); }
      else { cell.classList.add('cell-floor'); }
      board.appendChild(cell);
    }
  }

  gameState.items.forEach(item => {
    const el = document.createElement('div');
    el.className = 'cell entity-item';
    el.style.left = (item.x * CELL_SIZE) + 'px';
    el.style.top  = (item.y * CELL_SIZE) + 'px';
    el.style.width = CELL_SIZE + 'px';
    el.style.height = CELL_SIZE + 'px';
    el.textContent = item.type === 'radius' ? '🔥' : '⭐';
    board.appendChild(el);
  });

  gameState.bombs.forEach(bomb => {
    const el = document.createElement('div');
    el.className = 'cell entity-bomb';
    el.style.left = (bomb.x * CELL_SIZE) + 'px';
    el.style.top  = (bomb.y * CELL_SIZE) + 'px';
    el.style.width = CELL_SIZE + 'px';
    el.style.height = CELL_SIZE + 'px';
    el.textContent = '💣';
    board.appendChild(el);
  });

  gameState.enemies.forEach(en => {
    const el = document.createElement('div');
    el.className = 'cell entity-enemy';
    el.style.left = (en.x * CELL_SIZE) + 'px';
    el.style.top  = (en.y * CELL_SIZE) + 'px';
    el.style.width = CELL_SIZE + 'px';
    el.style.height = CELL_SIZE + 'px';
    el.textContent = '👾';
    board.appendChild(el);
  });

  const p = gameState.player;
  const pel = document.createElement('div');
  pel.className = 'cell entity-player';
  pel.style.left = (p.x * CELL_SIZE) + 'px';
  pel.style.top  = (p.y * CELL_SIZE) + 'px';
  pel.style.width = CELL_SIZE + 'px';
  pel.style.height = CELL_SIZE + 'px';
  pel.textContent = '🐱';
  board.appendChild(pel);
}

// ── HUD ──
function updateHUD() {
  const p = gameState.player;
  const livesEl = document.getElementById('hud-lives');
  livesEl.innerHTML = '';
  for (let i=0;i<3;i++) {
    const h = document.createElement('span');
    h.className = 'life-icon';
    h.textContent = i < p.lives ? '❤️' : '🖤';
    livesEl.appendChild(h);
  }
  document.getElementById('hud-score').textContent = gameState.score;
  document.getElementById('hud-radius').textContent = p.blastRadius;
}

// ── END GAME ──
function triggerGameOver(manual = false) {
  gameState.isPlaying = false;
  stopLoops();
  if (!manual) {
    saveScore();
    document.getElementById('go-score').textContent = `SKOR: ${gameState.score} | WAKTU: ${gameState.timeElapsed}s`;
    showScreen('gameover-screen');
  } else {
    goToMenu();
  }
}

function triggerVictory() {
  gameState.isPlaying = false;
  stopLoops();
  gameState.score += Math.max(0, 500 - gameState.timeElapsed * 2);
  saveScore();
  document.getElementById('vc-score').textContent = `SKOR: ${gameState.score} | WAKTU: ${gameState.timeElapsed}s`;
  showScreen('victory-screen');
}

// ── SCORE ──
function saveScore() {
  try {
    const raw = localStorage.getItem('nekoboom_scores');
    const scores = raw ? JSON.parse(raw) : [];
    scores.push({ name: gameState.playerName, score: gameState.score, time: gameState.timeElapsed });
    scores.sort((a,b) => b.score - a.score);
    localStorage.setItem('nekoboom_scores', JSON.stringify(scores.slice(0,20)));
  } catch(e) {}
}

function renderScoreboard() {
  try {
    const raw = localStorage.getItem('nekoboom_scores');
    const scores = raw ? JSON.parse(raw) : [];
    const tbody = document.getElementById('lb-body');
    tbody.innerHTML = '';
    scores.slice(0,5).forEach((s,i) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${i+1}</td><td>${s.name}</td><td>${s.score}</td><td>${s.time}s</td>`;
      tbody.appendChild(tr);
    });
    if (!scores.length) {
      tbody.innerHTML = '<tr><td colspan="4" style="color:#555;text-align:center;padding:12px;font-size:8px;">Belum ada skor</td></tr>';
    }
  } catch(e) {}
}

// ── UTILS ──
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

function goToMenu() {
  stopLoops();
  gameState = {};
  renderScoreboard();
  showScreen('welcome-screen');
}

// ── INIT ──
renderScoreboard();
