import { Vector3 } from './lib/three.module.js';
import { ARStage, GLOW } from './arstage.js';
import { HOME } from './stage.js';
import { MAGIC } from './fighter.js';
import { Floor, shrink } from './floor.js';
import { Battle, FOE, RULE } from './battle.js';
import { Duel, ANSWER } from './duel.js';
import * as snd from './sound.js';
import * as ui from './hud.js';
import * as rec from './record.js';
import { Drill } from './drill.js';
import { obstacle, openOutside, copyAddress, cameraHelp } from './guide.js';
import { GestureJudge, handFeatures, shapeOf, RULES_VERSION } from './rules.js';
const $ = id => document.getElementById(id), sleep = ms => new Promise(r => setTimeout(r, ms)), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), median = a => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0;
// 판정 이름 → 기술
const SKILLS = [['attack', 'cast', '손바닥 내밀기', '청류탄', '내려 베기'], ['swipe', 'swipe', '손바닥 휘두르기', '물결 베기', '검기 날리기'], ['quick', 'quick', '손가락 하나', '속공', '찌르기'], ['melee', 'melee', '손가락 세 개', '육탄전', '날아 베기'], ['combo', 'combo', '손가락 하나에 이어 셋', '청류 연무', '흑영 난무'], ['guard', 'guard', '주먹 1초 유지', '방어막', '칼 막기'], ['counter', 'counter', '주먹 쥐었다 펴기', '반격', '되받아 베기'], ['special', 'special', '브이 멈추기', '필살기', '흑호 승천'], ['lift', 'lift', '브이 올리기', '솟구치기', '올려 베기']];
// 새 주인공의 기술 이름. 고유 기술 하나와 필살기는 이름처럼 따로 움직이고, 나머지는 그 사람 색으로 쓴다.
const NAMES = {
  w2: { swipe: '서리 검기', melee: '쌍아 연참', combo: '설영 난무', special: '설랑 질주' }, m1: { swipe: '진홍 검기', combo: '홍염 난무', counter: '철벽 되치기', special: '주작 강림' }, m2: { swipe: '일필휘지', combo: '묵영 난무', special: '묵룡 승천' },
  s1: { attack: '공식 전개', swipe: '빛살 베기', combo: '연쇄 증명', special: '만권의 서' }, s2: { attack: '음파탄', swipe: '음파 베기', combo: '비트 러시', special: '베이스 드롭' }, g1: { attack: '바람 구슬', swipe: '꽃바람', combo: '바람 연무', special: '백화 난무' }, g2: { attack: '연꽃 구슬', swipe: '꽃물결', combo: '연화 연무', guard: '연꽃 방패', counter: '꽃잎 반격', special: '만월 부채춤' },
};
const nameOf = (who, s) => NAMES[who]?.[s[0]] || s[MAGIC.has(who) ? 3 : 4];
const SHAPES = ui.SHAPES;
let kind = 'sera', foe = 'golem', picks = 0; try { const f = localStorage.getItem('foe'); if (ui.FOES[f]) foe = f; } catch {} try { const h = localStorage.getItem('hero'); if (ui.HERO[h]) kind = h; } catch {}
const S = new ARStage($('stage')), video = $('cam'), floor = new Floor(video), judge = new GestureJudge(), back = $('back').getContext('2d', { alpha: false }), hand = $('hand').getContext('2d');
let B, stream, running = false, spot = null, latest = null, log = null, lock;

// ── 처음 화면: 표지, 고르기, 손동작 보기 ──
const PAGES = ['home', 'choose', 'guide'], page = id => { for (const k of PAGES) $(k).hidden = k !== id; if (id) { $(id).scrollTop = 0; if (id !== 'choose') say(''); } };
$('enter').onclick = () => { page('choose'); snd.wakeSound(); loadHands().catch(() => {}); loadStage().catch(() => {}); }; // 고르는 동안 미리 받는다
 $('learn').onclick = () => page('guide'); for (const b of document.querySelectorAll('.back')) b.onclick = () => page('home'); $('privacy').innerHTML = rec.privacy;
/** 느린 폰: 카메라와 손 인식에 넣는 그림을 줄이고 그래픽도 낮춘다. 기종이 아니라 잰 속도로 정한다. */
const gear = { lite: false, slow: 0 };
function lighten() { if (gear.lite) return; gear.lite = true; floor.big = 640; if (S.gl) S.quality(0); stream?.getVideoTracks()[0]?.applyConstraints({ width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } }).catch(() => {}); if (log) log.lite = Math.round((Date.now() - log.started) / 1000); }
/** 나와 상대를 정하고 대결을 새로 만든다. 같은 캐릭터끼리도 붙을 수 있다. */
let built = false, stagePart = 0, onstage = () => {};
const missing = (k, f) => [...new Set([k, f])].filter(w => w !== 'golem' && !S.heroes[w]);
async function choose(k, f) {
  const my = ++picks, lack = running ? missing(k, f) : []; if (lack.length) { $('what').textContent = `${lack.map(w => ui.HERO[w][0]).join(', ')} 받는 중`; $('bar').style.width = '60%'; $('load').hidden = false; try { for (const w of lack) await S.need(w); await S.gl.compileAsync?.(S.scene, S.cam); } catch { if (my === picks) tip('캐릭터를 받지 못했습니다. 다시 골라 주세요.', true); return; } finally { if (my === picks) $('load').hidden = true; } if (my !== picks || !running) return; }
  kind = k; foe = f; try { localStorage.setItem('hero', k); localStorage.setItem('foe', f); } catch {} ui.dress(k, f, GLOW[k], SKILLS.map(s => [s[0], nameOf(k, s), s[2]])); if (built && !missing(k, f).length) { if (f === 'golem') { S.versus(f, k); B = new Battle(S, k, tell); } else B = new Duel(S, k, tell, f); if (spot) begin(); } }
