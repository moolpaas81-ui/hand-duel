// 대결 전 손 맞추기: 손 모양 선에 손바닥, 손가락 하나, 손가락 둘을 차례로 맞추면 시작한다.
import { hand } from './hud.js';
const $ = id => document.getElementById(id);
const STEPS = [['palm', '카메라에 손바닥을 보이세요'], ['one', '손가락 하나'], ['v', '손가락 둘']];
const HOLD = 260, WAIT = 12000; // 이만큼 맞으면 통과(ms), 이만큼 못 맞추면 건너뛰기를 크게 알린다
// 손목이 (0,0), 가운뎃손가락 뿌리가 (0,-1)인 왼손 모양. [뿌리, 마디, 끝]
const FINGER = { index: [[-.30, -.96], [-.38, -1.42], [-.43, -1.88]], middle: [[0, -1], [0, -1.52], [0, -2.02]], ring: [[.27, -.93], [.34, -1.40], [.38, -1.84]], little: [[.50, -.78], [.64, -1.12], [.73, -1.44]] };
const UP = { palm: ['index', 'middle', 'ring', 'little'], one: ['index'], v: ['index', 'middle'] };
const SPREAD = { index: [[-.28, -.96], [-.46, -1.40], [-.60, -1.84]], middle: [[0, -1], [.10, -1.50], [.20, -1.98]] };
function draw(g, kind, x, y, unit, flip, color, fill) {
  const c = document.createElement('canvas'); c.width = g.canvas.width; c.height = g.canvas.height; const q = c.getContext('2d'), sx = flip ? -1 : 1, at = ([a, b]) => [x + a * unit * sx, y + (b + .95) * unit];
  const path = (p, w) => { q.lineWidth = w; q.beginPath(); p.forEach((v, i) => q[i ? 'lineTo' : 'moveTo'](...at(v))); q.stroke(); };
  const body = grow => { q.lineCap = q.lineJoin = 'round'; q.beginPath(); [[-.24, .02], [-.40, -.42], [-.30, -.90], [0, -.94], [.27, -.87], [.48, -.72], [.36, -.20], [.24, .02]].forEach((v, i) => q[i ? 'lineTo' : 'moveTo'](...at(v))); q.closePath(); q.lineWidth = .22 * unit + grow; q.stroke(); q.fill();
    for (const f in FINGER) if (UP[kind].includes(f)) path(kind === 'v' && SPREAD[f] || FINGER[f], (f === 'little' ? .23 : .27) * unit + grow); else { const [a] = FINGER[f]; path([a, [a[0], a[1] - .10]], .27 * unit + grow); }
    path(kind === 'palm' ? [[-.30, -.22], [-.66, -.62], [-.94, -.98]] : [[-.30, -.22], [-.46, -.50], [-.12, -.62]], .27 * unit + grow); path([[0, 0], [0, .5]], .52 * unit + grow); };
  q.strokeStyle = q.fillStyle = color; body(0); q.globalCompositeOperation = 'destination-out'; q.strokeStyle = q.fillStyle = '#000'; body(-Math.max(5, unit * .07)); 
  if (fill) { q.globalCompositeOperation = 'destination-over'; q.globalAlpha = fill; q.strokeStyle = q.fillStyle = color; body(-1); }
  g.drawImage(c, 0, 0);
}
export class Drill {
  /** done(skipped): 모두 맞추거나 건너뛰면 한 번 부른다. */
  constructor(sound) { this.on = false; this.sound = sound; $('skip').onclick = () => this.end(true); }
  start(done) {
    this.done = done; this.on = true; this.step = 0; this.held = 0; this.last = this.from = performance.now(); this.key = ''; $('drill').hidden = false; $('skip').className = '';
    [...$('steps').children].forEach((n, i) => { n.innerHTML = hand(STEPS[i][0]); n.className = ''; }); this.next();
  }
  next() { $('drillsay').textContent = STEPS[this.step][1]; [...$('steps').children].forEach((n, i) => { n.className = i < this.step ? 'done' : i === this.step ? 'now' : ''; }); this.held = 0; this.key = ''; }
  end(skipped) { if (!this.on) return; this.on = false; $('drill').hidden = true; const f = this.done; this.done = null; f?.(skipped); }
  stop() { this.on = false; this.done = null; $('drill').hidden = true; }
  /** 선이 놓일 자리와 크기. unit은 손목에서 가운뎃손가락 뿌리까지의 길이(px) */
  place() { const W = innerWidth, H = innerHeight, unit = Math.min(W * .27, H * (W > H ? .2 : .175)); return { x: W / 2, y: H * .56, unit }; }
  /** 새 손 인식 결과. p: 화면 좌표(px)의 관절 21개 또는 null, shape: 판정한 모양 */
  feed(p, shape) {
    if (!this.on) return; const now = performance.now(), dt = Math.min(200, now - this.last), G = this.place(); this.last = now; let ok = false, tip = '';
    if (p) {
      const size = Math.hypot(p[9][0] - p[0][0], p[9][1] - p[0][1]), cx = (p[9][0] + p[0][0]) / 2, cy = (p[9][1] + p[0][1]) / 2, off = Math.hypot(cx - G.x, cy - (G.y + .45 * G.unit)) / Math.max(G.unit, size * .85), r = size / G.unit; this.flip = p[5][0] > p[17][0];
      if (r < .58) tip = '손을 조금 더 가까이'; else if (r > 2.2) tip = '손을 조금 더 멀리'; else if (off > .95) tip = '선 안으로 손을 옮기세요'; else ok = shape === STEPS[this.step][0];
    }
    if (ok) this.held += dt; else this.held = Math.max(0, this.held - dt * .6);
    if (now - this.from > WAIT) { $('skip').className = 'main'; if (!p) tip = '손이 안 보이면 밝은 곳에서 해 보세요'; }
    if ($('drilltip').textContent !== tip) $('drilltip').textContent = tip; this.paint(ok || this.held > 0);
    if (this.held >= HOLD) { this.sound(this.step); if (++this.step >= STEPS.length) this.end(false); else { this.from = now; this.next(); this.paint(false); } }
  }
  paint(good) {
    const c = $('shape'), r = Math.min(devicePixelRatio || 1, 1.5), G = this.place(), key = [this.step, good, this.flip, innerWidth, innerHeight].join(); if (key === this.key) return; this.key = key; c.width = innerWidth * r; c.height = innerHeight * r;
    draw(c.getContext('2d'), STEPS[this.step][0], G.x * r, G.y * r, G.unit * r, this.flip, good ? '#8dffb0' : '#fff6e2', good ? .28 : 0);
  }
}
