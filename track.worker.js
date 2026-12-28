// 바닥 추적을 화면과 따로 돌린다. 화면 쪽은 같은 번호의 장면을 들고 있다가 자세와 함께 그린다.
import { FloorTracker } from './track.js';
let T = null, ctx = null, size = '', beat = 0, tone = 0;
onmessage = ({ data: d }) => {
  const t0 = performance.now(); let out = null, start = null, read = 0, firm, rgb;
  try {
    const w = d.frame.width, h = d.frame.height; // 화면 쪽에서 긴 변 320으로 줄여 보낸다
    if (size !== `${w}x${h}`) { ctx = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); size = `${w}x${h}`; T = null; }
    ctx.drawImage(d.frame, 0, 0); d.frame.close(); const p = ctx.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h); for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (p[j] * 77 + p[j + 1] * 150 + p[j + 2] * 29) >> 8;
    if (++tone % 15 === 1) { let r = 0, n = 0, a = 0, b = 0; for (let j = 0; j < p.length; j += 148) { r += p[j]; a += p[j + 1]; b += p[j + 2]; n++; } rgb = [r / n / 255, a / n / 255, b / n / 255]; } // 방의 밝기와 색
    read = performance.now() - t0;
    if (d.start || !T) { T = new FloorTracker(w, h, d.focal * 320); const points = T.start(g, d.imu, d.up, d.start && [d.start[0] * w, d.start[1] * h]); start = { points, firm: T.firm, focus: T.focus }; out = { R: T.R, C: T.C, ok: true, lost: 0, inliers: points, points }; }
    else out = T.push(g, d.imu, d.mask?.map(m => [m[0] * w, m[1] * h, m[2] * w, m[3] * h]), d.dt);
    if (d.probe && ++beat % 10 === 0) { const q = new FloorTracker(w, h, d.focal * 320); q.start(g, d.imu, d.up, [d.probe[0] * w, d.probe[1] * h]); firm = q.firm; } // 놓기 전, 지금 비추는 바닥에 기억할 무늬가 얼마나 있는지 센다
    out = { ...out, f: T.f, w, h };
  } catch (e) { out = { failed: String(e?.message || e) }; }
  postMessage({ pose: out, start, firm, rgb, id: d.id, t: d.t, read, ms: performance.now() - t0 });
};