$('who').onclick = e => { const w = e.target.closest('button')?.dataset.w; if (w) pick(w); };
const pick = w => ui.role === 'me' ? choose(w, foe) : choose(kind, w);
for (const b of document.querySelectorAll('.role button')) b.onclick = () => ui.pickFor(b.dataset.r);
$('swap').onclick = () => { $('pick').hidden = !$('pick').hidden; };
$('faces').onclick = e => { const w = e.target.closest('button')?.dataset.w; if (!w) return; $('pick').hidden = true; if (w !== (ui.role === 'me' ? kind : foe)) pick(w); };
const say = t => { $('status').textContent = t; }, tip = (t, warn) => { if ($('tip').textContent !== t) $('tip').textContent = t; $('tip').className = warn ? 'warn' : ''; };

// ── 카메라와 손 인식 ──
async function openCamera() {
  stream?.getTracks().forEach(t => t.stop()); if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NoCameraApi' });
  stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: gear.lite ? 640 : 960 }, height: { ideal: gear.lite ? 480 : 720 }, frameRate: { ideal: 30 } } }); video.srcObject = stream; await video.play();
}
/** GPU 방식이 손을 못 찾은 폰은 2주 동안 기억해 처음부터 CPU 방식으로 연다. */
const WAY = 'hand-duel-way', slowWay = () => { try { return Date.now() - (+localStorage.getItem(WAY) || 0) < 12096e5; } catch { return false; } };
let way = null, onload = () => {}; function learn(info) { way = info; try { if (info.way === 'CPU' && /^GPU/.test(info.why) && !slowWay()) localStorage.setItem(WAY, Date.now()); } catch {} if (log) log.way = info; }
let worker, loading, handBusy = false, handT = 0, handSent = 0, queued = null;
const loadHands = () => loading ||= new Promise((ok, no) => { worker = new Worker(new URL('recognizer.worker.js' + (slowWay() ? '?way=CPU' : ''), import.meta.url)); worker.onerror = e => no(new Error('손 인식기를 시작하지 못함 ' + (e.message || ''))); worker.onmessage = ({ data }) => { if (data.type === 'ready') { learn(data.info); if (way.speed[way.way] > 60) lighten(); ok(); } else if (data.type === 'load') onload(data.part); else if (data.type === 'error') no(new Error(data.message)); else { handBusy = false; if (data.info) learn(data.info); if (queued) { const q = queued; queued = null; sendHand(q); } onHand(data); } }; }).catch(e => { loading = null; worker?.terminate(); throw e; });
function sendHand(q) { handBusy = true; handSent = performance.now(); handT = Math.max(handT + 1, Math.round(q.t)); worker.postMessage({ frame: q.b, t: handT }, [q.b]); }
/** 카메라 장면이 들어오는 즉시, 바닥 추적을 기다리지 않고 손 인식에 넘긴다. 바쁘면 가장 새 장면 하나만 들고 있다가 끝나자마자 보낸다. */
floor.onraw = async (frame, t) => {
  const now = performance.now(), gap = handGap(now); if (!gap || now - handAsked < gap - 8) return; handAsked = now;
  try { const k = Math.min(1, (gear.lite ? 288 : 480) / Math.max(frame.width, frame.height)), b = await shrink(frame, Math.round(frame.width * k), Math.round(frame.height * k)); if (!running) return b.close(); if (handBusy && performance.now() - handSent < 3000) { queued?.b.close(); queued = { b, t }; } else sendHand({ b, t }); } catch {}
};
/** 손 인식 간격(ms). 0이면 쉰다. 손 모양이 바뀌는 중에는 쉬지 않고, 한 모양을 가만히 유지하거나 손이 없을 때만 띄엄띄엄 본다. */
let handAsked = 0, restSince = 0;
function handGap(now) {
  if (!spot) return 0; if (drill.on) return 1; if (B && B.state !== 'fight' && !counting) return 400; if (now - handSeen > 1200) return B?.paused ? 150 : 95; if (B?.landed && B.move && B.moveEnd - S.me > 1.9 && judge.shape !== 'fist') return 100; // 큰 기술이 맞은 뒤 끝나기 한참 전: 이때의 손동작은 어차피 받지 않는다
  const still = judge.shape && Math.hypot(...drift) < .00025; if (!still) restSince = now; return now - restSince > 500 ? 66 : 1;
}
function onHand(d) {
  if (!running) return; const big = q => Math.hypot((q[0].x - q[9].x) * S.vw, (q[0].y - q[9].y) * S.vh) > .09 * Math.max(S.vw, S.vh); // 멀리 있는 다른 사람의 손이나 작은 무늬는 손으로 보지 않는다
  const p = d.points && big(d.points) ? d.points : null, shape = p && d.world ? shapeOf(handFeatures(d.world)) : null; judge.aspect = S.vw / S.vh || 4 / 3; track(p, d.t); latest = p; meter.hands++; const was = judge.shape; meter.ms.push(d.ms);
  if (p) { const xs = p.map(q => q.x), ys = p.map(q => q.y), pad = .05 + .12 * (Math.max(...ys) - Math.min(...ys)); floor.mask = [[Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, 1.1]]; } else floor.mask = []; // 손과 팔은 바닥 무늬로 쓰지 않는다
  const fired = judge.push({ t: d.t, shape, x: p ? (p[0].x + p[9].x) / 2 : null, y: p ? (p[0].y + p[9].y) / 2 : null });
  if (p) handSeen = performance.now(); ui.seen(p, judge.shape); if (drill.on) { const [k, x, y] = cover(S.vw, S.vh); drill.feed(d.points && d.points.map(q => [q.x * S.vw * k + x, q.y * S.vh * k + y]), d.points && d.world ? shapeOf(handFeatures(d.world)) : null); return; } B?.shape(judge.shape); if (judge.shape && judge.shape !== was) senseT = performance.now(); if (fired) { if (log) { log.react.push([fired, Math.round(d.t - judge.start), Math.round(performance.now() - d.t)]); log.react = log.react.slice(-60); } order(fired); }
}

