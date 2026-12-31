// Pelacak wajah: siapa yang bicara, ke mana kamera menoleh, dan di mana pergantian adegan.
import { VideoSampleSink, mk, openInput } from './media.js';
import { phone, round } from './gudang.js';
import { otak } from './otak.js';
export async function analyze(file, s, e, job, tick) {
  const input = openInput(file), track = await input.getPrimaryVideoTrack(), W = await track.getDisplayWidth?.() ?? track.displayWidth, H = await track.getDisplayHeight?.() ?? track.displayHeight, k = 640 / Math.max(W, H), w = Math.round(W * k), h = Math.round(H * k), c = mk(w, h), x = c.getContext('2d', { willReadFrequently: true }), fps = phone ? 3 : 5, ts = [], frames = [], cuts = [];
  for (let t = s; t < e; t += 1 / fps) ts.push(t); await otak('facesReset'); x.imageSmoothingQuality = 'medium'; let i = 0;
  for await (const f of new VideoSampleSink(track).samplesAtTimestamps(ts)) {
    const t = ts[i++]; if (!f) continue; f.draw(x, 0, 0, w, h); f.close(); const d = x.getImageData(0, 0, w, h).data, r = await otak('faces', { rgba: d, w, h }, { move: [d.buffer], job }); if (r.cut) cuts.push(t); frames.push([t, r.faces]); if (i % 10 === 0) { job?.step(); tick?.(i / ts.length); }
  }
  input.dispose?.(); return { cuts: cuts.map(t => round(t)), keys: camera(frames, cuts, s, W / H), people: people(frames) };
}
export function people(frames) {
  const G = []; for (const [, fs] of frames) for (const p of fs) { const g = G.find(g => Math.abs(g.x - p.x) < Math.max(.09, g.w) && Math.abs(g.y - p.y) < Math.max(.14, g.h)); if (g) { for (const k of 'xywh') g[k] = (g[k] * g.n + p[k]) / (g.n + 1); g.n++; } else G.push({ x: p.x, y: p.y, w: p.w, h: p.h, n: 1 }); }
  const n = Math.max(1, frames.length); return G.filter(g => g.n / n > .2).map(g => ({ x: round(g.x, 4), y: round(g.y, 4), w: round(g.w, 4), h: round(g.h, 4), share: round(g.n / n) })).sort((a, b) => b.share - a.share).slice(0, 4);
}
export function camera(frames, cuts, s, ar) { // kamera tripod: diam selama wajah nyaman di bingkai
  const keys = []; let cur = null, ci = 0, talk = {}, hold = -9;
  for (const [t, fs] of frames) {
    let cut = false; while (ci < cuts.length && cuts[ci] <= t + 1e-6) { cut = true; ci++; cur = null; talk = {}; }
    if (!fs.length) { if (cut) { keys.push({ t: round(t), x: .5, y: .45, cut: true }); cur = [.5, .45]; } continue; }
    let best = null; for (const f of fs) { const q = Math.round(f.x * 8), v = Math.max(talk[q - 1] || 0, talk[q] || 0, talk[q + 1] || 0) * .8 + f.m * .2; talk[q] = v; const sc = f.w * 14 + v * 1.2 + (cur && Math.abs(cur[0] - f.x) < .1 ? 1.2 : 0); if (!best || sc > best[0]) best = [sc, f]; }
    const { x, y } = best[1];
    if (!cur) { keys.push({ t: round(keys.length ? t : s), x: round(x, 4), y: round(y, 4), cut: true }); cur = [x, y]; hold = t; }
    else if ((Math.abs(x - cur[0]) > .055 / Math.max(.6, ar / 1.78) || Math.abs(y - cur[1]) > .12) && t - hold > .8) { const jump = Math.abs(x - cur[0]) > .22; if (!jump) keys.push({ t: round(t - .1), x: round(cur[0], 4), y: round(cur[1], 4) }); keys.push({ t: round(t + (jump ? 0 : .5)), x: round(x, 4), y: round(y, 4), ...(jump ? { cut: true } : {}) }); cur = [x, y]; hold = t; }
  } return keys.sort((a, b) => a.t - b.t);
}
