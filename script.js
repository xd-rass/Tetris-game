// Simple Tetris-like game (vanilla JS)
const COLS = 10;
const ROWS = 20;
const BLOCK = 30; // pixel size of a cell
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = COLS * BLOCK;
canvas.height = ROWS * BLOCK;
const nextCanvas = document.getElementById('next');
const nctx = nextCanvas.getContext('2d');

const scoreEl = document.getElementById('score');
const startBtn = document.getElementById('startBtn');
const pauseBtn = document.getElementById('pauseBtn');

// Colors for pieces (0 is empty)
const COLORS = [null,'#00f0f0','#0000f0','#f0a000','#f0f000','#00f000','#a000f0','#f00000'];

// Tetromino definitions (rotation matrices)
const TETROMINOS = {
  I: [
    [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],
    [[0,0,1,0],[0,0,1,0],[0,0,1,0],[0,0,1,0]]
  ],
  J: [
    [[2,0,0],[2,2,2],[0,0,0]],
    [[0,2,2],[0,2,0],[0,2,0]],
    [[0,0,0],[2,2,2],[0,0,2]],
    [[0,2,0],[0,2,0],[2,2,0]]
  ],
  L: [
    [[0,0,3],[3,3,3],[0,0,0]],
    [[0,3,0],[0,3,0],[0,3,3]],
    [[0,0,0],[3,3,3],[3,0,0]],
    [[3,3,0],[0,3,0],[0,3,0]]
  ],
  O: [
    [[4,4],[4,4]]
  ],
  S: [
    [[0,5,5],[5,5,0],[0,0,0]],
    [[0,5,0],[0,5,5],[0,0,5]]
  ],
  T: [
    [[0,6,0],[6,6,6],[0,0,0]],
    [[0,6,0],[0,6,6],[0,6,0]],
    [[0,0,0],[6,6,6],[0,6,0]],
    [[0,6,0],[6,6,0],[0,6,0]]
  ],
  Z: [
    [[7,7,0],[0,7,7],[0,0,0]],
    [[0,0,7],[0,7,7],[0,7,0]]
  ]
};

const SHAPES = Object.keys(TETROMINOS);

// Create empty board
function createBoard(){
  const board = [];
  for(let r=0;r<ROWS;r++){
    board.push(new Array(COLS).fill(0));
  }
  return board;
}

let board = createBoard();
let dropCounter = 0;
let dropInterval = 1000;
let lastTime = 0;
let gameOver = false;
let paused = false;
let score = 0;
let level = 0;

function randomPiece(){
  const type = SHAPES[Math.floor(Math.random()*SHAPES.length)];
  const states = TETROMINOS[type];
  const matrix = states[0].map(row=>row.slice());
  return {type, states, matrix: matrix, stateIndex:0, pos:{x: Math.floor((COLS - matrix[0].length)/2), y:0}};
}

let player = {piece: null};
let next = randomPiece();

function drawCell(x,y,val,context,blockSize=BLOCK){
  context.fillStyle = val ? COLORS[val] : '#071124';
  context.fillRect(x*blockSize, y*blockSize, blockSize, blockSize);
  context.strokeStyle = '#0b2436';
  context.lineWidth = 1;
  if(val) context.strokeRect(x*blockSize+1, y*blockSize+1, blockSize-2, blockSize-2);
}

function drawBoard(){
  ctx.clearRect(0,0,canvas.width,canvas.height);
  for(let r=0;r<ROWS;r++){
    for(let c=0;c<COLS;c++){
      drawCell(c,r, board[r][c], ctx);
    }
  }
}

function drawPiece(piece,context,offset={x:0,y:0},blockSize=BLOCK){
  const m = piece.matrix;
  for(let y=0;y<m.length;y++){
    for(let x=0;x<m[y].length;x++){
      if(m[y][x]) drawCell(x+offset.x, y+offset.y, m[y][x], context, blockSize);
    }
  }
}

function merge(board, piece){
  const m = piece.matrix;
  const o = piece.pos;
  for(let y=0;y<m.length;y++){
    for(let x=0;x<m[y].length;x++){
      if(m[y][x]){
        if(board[y+o.y] && typeof board[y+o.y][x+o.x] !== 'undefined'){
          board[y+o.y][x+o.x] = m[y][x];
        }
      }
    }
  }
}

function collide(board, piece){
  const m = piece.matrix;
  const o = piece.pos;
  for(let y=0;y<m.length;y++){
    for(let x=0;x<m[y].length;x++){
      if(m[y][x]){
        const by = y + o.y;
        const bx = x + o.x;
        if(by < 0) continue;
        if(by >= ROWS || bx < 0 || bx >= COLS || board[by][bx]){
          return true;
        }
      }
    }
  }
  return false;
}