/** 손의 속도. 인식이 끝날 때 손은 이미 움직여 있으므로, 선을 그만큼 앞당겨 그린다. */
let senseT = 0, drift = [0, 0], prior = null;
function track(p, t) { const c = p && [(p[0].x + p[9].x) / 2, (p[0].y + p[9].y) / 2]; if (c && prior && t > prior.t && t - prior.t < 200) { const d = t - prior.t; drift = c.map((v, i) => { const q = (v - prior.c[i]) / d; return drift[i] * .4 + (Math.abs(q) < .00012 ? 0 : q) * .6; }); } else drift = [0, 0]; prior = c && { c, t }; }

// ── 대결
let handSeen = 0, counting = 0, drilled = false; const drill = new Drill(n => snd.play(n < 2 ? 'sense' : 'ready'));
function order(k) { if (log) { log.fired[k] = (log.fired[k] || 0) + 1; log.total++; } if (spot && !counting) B?.order(k); }
const skillName = k => { const s = SKILLS.find(s => s[0] === k); return s && nameOf(kind, s); };
function tell(what, v) {
  if (what === 'warn') ui.warn(foe === 'golem' ? FOE[v] : [v === 'guard' ? '방어 자세' : nameOf(foe, SKILLS.find(s => s[0] === v)), ANSWER[v]]); else if (what === 'chain') ui.chain(v); else if (what === 'note') ui.note(v);
  else if (what === 'foe' || what === 'me') ui.hurt(what === 'me'); else if (what === 'block') ui.note(v ? '절반만 막았습니다' : '{palm} 막았습니다! 지금 펴면 반격', 1000); else if (what === 'end') result(v);
}
function hud() { if (B && ui.bars(B.hp / RULE.hp, B.foeHp / RULE.hp, B.gauge / 100, B.left, B.state === 'fight', B.foeGauge == null ? null : B.foeGauge / 100)) snd.play('tick'); }
begin.n = 0;
async function begin() { // 3초를 센 뒤 시작한다
  const my = counting = ++begin.n; $('result').hidden = true; ui.clear(); B.start(); B.state = 'idle'; snd.bgm(true);
  if (!drilled) { $('play').classList.add('drilling'); const skipped = await new Promise(done => drill.start(done)); $('play').classList.remove('drilling'); if (my !== counting || !spot || !running) return; drilled = true; judge.reset(); if (log) log.drill = [skipped ? 0 : 1, Math.round((Date.now() - log.started) / 1000)]; aim.hold = 0; }
  for (const n of ['3', '2', '1']) { ui.title(n, 'count', 700); snd.play('tick'); await sleep(800); if (my !== counting || !spot || !running) return; }
  counting = 0; B.start(); ui.title('대결', 'count go', 900); snd.play('go'); handSeen = performance.now(); if (log) log.games++;
}
function result(r) { if (!spot) return; snd.bgm(true, .12); ui.quiet(); ui.result(r, { name: ui.FOES[foe][0], last: skillName(B.lastMove), hp: Math.round(B.hp), foe: Math.round(B.foeHp), left: Math.ceil(B.left), block: B.stats.block }); if (log) { log.results.push([r, kind, Math.round(B.hp), Math.round(B.foeHp), Math.round(B.left), B.stats.block, B.stats.riposte, foe]); save(); } }

