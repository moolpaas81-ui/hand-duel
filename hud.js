// 화면 글자와 표시. 대결 규칙은 모르고, 받은 내용을 모양으로만 바꾼다.
const $ = id => document.getElementById(id);
export const HERO = { sera: ['세아', '물의 마법사'], ryu: ['류진', '어둠의 검사'], w2: ['하랑', '쌍검의 여전사'], m1: ['단우', '붉은 갑옷의 무사'], m2: ['묵현', '먹빛 도포의 검객'], s1: ['도윤', '안경 쓴 대학생'], s2: ['태오', '바람막이 대학생'], g1: ['청아', '하늘빛 블라우스'], g2: ['연화', '꽃수 한복'] };
export const FOES = { golem: ['흑암 골렘', '바위 괴물'], ...HERO };
/** 고르기 화면의 바탕색 */
const TONE = { golem: '#7a2f16', sera: '#17606b', ryu: '#45308a', w2: '#4d6f86', m1: '#8a2430', m2: '#57564f', s1: '#2c6b57', s2: '#a34a1c', g1: '#3f6aa0', g2: '#a0506d' };
export const SHAPES = { palm: '손바닥', fist: '주먹', v: '브이', one: '하나', three: '셋' };

// ── 손 모양 그림: 이모지 대신 한 가지 굵기로 그린 아이콘. 손가락 [뿌리 x, 끝 x, 끝 y]
const TIP = { index: [8, 7, 4.6], middle: [11.2, 11, 3], ring: [14.4, 15, 3.8], little: [17.4, 18.8, 6.6] }, UP = { palm: ['index', 'middle', 'ring', 'little'], fist: [], one: ['index'], v: ['index', 'middle'], three: ['index', 'middle', 'ring'] };
export function hand(k) {
  const up = UP[k], spread = k === 'v' ? { index: [8.4, 6.2, 3.8], middle: [11.6, 14, 3.4] } : {}; let s = '';
  for (const f in TIP) { const [x, X, Y] = spread[f] || TIP[f]; s += up.includes(f) ? `<path d="M${x} 13L${X} ${Y}" stroke-width="2.7"/>` : `<path d="M${x} 12.6v-1.4" stroke-width="2.7"/>`; }
  s += k === 'palm' ? '<path d="M7.6 17.4L3.6 13" stroke-width="2.7"/>' : '<path d="M7.4 16.2h6.2" stroke-width="2.5" class="cut"/><path d="M7 16.4h6" stroke-width="1.9"/>';
  return `<svg class="hand" viewBox="${k === 'fist' ? '2.5 6 20 17' : '0 0 24 24'}" aria-hidden="true"><path class="palm" d="M6.7 12.6h12v3.8a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z"/>${s}</svg>`;
}
const MOVE = { right: 'M4 12h15M14 7l5 5-5 5', up: 'M12 20V5M7 10l5-5 5 5', then: 'M9 6l6 6-6 6', hold: 'M12 6.5V12l3.5 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18' };
const mark = k => `<svg class="mark ${k}" viewBox="0 0 24 24" aria-hidden="true"><path d="${MOVE[k]}"/></svg>`;
const ICON = { attack: ['palm'], swipe: ['palm', 'right'], quick: ['one'], melee: ['three'], combo: ['one', 'then', 'three'], guard: ['fist', 'hold'], counter: ['fist', 'then', 'palm'], special: ['v'], lift: ['v', 'up'] };
export const sign = k => `<i class="sign">${ICON[k].map(n => UP[n] ? hand(n) : mark(n)).join('')}</i>`;
/** 글 속의 {fist} 같은 표시를 손 그림으로 바꾼다. */
export const rich = t => t.replace(/\{(\w+)\}/g, (_, k) => hand(k));

// ── 잠깐 떴다 사라지는 글자
const gone = {}, on = (id, ms) => { const n = $(id); n.classList.remove('on'); void n.offsetWidth; n.classList.add('on'); clearTimeout(gone[id]); gone[id] = setTimeout(() => n.classList.remove('on'), ms); return n; };
const kick = (n, c) => { n.classList.remove(c); void n.offsetWidth; n.classList.add(c); };
export function title(text, kind, ms) { const n = $('name'); n.className = kind; n.innerHTML = `<span>${text}</span>`; on('name', ms); }
export function note(text, ms = 1500) { $('note').innerHTML = rich(text); $('note').style.visibility = ''; on('note', ms); }
export function warn([name, how]) { $('warn').innerHTML = `<b>${name}</b><span>${rich(how)}</span>`; on('warn', 2400); }
export function chain(n) { if (n < 2) return; const c = $('chain'); c.innerHTML = `<b>${n}</b><span>연타</span>`; c.classList.toggle('hot', n >= 5); kick(c, 'on'); }
export function hurt(mine) { kick($(mine ? 'mine' : 'foe'), 'hit'); if (mine) kick($('view'), 'ouch'); }
export const quiet = () => { for (const id of ['warn', 'note', 'name']) $(id).classList.remove('on'); };

