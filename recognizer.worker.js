// 손 인식은 화면을 멈추게 하므로 별도 작업자에서 돌린다.
// MediaPipe는 성능과 사용 통계를 구글에 보낸다. 이 게임은 그것을 보내지 않는다.
const get = self.fetch.bind(self), here = u => new URL(u?.url ?? u, self.location.href);
let wasm;
self.fetch = (what, how) => here(what).host === 'odml.pa.googleapis.com' ? Promise.resolve(new Response('')) : wasm && here(what).pathname.endsWith('.wasm') ? Promise.resolve(new Response(wasm.slice(0), { headers: { 'content-type': 'application/wasm' } })) : get(what, how);
importScripts('lib/vision_bundle.js', 'sample.js');
let got = 0;
const TOTAL = 12836592; // 받을 양(글자)
/** 미리 압축해 글자로 바꿔 둔 파일을 받아 푼다. 받은 만큼 알려 준다. */
async function grab(url) {
  const res = await get(url); if (!res.ok) throw new Error('파일을 받지 못했습니다 (' + res.status + ')');
  const parts = [], from = res.body.getReader(); for (;;) { const { done, value } = await from.read(); if (done) break; parts.push(value); got += value.length; postMessage({ type: 'load', part: Math.min(1, got / TOTAL) }); }
  const text = JSON.parse(await new Blob(parts).text()).gzip, raw = atob(text), bytes = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
// ── 두 가지 방식 ── GPU가 빠르지만, 어떤 폰은 오류도 없이 손을 못 찾거나 엉뚱한 곳을 짚는다.
// 그래서 시작할 때 그린 손으로 시험하고, 하는 동안에도 GPU가 놓친 장면을 CPU로 다시 봐서, 더 잘 되는 쪽으로 스스로 바꾼다.
const recs = {}, info = { way: '', test: {}, speed: {}, hits: { GPU: 0, CPU: 0 }, why: '', error: '', chip: '' };
let files, model, clock = 1, missed = 0, better = 0, checks = 0;
const make = async way => recs[way] ||= await Vision.HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: model.slice(), delegate: way }, canvas: new OffscreenCanvas(1, 1), runningMode: 'VIDEO', numHands: 1 });
const look = (way, frame, t) => { clock = Math.max(clock + 1, Math.round(t ?? clock + 34)); const o = recs[way].detectForVideo(frame, clock), p = o.landmarks[0], world = o.worldLandmarks[0]; return p && world && p.every(q => Number.isFinite(q.x + q.y + q.z)) ? { p, world } : null; };
/** 그린 손을 세 자리에 놓고 관절을 제자리에서 찾는지 본다. 맞힌 자리 수를 돌려준다. */
function trial(way) {
  const W = 288, H = 384, g = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true }); let ok = 0; const took = [];
  for (const [x, y, s] of [[.5, .5, .5], [.5, .5, .45], [.5, .45, .4]]) { const real = drawHand(g, x * W, y * H, s * W), px = g.getImageData(0, 0, W, H); let q; for (let i = 0; i < 4; i++) { const t0 = performance.now(); q = look(way, px); took.push(performance.now() - t0); } if (q && q.p.reduce((e, a, i) => e + Math.hypot(a.x * W - real[i][0], a.y * H - real[i][1]), 0) / 21 < .08 * s * W) ok++; }
  info.speed[way] = Math.round(took.slice(4).sort((a, b) => a - b)[4]); return info.test[way] = ok;
}
const note = e => info.error = String(e?.message || e).slice(0, 160);
function use(way, why) { info.way = way; info.why = why; missed = better = 0; }
function drop(way) { const r = recs[way]; delete recs[way]; try { r?.close(); } catch {} }
/** GPU가 되기는 하지만 느린 폰에서는 CPU와 빠르기를 견주어 빠른 쪽을 쓴다. */
async function race() {
  use('GPU', '시작 시험 통과'); if (info.speed.GPU < 50) return;
  try { await make('CPU'); if (trial('CPU') >= 2 && info.speed.CPU < info.speed.GPU) { drop('GPU'); use('CPU', 'CPU 방식이 더 빠름'); } else drop('CPU'); } catch (e) { note(e); }
}
async function init() {
  try { const gl = new OffscreenCanvas(1, 1).getContext('webgl2'), x = gl.getExtension('WEBGL_debug_renderer_info'); info.chip = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch {}
  const base = new URL('lib/', self.location.href).href; let task; [wasm, task] = await Promise.all([grab(base + 'vision_wasm.json'), grab(base + 'hand_landmarker.json')]); model = new Uint8Array(task);
  files = { wasmLoaderPath: base + 'vision_wasm_internal.js', wasmBinaryPath: base + 'vision_wasm_internal.wasm' };
  if (here('').searchParams.get('way') !== 'CPU') { try { await make('GPU'); if (trial('GPU') >= 2) { await race(); return; } } catch (e) { note(e); } drop('GPU'); }
  await make('CPU'); trial('CPU'); use('CPU', 'GPU' in info.test || info.error ? 'GPU 방식이 시작 시험에서 손을 못 찾음' : '지난번에 CPU 방식이 나았음');
}
/** GPU가 손을 못 찾은 장면을 가끔 CPU로도 본다. CPU만 거듭 찾으면 갈아탄다. GPU가 충분히 잘 찾아 왔으면 하지 않는다. */
async function second(frame) {
  if (info.way !== 'GPU' || info.hits.GPU > 60 || checks > 60 || ++missed < 8 || (missed % 3 && !better)) return null; checks++;
  try { await make('CPU'); const q = look('CPU', frame); better = q ? better + 1 : 0; if (better >= 3) { drop('GPU'); use('CPU', 'GPU 방식이 놓친 손을 CPU 방식이 찾음'); } return q; } catch (e) { checks = 1e9; note(e); return null; }
}
const ready = init().then(() => postMessage({ type: 'ready', info }), e => postMessage({ type: 'error', message: String(e?.message || e) }));
let line = ready, n = 0; // 한 번에 하나씩 차례로 본다
onmessage = ({ data }) => { line = line.then(() => work(data)); };
async function work(d) {
  const t0 = performance.now(), was = info.way; let q = null;
  try { q = look(info.way, d.frame, d.t); } catch (e) { note(e); }
  if (q) { info.hits[info.way]++; missed = Math.max(0, missed - 1); } else try { q = await second(d.frame); } catch {}
  d.frame.close?.(); postMessage({ type: 'result', t: d.t, ms: performance.now() - t0, points: q?.p || null, world: q?.world || null, info: was !== info.way || n++ % 30 === 0 ? info : null });
}
