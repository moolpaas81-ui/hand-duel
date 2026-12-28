// 손동작 판정 규칙. 화면이나 카메라에 의존하지 않으므로 기록한 자료로 다시 돌려 볼 수 있다.
export const RULES_VERSION = 'r5';
export const RULES = {
  shapeFrames: 2,      // 같은 손 모양이 이만큼 이어지면 확정
  shapeLostMs: 250,    // 흐려져서 놓쳐도 이 시간까지는 직전 모양 유지
  attackHoldMs: 140,   // 손바닥을 이만큼 멈춰 보이면 기본 공격
  attackStill: 0.06,   // 그동안 옆 이동 한도(화면 폭 비율)
  attackRepeatMs: 1300,
  swipeMs: 450, swipeDist: 0.2, // 이 시간 안에 화면 폭 1/5 이상 (폰에서 한 번도 안 잡혀 너그럽게)
  guardMs: 1000,       // 주먹을 이만큼 유지하면 방어막 확정
  counterGapMs: 350,   // 주먹이 풀리고 손바닥이 보이기까지 허용 시간
  specialMs: 250, specialStill: 0.06,
  quickMs: 190,        // 손가락 하나
  meleeMs: 230,         // 손가락 셋
  flickerMs: 250,      // 다른 모양이 잠깐 끼었다가 돌아오면 같은 동작으로 이어 본다
  liftMs: 700, liftDist: 0.14,   // 화면 높이 비율
  comboMs: 110, comboGapMs: 600, // 손가락 하나를 펴고 이 시간 안에 셋을 펴면 연속기. 셋을 유지하는 시간은 육탄전보다 짧다
  comboLeadMs: 110,    // 하나를 이만큼은 펴고 있어야 한다. 셋을 펴다가 하나가 스친 것은 육탄전으로 둔다
  vAfterOneMs: 400,    // 하나에서 셋으로 펴는 도중 스치는 브이를 필살기로 보지 않게 더 기다린다
  cooldownMs: 350,
  switchMs: 700,       // 막 시작한 기본 공격을 휘두르기로, 필살기를 올리기로 바꿀 수 있는 시간
};
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** [검지, 중지, 약지, 새끼, 엄지→새끼 쪽, 엄지→약지 쪽]
 *  앞의 넷은 손끝이 가운데 마디보다 손목에서 얼마나 먼지(펴면 1보다 크다), 뒤의 둘은 엄지 끝이 손바닥에서 떨어진 정도다. */
