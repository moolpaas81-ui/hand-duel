// 대결 규칙. 화면이나 카메라에 의존하지 않고, 무대 시간(S.t)으로만 움직인다.
// 배율, 시간, 피해량, 공격 간격은 여기서 조정한다.
import { moves } from './moves.js';
import { Prowl } from './prowl.js';
import { MAGIC } from './fighter.js';
import { play, duck } from './sound.js';
export const RULE = {
  hp: 100, time: 60, base: 6,             // 기본 공격 한 번의 피해
  power: { attack: 1, swipe: 1, quick: .4, melee: 1.5, counter: 2, special: 4, lift: 2, combo: 3 }, // 속공 40%, 육탄전 1.5배, 반격 2배
  gaugeStart: 50, gaugeHit: 12, gaugeQuick: 5, gaugeV: 8, gaugeBlock: 15, // 기. 맞히거나 막을 때 찬다
  guardOn: .08, guardMax: 2, guardLinger: .25, guardRest: 1, riposte: 1, meleeRest: 5, comboRest: 8, comboStun: 2.3, chainGap: 1.6, quickEvery: .8, stun: 3, armorTime: 8, armorLeak: .15, armorOpen: 1.5,
  foe: { toss: 12, smash: 10, scatter: 12, roar: 22 }, gap: [1.7, 2.9],
};
// 기술별로 맞는 순간(초)과 피해 비율, 다음 기술로 넘어갈 수 있는 순간
export const TIMES = {
  sera: { attack: [[[1.18, 1]], 1.25], swipe: [[[.52, 1]], .85], quick: [[[.28, 1]], .5], melee: [[[.42, .25], [.80, .3], [1.24, .45]], 2.02], counter: [[[.58, 1]], 1.1], special: [[[1.2, .15], [1.5, .15], [1.8, .15], [2.18, .55]], 2.8], lift: [[[.52, .6], [1.88, .4]], 2.2], combo: [[[.32, .08], [.52, .08], [.80, .1], [1.01, .12], [1.22, .08], [1.38, .08], [1.54, .1], [2.16, .36]], 2.75] },
  ryu: { attack: [[[.74, 1]], .85], swipe: [[[.74, 1]], .85], quick: [[[.27, 1]], .5], melee: [[[.64, .4], [1.05, .3], [1.30, .3]], 2.1], counter: [[[.48, 1]], 1.0], special: [[[2.40, 1]], 3.3], lift: [[[.54, .6], [1.88, .4]], 2.2], combo: [[[.28, .1], [.40, .06], [.62, .12], [.97, .12], [1.27, .08], [1.46, .08], [1.64, .08], [2.02, .36]], 2.75] } };
// 준비 동작을 빨리 감는 배율과 구간(초). 맞는 순간부터는 원래 속도다.
const RUSH = { sera: { attack: [2.3, 1.18], swipe: [1.6, .52], quick: [1.3, .28], melee: [1.45, .42], counter: [1.2, .58], special: [1.6, 1.1], lift: [1.4, .52], combo: [1.4, .32] }, ryu: { attack: [2, .74], swipe: [2, .74], quick: [1.3, .27], melee: [1.4, .64], counter: [1.2, .48], special: [1.45, 1.4], lift: [1.4, .54], combo: [1.3, .28] } };
export const CALL = { attack: 'cast', swipe: 'swipe', quick: 'quick', melee: 'melee', counter: 'riposte', special: 'special', lift: 'lift', combo: 'combo' };
export const FOE = { toss: ['바위 던지기', '{fist} 막고 바로 {palm} 펴기'], smash: ['연속 내려찍기', '{fist} 두 번 막을 때까지'], scatter: ['돌 파편', '{palm} 옆으로 휘둘러 쳐내기'], roar: ['기 모으기', '{palm} 공격해서 끊기'], armor: ['바위 갑옷', '{three} 세 개로 깨기'] };