// ── 화면: 추적이 끝난 장면과 그 자세를 한 번에 그린다 ──
let meter, last = 0, drawn = 0, lostAt = 0, seenFrame = null;
const reset = () => { meter = { t: performance.now(), frames: 0, extra: 0, hands: 0, ms: [], track: [], read: [], js: [], gpu: [], lost: 0 }; };
const cover = (w, h) => { const W = innerWidth, H = innerHeight, k = Math.max(W / w, H / h); return [k, (W - w * k) / 2, (H - h * k) / 2]; };
floor.onframe = d => {
  if (!running) { d.frame.close(); return; } const f = d.frame; S.vw = f.width; S.vh = f.height; S.pose = d.pose;
  const [k, x, y] = cover(f.width, f.height); back.drawImage(f, x, y, f.width * k, f.height * k); seenFrame?.close(); seenFrame = f; meter.track.push(d.ms); meter.read.push(d.read || 0); if (d.pose && !d.pose.ok) { meter.lost++; if (log && !lostAt) log.lost++; lostAt ||= performance.now(); } else lostAt = 0;
  if (d.rgb && S.base) S.room(d.rgb); if (d.firm != null) aim.firm = aim.firm == null ? d.firm : Math.round((aim.firm + d.firm) / 2); rescale(d); if (d.start && aim.pending) settle(d); paint(); drawn = performance.now();
};
function paint() {
  const now = performance.now(), dt = Math.min(.1, (now - last) / 1000); last = now; meter.frames++; const t0 = now; drawMark(); pace(now); B?.tick(); hud();
  S.calm = !lively(now); stageStep(dt, now); if (drill.on) hand.clearRect(0, 0, innerWidth, innerHeight); else { drawHand(); guide(now); } meter.js.push(performance.now() - t0);
}
/** 무대만 한 걸음 그린다. 흔들림과 순간 확대는 카메라 영상까지 한꺼번에 움직여 격투장이 바닥에서 떨어지지 않는다. */
function stageStep(dt, now) {
  if (!spot) { if (S.gl) S.gl.clear(); $('dim').style.opacity = 0; return; } S.step(dt); const q = S.shake * 4.2, z = S.zoom || 0, e = (S.dimNow || 0).toFixed(2); if (dimmed !== e) $('dim').style.opacity = dimmed = e;
  if (q > .15 || z > .002) { const p = z > .002 && S.hitAt ? tmp.copy(S.hitAt).project(S.cam) : { x: 0, y: 0 }, cx = Math.max(-.8, Math.min(.8, p.x)) * innerWidth / 2, cy = -Math.max(-.8, Math.min(.8, p.y)) * innerHeight / 2, k = 1 + z + Math.min(.02, q * .004); $('view').style.transform = `translate(${(-cx * z + Math.sin(now * .047) * q).toFixed(1)}px,${(-cy * z + Math.sin(now * .062 + 1) * q).toFixed(1)}px) scale(${k.toFixed(4)})`; } else $('view').style.transform = '';
}
let dimmed = 0; const tmp = new Vector3();
/** 카메라 영상은 1초에 30장쯤이다. 그 사이에는 같은 영상 위에서 캐릭터와 이펙트만 한 번 더 그려 동작을 부드럽게 한다. 손 인식이나 영상이 느려지면 끈다. */
const tween = { on: false, tried: 0, base: null, bad: 0, n: 0 };
function loop() {
  if (!running) return; requestAnimationFrame(loop); const now = performance.now(); if (!S.pose) return; if (now - drawn > 90) { drawn = now; paint(); return; } // 영상이 늦어도 캐릭터는 움직인다
  if (tween.on && spot && now - last > 14 && lively(now)) { const dt = Math.min(.1, (now - last) / 1000); last = now; meter.extra++; B?.tick(); S.between = true; stageStep(dt, now); S.between = false; }
}
/** 기술, 골렘의 공격, 이펙트가 움직이는 동안만 사이 그림을 그린다. 서서 기다릴 때는 카메라 영상과 같은 장수면 충분하다. */
let livelyTo = 0;
function lively(now) { if (hot > 1) return false; if (B && (B.move && S.me < B.moveEnd || B.busyFoe || B.prowl.airborne || S.stop > 0 || S.slow > 0 || S.shake > .15)) livelyTo = now + 250; return now < livelyTo; }
/** 폰이 스스로 알리는 부담 단계(지원하는 브라우저만). 0 보통, 1 조금, 2 뜨거움. 뜨거우면 사이 그림을 쉬고 그림을 한 단계 줄인다. */
let hot = 0, heat = null; const HEAT = { nominal: 0, fair: 0, serious: 1, critical: 2 };
try { if ('PressureObserver' in window) { heat = new PressureObserver(l => { const n = HEAT[l.at(-1).state] ?? 0; if (n > hot && n > 1 && S.level > 1) S.quality(S.level - 1); hot = n; if (log) log.heat = [...(log.heat || []), [Math.round((Date.now() - log.started) / 1000), l.at(-1).state]].slice(-40); }); heat.observe('cpu', { sampleInterval: 4000 }).catch(() => { heat = null; }); } } catch { heat = null; }
/** 켜기 전과 켠 뒤의 영상 장수와 손 인식 횟수를 재어, 12% 넘게 줄면 끈다. */
function judgeTween(fps, hands) { const t = tween; if (!spot || t.tried > 2) return; if (!t.on) { t.base = t.base ? { fps: Math.min(t.base.fps, fps), hands: Math.min(t.base.hands, hands), n: t.base.n + 1 } : { fps, hands, n: 1 }; if (t.base.n >= 2) { if (fps < 18) { t.tried = 9; return; } t.on = true; t.n = 0; } } else if (++t.n > 1 && (fps < t.base.fps * .88 || t.base.hands > 5 && hands > 0 && hands < t.base.hands * .8)) { if (++t.bad >= 2) { t.on = false; t.tried++; t.base = null; t.bad = 0; } } else t.bad = 0; }

