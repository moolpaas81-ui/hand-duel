// 카메라 영상, 기울기 센서, 바닥 추적을 묶어 "이 장면에서 카메라가 바닥의 어디에 있는지"를 알려 준다.
import * as T from './lib/three.module.js';
import { app, tr } from './track.js';
export const FOCAL = .8; // 초점 거리 ÷ 영상의 긴 변. 브라우저가 알려 주지 않아 시험 영상의 폰 값(0.77~0.84) 가운데로 둔다.

/** 그림을 줄인다. 줄이기 옵션을 무시하는 브라우저(옛 사파리)에서는 캔버스로 줄인다. */
export async function shrink(src, w, h) {
  let b; try { b = await createImageBitmap(src, { resizeWidth: w, resizeHeight: h }); if (b.width === w && b.height === h) return b; } catch {} const c = new OffscreenCanvas(w, h); c.getContext('2d').drawImage(b || src, 0, 0, w, h); b?.close(); return c.transferToImageBitmap();
}

/** 기울기 센서. 지구(y 위) → 카메라(x 오른쪽, y 아래, z 앞) 회전을 시각과 함께 모아 둔다. */
export class Tilt {
  constructor() { this.log = []; this.on = false; this.hear = e => { if (e.beta == null || e.gamma == null) return; this.on = true; this.log.push({ t: performance.now(), R: Tilt.turn(e.alpha || 0, e.beta, e.gamma, screen.orientation?.angle ?? window.orientation ?? 0) }); if (this.log.length > 60) this.log.shift(); }; }
  static turn(alpha, beta, gamma, angle) {
    const D = Math.PI / 180, q = new T.Quaternion().setFromEuler(new T.Euler(beta * D, alpha * D, -gamma * D, 'YXZ')).multiply(new T.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2)).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -angle * D)), e = new T.Matrix4().makeRotationFromQuaternion(q).elements;
    return Float64Array.of(e[0], e[1], e[2], -e[4], -e[5], -e[6], -e[8], -e[9], -e[10]);
  }
  async open() {
    try { await window.DeviceOrientationEvent?.requestPermission?.(); } catch {}
    addEventListener('deviceorientation', this.hear); const t = performance.now(); while (!this.on && performance.now() - t < 1200) await new Promise(r => setTimeout(r, 60)); return this.on;
  }
  close() { removeEventListener('deviceorientation', this.hear); this.on = false; this.log = []; }
  at(t) { let b = null; for (const s of this.log) if (!b || Math.abs(s.t - t) < Math.abs(b.t - t)) b = s; return b && performance.now() - this.log.at(-1).t < 600 ? b.R : null; }
}

export class Floor {
  constructor(video) { this.video = video; this.big = 960; this.tilt = new Tilt(); this.held = new Map(); this.id = 0; this.restart = null; this.mask = []; this.pitch = 42; this.pose = null; this.onframe = this.onraw = () => {}; }
  async open() {
    this.worker ||= await new Promise((ok, no) => { const w = new Worker(new URL('track.worker.js', import.meta.url), { type: 'module' }); w.onerror = e => no(new Error('바닥 추적기를 시작하지 못함 ' + (e.message || ''))); w.onmessage = e => this.got(e.data); ok(w); });
    this.sensor = await this.tilt.open(); this.live = true; this.drop(); this.restart = [.5, .55]; this.last = 0; this.next();
  }
  drop() { for (const h of this.held.values()) h.frame?.close(); this.held.clear(); }
  close() { this.live = false; this.drop(); this.tilt.close(); this.pose = null; }
  next() {
    const v = this.video, go = (now, m) => { if (!this.live) return; this.next(); this.send(m?.captureTime && Math.abs(m.captureTime - now) < 500 ? m.captureTime : now - 40); };
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(go); else setTimeout(() => go(performance.now()), 33);
  }
  async send(t) {
    const v = this.video, now = performance.now(); for (const [id, h] of this.held) if (now - h.t > 2000) { h.frame?.close(); this.held.delete(id); }
    if (this.held.size > 1 || v.readyState < 2 || !v.videoWidth) return; const id = ++this.id, slot = { t: now }; this.held.set(id, slot); // 두 장면까지 겹쳐 처리해 화면이 카메라 속도를 따라가게 한다
    try {
      const k = Math.min(1, this.big / Math.max(v.videoWidth, v.videoHeight)), frame = k < 1 ? await shrink(v, Math.round(v.videoWidth * k), Math.round(v.videoHeight * k)) : await createImageBitmap(v);
      if (!this.live || !this.held.has(id)) { frame.close(); return; } slot.frame = frame; this.onraw(frame, t); const q = 320 / Math.max(frame.width, frame.height), small = await shrink(frame, Math.round(frame.width * q / 2) * 2, Math.round(frame.height * q / 2) * 2);
      const p = this.pitch * Math.PI / 180, start = this.restart; this.restart = null; const imu = this.tilt.at(t); if (this.sensor && !imu) this.gap = (this.gap || 0) + 1;
      this.worker.postMessage({ frame: small, imu, up: [0, -Math.cos(p), -Math.sin(p)], start, focal: FOCAL, mask: this.mask, probe: this.probe, dt: Math.min(.2, (t - this.last) / 1000 || .033), t, id }, [small]); this.last = t;
    } catch { slot.frame?.close(); this.held.delete(id); }
  }
  got(d) { const slot = this.held.get(d.id); this.held.delete(d.id); if (!slot) return; d.frame = slot.frame; if (!this.live) { d.frame.close(); return; } if (d.pose.failed) { this.restart = [.5, .55]; this.onframe({ ...d, pose: this.pose }); return; } this.pose = d.pose; this.onframe(d); }
  /** 영상 속 위치(0~1)가 가리키는 바닥 */
  hit(x, y, p = this.pose) { if (!p) return null; const d = app(tr(p.R), (x - .5) * p.w / p.f, (y - .5) * p.h / p.f, 1); if (d[1] > -.12) return null; const k = -p.C[1] / d[1]; return new T.Vector3(p.C[0] + d[0] * k, 0, p.C[2] + d[2] * k); }
}
/** 추적한 자세를 무대 카메라로 옮긴다. spot: { at: 바닥 위치, size: 무대 1의 크기, yaw } ground: 무대에서 바닥에 닿는 높이 */
export function placeCamera(cam, pose, spot, ground, W, H, vw, vh) {
  const k = Math.max(W / vw, H / vh), f = pose.f * (vw / pose.w) * k, c = Math.cos(spot.yaw), s = Math.sin(spot.yaw), inv = (x, y, z) => [c * x - s * z, y, s * x + c * z], P = inv(pose.C[0] - spot.at.x, pose.C[1], pose.C[2] - spot.at.z), R = pose.R;
  const x = inv(R[0], R[1], R[2]), y = inv(-R[3], -R[4], -R[5]), z = inv(-R[6], -R[7], -R[8]);
  cam.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3(...x), new T.Vector3(...y), new T.Vector3(...z))); cam.position.set(P[0] / spot.size, P[1] / spot.size + ground, P[2] / spot.size);
  cam.fov = 2 * Math.atan(H / 2 / f) * 180 / Math.PI; cam.aspect = W / H; const far = cam.position.length(); cam.near = Math.max(.05, far * .02); cam.far = far + 40; if (cam.view?.enabled) cam.clearViewOffset(); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
}