export class Battle {
  /** say(종류, 내용): 화면에 알릴 일 */
  constructor(S, kind, say) { this.S = S; S.sfx = play; S.duck = duck; this.kind = kind; this.style = MAGIC.has(kind) ? 'sera' : 'ryu'; this.say = say; S.cast(kind); this.M = moves(S, kind); this.prowl = new Prowl(S); this.M.halt(); const foe = S.foe; foe.play0 ||= foe.play.bind(foe); foe.play = (n, o) => this.busyFoe && /^(hit|hit2|burst|stagger|blown|launch|crash)$/.test(n) ? 0 : foe.play0(n, o); this.state = 'idle'; this.fresh(); }
  fresh() {
    Object.assign(this, { hp: RULE.hp, foeHp: RULE.hp, gauge: RULE.gaugeStart, left: RULE.time, busyFoe: null, stunned: 0, openTo: 0, moveEnd: -9, move: null, guardFrom: null, guardRest: -9, blocked: -9, meleeAt: -99, comboAt: -99, chain: 0, chainAt: -9, quickAt: -9, gathered: -9, fistEnd: -9, nextFoe: 0, lastFoe: '', lastMove: '', wait: null, cracked: 0, armorEnd: 0, fist: null, stats: { block: 0, hurt: 0, riposte: 0 } });
  }
  start() { this.prowl.home(); this.M.halt(); this.S.cast(this.kind); this.M.halt(); this.S.foe.root.visible = true; this.fresh(); this.state = 'fight'; this.nextFoe = this.S.t + 2.2; }
  get now() { return this.S.t; }
  pan(foe) { return foe ? .35 : -.35; }