export function handFeatures(w) {
  const palm = dist(w[5], w[17]);
  return [...[8, 12, 16, 20].map(tip => dist(w[tip], w[0]) / dist(w[tip - 2], w[0])), dist(w[4], w[17]) / palm, dist(w[4], w[13]) / palm];
}
// 경계값은 실제 손 사진과 합성 손 사진 약 500장에서 정했다. 편 손가락은 대부분 1.27 이상, 접은 손가락은 대부분 1.2 이하였다.
export function shapeOf([i, m, r, p, t17, t13]) {
  const up = [i, m, r, p].map(v => v > 1.25).join();
  if (up === 'true,true,true,true') return 'palm';
  if (up === 'false,false,false,false') return 'fist';
  if (up === 'true,false,false,false') return 'one';
  if (up === 'true,true,true,false') return 'three';
  // 엄지까지 세 개로 세는 사람을 받아 주되, 엄지가 조금 벌어진 브이는 브이로 둔다.
  if (up === 'true,true,false,false') return t17 >= 1.7 && t13 >= 1.35 ? 'three' : 'v';
  return null;
}
export class GestureJudge {
  constructor(rules = RULES) { this.r = rules; this.aspect = 4 / 3; this.reset(); }
  reset() {
    this.buf = []; this.shape = null; this.cand = null; this.candN = 0; this.seenT = -1e9;
    this.start = 0; this.fired = null; this.firedT = -1e9; this.fist = null; this.prev = null; this.one = null;
  }
  /** f: {t, shape, x, y}. 손이 안 보이면 shape=null, x=null. 발동한 기술 이름이나 null을 돌려준다. */
  push(f) {
    const r = this.r, t = f.t;
    if (f.x != null) this.buf.push(f);
    while (this.buf.length && t - this.buf[0].t > 1000) this.buf.shift();
    if (f.shape) {
      if (f.shape === this.cand) this.candN++; else { this.cand = f.shape; this.candN = 1; this.candT = t; }
      if (f.shape === this.shape) this.seenT = t;
      else if (this.candN >= r.shapeFrames) this.change(f.shape, t);
    } else this.cand = null;
    if (this.shape && t - this.seenT > r.shapeLostMs) this.change(null, t);
    return this.judge(t);
  }
  change(shape, t) {
    if (this.shape === 'fist') this.fist = { end: this.seenT, held: this.seenT - this.start, used: !!this.fired };
    if (this.shape === 'one' && (this.fired || this.seenT - this.start >= this.r.comboLeadMs)) this.one = { end: this.seenT }; else if (this.shape === 'palm') this.one = null;
    const was = this.prev;
    if (this.shape) this.prev = { shape: this.shape, start: this.start, fired: this.fired, end: this.seenT };
    const back = shape && was?.shape === shape && this.candT - was.end <= this.r.flickerMs;
    this.start = back ? was.start : shape ? this.candT : t; this.fired = back ? was.fired : null;
    this.shape = shape; this.seenT = t;
  }
  since(ms, t) { const from = Math.max(t - ms, this.start); return this.buf.filter(b => b.t >= from); }
  /** 멈춤을 볼 때는 인식이 느려도 적어도 두 번은 견준다. */
  still(ms, t) { const s = this.since(ms, t); return s.length > 1 ? s : this.buf.filter(b => b.t >= this.start).slice(-2); }
  fire(name, t) { this.fired = name; this.firedT = t; if (name !== 'attack' && name !== 'special') this.buf = this.buf.slice(-1); return name; }
  judge(t) {
    if (this.shape && this.seenT !== t) return null; // 지금 보이는 모양으로만 발동한다. 스친 모양이 놓침 허용 시간 동안 자라나 발동하지 않게 한다
    const r = this.r, held = t - this.start, cool = t - this.firedT < r.cooldownMs;
    if (this.shape === 'fist') return !this.fired && held >= r.guardMs ? this.fire('guard', t) : null;
    if (this.shape === 'palm') {
      const k = this.fist;
      if (k && !this.fired) {
        this.fist = null;
        if (!k.used && k.held < r.guardMs && this.start - k.end <= r.counterGapMs) return this.fire('counter', t);
      }
      if (this.fired !== 'attack' && t - this.firedT < 250) return null; // 기본 공격은 바로 휘두르기로 이어질 수 있다
      const s = this.since(r.swipeMs, t), a = s[0], b = s.at(-1);
      if (s.length > 1) {
        const dx = Math.abs(b.x - a.x);
        if (dx >= r.swipeDist && dx * this.aspect > 1.5 * Math.abs(b.y - a.y)) return this.fire('swipe', t);
      }
      if (cool) return null;
      const h = this.still(r.attackHoldMs, t).map(p => p.x);
      const again = !this.fired || t - this.firedT >= r.attackRepeatMs;
      if (again && held >= r.attackHoldMs && h.length > 1 && Math.max(...h) - Math.min(...h) <= r.attackStill) return this.fire('attack', t);
    }
    if (this.shape === 'one' && !this.fired && !cool && held >= r.quickMs) return this.fire('quick', t);
    const chain = this.one && this.start - this.one.end <= r.comboGapMs;
    if (this.shape === 'three' && !this.fired && chain) { if (held < r.comboMs) return null; this.one = null; return this.fire('combo', t); }
    if (this.shape === 'three' && !this.fired && !cool && held >= r.meleeMs) return this.fire('melee', t);
    const turn = this.fired === 'special' && t - this.firedT < r.switchMs;
    if (this.shape === 'v' && (turn || !this.fired && !cool)) {
      const s = this.since(r.liftMs, t), b = s.at(-1);
      if (held >= 200 && s.length > 1 && Math.max(...s.map(p => p.y)) - b.y >= r.liftDist) return this.fire('lift', t);
      if (turn) return null;
      const h = this.still(r.specialMs, t), xs = h.map(p => p.x), ys = h.map(p => p.y);
      const still = Math.max(...xs) - Math.min(...xs) <= r.specialStill && Math.max(...ys) - Math.min(...ys) <= r.specialStill;
      if (held >= (chain && this.start - this.one.end < 250 ? r.vAfterOneMs : r.specialMs) && h.length > 1 && still) return this.fire('special', t);
    }
    return null;
  }
}