function rotate(matrix, dir){
  // transpose
  for(let y=0;y<matrix.length;y++){
    for(let x=0;x<y;x++){
      [matrix[x][y], matrix[y][x]] = [matrix[y][x], matrix[x][y]];
    }
  }
  if(dir>0) matrix.forEach(row => row.reverse());
  else matrix.reverse();
}

function playerRotate(dir){
  const piece = player.piece;
  const prev = piece.stateIndex;
  piece.stateIndex = (piece.stateIndex + dir + piece.states.length) % piece.states.length;
  piece.matrix = piece.states[piece.stateIndex].map(r=>r.slice());
  // wall kick simple: attempt small shifts
  const kicks = [0, -1, 1, -2, 2];
  for(let k=0;k<kicks.length;k++){
    piece.pos.x += kicks[k];
    if(!collide(board, piece)) return;
    piece.pos.x -= kicks[k];
  }
  // failed, revert
  piece.stateIndex = prev;
  piece.matrix = piece.states[prev].map(r=>r.slice());
}

function playerDrop(){
  player.piece.pos.y++;
  if(collide(board, player.piece)){
    player.piece.pos.y--;
    merge(board, player.piece);
    sweepLines();
    spawnPiece();
  }
  dropCounter = 0;
}

function hardDrop(){
  while(true){
    player.piece.pos.y++;
    if(collide(board, player.piece)){
      player.piece.pos.y--;
      merge(board, player.piece);
      sweepLines();
      spawnPiece();
      break;
    }
  }
}

function move(dir){
  player.piece.pos.x += dir;
  if(collide(board, player.piece)) player.piece.pos.x -= dir;
}

function sweepLines(){
  let rowCount = 0;
  outer: for(let y=ROWS-1;y>=0;y--){
    for(let x=0;x<COLS;x++){
      if(!board[y][x]){ // not full
        continue outer;
      }
    }
    const row = board.splice(y,1)[0].fill(0);
    board.unshift(row);
    y++; // recheck same y after shifting
    rowCount++;
  }
  if(rowCount>0){
    const points = [0,40,100,300,1200];
    score += (points[rowCount] || rowCount*100);
    level = Math.floor(score / 500);
    dropInterval = Math.max(100, 1000 - level*80);
    scoreEl.textContent = score;
  }
}

function spawnPiece(){
  player.piece = next;
  player.piece.pos = { x: Math.floor((COLS - player.piece.matrix[0].length)/2), y:0 };
  next = randomPiece();
  // if immediate collision -> game over
  if(collide(board, player.piece)){
    gameOver = true;
    paused = true;
    alert('Game Over! Score: '+score);
  }
}

function draw(){
  drawBoard();
  if(player.piece) drawPiece(player.piece, ctx, player.piece.pos);
  // draw next
  nctx.clearRect(0,0,nextCanvas.width,nextCanvas.height);
  const scale = 30; // preview scale
  const nx = 1; const ny = 1;
  drawPiece(next, nctx, {x:1,y:1}, 30);
}

function update(time=0){
  if(paused || gameOver){ lastTime = time; requestAnimationFrame(update); return; }
  const delta = time - lastTime;
  lastTime = time;
  dropCounter += delta;
  if(dropCounter > dropInterval){
    playerDrop();
  }
  draw();
  requestAnimationFrame(update);
}

// Controls
window.addEventListener('keydown', e=>{
  if(!player.piece || paused) return;
  if(e.key === 'ArrowLeft') move(-1);
  else if(e.key === 'ArrowRight') move(1);
  else if(e.key === 'ArrowDown') playerDrop();
  else if(e.key === 'ArrowUp') playerRotate(1);
  else if(e.code === 'Space') { e.preventDefault(); hardDrop(); }
  else if(e.key.toLowerCase() === 'p') togglePause();
});

startBtn.addEventListener('click', ()=>{
  startGame();
});
pauseBtn.addEventListener('click', ()=>{
  togglePause();
});

function startGame(){
  board = createBoard();
  score = 0; level = 0; dropInterval = 1000; scoreEl.textContent = score; gameOver=false; paused=false;
  next = randomPiece();
  spawnPiece();
  lastTime = performance.now();
  requestAnimationFrame(update);
}

function togglePause(){
  paused = !paused;
  pauseBtn.textContent = paused ? 'Resume' : 'Pause';
}

// Auto-start a small demo when page loads (optional)
(function init(){
  // draw empty board
  drawBoard();
  // draw an initial next preview
  nctx.fillStyle = '#071124';
  nctx.fillRect(0,0,nextCanvas.width,nextCanvas.height);
  next = randomPiece();
  drawPiece(next, nctx, {x:1,y:1}, 30);
})();