  // ── 내 기술
  /** 손동작 판정에서 온 기술. 할 수 없으면 이유를 알리고 false */
  order(k) {
    if (this.state !== 'fight') return false; const t = this.now; if (k === 'guard') return false;
    if (k === 'attack' || k === 'counter') { if (t - this.blocked < RULE.riposte) { this.blocked = -9; k = 'counter'; } else k = 'attack'; } // 막은 공격이 없으면 쥐었다 펴도 기본 공격
    if (k === 'lift' && this.move === 'special' && !this.landed) this.gauge = 100; // 브이를 든 채 올리면 필살기를 솟구치기로 바꾼다
    if ((k === 'special' || k === 'lift') && this.gauge < 100) { // 기가 모자라도 헛손질이 되지 않게 기를 모으고, 그것으로 가득 차면 바로 필살기가 나간다
      if (t - this.gathered < 1) return false; this.gathered = t; this.charge(RULE.gaugeV); if (this.gauge < 100) { if (!this.move && this.guardFrom == null) { this.sensed = t; this.S.runeOn = 1.4; this.S.magic = .9; } play('sense', { gain: 1.3, rate: 1.25, pan: -.35 }); this.say('note', `기를 모읍니다 (${Math.floor(this.gauge)}%)`); return false; } }
    if (k === 'combo' && t - this.comboAt < RULE.comboRest) { this.say('note', `연속기 준비까지 ${Math.ceil(RULE.comboRest - (t - this.comboAt))}초`); if (t - this.meleeAt < RULE.meleeRest) return false; k = 'melee'; } // 아직이면 육탄전으로 나간다
    if (k === 'melee' && t - this.meleeAt < RULE.meleeRest) { this.deny(`육탄전 준비까지 ${Math.ceil(RULE.meleeRest - (t - this.meleeAt))}초`); return false; }
    if (this.swap(k)) { this.moveEnd = this.S.me; }
    this.wait = { k, t }; return true;
  }
  /** 아직 맞지 않은 가벼운 기술은 다른 손동작으로 바로 바꿀 수 있다. */
  swap(k) { const m = this.move; return !!m && !this.landed && this.S.me < this.moveEnd && k !== m && !(k === 'combo' && m === 'quick') && (m === 'attack' || m === 'quick' || m === 'swipe' && k !== 'attack' && k !== 'quick' || m === 'special' && k === 'lift'); }
  /** 손 모양을 알아본 순간의 첫 반응: 발밑 마법진이 켜지고 낮은 소리가 난다. */
  sense(s) { const S = this.S; if (this.state !== 'fight' || !s || s === 'fist' || this.guardFrom != null || this.move && S.me < this.moveEnd) return; this.sensed = this.now; S.runeOn = .75; S.magic = .6; play('sense', { pan: -.35 }); }
  deny(text) { if (this.now - (this.denied || -9) < 1.2) return; this.denied = this.now; play('deny'); this.say('note', text); }
  /** 매 장면의 손 모양. 방어막은 쥐고 있는 동안만 켜진다. */
  shape(s) { const t = this.now; if (s === 'fist') this.fist ??= t; else { if (this.fist != null) this.fistEnd = t; this.fist = null; } if (s !== this.shapeNow) this.sense(s); this.shapeNow = s; }
  fire(k) {
    const S = this.S, M = this.M, [hits, end] = TIMES[this.style][k], t = this.now; this.dropGuard(true); this.stopHero(); this.move = k; this.lastMove = k; this.moveFrom = t; this.moveEnd = S.me + end; this.landed = false; this.sensed = null; S.hurry(...RUSH[this.style][k]); if (k === 'melee' || k === 'combo') this.meleeAt = t; if (k === 'combo') this.comboAt = t; if (k === 'special' || k === 'lift') this.gauge = 0; if (k === 'quick') this.quickAt = t; if (k === 'counter') this.stats.riposte++;
    S.as('hero', () => { if (k !== 'quick') S.at(hits[0][0] - .06, () => this.open(k)); M[CALL[k]](); hits.forEach(([at, part], i) => S.at(at, () => this.hit(k, part, i === hits.length - 1))); }); this.say('move', k);
  }
  /** 내 기술만 멈춘다. 골렘의 공격은 그대로 이어진다. */
  stopHero() { const S = this.S, h = S.hero; S.cancel('hero', this.landed); /* 이미 맞은 기술의 이펙트는 끝까지 보여 준다 */ S.runeOn = S.magic = 0; S.rush = null; S.sky = 0; S.dimTo = 0; h.settle(); if (S.trail) S.trail.want = 0; if (S.tiger) S.tiger.visible = false; }
  /** 닿기 직전에 골렘의 기 모으기나 공격을 끊어, 맞는 순간의 몸짓이 제대로 나오게 한다. */
  open(k) { if (this.state !== 'fight') return; if (this.busyFoe === 'roar') this.breakFoe(1.2); if (k === 'special' || k === 'lift') this.breakFoe(k === 'lift' ? RULE.stun : .8); if (k === 'combo') this.breakFoe(RULE.comboStun); }
  hit(k, part, last) {
    if (this.state !== 'fight') return; this.landed = true; const S = this.S, t = this.now, n = RULE.power[k] * RULE.base * part; if (k === 'swipe') this.swept = t;
    if (this.busyFoe === 'roar' && k !== 'quick') this.breakFoe(1.2); if (k === 'special' || k === 'lift') this.breakFoe(k === 'lift' ? RULE.stun : .8);
    this.chain = t - this.chainAt < RULE.chainGap ? this.chain + 1 : 1; this.chainAt = t; this.say('chain', this.chain); const real = this.soak(k, n, last, t);
    this.foeHp = Math.max(0, this.foeHp - real); if (last) this.charge(k === 'quick' ? RULE.gaugeQuick : RULE.gaugeHit); this.say('foe', real); this.crumble(); if (this.foeHp <= 0) this.win();
  }
  /** 상대가 버티는 만큼 피해를 줄인다. */
  soak(k, n, last, t) {
    const S = this.S, had = this.armor; if (had && (k === 'melee' || k === 'combo')) { this.armor = false; S.armor = []; this.openTo = t + RULE.armorOpen; this.stunned = Math.max(this.stunned, t + RULE.armorOpen); play('shatter', { pan: .3 }); this.say('note', '갑옷을 깼습니다!'); }
    const real = this.armor ? n * RULE.armorLeak : n * (t < this.openTo && !had ? 1.3 : 1); if (this.armor && last) this.deny('바위 갑옷! 손가락 세 개로 깨세요'); return real;
  }
  charge(n) { const was = this.gauge; this.gauge = Math.min(100, was + n); if (was < 100 && this.gauge >= 100) { play('ready'); } }
  crumble() { const p = this.foeHp; const n = p <= 40 ? 2 : p <= 70 ? 1 : 0; if (n <= this.cracked || p <= 0) return; this.cracked = n; const S = this.S, M = this.M; S.as(null, () => { const c = M.chest(); M.chips(c, 16, 3.6, .12, 1); M.crack(M.feet(S.foe), n === 2 ? 1.9 : 1.4, '#ff3a08', 5); M.puff(c, 8, '#6b6068', .5, 1.2); }); play('shatter', { gain: .7, pan: .35 }); }