/** 3초 넘게 손이 안 보이거나 바닥을 놓치면 시계와 골렘을 멈춘다. */
function pace(now) { if (!B || !spot) return; const p = B.state === 'fight' && (now - handSeen > 3000 || lostAt && now - lostAt > 1000); if (p !== B.paused) { B.paused = p; if (!p) B.nextFoe = Math.max(B.nextFoe, B.now + 1.5); } }
/** 내 손은 관절과 선으로만 그린다. 격투장과 겹친 실제 손은 격투장 뒤로 가려지고, 이 선만 비쳐 보인다. */
const BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 13, 17, 0], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
function drawHand() {
  hand.clearRect(0, 0, innerWidth, innerHeight); const p = latest; if (!p || !spot) return; const [k, x, y] = cover(S.vw, S.vh), ahead = Math.min(110, Math.max(0, performance.now() - 45 - prior.t)) * .7, at = i => [(p[i].x + drift[0] * ahead) * S.vw * k + x, (p[i].y + drift[1] * ahead) * S.vh * k + y], on = !!SHAPES[judge.shape], color = GLOW[kind];
  const path = () => { hand.beginPath(); for (const b of BONES) b.forEach((i, n) => hand[n ? 'lineTo' : 'moveTo'](...at(i))); hand.stroke(); };
  hand.lineCap = hand.lineJoin = 'round'; hand.globalAlpha = .35; hand.strokeStyle = '#061018'; hand.lineWidth = 4.5; path(); hand.globalAlpha = on ? .85 : .5; hand.strokeStyle = on ? color : '#e8f1f4'; hand.lineWidth = 1.8; path();
  for (let i = 0; i < 21; i++) { const [u, v] = at(i); hand.beginPath(); hand.arc(u, v, i % 4 === 0 && i ? 4 : 2.6, 0, 7); hand.fillStyle = on ? '#ffffff' : '#e8f1f4'; hand.fill(); }
  const age = (performance.now() - senseT) / 380; if (on && age < 1) { const [u, v] = at(9), [a, b] = at(0), r = Math.hypot(u - a, v - b); hand.globalAlpha = .9 * (1 - age); hand.strokeStyle = color; hand.lineWidth = 5 * (1 - age) + 1; hand.beginPath(); hand.arc((u + a) / 2, (v + b) / 2, r * (.6 + .75 * age), 0, 7); hand.stroke(); } hand.globalAlpha = 1; // 알아본 순간 손 둘레로 고리가 퍼진다
}

