// Pratinjau langsung: video asli diputar lalu digambar lewat Renderer yang juga dipakai saat ekspor.
import { Renderer } from './draw.js';
import { clamp, lenOf, toOut, toSrc, total, voiceWords } from './time.js';
import { ASPECTS } from './presets.js';
import { loadLut } from './grade.js';
import { fileUrl } from '../mesin/aset.js';
const put = (el, ref) => { fileUrl(ref).then(u => { if (u) el.src = u; else el.onerror?.(); }).catch(() => el.onerror?.()); return el; };

export class Player {
  constructor(canvas, host, pid) {
    this.cv = canvas; this.x = canvas.getContext('2d', { alpha: false }); this.host = host; this.t = 0; this.playing = false; this.i = 0; this.els = {}; this.imgs = {}; this.buf = {}; this.ls = new Set(); this.meta = {}; this.presets = []; this.brand = null;
    const v = this.v = document.createElement('video'); v.playsInline = true; v.preload = 'auto'; put(v, 'video/' + pid); host.append(v);
    v.addEventListener('loadeddata', () => this.seek(this.t)); v.addEventListener('seeked', () => { this.seeking = false; if (!this.playing) this.draw(); }); v.addEventListener('error', () => this.onerror?.()); v.addEventListener('ended', () => { if (this.playing && !this.tail) this.advance(); });
    this.loop = this.loop.bind(this); this.redraw = () => { if (!this.playing) this.draw(); };
  }
  on(f) { this.ls.add(f); return () => this.ls.delete(f); }
  tell() { this.ls.forEach(f => f(this.t, this.playing)); }
  setClip(c) {
    const old = this.clip; this.clip = c; const [aw, ah] = ASPECTS[c.aspect] || ASPECTS['9:16'], k = 720 / Math.min(aw, ah), W = Math.round(aw * k), H = Math.round(ah * k);
    if (!this.R || this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; this.R ? this.R.resize(W, H) : this.R = new Renderer(W, H); }
    this.cut = total(c.segs); this.dur = lenOf(c); if (c.color.lut) loadLut(c.color.lut).then(this.redraw);
    const m = c.music.asset; if (m !== this.mid) { this.mid = m; this.music?.pause(); this.music = m ? put(Object.assign(new Audio(), { loop: true, preload: 'auto' }), 'asset/' + m) : null; if (this.playing) this.syncMusic(true); }
    if (this.music) this.music.volume = clamp(c.music.vol * (c.music.duck ? .7 : 1)); this.v.volume = clamp(c.audio.voice);
    const live = new Set(c.broll.map(b => b.id)); for (const id in this.els) if (!live.has(id)) { this.els[id].remove(); delete this.els[id]; }
    if (!old || old.id !== c.id) this.R.reset();
    if (old && old.segs !== c.segs) { const o = this.playing ? null : toOut(c.segs, this.src ?? c.segs[0].s); this.seek(Math.min(o ?? this.t, this.dur)); } else if (!this.playing) this.draw();
  }
  asset(id, t, item) {
    const m = this.meta[id]; if (!m) return null;
    if (m.kind === 'image') { let g = this.imgs[id]; if (!g) { g = this.imgs[id] = new Image(); g.onload = this.redraw; put(g, 'asset/' + id); } return g.complete && g.naturalWidth ? { im: g, w: g.naturalWidth, h: g.naturalHeight } : null; }
    if (m.kind !== 'video') return null;
    let v = this.els[item.id]; if (v && v.dataset.a !== id) { v.remove(); v = null; }
    if (!v) { v = this.els[item.id] = document.createElement('video'); v.dataset.a = id; v.muted = true; v.playsInline = true; v.loop = true; v.preload = 'auto'; put(v, 'asset/' + id); v.onseeked = v.onloadeddata = this.redraw; this.host.append(v); }
    const want = t % (m.dur || 1); v.seen = performance.now(); if (Math.abs(v.currentTime - want) > (this.playing ? .35 : .05) && !v.seeking) v.currentTime = want; if (this.playing && v.paused) v.play().catch(() => { });
    return v.readyState >= 2 ? { im: v, w: v.videoWidth, h: v.videoHeight } : null;
  }
  draw() {
    if (!this.clip || !this.R) return; const v = this.v, ok = v.readyState >= 2 && !this.seeking;
    this.R.frame(this.x, this.clip, this.t, { main: ok ? { im: v, w: v.videoWidth, h: v.videoHeight } : null, asset: (a, t, b) => this.asset(a, t, b), presets: this.presets, brand: this.brand, redraw: this.redraw, still: !this.playing });
    this.after?.(this.x, this.cv.width, this.cv.height);
  }
  seek(t) {
    if (!this.clip) return; this.t = clamp(t, 0, Math.max(0, this.dur - .01)); const S = toSrc(this.clip.segs, this.t); this.i = S.i; this.src = S.src; this.last = this.t;
    const was = this.tail; this.tail = this.dur > this.cut && this.t >= this.cut; if (this.tail) this.t0 = performance.now() - (this.t - this.cut) * 1000; if (this.playing && was !== this.tail) this.tail ? this.v.pause() : this.v.play().catch(() => this.pause());
    if (this.v.readyState >= 1 && Math.abs(this.v.currentTime - S.src) > .004) { this.seeking = true; this.v.currentTime = S.src; } else this.draw(); if (this.playing) this.syncMusic(true); this.tell();
  }
  syncMusic(force) { const a = this.music; if (!a) return; const w = ((this.clip.music.offset || 0) + this.t) % (a.duration || 1e9); if (force || Math.abs(a.currentTime - w) > .4) try { a.currentTime = w; } catch { } if (a.paused) a.play().catch(() => { }); }
  async play() {
    if (this.playing || !this.clip) return; this.ac ||= new (window.AudioContext || window.webkitAudioContext)(); this.ac.resume?.(); this.clip.sfx.forEach(s => this.load(s.asset));
    if (this.t >= this.dur - .06) this.seek(0); this.playing = true; if (this.tail) this.t0 = performance.now() - (this.t - this.cut) * 1000; else try { await this.v.play(); } catch { this.playing = false; this.tell(); return; } if (!this.playing) { this.v.pause(); return; } this.last = this.t; this.syncMusic(true); this.tell(); this.raf = requestAnimationFrame(this.loop);
  }
  pause() { if (!this.playing) return; this.playing = false; this.v.pause(); this.music?.pause(); for (const k in this.els) this.els[k].pause(); cancelAnimationFrame(this.raf); this.draw(); this.tell(); }
  toggle() { this.playing ? this.pause() : this.play(); }
  async load(id) { if (!id || this.buf[id]) return this.buf[id]; this.buf[id] = 'load'; try { const r = await fetch(await fileUrl('asset/' + id)); this.buf[id] = await this.ac.decodeAudioData(await r.arrayBuffer()); } catch { delete this.buf[id]; } return this.buf[id]; }
  async blip(id, vol = .5) { this.ac ||= new (window.AudioContext || window.webkitAudioContext)(); this.ac.resume?.(); let b = await this.load(id); if (b === 'load' || !b) return; const s = this.ac.createBufferSource(), g = this.ac.createGain(); s.buffer = b; g.gain.value = vol; s.connect(g).connect(this.ac.destination); s.start(); }
  advance() { const n = this.i + 1, S = this.clip.segs; if (n >= S.length) { if (this.dur > this.cut) { this.tail = true; this.t0 = performance.now(); this.t = this.cut; this.v.pause(); return true; } this.t = this.dur - .01; this.pause(); return false; } const same = Math.abs(S[n].s - this.v.currentTime) < .05; this.i = n; this.t = S.slice(0, n).reduce((a, s) => a + s.e - s.s, 0); if (!same) { this.seeking = true; this.v.currentTime = S[n].s; } if (this.v.ended || this.v.paused) this.v.play().catch(() => this.pause()); return true; }
  loop() {
    if (!this.playing) return; if (this.tail) { this.t = this.cut + (performance.now() - this.t0) / 1000; if (this.t >= this.dur - .02) { this.t = this.dur - .01; return this.pause(); } this.last = this.t; this.syncMusic(); this.draw(); this.tell(); this.raf = requestAnimationFrame(this.loop); return; }
    const S = this.clip.segs, s = S[Math.min(this.i, S.length - 1)];
    if (!this.seeking && !this.v.seeking) { const c = this.v.currentTime; if (c >= s.e - .012) { if (!this.advance()) return; } else { let at = 0; for (let k = 0; k < this.i; k++) at += S[k].e - S[k].s; this.t = clamp(at + c - s.s, at, this.dur); } }
    this.src = toSrc(S, this.t).src; const mute = voiceWords(this.clip).some(w => w.bleep && this.src >= w.s && this.src < w.e); if (this.v.muted !== mute) this.v.muted = mute;
    for (const f of this.clip.sfx) { const o = toOut(S, f.t); if (o != null && o > this.last - 1e-3 && o <= this.t && this.t - this.last < .5) this.blip(f.asset, f.vol); }
    this.last = this.t; const now = performance.now(); for (const k in this.els) if (now - (this.els[k].seen || 0) > 300 && !this.els[k].paused) this.els[k].pause();
    this.syncMusic(); this.draw(); this.tell(); this.raf = requestAnimationFrame(this.loop);
  }
  destroy() { this.pause(); this.dead = true; this.music?.pause(); this.v.removeAttribute('src'); this.v.load(); this.host.replaceChildren(); this.ac?.close?.(); this.ls.clear(); }
}