  // ── 방어
  tickGuard(t) {
    const held = this.fist != null && t - this.fist >= RULE.guardOn;
    if (this.guardFrom == null) { if (held && t >= this.guardRest && (this.S.me >= this.moveEnd || this.swap('guard'))) { this.stopHero(); this.move = null; this.moveEnd = this.S.me; this.guardFrom = t; this.guardId = this.S.as('hero', () => this.M.guardStart()); play('shield', { pan: -.35 }); this.say('move', 'guard'); } }
    else if (!held && t - this.fistEnd > RULE.guardLinger || t - this.guardFrom > RULE.guardMax) { const over = held; this.dropGuard(); if (over) { this.guardRest = t + RULE.guardRest; this.fist = t + RULE.guardRest; } }
  }
  dropGuard(quiet) { if (this.guardFrom == null) return; this.guardFrom = null; this.M.guardEnd(this.guardId, quiet); this.S.shield.on = false; }
  /** 골렘의 공격이 닿는 순간. leak: 막았을 때 새는 비율 */
  take(n, at, leak = 0) {
    if (this.state !== 'fight') return true; const S = this.S, M = this.M;
    if (this.guardFrom != null) { S.as(null, () => M.absorb(at)); this.blocked = this.now; this.stats.block++; this.charge(RULE.gaugeBlock); if (leak) this.wound(n * leak); this.say('block', leak); return true; }
    if (this.move && this.S.me < this.moveEnd && this.move === 'melee') { this.stopHero(); this.moveEnd = this.S.me + .4; } const h = S.hero, busy = this.move && this.S.me < this.moveEnd; if (busy) h.play = () => 0; S.as(null, () => M.smitten(at, n > 11 ? 3 : 2)); if (busy) delete h.play; this.wound(n); return true;
  }
  wound(n) { this.hp = Math.max(0, this.hp - n); this.stats.hurt += n; this.chain = 0; this.say('me', n); if (this.hp <= 0) this.lose(); }

  // ── 골렘
  pick() {
    const list = ['toss', 'toss', 'smash', 'scatter', 'roar']; if (this.foeHp < 80 && !this.armor && this.now - this.armorEnd > 9) list.push('armor', 'armor'); let k; do k = list[Math.random() * list.length | 0]; while (k === this.lastFoe); return k;
  }
  act(k) {
    const S = this.S, M = this.M, R = RULE.foe, at = (d, f) => S.at(d, f), chest = () => S.hero.at('J_Bip_C_Chest'); this.busyFoe = this.lastFoe = k; S.foeBusy = true; this.say('warn', k); play('warn', { pan: .35 });
    S.as('foe', () => { // 어떤 공격이든 닿기 1초 이상 전에 예고한다
      if (k === 'toss') { at(.25, () => { M.toss(q => this.take(R.toss, q)); }); at(1.35, () => play('throw', { pan: .2 })); at(2.4, () => this.rest()); }
      if (k === 'smash') { at(.5, () => M.smash()); for (const d of [1.24, 2.29]) at(d, () => { this.take(R.smash, chest()); }); at(3.2, () => this.rest()); }
      if (k === 'scatter') { const t0 = this.now; at(.3, () => M.scatter()); at(.7, () => play('scatter', { pan: .35 })); at(1.38, () => play('throw', { pan: .2 })); at(1.68, () => { if ((this.swept || -9) > t0 || this.move === 'swipe' && this.moveFrom > t0) { this.charge(RULE.gaugeBlock); M.impact(chest(), 2, { colors: ['#3f8cff', '#d6f4ff'], ember: ['#9fe8ff', '#ffffff'], dry: true, sound: 'block', gain: .8, pan: -.3 }); this.say('note', '파편을 쳐냈습니다!'); } else this.take(R.scatter, chest(), .5); }); at(2.5, () => this.rest()); }
      if (k === 'roar') { at(.1, () => M.roar()); at(1.9, () => play('golem', { pan: .35 })); at(2.6, () => this.take(R.roar, chest(), .5)); at(4.2, () => this.rest()); }
      if (k === 'armor') { at(.2, () => { M.armor(); play('armor', { pan: .35 }); }); at(.9, () => { this.armor = true; }); at(2.3, () => this.rest()); at(2.3 + RULE.armorTime, () => { if (this.armor) { this.armor = false; this.armorEnd = this.now; M.shatter(); play('shatter', { gain: .5 }); } }); }
    });
  }
  rest() { this.busyFoe = null; this.S.foeBusy = false; const [a, b] = RULE.gap, k = .7 + .3 * this.foeHp / RULE.hp; this.nextFoe = this.now + (a + Math.random() * (b - a)) * k; }
  breakFoe(time) { const S = this.S; if (this.busyFoe) { const r = S.rock; if (r?.held && r.on && !this.armor) { r.held = null; r.life = 1.2; } if (this.busyFoe !== 'armor' || !this.armor) { S.cancel('foe'); S.foe.settle(); } this.busyFoe = null; S.foeBusy = false; S.fire = 1; } this.stunned = Math.max(this.stunned, this.now + time); this.nextFoe = Math.max(this.nextFoe, this.stunned + .8); }