// ── 놓기 ──
const AIM = [.5, .5], aim = { u: .5, v: .5, pending: false, firm: null, size: null, fixed: false, high: 1 }; // size: 놓일 경기장의 크기. 바닥을 기준으로 정해 두므로 카메라가 멀어지면 작게, 다가가면 크게 보인다
const FIRM = [8, 90]; // 바닥에서 찾은 뚜렷한 무늬 수. 폰 영상 시험에서 8개 아래는 모두 놓쳤고, 90개부터는 2~3배 거리까지 대체로 유지됐다
/** 바닥에 누운 원을 화면 좌표로 옮긴다. 일부가 카메라 뒤에 있으면 그 점은 뺀다. */
function onScreen(c, r, n = 64, from = 0, to = 2 * Math.PI) {
  const { R, C, f, w, h } = S.pose, [k, x, y] = cover(S.vw, S.vh), out = []; for (let i = 0; i <= n; i++) { const a = from + (to - from) * i / n, X = c.x + Math.cos(a) * r - C[0], Y = -C[1], Z = c.z + Math.sin(a) * r - C[2], z = R[6] * X + R[7] * Y + R[8] * Z; if (z > .05) out.push([(f * (R[0] * X + R[1] * Y + R[2] * Z) / z / w + .5) * S.vw * k + x, (f * (R[3] * X + R[4] * Y + R[5] * Z) / z / h + .5) * S.vh * k + y]); } return out;
}
/** 처음 크기: 경기장 전체가 화면에 들어오는 가장 큰 크기 */
function fitSize(c) {
  let lo = .005, hi = .6; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2, p = onScreen(c, m * S.rim), ok = p.length > 64 && p.every(([u, v]) => u > innerWidth * .035 && u < innerWidth * .965 && v > 84 && v < innerHeight - 72); if (ok) lo = m; else hi = m; } return lo;
}
const toVideo = (px, py) => { const [k, x, y] = cover(S.vw, S.vh); return [(px - x) / (S.vw * k), (py - y) / (S.vh * k)]; };
function put(u = AIM[0], v = AIM[1]) { if (!running || !S.pose || !aim.size) return; [aim.u, aim.v] = [clamp(u, .1, .9), clamp(v, .1, .9)]; aim.pending = aim.fixed = true; floor.restart = [aim.u, aim.v]; }
function settle(d) {
  aim.pending = false; const at = floor.hit(aim.u, aim.v, d.pose); if (!at || at.length() > 4.5) { tip('폰을 조금 더 아래로 기울여 바닥을 비춰 주세요.', true); aim.hold = performance.now() + 2500; return; }
  const C = d.pose.C; spot = S.spot = { at, size: aim.size, yaw: Math.atan2(C[0] - at.x, C[2] - at.z) }; aim.hold = 0; begin(); if (log) { log.puts.push([d.start.points, floor.sensor ? 1 : 0, d.start.firm ?? -1, Math.round(aim.size * 1000)]); }
  floor.probe = null; aim.loose = d.start.firm < FIRM[0]; aim.thin = d.start.firm < FIRM[1]; buttons(); tip(aim.thin ? '바닥 무늬가 적어 물러날 때 격투장이 밀릴 수 있습니다.' : '제자리에 고정했습니다. 다가가면 크게 보입니다.', aim.thin); aim.hold = performance.now() + 4000;
}
const buttons = () => { $('put').hidden = !!spot; $('play').classList.toggle('aiming', !spot); $('again').hidden = $('swap').hidden = !spot; if (!spot) $('pick').hidden = true; $('tilt').hidden = floor.sensor || !!spot; $('hud').hidden = !spot; if (!spot) $('result').hidden = true; };
function lift() { if (spot) aim.size = spot.size, aim.fixed = !lostAt; spot = S.spot = null; counting = 0; drill.stop(); $('play').classList.remove('drilling'); B?.M.halt(); if (B) B.state = 'idle'; ui.quiet(); snd.bgm(false); S.gl.clear(); $('view').style.transform = ''; $('dim').style.opacity = dimmed = 0; aim.hold = 0; aim.firm = null; aim.home = null; floor.probe = AIM; floor.restart = AIM; aim.at = performance.now(); buttons(); }
function guide(now) {
  if (aim.hold > now) return; if (!spot) return tip(floor.sensor ? aim.firm == null ? '원을 바닥에 맞추고 누르세요.' : aim.firm < FIRM[0] ? '바닥 무늬가 안 보여 고정할 수 없습니다. 무늬 있는 러그나 신문을 깔거나 불을 더 켜 주세요.' : aim.firm < FIRM[1] ? '바닥 무늬가 적습니다. 놓을 수는 있지만 밀릴 수 있습니다.' : '원이 경기장의 실제 크기입니다. 두 손가락으로 크기를 조절하세요.' : '기울기 센서를 쓸 수 없습니다. 원이 바닥에 누운 모양이 되게 기울기를 맞춘 뒤 놓으세요.', !floor.sensor || aim.firm < FIRM[0] && aim.firm != null);
  if (lostAt && now - lostAt > 700) return tip('바닥을 놓쳤습니다. 격투장이 있던 곳을 다시 비추거나 다시 놓아 주세요.', true); if (B?.paused) return tip('잠시 멈췄습니다. 카메라 앞에 손을 보여 주세요.'); if (aim.loose) return tip('바닥 무늬가 부족해 고정이 불안합니다. 다른 곳에 다시 놓아 주세요.', true); tip('');
}
/** 바닥 기준을 새로 잡을 때마다 길이의 단위가 그 순간의 카메라 높이로 바뀐다. 그만큼 크기를 고쳐 실제 크기를 그대로 둔다. */
function rescale(d) { if (!d.pose) return; if (d.start && aim.size) aim.size /= aim.high; if (d.start) aim.home = null; aim.high = d.pose.C[1]; }
/** 놓기 전에는 찾는 자리가 계속 바뀐다. 처음 기준에서 멀어지거나 바닥을 놓치면 지금 비추는 곳을 새 기준으로 삼는다. */
function follow(c, now) { if (aim.pending || floor.restart || now - aim.at < 500) return; if (lostAt && now - lostAt > 350 || Math.hypot(c.x, c.z) > 0 && Math.hypot(c.x - aim.home.x, c.z - aim.home.z) > 1.3) { aim.at = now; aim.home = null; floor.restart = AIM; } }
/** 놓기 전, 바닥에 누운 원. 놓일 경기장의 바깥 벽과 크기가 같다. */
function drawMark() {
  if (spot || !S.pose) return; const c = floor.hit(...AIM), now = performance.now(); if (!c || Math.hypot(c.x - S.pose.C[0], c.z - S.pose.C[2]) > 5 * S.pose.C[1]) return; aim.home ||= c; follow(c, now); if (!aim.fixed) { // 폰을 바닥에 겨누고 멈출 때까지는 화면에 맞춘다. 멈추면 그때의 크기를 바닥에 고정한다
    if (!aim.calm || Math.hypot(c.x - aim.calm.x, c.z - aim.calm.z, S.pose.C[1] - aim.calm.y) > .06 * S.pose.C[1]) aim.calm = { x: c.x, y: S.pose.C[1], z: c.z, t: now }; aim.size = fitSize(c); if (now - aim.calm.t > 700) aim.fixed = true; }
  const r = aim.size * S.rim, tone = aim.firm == null ? '#dcb974' : aim.firm < FIRM[0] ? '#ff5a4a' : aim.firm < FIRM[1] ? '#ffc44a' : '#4fe08a', C = S.pose.C, yaw = Math.atan2(C[0] - c.x, C[2] - c.z);
  const line = (p, w, col) => { back.beginPath(); p.forEach((q, i) => back[i ? 'lineTo' : 'moveTo'](...q)); back.lineWidth = w; back.strokeStyle = col; back.stroke(); }, dot = (x, z, q, fill, edge) => { const p = onScreen({ x, z }, q, 20); if (!p.length) return; back.beginPath(); p.forEach((v, i) => back[i ? 'lineTo' : 'moveTo'](...v)); back.fillStyle = fill; back.fill(); if (edge) { back.lineWidth = 2; back.strokeStyle = edge; back.stroke(); } };
  back.save(); back.lineJoin = back.lineCap = 'round'; const rim = onScreen(c, r); if (rim.length > 60) { back.beginPath(); rim.forEach((q, i) => back[i ? 'lineTo' : 'moveTo'](...q)); back.fillStyle = '#0c133066'; back.fill(); }
  line(rim, 8, '#080d22a0'); line(rim, 3.5, tone); line(onScreen(c, r * .9), 1.2, '#dcb974'); // 바깥 선은 바닥 상태, 안쪽 금선은 무대 무늬
  for (let i = 0; i < 4; i++) { const a = -yaw + i * Math.PI / 2, x = Math.cos(a), z = Math.sin(a); const p = [.72, .9].flatMap(q => onScreen({ x: c.x + x * r * q, z: c.z + z * r * q }, 0, 0)); if (p.length > 1) line(p, 2, '#dcb974'); }
  const turn = yaw + .17, side = (d, col) => dot(c.x + Math.cos(turn) * d * aim.size, c.z - Math.sin(turn) * d * aim.size, aim.size * .62, col + '55', col); side(HOME.hero, GLOW[kind]); side(HOME.foe, GLOW.golem); // 두 캐릭터가 설 자리
  dot(c.x, c.z, r * .055, '#fff1c9', '#0c1330'); line(onScreen(c, r * .13), 2, '#dcb974'); back.restore();
}
$('rematch').onclick = () => { if (!counting) begin(); }; $('move').onclick = lift; { const m = $('mute'), show = () => { m.setAttribute('aria-pressed', snd.muted()); m.setAttribute('aria-label', snd.muted() ? '소리 켜기' : '소리 끄기'); }; m.onclick = () => { snd.mute(!snd.muted()); show(); }; show(); }
document.addEventListener('visibilitychange', () => { snd.rest(document.hidden); });
$('put').onclick = () => put(); $('again').onclick = lift; $('tilt').onclick = () => { floor.pitch = floor.pitch >= 72 ? 24 : floor.pitch + 8; aim.fixed = false; floor.restart = AIM; };
{ const v = $('view'), P = new Map(); let gap = 0, turn = 0, moved = 0; const grab = e => floor.hit(...toVideo(e.clientX, e.clientY));
  v.onpointerdown = e => { P.set(e.pointerId, e); v.setPointerCapture(e.pointerId); gap = 0; if (P.size === 1) moved = 0; };
  v.onpointermove = e => { const o = P.get(e.pointerId); if (!o) return; moved += Math.hypot(e.clientX - o.clientX, e.clientY - o.clientY); if (P.size === 1 && spot && moved > 8) { const a = grab(o), b = grab(e); if (a && b) { spot.at.add(b.sub(a).clampLength(0, .6)); } } P.set(e.pointerId, e); if (P.size === 2) { const [a, b] = [...P.values()], g = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), r = Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX); if (gap && !spot) { if (aim.size) aim.fixed = true, aim.size = clamp(aim.size * g / gap, .005, .6); } else if (gap) { spot.size = clamp(spot.size * g / gap, .005, 1); let t = r - turn; if (Math.abs(t) > Math.PI) t -= Math.sign(t) * 2 * Math.PI; spot.yaw -= t; } gap = g; turn = r; } };
  v.onpointerup = e => { P.delete(e.pointerId); gap = 0; if (!spot && moved < 8) put(...toVideo(e.clientX, e.clientY)); }; v.onpointercancel = e => { P.delete(e.pointerId); gap = 0; }; }

