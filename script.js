'use strict';

(function () {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  // Audio (will be allowed after first user gesture)
  const bounceSound = new Audio('https://actions.google.com/sounds/v1/cartoon/wood_plank_flicks.ogg');
  const scoreSound = new Audio('https://actions.google.com/sounds/v1/cartoon/pop.ogg');
  bounceSound.volume = 0.35;
  scoreSound.volume = 0.6;

  // Scoreboard DOM
  const scoreLeftEl = document.getElementById('scoreLeft');
  const scoreRightEl = document.getElementById('scoreRight');

  // Internal resolution (copied from original canvas attributes)
  const W = canvas.width || 800;
  const H = canvas.height || 500;

  // Game constants (matching original)
  const PADDLE = {
    w: 12,
    h: 100,
    margin: 20,
    speed: 6.0,
    aiMaxSpeed: 5.0
  };

  const BALL = {
    r: 8,
    baseSpeed: 5.0,
    maxSpeed: 12.0,
    vx: 0,
    vy: 0,
    x: W / 2,
    y: H / 2
  };

  const left = { x: PADDLE.margin, y: H / 2 - PADDLE.h / 2, vy: 0 };
  const right = { x: W - PADDLE.margin - PADDLE.w, y: H / 2 - PADDLE.h / 2, vy: 0 };

  const keys = { up: false, down: false };

  let scoreLeft = 0;
  let scoreRight = 0;

  let lastTime = 0;
  let running = true;

  // New game states: 'start', 'playing', 'gameover'
  let gameState = 'start';
  let winnerText = '';
  const winningScore = 10;

  // Utilities
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  // --- Game functions (from original, slightly adapted) ---
  function serveBall(direction /* -1 left, 1 right */) {
    BALL.x = W / 2;
    BALL.y = H / 2;

    // Choose a launch angle between -45° and 45°
    const angle = (Math.random() * Math.PI / 2 - Math.PI / 4);
    const speed = BALL.baseSpeed + Math.random() * 1.5;

    BALL.vx = Math.cos(angle) * speed * direction;
    BALL.vy = Math.sin(angle) * speed;
  }

  function increaseBallSpeed(amount = 0.5) {
    const speed = Math.hypot(BALL.vx, BALL.vy);
    const newSpeed = Math.min(speed + amount, BALL.maxSpeed);
    const ang = Math.atan2(BALL.vy, BALL.vx);
    BALL.vx = Math.cos(ang) * newSpeed;
    BALL.vy = Math.sin(ang) * newSpeed;
  }

  function bounceFromPaddle(paddle) {
    const paddleCenter = paddle.y + PADDLE.h / 2;
    const rel = clamp((BALL.y - paddleCenter) / (PADDLE.h / 2), -1, 1);
    const maxAngle = Math.PI / 3;
    const angle = rel * maxAngle;
    const dir = paddle === left ? 1 : -1;
    const speed = Math.min(Math.hypot(BALL.vx, BALL.vy) + 0.6, BALL.maxSpeed);
    BALL.vx = Math.cos(angle) * speed * dir;
    BALL.vy = Math.sin(angle) * speed;

    if (dir === 1) {
      BALL.x = left.x + PADDLE.w + BALL.r + 0.1;
    } else {
      BALL.x = right.x - BALL.r - 0.1;
    }
  }

  // --- Drawing ---
  function drawNet() {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 12]);
    ctx.beginPath();
    ctx.moveTo(W / 2, 10);
    ctx.lineTo(W / 2, H - 10);
    ctx.stroke();
    ctx.restore();
  }

  function drawPaddle(p) {
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(p.x, p.y, PADDLE.w, PADDLE.h);
  }

  function drawBall() {
    ctx.beginPath();
    ctx.arc(BALL.x, BALL.y, BALL.r, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
  }

  function drawGameScene() {
    // background vignette
    const grad = ctx.createRadialGradient(W/2, H/2, 50, W/2, H/2, Math.max(W,H));
    grad.addColorStop(0, '#0a0e14');
    grad.addColorStop(1, '#06080c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    drawNet();
    drawPaddle(left);
    drawPaddle(right);
    drawBall();
  }

  // CRT overlay & start/gameover screens
  function drawCRTBackground() {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);
    // scanlines
    for (let y = 0; y < H; y += 2) {
      ctx.fillStyle = 'rgba(255,255,255,0.02)';
      ctx.fillRect(0, y, W, 1);
    }
  }

  function drawStartScreen() {
    drawCRTBackground();
    ctx.fillStyle = '#00ff99';
    ctx.font = 'bold 48px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PONG', W/2, H/2 - 40);
    ctx.font = '14px monospace';
    ctx.fillStyle = '#9fffd0';
    ctx.fillText('Retro Edition', W/2, H/2 - 20);
    if (Math.floor(Date.now() / 500) % 2) {
      ctx.font = '20px monospace';
      ctx.fillStyle = '#00ffd1';
      ctx.fillText('PRESS START (Click / Tap)', W/2, H/2 + 20);
    }
    ctx.font = '12px monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillText('Drag left side to move paddle • Arrow keys or mouse on desktop', W/2, H - 24);
    ctx.textAlign = 'left';
  }

  function drawGameOverScreen() {
    drawCRTBackground();
    ctx.fillStyle = '#00ff99';
    ctx.font = 'bold 42px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('GAME OVER', W/2, H/2 - 20);
    ctx.font = '20px monospace';
    ctx.fillStyle = '#9fffd0';
    ctx.fillText(winnerText, W/2, H/2 + 10);
    if (Math.floor(Date.now() / 500) % 2) {
      ctx.font = '16px monospace';
      ctx.fillStyle = '#00ffd1';
      ctx.fillText('Returning to title...', W/2, H/2 + 50);
    }
    ctx.textAlign = 'left';
  }

  // --- Update (game logic) ---
  function update(dt) {
    // Player paddle by keys
    left.vy = 0;
    if (keys.up) left.vy -= PADDLE.speed;
    if (keys.down) left.vy += PADDLE.speed;
    left.y = clamp(left.y + left.vy, 0, H - PADDLE.h);

    // AI paddle
    const targetY = (BALL.vx > 0) ? BALL.y - PADDLE.h / 2 : H / 2 - PADDLE.h / 2;
    const delta = targetY - right.y;
    const maxStep = PADDLE.aiMaxSpeed;
    right.y += clamp(delta, -maxStep, maxStep);
    right.y = clamp(right.y, 0, H - PADDLE.h);

    // Move ball
    BALL.x += BALL.vx;
    BALL.y += BALL.vy;

    // Wall collisions (top/bottom)
    if (BALL.y - BALL.r <= 0) {
      BALL.y = BALL.r;
      BALL.vy *= -1;
      try { bounceSound.play().catch(()=>{}); } catch(e) {}
    } else if (BALL.y + BALL.r >= H) {
      BALL.y = H - BALL.r;
      BALL.vy *= -1;
      try { bounceSound.play().catch(()=>{}); } catch(e) {}
    }

    // Paddle collisions - left
    if (BALL.vx < 0 &&
        BALL.x - BALL.r <= left.x + PADDLE.w &&
        BALL.y >= left.y &&
        BALL.y <= left.y + PADDLE.h) {
      bounceFromPaddle(left);
      try { bounceSound.play().catch(()=>{}); } catch(e) {}
      increaseBallSpeed(0.6);
    }

    // Paddle collisions - right
    if (BALL.vx > 0 &&
        BALL.x + BALL.r >= right.x &&
        BALL.y >= right.y &&
        BALL.y <= right.y + PADDLE.h) {
      bounceFromPaddle(right);
      try { bounceSound.play().catch(()=>{}); } catch(e) {}
      increaseBallSpeed(0.6);
    }

    // Scoring
    if (BALL.x + BALL.r < 0) {
      // Right player scores
      scoreRight += 1;
      try { scoreSound.play().catch(()=>{}); } catch(e) {}
      updateScoreboard();
      if (scoreRight >= winningScore) {
        winnerText = 'Computer Wins!';
        endMatch();
      } else {
        serveAfterDelay(-1);
      }
    } else if (BALL.x - BALL.r > W) {
      scoreLeft += 1;
      try { scoreSound.play().catch(()=>{}); } catch(e) {}
      updateScoreboard();
      if (scoreLeft >= winningScore) {
        winnerText = 'You Win!';
        endMatch();
      } else {
        serveAfterDelay(1);
      }
    }
  }

  function updateScoreboard() {
    scoreLeftEl.textContent = String(scoreLeft);
    scoreRightEl.textContent = String(scoreRight);
  }

  let serveTimeout = null;
  function serveAfterDelay(direction) {
    BALL.vx = 0; BALL.vy = 0;
    BALL.x = W / 2; BALL.y = H / 2;
    if (serveTimeout) clearTimeout(serveTimeout);
    serveTimeout = setTimeout(() => {
      serveBall(direction);
    }, 700);
  }

  function endMatch() {
    gameState = 'gameover';
    BALL.vx = BALL.vy = 0;
    setTimeout(() => {
      // reset
      scoreLeft = 0; scoreRight = 0;
      updateScoreboard();
      left.y = H / 2 - PADDLE.h / 2;
      right.y = H / 2 - PADDLE.h / 2;
      winnerText = '';
      gameState = 'start';
    }, 3000);
  }

  // --- Input handlers ---
  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp') { keys.up = true; e.preventDefault(); }
    if (e.key === 'ArrowDown') { keys.down = true; e.preventDefault(); }
  }, { passive: false });

  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowUp') { keys.up = false; e.preventDefault(); }
    if (e.key === 'ArrowDown') { keys.down = false; e.preventDefault(); }
  }, { passive: false });

  // Mouse input - pointer control for left paddle
  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const mouseY = e.clientY - rect.top;
    left.y = clamp(mouseY - PADDLE.h / 2, 0, H - PADDLE.h);
  });

  // Mobile detection & touch drag anywhere on left half
  const isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (isMobile) {
    const help = document.querySelector('.help');
    if (help) help.textContent = 'Drag left side to move paddle';
  }

  function getGameYFromClientY(clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleY = H / rect.height;
    return (clientY - rect.top) * scaleY;
  }

  let touchActive = false;
  canvas.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    if (t.clientX < window.innerWidth / 2) {
      touchActive = true;
      left.y = clamp(getGameYFromClientY(t.clientY) - PADDLE.h / 2, 0, H - PADDLE.h);
    }
    // Start game if showing start screen
    if (gameState === 'start') startGame();
  }, { passive: true });

  canvas.addEventListener('touchmove', (e) => {
    if (!touchActive) return;
    const t = e.touches[0];
    left.y = clamp(getGameYFromClientY(t.clientY) - PADDLE.h / 2, 0, H - PADDLE.h);
  }, { passive: true });

  canvas.addEventListener('touchend', () => { touchActive = false; }, { passive: true });

  // Focus canvas for keyboard controls
  window.addEventListener('load', () => {
    setTimeout(() => canvas.focus(), 0);
  });
  canvas.addEventListener('pointerdown', () => {
    canvas.focus();
    if (gameState === 'start') startGame();
  });

  // Start game function; ensures audio unlock by performing a minimal play
  function startGame() {
    if (gameState !== 'start') return;
    // Try to unlock audio
    try { bounceSound.play().catch(()=>{}); } catch(e) {}
    gameState = 'playing';
    updateScoreboard();
    serveBall(Math.random() < 0.5 ? -1 : 1);
  }
  canvas.addEventListener('click', () => { if (gameState === 'start') startGame(); });

  // Responsive scaling: scale canvas element while keeping internal resolution 800x500
  function resizeCanvas() {
    const aspect = W / H;
    let newWidth = Math.min(window.innerWidth * 0.95, 900);
    let newHeight = newWidth / aspect;
    if (newHeight > window.innerHeight * 0.82) {
      newHeight = window.innerHeight * 0.82;
      newWidth = newHeight * aspect;
    }
    canvas.style.width = newWidth + 'px';
    canvas.style.height = newHeight + 'px';
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  // Main loop - draw scene and overlay based on state
  function loop(ts) {
    if (!lastTime) lastTime = ts;
    const dt = (ts - lastTime) / 1000;
    lastTime = ts;

    // always draw underlying scene so canvas shows something even on start
    drawGameScene();

    if (gameState === 'start') {
      // ensure ball is centered and stopped while on title
      BALL.vx = 0; BALL.vy = 0;
      BALL.x = W/2; BALL.y = H/2;
      drawStartScreen();
    } else if (gameState === 'gameover') {
      drawGameOverScreen();
    } else if (running) {
      update(dt);
      // drawGameScene already called; redraw to ensure updated positions
      drawGameScene();
    }

    requestAnimationFrame(loop);
  }

  // Initialize scoreboard and do NOT auto-serve; wait for start gesture
  updateScoreboard();
  requestAnimationFrame(loop);

})();