// ── 에너지, 기, 시계. 값이 바뀔 때만 화면을 고친다
let shown = {};
const set = (id, v, f) => { if (shown[id] !== v) { shown[id] = v; f($(id)); } }, wide = v => n => { n.style.transform = `scaleX(${v})`; };
export const clear = () => { shown = {}; };
export function bars(me, foe, gauge, left, fighting, foeGauge) {
  for (const [id, old, side, v] of [['myhp', 'myold', 'mine', me], ['foehp', 'foeold', 'foe', foe]]) {
    const r = Math.round(v * 100) / 100, was = shown[old] ?? 1; set(id, r, wide(r)); const n = r >= was ? r : Math.max(r, was - Math.max(.0016, (was - r) * .055)), q = Math.round(n * 500) / 500; if (q !== was || shown[old] == null) { $(old).style.transform = `scaleX(${q})`; } shown[old] = n < was ? n : q; set(side + 'low', r > 0 && r <= .3, () => $(side).classList.toggle('low', r > 0 && r <= .3));
  }
  const g = Math.round(gauge * 100) / 100; set('mygauge', g, wide(g)); set('full', g >= 1, () => $('gauge').classList.toggle('full', g >= 1));
  if (foeGauge != null) { const q = Math.round(foeGauge * 100) / 100; set('foegauge', q, wide(q)); set('foefull', q >= 1, () => $('gauge2').classList.toggle('full', q >= 1)); }
  const s = Math.ceil(left); let ticked = false; set('clock', s, n => { n.textContent = s; const hot = fighting && s <= 10 && s > 0; n.parentNode.classList.toggle('hot', hot); if (hot) kick(n, 'beat'); ticked = fighting && s <= 5 && s > 0; }); return ticked;
}
// ── 주인공에 맞춰 바뀌는 부분
export function dress(k, foe, color, skills) {
  document.body.style.setProperty('--mine', color); document.body.dataset.hero = k; pair = { me: k, foe }; pickFor(role);
  $('foename').textContent = FOES[foe][0]; $('foeface').src = `img/${foe}.webp`; $('gauge2').hidden = foe === 'golem'; for (const b of document.querySelectorAll('.role button')) { const w = pair[b.dataset.r]; b.querySelector('img').src = b.closest('#versus') ? `img/${w}_b.webp` : `img/${w}.webp`; b.style.setProperty('--c', TONE[w]); b.querySelector('b').textContent = FOES[w][0]; } $('me').textContent = HERO[k][0]; $('myface').src = `img/${k}.webp`;
  $('swap').querySelector('img').src = `img/${k}.webp`; $('skills').innerHTML = skills.map(([id, name, how]) => `<li>${sign(id)}<p><b>${how}</b><span>${name}</span></p></li>`).join('');
}
// ── 누구를 고르는 중인지: 나(me) 또는 상대(foe)
let pair = { me: 'sera', foe: 'golem' }; export let role = 'me';
export function pickFor(r) { role = r; for (const b of document.querySelectorAll('.role button')) b.setAttribute('aria-pressed', b.dataset.r === r); for (const b of document.querySelectorAll('#who button, #faces button')) { b.setAttribute('aria-checked', b.dataset.w === pair[r]); if (b.dataset.w === 'golem') b.disabled = r === 'me'; } $('who').setAttribute('aria-label', r === 'me' ? '내 캐릭터' : '상대'); }
let sensed = null; export function seen(p, shape) { const s = !p ? 'none' : SHAPES[shape] ? shape : 'some'; if (s === sensed) return; sensed = s; $('seen').innerHTML = `${hand(SHAPES[s] ? s : 'palm')}<span>${s === 'none' ? '손이 안 보임' : SHAPES[s] || '손 보임'}</span>`; $('seen').className = s; }
export function result(r, d) {
  $('result').hidden = false; $('result').className = r; $('verdict').textContent = { win: '승리', lose: '패배', draw: '무승부' }[r]; $('last').textContent = r === 'win' && d.last ? `마지막 기술 ${d.last}` : r === 'draw' ? '시간이 다 됐습니다' : `${d.name} 승리`;
  $('detail').innerHTML = [['내 에너지', d.hp], ['상대 에너지', d.foe], ['남은 시간', d.left + '초'], ['막기', d.block + '번']].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
}
$('seen').onclick = () => { $('speed').hidden = !$('speed').hidden; };