  tick() {
    const S = this.S;
    const t = this.now; if (this.state !== 'fight') { this.was = t; return; } const dt = Math.min(.2, t - (this.was ?? t)); this.was = t; this.roam(t, dt); if (this.paused) { this.nextFoe += dt; if (!this.busyFoe) return; } else this.left = Math.max(0, this.left - dt);
    this.tickGuard(t); if (this.guardFrom != null && this.fist != null && this.wait?.k !== 'counter') this.wait = null; // 주먹을 푼 뒤의 기술은 방어막을 걷고 바로 나간다
    if (this.shapeNow === 'one' && !this.wait && t - this.quickAt > RULE.quickEvery && t - this.quickAt < 1.5 && this.S.me >= this.moveEnd) this.wait = { k: 'quick', t }; // 손가락 하나는 펴고 있는 동안 이어서 쏜다
    if (this.wait?.k === 'combo' && this.move === 'quick' && this.landed) this.moveEnd = Math.min(this.moveEnd, this.S.me); // 속공이 첫 타가 되고, 맞자마자 연속기로 이어진다
    if (this.wait && this.S.me >= this.moveEnd) { const w = this.wait; this.wait = null; if (t - w.t < 1.3) this.fire(w.k); } if (this.move && this.S.me >= this.moveEnd) this.move = null; if (this.sensed != null && !this.move && t - this.sensed > .7) { this.sensed = null; S.runeOn = S.magic = 0; }
    if (!this.paused && !this.busyFoe && t >= this.nextFoe && t >= this.stunned && S.foe.root.position.y < .05) this.act(this.pick()); if (this.left <= 0 && this.state === 'fight') this.over(this.foeHp < this.hp - .5 ? 'win' : this.hp < this.foeHp - .5 ? 'lose' : 'draw');
  }
  /** 기술 사이의 발놀림. 골렘이 공격하는 동안에는 짧은 걸음만 한다. */
  roam(t, dt) { const S = this.S, h = S.hero, idle = !this.move && this.guardFrom == null && !this.wait && this.fist == null && h.slide === 0 && h.hop === 0; this.prowl.tick(dt, { hero: idle, foe: !this.busyFoe && !S.foeBusy && t >= this.stunned && S.foe.hop === 0 && S.foe.slide === 0 && !S.fx.some(f => f.owner === 'air') }, !this.busyFoe && !this.shapeNow); }
  // ── 끝
  win() { this.state = 'end'; this.dropGuard(true); this.S.cancel('foe'); this.S.foe.settle(); this.S.foeBusy = false; const r = this.S.rock; if (r?.held) r.held = null; if (this.armor) { this.armor = false; this.M.shatter(); } this.busyFoe = null; this.S.as('end', () => { this.M.kill(); play('shatter', { pan: .2 }); }); this.pose('win', 1.6); }
  lose() { this.state = 'end'; const h = this.S.hero; this.dropGuard(true); this.S.cancel('hero'); this.stopHero(); this.S.as('end', () => { this.S.slow = 1; h.base = 'idle'; h.play('death', { fade: .06, hold: true }); this.S.at(1, () => { this.M.roar(); play('golem'); }); }); this.finish('lose', 2.4); }
  over(r) { this.state = 'end'; this.S.cancel('foe'); this.S.foe.settle(); this.S.foeBusy = false; this.busyFoe = null; this.dropGuard(true); if (r === 'win') this.pose('win', .4); else this.finish(r, .6); }
  pose(r, d) { const h = this.S.hero; this.S.as('end', () => this.S.at(d, () => { this.stopHero(); h.base = 'win'; h.play('win', { fade: .35, hold: true }); Object.assign(h.want, { joy: .7, angry: 0 }); this.S.runeOn = .8; this.S.magic = .7; })); this.finish(r, d + .5); }
  finish(r, d) { this.S.as('end', () => this.S.at(d, () => { play(r === 'win' ? 'win' : 'lose'); this.say('end', r); })); }
}