// ── 속도: 화면이나 손 인식이 느리면 그림을 한 단계 줄여 보고, 빨라지지 않으면 되돌린다 ──
let slow = 0, trial = null;
setInterval(() => {
  if (!running || !meter) return; const s = (performance.now() - meter.t) / 1000; if (s < 1.9) return; const fps = meter.frames / s, hands = meter.hands / s, row = [Math.round(fps), Math.round(hands), Math.round(median(meter.ms)), Math.round(median(meter.track)), S.level, meter.lost, spot ? 1 : 0, Math.round(median(meter.read)), Math.round((meter.frames + meter.extra) / s), Math.round(S.gl?.info.render.triangles / 1000) || 0, +median(meter.js).toFixed(1), +median(meter.gpu).toFixed(1), S.near ?? -1]; const able = meter.ms.length ? Math.min(30, 1000 / median(meter.ms)) : 30; judgeTween(fps, able); if (spot && !gear.lite && meter.ms.length > 8) { gear.slow = median(meter.ms) > 85 || fps < 13 ? gear.slow + 1 : 0; if (gear.slow >= 3) lighten(); } // 일부러 쉬는 것과 느려서 못 하는 것을 구분하려고, 횟수 대신 한 번에 걸린 시간으로 본다
  $('speed').textContent = `화면 ${row[8]} · 영상 ${row[0]} · 손 ${row[1]}/초`;
  if (log) { log.speed.push(row); log.speed = log.speed.slice(-90); if (log.speed.length % 5 === 0) save(); }
  if (spot) { if (trial && ++trial.n >= 3) { if (fps < trial.fps * 1.12 && able < trial.hands * 1.12) { S.quality(trial.level); trial.stuck = true; slow = -999; } trial = null; } else if (!trial) { slow = fps < 20 || able < 11 ? slow + 1 : Math.min(0, slow); if (slow >= 3 && S.level > 0) { trial = { fps, hands: able, level: S.level, n: 0 }; S.quality(S.level - 1); slow = 0; } } } reset();
}, 500);

const save = () => { if (log) rec.save(log); };

