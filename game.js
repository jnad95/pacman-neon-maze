(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const scoreEl = document.getElementById('score');
  const bestEl = document.getElementById('best');
  const livesEl = document.getElementById('lives');
  const levelEl = document.getElementById('level');
  const statusEl = document.getElementById('status');
  const overlay = document.getElementById('overlay');
  const overlayTitle = document.getElementById('overlay-title');
  const overlayText = document.getElementById('overlay-text');
  const startBtn = document.getElementById('start-btn');

  const TILE = 24;
  const COLS = 28;
  const ROWS = 31;
  canvas.width = COLS * TILE;
  canvas.height = ROWS * TILE;

  const DIRS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
    none: { x: 0, y: 0 },
  };
  const DIR_LIST = [DIRS.up, DIRS.left, DIRS.down, DIRS.right];
  const keyToDir = {
    arrowup: DIRS.up, w: DIRS.up,
    arrowdown: DIRS.down, s: DIRS.down,
    arrowleft: DIRS.left, a: DIRS.left,
    arrowright: DIRS.right, d: DIRS.right,
  };

  const MAP = [
    "############################",
    "#............##............#",
    "#.####.#####.##.#####.####.#",
    "#o####.#####.##.#####.####o#",
    "#.####.#####.##.#####.####.#",
    "#..........................#",
    "#.####.##.########.##.####.#",
    "#.####.##.########.##.####.#",
    "#......##....##....##......#",
    "######.##### ## #####.######",
    "######.##### ## #####.######",
    "######.##          ##.######",
    "######.## ###--### ##.######",
    "######.## #      # ##.######",
    "      .   #      #   .      ",
    "######.## #      # ##.######",
    "######.## ######## ##.######",
    "######.##          ##.######",
    "######.## ######## ##.######",
    "######.## ######## ##.######",
    "#............##............#",
    "#.####.#####.##.#####.####.#",
    "#.####.#####.##.#####.####.#",
    "#o..##................##..o#",
    "###.##.##.########.##.##.###",
    "###.##.##.########.##.##.###",
    "#......##....##....##......#",
    "#.##########.##.##########.#",
    "#.##########.##.##########.#",
    "#..........................#",
    "############################",
  ];

  const assetNames = [
    'floor','wall','pellet','power','pacman_0','pacman_1','pacman_2',
    'ghost_red','ghost_pink','ghost_cyan','ghost_orange','ghost_frightened','ghost_eyes',
    'cherry','strawberry'
  ];
  const images = {};
  let assetsReady = false;
  function loadAssets() {
    let loaded = 0;
    return new Promise((resolve) => {
      assetNames.forEach((name) => {
        const img = new Image();
        img.onload = img.onerror = () => { loaded++; if (loaded === assetNames.length) { assetsReady = true; resolve(); } };
        img.src = `assets/${name}.png`;
        images[name] = img;
      });
    });
  }

  function isWallCell(c) { return c === '#'; }
  function isGhostDoor(c) { return c === '-'; }
  function inBounds(x,y){ return y>=0 && y<ROWS && x>=0 && x<COLS; }
  function cellAt(x,y){
    if (y < 0 || y >= ROWS) return '#';
    if (x < 0 || x >= COLS) return ' '; // tunnel wrap
    return MAP[y][x];
  }
  function walkable(x,y, canUseDoor=false){
    if (y < 0 || y >= ROWS) return false;
    if (x < -1 || x > COLS) return false;
    let cx = x;
    if (cx < 0) cx = COLS - 1;
    if (cx >= COLS) cx = 0;
    const c = MAP[y][cx];
    if (c === '#') return false;
    if (c === '-' && !canUseDoor) return false;
    return true;
  }
  function wrapX(x){ if (x < 0) return COLS - 1; if (x >= COLS) return 0; return x; }
  function dist2(ax,ay,bx,by){ const dx=ax-bx, dy=ay-by; return dx*dx+dy*dy; }
  function sameDir(a,b){ return a.x===b.x && a.y===b.y; }
  function opposite(a,b){ return a.x===-b.x && a.y===-b.y; }
  function dirAngle(d){ if (d.x===1) return 0; if (d.x===-1) return Math.PI; if (d.y===1) return Math.PI/2; return -Math.PI/2; }

  let pellets, powerPellets, score, best, lives, level, gameOver, paused, started, won;
  let pac, ghosts, frightenedTimer, frightChain, pelletCount, totalPellets;
  let lastTime = 0;
  let particles = [], floatTexts = [];
  let fruit = null, fruitCooldown = 0;
  let mode = 'scatter'; // scatter/chase
  let modeTimer = 0;
  let respawnPause = 0;
  let pendingNextLevel = false;

  function loadBest() {
    try { return parseInt(localStorage.getItem('pacman_best_realistic') || '0', 10) || 0; } catch { return 0; }
  }
  function saveBest(v) {
    try { localStorage.setItem('pacman_best_realistic', String(v)); } catch { /* ignore */ }
  }

  best = loadBest();
  bestEl.textContent = String(best);

  function makePellets() {
    pellets = new Set();
    powerPellets = new Set();
    for (let y=0;y<ROWS;y++){
      for (let x=0;x<COLS;x++){
        const c = MAP[y][x];
        if (c === '.') pellets.add(`${x},${y}`);
        if (c === 'o') { pellets.add(`${x},${y}`); powerPellets.add(`${x},${y}`); }
      }
    }
    pelletCount = pellets.size;
    totalPellets = pelletCount;
  }

  function resetPositions() {
    pac = {
      x: 14, y: 23, px: 14, py: 23,
      dir: { ...DIRS.left }, nextDir: { ...DIRS.left },
      speed: 7.4, progress: 0, moving: false, alive: true
    };

    ghosts = [
      { name:'red', color:'ghost_red', x:14, y:11, px:14, py:11, dir:{...DIRS.left}, nextDir:{...DIRS.left}, speed:7.0, progress:0, state:'active', scatter:{x:25,y:0}, home:{x:14,y:14}, release:0 },
      { name:'pink', color:'ghost_pink', x:14, y:14, px:14, py:14, dir:{...DIRS.up}, nextDir:{...DIRS.up}, speed:6.8, progress:0, state:'inhouse', scatter:{x:2,y:0}, home:{x:14,y:14}, release:1.5 },
      { name:'cyan', color:'ghost_cyan', x:12, y:14, px:12, py:14, dir:{...DIRS.up}, nextDir:{...DIRS.up}, speed:6.8, progress:0, state:'inhouse', scatter:{x:27,y:30}, home:{x:12,y:14}, release:5.0 },
      { name:'orange', color:'ghost_orange', x:16, y:14, px:16, py:14, dir:{...DIRS.up}, nextDir:{...DIRS.up}, speed:6.7, progress:0, state:'inhouse', scatter:{x:0,y:30}, home:{x:16,y:14}, release:9.0 },
    ];
    for (const g of ghosts) { g.frightened=false; g.eaten=false; g.flash=false; g.releaseTimer=g.release; }
    frightenedTimer = 0;
    frightChain = 0;
    fruit = null;
    fruitCooldown = 8;
    mode = 'scatter';
    modeTimer = 7;
    respawnPause = 0;
  }

  function fullReset() {
    score = 0; lives = 3; level = 1;
    started = false; paused = false; gameOver = false; won = false;
    pendingNextLevel = false;
    makePellets();
    resetPositions();
    syncHud();
    setStatus('Press Play or an arrow key to start.');
  }

  function nextLevel() {
    level += 1;
    makePellets();
    resetPositions();
    started = true;
    paused = false;
    gameOver = false;
    won = false;
    pendingNextLevel = false;
    hideOverlay();
    setStatus('Level ' + level + ' — clear the maze!');
    syncHud();
  }

  function syncHud() {
    scoreEl.textContent = String(score);
    bestEl.textContent = String(best);
    livesEl.textContent = String(lives);
    levelEl.textContent = String(level);
  }
  function setStatus(msg){ statusEl.textContent = msg; }

  function showOverlay(title, text, button) {
    overlayTitle.textContent = title;
    overlayText.textContent = text;
    startBtn.textContent = button;
    overlay.classList.remove('hidden');
  }
  function hideOverlay(){ overlay.classList.add('hidden'); }

  function canMoveFrom(x,y,dir, isGhost=false, eaten=false){
    if (dir.x===0 && dir.y===0) return false;
    const nx = wrapX(x + dir.x);
    const ny = y + dir.y;
    const c = cellAt(nx, ny);
    if (c === '#') return false;
    if (c === '-') {
      // only ghosts can use door, and only when leaving house or eaten returning
      if (!isGhost) return false;
      return eaten || (y >= 13 && y <= 14);
    }
    // prevent ghosts from entering house unless eaten
    if (isGhost && !eaten) {
      if (ny >= 13 && ny <= 15 && nx >= 11 && nx <= 16 && (y < 13 || y > 15)) return false;
    }
    return walkable(nx, ny, isGhost && (eaten || (y>=12 && y<=15)));
  }

  function availableDirs(x,y, isGhost=false, eaten=false, currentDir=null) {
    const dirs = [];
    for (const d of DIR_LIST) {
      if (currentDir && opposite(d, currentDir)) continue;
      if (canMoveFrom(x,y,d,isGhost,eaten)) dirs.push(d);
    }
    if (dirs.length === 0 && currentDir) {
      // dead end: allow reverse
      for (const d of DIR_LIST) if (canMoveFrom(x,y,d,isGhost,eaten)) dirs.push(d);
    }
    return dirs;
  }

  function snapActor(a){
    a.progress = 0;
    a.px = a.x; a.py = a.y;
  }

  function stepPac(dt) {
    if (!pac.alive || respawnPause > 0) return;
    const speed = pac.speed + (level - 1) * 0.2;

    // Mid-tile reversal
    if (pac.progress > 0 && opposite(pac.nextDir, pac.dir) && canMoveFrom(pac.x, pac.y, pac.nextDir, false, false)) {
      const oldDir = { ...pac.dir };
      pac.x = wrapX(pac.x + oldDir.x);
      pac.y = pac.y + oldDir.y;
      pac.dir = { ...pac.nextDir };
      pac.progress = 1 - pac.progress;
      pac.px = wrapX(pac.x - pac.dir.x);
      pac.py = pac.y - pac.dir.y;
    }

    if (pac.progress === 0) {
      if (canMoveFrom(pac.x, pac.y, pac.nextDir, false, false)) {
        pac.dir = { ...pac.nextDir };
      }
      if (!canMoveFrom(pac.x, pac.y, pac.dir, false, false)) {
        pac.moving = false;
        pac.px = pac.x; pac.py = pac.y;
        pac.progress = 0;
        return;
      }
      pac.moving = true;
    }

    pac.progress += speed * dt;
    while (pac.progress >= 1) {
      pac.progress -= 1;
      pac.x = wrapX(pac.x + pac.dir.x);
      pac.y = pac.y + pac.dir.y;
      pac.px = pac.x; pac.py = pac.y;
      eatAt(pac.x, pac.y);
      if (!pac.alive) { pac.progress = 0; return; }
      if (pendingNextLevel || gameOver) { pac.progress = 0; return; }

      if (canMoveFrom(pac.x, pac.y, pac.nextDir, false, false)) {
        pac.dir = { ...pac.nextDir };
      }
      if (!canMoveFrom(pac.x, pac.y, pac.dir, false, false)) {
        pac.progress = 0;
        pac.moving = false;
        break;
      }
    }
  }

  function eatAt(x,y) {
    const key = `${x},${y}`;
    if (pellets.has(key)) {
      pellets.delete(key);
      const wasPower = powerPellets.has(key);
      powerPellets.delete(key);
      pelletCount--;
      if (wasPower) {
        score += 50;
        frightenedTimer = Math.max(2.8, 7.0 - (level-1)*0.4);
        frightChain = 0;
        for (const g of ghosts) {
          if (!g.eaten && g.state !== 'inhouse') {
            g.frightened = true;
            g.flash = false;
            // reverse if possible
            if (canMoveFrom(g.x, g.y, {x:-g.dir.x, y:-g.dir.y}, true, false)) {
              g.dir = {x:-g.dir.x, y:-g.dir.y};
            }
          } else if (!g.eaten && g.state === 'inhouse') {
            g.frightened = true; g.flash = false;
          }
        }
        setStatus('Power orb! Hunt the ghosts.');
      } else {
        score += 10;
      }
      if (score > best) { best = score; saveBest(best); }
      maybeSpawnFruit();
      syncHud();
      if (pelletCount <= 0) {
        won = true;
        started = false;
        paused = false;
        pendingNextLevel = true;
        showOverlay('Level Clear!', `Score: ${score}. Ready for level ${level + 1}?`, 'Next Level');
        setStatus('Level cleared!');
      }
    }

    if (fruit && fruit.x === x && fruit.y === y) {
      score += fruit.score;
      floatTexts.push({x: fruit.x*TILE+TILE/2, y: fruit.y*TILE, text: `+${fruit.score}`, life: 1.2, max:1.2});
      fruit = null;
      if (score > best) { best = score; saveBest(best); }
      syncHud();
      setStatus('Bonus fruit!');
    }
  }

  function maybeSpawnFruit() {
    const eaten = totalPellets - pelletCount;
    if (fruit || fruitCooldown > 0) return;
    if (eaten === 35 || eaten === 100) {
      const type = level % 2 === 1 ? {name:'cherry', score:100} : {name:'strawberry', score:300};
      fruit = { x:13, y:23, ...type, life: 9 }; // reachable corridor tile
      fruitCooldown = 10;
      setStatus(`${type.name === 'cherry' ? 'Cherry' : 'Strawberry'} appeared!`);
    }
  }

  function ghostTarget(g) {
    if (g.eaten) return {x:14, y:14};
    if (g.state === 'inhouse') return {x:14, y:11};
    if (g.frightened) return {x: g.x + (Math.random()<0.5?-1:1), y: g.y + (Math.random()<0.5?-1:1)};

    if (mode === 'scatter') return g.scatter;

    const px = pac.x, py = pac.y;
    const pd = pac.dir;
    if (g.name === 'red') return {x:px, y:py};
    if (g.name === 'pink') return {x:px + pd.x*4, y:py + pd.y*4};
    if (g.name === 'cyan') {
      const ahead = {x:px + pd.x*2, y:py + pd.y*2};
      const red = ghosts.find(x=>x.name==='red') || g;
      return {x: ahead.x + (ahead.x - red.x), y: ahead.y + (ahead.y - red.y)};
    }
    // orange
    const d = Math.hypot(g.x-px, g.y-py);
    return d > 8 ? {x:px,y:py} : g.scatter;
  }

  function chooseGhostDir(g) {
    const dirs = availableDirs(g.x, g.y, true, g.eaten, g.dir);
    if (dirs.length === 0) return {...g.dir};
    if (g.frightened && !g.eaten) {
      // random but not reverse when possible
      return dirs[Math.floor(Math.random()*dirs.length)];
    }
    const target = ghostTarget(g);
    // handle house exit: aim for door above
    if (g.state === 'inhouse') {
      // move toward center column then up through door
      const prefer = [];
      if (g.x < 14 && canMoveFrom(g.x,g.y,DIRS.right,true,false)) prefer.push(DIRS.right);
      if (g.x > 14 && canMoveFrom(g.x,g.y,DIRS.left,true,false)) prefer.push(DIRS.left);
      if (g.x === 14 && canMoveFrom(g.x,g.y,DIRS.up,true,false)) prefer.push(DIRS.up);
      if (prefer.length) return prefer[0];
      return dirs[0];
    }
    let bestD = dirs[0];
    let bestScore = Infinity;
    for (const d of dirs) {
      const nx = wrapX(g.x + d.x);
      const ny = g.y + d.y;
      // avoid going back into door unless eaten
      if (!g.eaten && MAP[g.y] && MAP[g.y][g.x] === ' ' && ny === 13) { /* no-op */ }
      const sc = dist2(nx,ny,target.x,target.y);
      if (sc < bestScore) { bestScore = sc; bestD = d; }
    }
    return bestD;
  }

  function updateGhost(g, dt) {
    if (g.state === 'inhouse') {
      g.releaseTimer -= dt;
      // bob inside house
      if (g.progress === 0) {
        const upDown = g.y <= 13 ? DIRS.down : (g.y >= 15 ? DIRS.up : (g.dir.y === 0 ? DIRS.up : g.dir));
        let nd = g.dir;
        if (g.x < g.home.x && canMoveFrom(g.x,g.y,DIRS.right,true,false)) nd = DIRS.right;
        else if (g.x > g.home.x && canMoveFrom(g.x,g.y,DIRS.left,true,false)) nd = DIRS.left;
        else if (canMoveFrom(g.x,g.y,DIRS.up,true,false) && g.dir.y !== 1) nd = DIRS.up;
        else if (canMoveFrom(g.x,g.y,DIRS.down,true,false)) nd = DIRS.down;
        if (g.releaseTimer <= 0) {
          nd = (g.x < 14) ? DIRS.right : (g.x > 14 ? DIRS.left : DIRS.up);
          if (g.x === 14 && g.y <= 11) { g.state = 'active'; nd = DIRS.left; }
        }
        g.dir = nd;
      }
      const sp = 3.5;
      g.progress += sp * dt;
      while (g.progress >= 1) {
        g.progress -= 1;
        g.x = wrapX(g.x + g.dir.x); g.y = g.y + g.dir.y;
        g.px = g.x; g.py = g.y;
        if (g.releaseTimer <= 0) {
          if (g.x !== 14) g.dir = g.x < 14 ? DIRS.right : DIRS.left;
          else if (g.y > 11) g.dir = DIRS.up;
          else { g.state = 'active'; g.dir = DIRS.left; g.progress = 0; break; }
        } else {
          // bounce vertically in house
          if (g.y <= 13) g.dir = DIRS.down;
          else if (g.y >= 15) g.dir = DIRS.up;
          else if (g.x < 12) g.dir = DIRS.right;
          else if (g.x > 16) g.dir = DIRS.left;
        }
      }
      return;
    }

    // active / eaten
    const base = g.eaten ? 10.5 : (g.frightened ? 4.8 : (g.name==='red' ? 6.8 : 6.5));
    const speed = base + (g.eaten ? 0 : (level-1)*0.18);
    if (g.progress === 0) {
      g.dir = chooseGhostDir(g);
      if (!canMoveFrom(g.x,g.y,g.dir,true,g.eaten)) {
        const opts = availableDirs(g.x,g.y,true,g.eaten,null);
        if (opts.length) g.dir = opts[0]; else { g.px=g.x; g.py=g.y; return; }
      }
    }
    g.progress += speed * dt;
    while (g.progress >= 1) {
      g.progress -= 1;
      g.x = wrapX(g.x + g.dir.x); g.y = g.y + g.dir.y;
      g.px = g.x; g.py = g.y;

      // eaten reached house
      if (g.eaten && g.x >= 13 && g.x <= 15 && g.y >= 14 && g.y <= 15) {
        g.eaten = false; g.frightened = false; g.flash = false;
        g.state = 'inhouse'; g.releaseTimer = 0.2; g.x = 14; g.y = 14; g.px=14; g.py=14; g.dir = DIRS.up; g.progress=0;
        return;
      }

      // at intersection pick new dir
      g.dir = chooseGhostDir(g);
      if (!canMoveFrom(g.x,g.y,g.dir,true,g.eaten)) {
        const opts = availableDirs(g.x,g.y,true,g.eaten,null);
        if (opts.length) g.dir = opts[0]; else { g.progress=0; break; }
      }
    }
  }

  function killPac() {
    if (!pac.alive) return;
    pac.alive = false;
    lives -= 1;
    syncHud();
    respawnPause = 1.2;
    particles.push({x: pac.x*TILE+TILE/2, y: pac.y*TILE+TILE/2, vx:0, vy:0, life:1.0, max:1.0, size:0, color:'', type:'ring'});
    setStatus('Caught! ' + (lives > 0 ? 'Get ready...' : 'Game over.'));
    if (lives <= 0) {
      gameOver = true;
      started = false;
      showOverlay('Game Over', `The ghosts got you. Score: ${score}.`, 'Play Again');
    }
  }

  function handleCollisions() {
    if (!pac.alive || respawnPause > 0) return;
    const pr = 0.45;
    const px = pac.x + pac.dir.x * pac.progress;
    const py = pac.y + pac.dir.y * pac.progress;
    for (const g of ghosts) {
      if (g.state === 'inhouse' && !g.eaten) {
        // still can collide if overlapping badly, but usually no
      }
      const gx = g.x + g.dir.x * g.progress;
      const gy = g.y + g.dir.y * g.progress;
      const d = Math.hypot(px-gx, py-gy);
      if (d < 0.55) {
        if (g.eaten) continue;
        if (g.frightened) {
          g.eaten = true;
          g.frightened = false;
          g.flash = false;
          frightChain += 1;
          const pts = 200 * Math.pow(2, Math.min(3, frightChain-1));
          score += pts;
          floatTexts.push({x: g.x*TILE+TILE/2, y: g.y*TILE, text: `+${pts}`, life: 1.0, max:1.0});
          if (score > best) { best = score; saveBest(best); }
          syncHud();
          setStatus('Ghost eaten!');
        } else {
          killPac();
          return;
        }
      }
    }
  }

  function updateMode(dt) {
    if (frightenedTimer > 0) return; // pause scatter/chase while frightened? classic-ish
    modeTimer -= dt;
    if (modeTimer <= 0) {
      if (mode === 'scatter') { mode = 'chase'; modeTimer = 20; }
      else { mode = 'scatter'; modeTimer = 7; }
    }
  }

  function updateTimers(dt) {
    if (respawnPause > 0) {
      respawnPause -= dt;
      if (respawnPause <= 0 && !gameOver) {
        respawnPause = 0;
        resetPositions();
        // keep pellets/score/lives
        pac.alive = true;
        started = true;
        setStatus('Go!');
      }
      return;
    }

    updateMode(dt);

    if (frightenedTimer > 0) {
      frightenedTimer -= dt;
      const flash = frightenedTimer < 2.0;
      for (const g of ghosts) {
        if (g.frightened && !g.eaten) g.flash = flash;
      }
      if (frightenedTimer <= 0) {
        frightenedTimer = 0;
        frightChain = 0;
        for (const g of ghosts) { g.frightened = false; g.flash = false; }
        setStatus('Ghosts recovered.');
      }
    }

    if (fruit) {
      fruit.life -= dt;
      if (fruit.life <= 0) fruit = null;
    }
    if (fruitCooldown > 0) fruitCooldown -= dt;

    for (const p of particles) { p.life -= dt; if (p.vx) { p.x += p.vx*dt; p.y += p.vy*dt; p.vy += 40*dt; } }
    particles = particles.filter(p => p.life > 0);
    for (const t of floatTexts) { t.life -= dt; t.y -= 18*dt; }
    floatTexts = floatTexts.filter(t => t.life > 0);
  }

  function drawFloor() {
    const floor = images.floor;
    const wall = images.wall;
    for (let y=0;y<ROWS;y++){
      for (let x=0;x<COLS;x++){
        const c = MAP[y][x];
        const px = x*TILE, py = y*TILE;
        if (c === '#') {
          if (wall && wall.complete && wall.naturalWidth) ctx.drawImage(wall, px, py, TILE, TILE);
          else { ctx.fillStyle = '#1f3f8f'; ctx.fillRect(px,py,TILE,TILE); }
        } else {
          if (floor && floor.complete && floor.naturalWidth) ctx.drawImage(floor, px, py, TILE, TILE);
          else { ctx.fillStyle = '#151a24'; ctx.fillRect(px,py,TILE,TILE); }
          // ghost house door
          if (c === '-') {
            ctx.fillStyle = '#ffb3d9';
            ctx.fillRect(px+2, py+TILE/2-2, TILE-4, 4);
            ctx.fillStyle = 'rgba(255,179,217,0.25)';
            ctx.fillRect(px+2, py+TILE/2-4, TILE-4, 8);
          }
        }
      }
    }
    // vignette
    const g = ctx.createRadialGradient(canvas.width*0.5, canvas.height*0.35, 60, canvas.width*0.5, canvas.height*0.55, 520);
    g.addColorStop(0,'rgba(120,170,255,0.06)');
    g.addColorStop(1,'rgba(0,0,0,0.35)');
    ctx.fillStyle = g;
    ctx.fillRect(0,0,canvas.width,canvas.height);
  }

  function drawPellets() {
    const pelletImg = images.pellet;
    const powerImg = images.power;
    const pulse = 1 + Math.sin(performance.now()/160)*0.08;
    for (const key of pellets) {
      const [x,y] = key.split(',').map(Number);
      const px = x*TILE, py = y*TILE;
      if (powerPellets.has(key)) {
        const s = TILE * pulse;
        const off = (TILE - s)/2;
        if (powerImg && powerImg.complete && powerImg.naturalWidth) ctx.drawImage(powerImg, px+off, py+off, s, s);
        else { ctx.fillStyle='#ffd27a'; ctx.beginPath(); ctx.arc(px+TILE/2,py+TILE/2,6,0,Math.PI*2); ctx.fill(); }
      } else {
        if (pelletImg && pelletImg.complete && pelletImg.naturalWidth) ctx.drawImage(pelletImg, px, py, TILE, TILE);
        else { ctx.fillStyle='#ffe6b8'; ctx.fillRect(px+TILE/2-2,py+TILE/2-2,4,4); }
      }
    }
  }

  function actorPos(a){
    let dx = a.x - a.px;
    // handle tunnel wrap for smooth interpolation
    if (dx > COLS / 2) dx -= COLS;
    if (dx < -COLS / 2) dx += COLS;
    return {
      x: (a.px + dx * a.progress) * TILE,
      y: (a.py + (a.y - a.py) * a.progress) * TILE
    };
  }

  function drawFruit() {
    if (!fruit) return;
    const img = images[fruit.name];
    const bob = Math.sin(performance.now()/180)*2;
    const px = fruit.x*TILE, py = fruit.y*TILE + bob;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(px+TILE/2+2, py+TILE-3, 8, 3, 0, 0, Math.PI*2); ctx.fill();
    ctx.restore();
    if (img && img.complete && img.naturalWidth) ctx.drawImage(img, px-4, py-4, TILE+8, TILE+8);
  }

  function drawPac() {
    const p = actorPos(pac);
    const cx = p.x + TILE/2;
    const cy = p.y + TILE/2;
    const mouthFrame = Math.floor((performance.now()/90) % 3);
    const img = images[`pacman_${mouthFrame}`] || images.pacman_0;

    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(cx+2, cy+6, TILE*0.42, TILE*0.26, 0, 0, Math.PI*2); ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(dirAngle(pac.dir.x===0 && pac.dir.y===0 ? DIRS.left : pac.dir));
    if (!pac.alive) {
      const t = Math.max(0, respawnPause);
      const scale = Math.max(0.1, t / 1.2);
      ctx.scale(scale, scale);
      ctx.globalAlpha = Math.max(0.2, scale);
    }
    if (img && img.complete && img.naturalWidth) ctx.drawImage(img, -TILE/2-2, -TILE/2-2, TILE+4, TILE+4);
    else {
      ctx.fillStyle = '#ffd84a';
      ctx.beginPath(); ctx.moveTo(0,0); ctx.arc(0,0,TILE*0.45,0.35*Math.PI,1.65*Math.PI); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function drawGhost(g) {
    const p = actorPos(g);
    const cx = p.x + TILE/2;
    const cy = p.y + TILE/2;
    let imgName = g.color;
    if (g.eaten) imgName = 'ghost_eyes';
    else if (g.frightened) imgName = g.flash ? (Math.floor(performance.now()/150)%2===0 ? 'ghost_frightened' : 'ghost_eyes') : 'ghost_frightened';
    // flash alternation: use frightened/white-ish by swapping to normal image tint via globalAlpha overlay is hard; use frightened sprite and opacity pulse
    const img = images[imgName] || images[g.color];

    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(cx+2, cy+7, TILE*0.4, TILE*0.24, 0, 0, Math.PI*2); ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy);
    const bob = Math.sin(performance.now()/180 + g.x*0.4) * 1.5;
    ctx.translate(0, bob);
    if (img && img.complete && img.naturalWidth) {
      ctx.drawImage(img, -TILE/2-3, -TILE/2-3, TILE+6, TILE+6);
      if (g.frightened && !g.eaten && g.flash) {
        // flash white overlay
        ctx.globalAlpha = 0.35 + 0.25*Math.sin(performance.now()/120);
        ctx.fillStyle = '#e8f0ff';
        ctx.beginPath();
        ctx.arc(0, -2, TILE*0.32, Math.PI, 0);
        ctx.lineTo(TILE*0.32, TILE*0.22);
        ctx.lineTo(-TILE*0.32, TILE*0.22);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      ctx.fillStyle = g.frightened ? '#4466ff' : '#f44';
      ctx.beginPath(); ctx.arc(0,0,TILE*0.4,Math.PI,0); ctx.lineTo(TILE*0.4,TILE*0.4); ctx.lineTo(-TILE*0.4,TILE*0.4); ctx.fill();
    }
    ctx.restore();
  }

  function drawFloatTexts() {
    for (const t of floatTexts) {
      const a = Math.max(0, t.life / t.max);
      ctx.globalAlpha = a;
      ctx.fillStyle = '#fff7b0';
      ctx.font = 'bold 14px "Avenir Next", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    ctx.clearRect(0,0,canvas.width,canvas.height);
    drawFloor();
    drawPellets();
    drawFruit();
    // draw ghosts then pac
    for (const g of ghosts) drawGhost(g);
    drawPac();
    drawFloatTexts();

    // top sheen
    const sheen = ctx.createLinearGradient(0,0,0,120);
    sheen.addColorStop(0,'rgba(255,255,255,0.05)');
    sheen.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0,0,canvas.width,120);

    // ready text
    if (!started && !gameOver && !won) {
      ctx.fillStyle = '#ffe27a';
      ctx.font = 'bold 18px "Avenir Next", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('READY!', canvas.width/2, 17*TILE + 14);
    }
  }

  function setDirectionFromInput(dir) {
    if (!dir) return;
    if (gameOver) return;
    if (paused) return;
    if (pendingNextLevel) return;
    if (!started) {
      started = true;
      hideOverlay();
      setStatus('Clear the maze!');
    }
    pac.nextDir = { ...dir };
    // immediate response: if aligned and movable, turn now
    if (pac.progress === 0 && canMoveFrom(pac.x, pac.y, pac.nextDir, false, false)) {
      pac.dir = { ...pac.nextDir };
      pac.moving = true;
      pac.progress = Math.max(pac.progress, 0.001);
    } else if (pac.progress > 0 && opposite(pac.nextDir, pac.dir) && canMoveFrom(pac.x, pac.y, pac.nextDir, false, false)) {
      // immediate reverse while in motion
      pac.x = wrapX(pac.x + pac.dir.x);
      pac.y = pac.y + pac.dir.y;
      pac.dir = {...pac.nextDir};
      pac.progress = 1 - pac.progress;
      pac.px = wrapX(pac.x - pac.dir.x);
      pac.py = pac.y - pac.dir.y;
    }
  }

  function handleKey(e) {
    const k = e.key.toLowerCase();
    if (['arrowup','arrowdown','arrowleft','arrowright',' ','p','r','w','a','s','d','enter'].includes(k)) e.preventDefault();
    if (k === 'p') { togglePause(); return; }
    if (k === 'r') { restart(); return; }
    if (k === ' ' || k === 'enter') { startOrResume(); return; }
    const dir = keyToDir[k];
    if (dir) setDirectionFromInput(dir);
  }

  function togglePause() {
    if (!started || gameOver || pendingNextLevel) return;
    paused = !paused;
    if (paused) { showOverlay('Paused', 'Take a breather. The maze will wait.', 'Resume'); setStatus('Paused.'); }
    else { hideOverlay(); setStatus('Back to the maze.'); }
  }

  function restart() {
    fullReset();
    started = true;
    hideOverlay();
    setStatus('Clear the maze!');
  }

  function startOrResume() {
    if (gameOver) { fullReset(); started = true; hideOverlay(); setStatus('Clear the maze!'); return; }
    if (pendingNextLevel) { nextLevel(); started = true; hideOverlay(); setStatus('Clear the maze!'); return; }
    if (!started) { started = true; hideOverlay(); setStatus('Clear the maze!'); return; }
    if (paused) { paused = false; hideOverlay(); setStatus('Back to the maze.'); return; }
    hideOverlay();
  }

  window.addEventListener('keydown', handleKey);
  startBtn.addEventListener('click', startOrResume);

  // pointer/touch steering
  canvas.addEventListener('pointerdown', (e) => {
    if (gameOver || pendingNextLevel) return;
    if (paused) return;
    if (!started) { started = true; hideOverlay(); setStatus('Clear the maze!'); }
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const py = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const p = actorPos(pac);
    const dx = px - (p.x + TILE/2);
    const dy = py - (p.y + TILE/2);
    const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? DIRS.right : DIRS.left) : (dy > 0 ? DIRS.down : DIRS.up);
    setDirectionFromInput(dir);
  });

  function gameStep(dt) {
    if (!started || paused || gameOver) return;

    if (respawnPause > 0) {
      updateTimers(dt);
      return;
    }

    updateTimers(dt);
    if (gameOver) return;

    stepPac(dt);
    for (const g of ghosts) updateGhost(g, dt);
    handleCollisions();

    // win handled in eatAt()
  }

  function frame(ts) {
    if (!lastTime) lastTime = ts;
    const dt = Math.min(0.05, (ts - lastTime) / 1000);
    lastTime = ts;
    gameStep(dt);
    render();
    requestAnimationFrame(frame);
  }

  async function init() {
    fullReset();
    showOverlay('Pac-Man', 'Clear all pellets, dodge ghosts, and grab power orbs to turn the hunt around.', 'Play');
    setStatus('Loading textures...');
    await loadAssets();
    if (!started) setStatus('Ready. Press Play or an arrow key to start.');
    requestAnimationFrame(frame);
  }

  init();
})();