// ── 시작과 끝 ──
let handPart = 0; onload = v => { handPart = v; }; let staged; const loadStage = () => staged ||= S.load(v => { stagePart = v; onstage(v); }).then(() => { S.resize(innerWidth, innerHeight); built = true; }).catch(e => { staged = null; throw e; });
/** 그래픽 칩이 한 장을 그리는 데 걸린 시간을 1초에 한 번쯤 재어 기록한다(지원하는 브라우저만). */
function gauge() {
  const gl = S.gl.getContext(), x = gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (!x || S.gauged) return; S.gauged = true; const draw = S.gl.render.bind(S.gl); let q = null, open = false, next = 0;
  S.gl.render = (...a) => {
    if (q && !open && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(x.GPU_DISJOINT_EXT)) meter?.gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); q = null; }
    const now = performance.now(), on = running && !q && now > next; if (on) { next = now + 700; q = gl.createQuery(); open = true; gl.beginQuery(x.TIME_ELAPSED_EXT, q); } draw(...a); if (on) { gl.endQuery(x.TIME_ELAPSED_EXT); open = false; } };
}
async function warm() { // 처음 쓰는 이펙트에서 멈칫하지 않게 셰이더를 미리 만든다
  S.warm(); for (const m of [S.shield, S.rune, S.trail]) m.visible = true; await S.gl.compileAsync?.(S.scene, S.cam); }
async function start() {
  $('go').disabled = true; say(''); const show = (t, p) => { $('load').hidden = false; $('what').textContent = t; if (p != null) $('bar').style.width = p * 100 + '%'; };
  try {
    show('카메라를 켜는 중', 0); const sounds = snd.wakeSound(); const tiltFirst = window.DeviceOrientationEvent?.requestPermission?.().catch(() => {}); await tiltFirst; await rec.ask(); await openCamera(); show('격투장을 짓는 중');
    const hands = loadHands(); hands.catch(() => {}); onstage = v => { $('bar').style.width = v * 100 + '%'; }; onstage(stagePart); await loadStage(); onstage = () => {}; for (const w of missing(kind, foe)) { show(`${ui.HERO[w][0]} 부르는 중`, .9); await S.need(w); } show('손 인식을 준비하는 중', handPart); onload = v => { handPart = v; $('bar').style.width = v * 100 + '%'; }; await hands; onload = v => { handPart = v; }; if (gear.lite) S.quality(0); await Promise.race([sounds, sleep(4000)]); await choose(kind, foe); await warm(); gauge();
    page(null); $('view').hidden = $('play').hidden = false; fit(); video.play().catch(() => {}); await floor.open();
  } catch (e) { stop(); page('choose'); say(rec.help(e) || cameraHelp(e) || '시작하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요. (' + (e.message || e.name) + ')'); console.error(e); return; } finally { $('load').hidden = true; $('go').disabled = false; }
  running = true; drilled = false; aim.size = null; aim.fixed = false; aim.high = 1; handBusy = false; prior = null; judge.reset(); reset(); last = drawn = performance.now(); lift(); navigator.wakeLock?.request('screen').then(l => lock = l, () => {});
  const mine = log = { id: 'f' + Date.now(), started: Date.now(), page: 'floor-17', rules: RULES_VERSION, hero: kind, foe, way, lite: gear.lite ? 0 : null, sensor: floor.sensor, video: `${video.videoWidth}x${video.videoHeight}`, ratio: devicePixelRatio, fired: {}, total: 0, lost: 0, puts: [], games: 0, results: [], react: [], speed: [] }; rec.device().then(d => { mine.device = d; }); requestAnimationFrame(loop);
}
function stop() { save(); log = null; running = false; floor.close(); snd.bgm(false); counting = 0; drill.stop(); $('play').classList.remove('drilling'); B?.M.halt(); if (B) B.state = 'idle'; spot = S.spot = null; S.pose = null; latest = null; queued?.b.close(); queued = null; seenFrame?.close(); seenFrame = null; lock?.release().catch(() => {}); lock = null; stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; $('play').hidden = $('view').hidden = true; page('home'); }
const way0 = rec.shared ? obstacle() : null;
function enter() { const o = way0; if (!o || o.seen) return start(); $('waytitle').textContent = o.title; $('waytext').textContent = o.text; $('outside').hidden = !o.outside; $('anyway').hidden = !o.anyway; $('copy').textContent = '주소 복사'; $('way').hidden = false; $('waytitle').focus(); }
$('outside').onclick = openOutside; $('anyway').onclick = () => { $('way').hidden = true; way0.seen = true; start(); }; $('wayback').onclick = () => { $('way').hidden = true; }; $('copy').onclick = async () => { $('copy').textContent = await copyAddress() ? '복사했습니다' : '주소창의 주소를 복사해 주세요'; };
$('go').onclick = enter; $('stop').onclick = stop;
function fit() { const r = Math.min(devicePixelRatio || 1, 1.5); for (const c of [back, hand]) { c.canvas.width = Math.round(innerWidth * r); c.canvas.height = Math.round(innerHeight * r); c.setTransform(r, 0, 0, r, 0, 0); } if (S.gl) S.resize(innerWidth, innerHeight); }
addEventListener('resize', () => { fit(); if (running && spot) floor.restart = null; }); screen.orientation?.addEventListener?.('change', () => { if (running) lift(); });
fit(); choose(kind, foe);
if (/^(localhost|127\.)/.test(location.hostname)) window.AR = { drill, gear, start, get way() { return way; }, S, aim, onScreen, floor, get spot() { return spot; }, get B() { return B; }, order, put };
