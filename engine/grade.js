import { assetFile } from '../mesin/aset.js';
import { FILTERS } from './presets.js';
// Warna, LUT, efek, dan penghapus green screen lewat WebGL. ctx.filter dihindari karena tidak ada di Safari.
const VS = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
const FS = `precision highp float;varying vec2 v;uniform sampler2D T,L;uniform vec2 R;uniform float br,co,sa,te,fa,vi,gr,tm,ln,lm,key;uniform vec3 sh,hi,kc;uniform float kt;uniform int fx;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 lut(vec3 c){float n=ln,b=clamp(c.b,0.,1.)*(n-1.),b0=floor(b),b1=min(b0+1.,n-1.);vec2 q=clamp(c.rg,0.,1.)*(n-1.)+.5;vec3 a=texture2D(L,vec2((q.x+b0*n)/(n*n),q.y/n)).rgb,d=texture2D(L,vec2((q.x+b1*n)/(n*n),q.y/n)).rgb;return mix(a,d,b-b0);}
void main(){vec2 u=v;
if(fx==4)u.x=u.x>.5?1.-u.x:u.x;
if(fx==9)u+=(vec2(h(vec2(floor(tm*20.),1.)),h(vec2(floor(tm*20.),2.)))-.5)*.012;
if(fx==3){vec2 k=R/ (R.x/72.);u=(floor(u*k)+.5)/k;}
if(fx==2){float l=floor(u.y*R.y/6.);u.x+=(h(vec2(l,floor(tm*24.)))-.5)*.004+smoothstep(.02,.0,abs(u.y-fract(tm*.13)))*.02;}
vec4 s=texture2D(T,u);vec3 c=s.rgb;
if(key>.5){vec3 d=c-kc;vec3 w=vec3(.299,.587,.114);float cb=dot(d,vec3(-.169,-.331,.5)),cr=dot(d,vec3(.5,-.419,-.081));float a=smoothstep(kt*.55,kt*.55+.12,length(vec2(cb,cr))*1.4);float sp=kc.g>kc.b?max(0.,c.g-max(c.r,c.b)):max(0.,c.b-max(c.r,c.g));if(kc.g>kc.b)c.g-=sp;else c.b-=sp;gl_FragColor=vec4(c*a,a)*s.a;return;}
if(fx==1||fx==2){float o=fx==1?.006:.003;c.r=texture2D(T,u+vec2(o,0.)).r;c.b=texture2D(T,u-vec2(o,0.)).b;}
if(fx==8||fx==10){vec3 a=vec3(0.);float r=fx==8?9.:1.2;for(int i=0;i<8;i++){float g=float(i)*.7854;a+=texture2D(T,u+vec2(cos(g),sin(g))*r/R).rgb;}a/=8.;c=fx==8?mix(c,1.-(1.-c)*(1.-a*.55),.7):c+(c-a)*1.1;}
c+=br;c=(c-.5)*(1.+co)+.5;float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,1.+sa);c.r+=te*.16;c.b-=te*.16;c.g+=te*.02;
c+=sh*(1.-smoothstep(0.,.6,l))+hi*smoothstep(.4,1.,l);c=c*(1.-fa)+fa;
if(ln>1.)c=mix(c,lut(c),lm);
if(fx==5)c*=.86+.14*sin(v.y*R.y*1.2);
if(fx==6)c=mix(vec3(.07,.19,.17),vec3(1.,.72,.78),smoothstep(.05,.95,l));
if(fx==7){vec2 g=fract(gl_FragCoord.xy/9.)-.5;c=mix(c,vec3(step(length(g),l*.72)),.55);}
vec2 q=v-.5;c*=1.-vi*smoothstep(.25,.85,length(q)*1.15);c+=(h(v*R+fract(tm)*91.)-.5)*gr*.5;
gl_FragColor=vec4(clamp(c,0.,1.),1.);}`;
const FXID = ['none', 'rgb', 'vhs', 'pixel', 'mirror', 'scan', 'duo', 'half', 'soft', 'tremor', 'sharp'];
export const luts = new Map();
export function parseCube(txt) {
  let n = 0; const v = [];
  for (const l of txt.split(/\r?\n/)) { const m = l.match(/^\s*LUT_3D_SIZE\s+(\d+)/); if (m) n = +m[1]; else if (/^\s*-?[\d.]+(e[-+]?\d+)?\s+-?[\d.]/i.test(l)) v.push(...l.trim().split(/\s+/).slice(0, 3).map(Number)); }
  if (n < 2 || n > 65 || v.length < n ** 3 * 3) return null;
  const d = new Uint8Array(n ** 3 * 4);
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) { const i = (r + g * n + b * n * n) * 3, o = (g * n * n + b * n + r) * 4; for (let k = 0; k < 3; k++) d[o + k] = Math.max(0, Math.min(255, Math.round(v[i + k] * 255))); d[o + 3] = 255; }
  return { n, d };
}
export async function loadLut(id) {
  if (!id || luts.has(id)) return;
  luts.set(id, null);
  try { const f = await assetFile(id); if (f) luts.set(id, parseCube(await f.text())); } catch { luts.delete(id); }
}
export class Grade {
  constructor() { this.c = document.createElement('canvas'); this.c.addEventListener('webglcontextlost', e => { e.preventDefault(); this.gl = null; }); this.c.addEventListener('webglcontextrestored', () => this.init()); this.init(); }
  init() {
    const gl = this.c.getContext('webgl', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false }); this.gl = gl; if (!gl) return;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); return o; };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(p, 'p'), 2, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(gl.getAttribLocation(p, 'p'));
    this.u = n => gl.getUniformLocation(p, n); this.U = {}; for (const n of ['T', 'L', 'R', 'br', 'co', 'sa', 'te', 'fa', 'vi', 'gr', 'tm', 'ln', 'lm', 'key', 'sh', 'hi', 'kc', 'kt', 'fx']) this.U[n] = this.u(n);
    const tex = i => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b); return t; };
    this.t0 = tex(0); this.t1 = tex(1); gl.uniform1i(this.U.T, 0); gl.uniform1i(this.U.L, 1); this.lutId = null;
  }
  static neutral(c) { return !c || ((c.filter || 'asli') === 'asli' || !c.mix) && !c.bright && !c.contrast && !c.sat && !c.temp && !c.vignette && !c.grain && (c.fx || 'none') === 'none' && !luts.get(c.lut); }
  run(src, w, h, o) {
    const gl = this.gl; if (!gl || gl.isContextLost()) return null;
    if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; }
    gl.viewport(0, 0, w, h); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.t0); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    const U = this.U, f = (n, v) => gl.uniform1f(U[n], v), f3 = (n, v) => gl.uniform3f(U[n], ...v);
    gl.uniform2f(U.R, w, h); f('br', o.br || 0); f('co', o.co || 0); f('sa', o.sa || 0); f('te', o.te || 0); f('fa', o.fa || 0); f('vi', o.vi || 0); f('gr', o.gr || 0); f('tm', o.tm || 0); f('lm', o.lm ?? 1); f3('sh', o.sh || [0, 0, 0]); f3('hi', o.hi || [0, 0, 0]);
    f('key', o.key ? 1 : 0); f3('kc', o.key || [0, 1, 0]); f('kt', o.kt || .35); gl.uniform1i(U.fx, o.fx || 0); f('ln', o.lut ? o.lut.n : 0);
    if (o.lut && this.lutId !== o.lut) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.t1); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, o.lut.n ** 2, o.lut.n, 0, gl.RGBA, gl.UNSIGNED_BYTE, o.lut.d); this.lutId = o.lut; }
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); return this.c;
  }
  color(src, w, h, c, tm) {
    const f = FILTERS[c.filter] || {}, m = c.mix ?? 1, v3 = a => (a || [0, 0, 0]).map(x => x * m);
    return this.run(src, w, h, { br: (f.b || 0) * m + (c.bright || 0) * .4, co: (f.c || 0) * m + (c.contrast || 0) * .6, sa: Math.max(-1, (f.s || 0) * m + (c.sat || 0)), te: (f.t || 0) * m + (c.temp || 0), fa: (f.f || 0) * m, vi: (f.v || 0) * m + (c.vignette || 0), gr: (f.g || 0) * m + (c.grain || 0), sh: v3(f.sh), hi: v3(f.hi), fx: Math.max(0, FXID.indexOf(c.fx || 'none')), lut: luts.get(c.lut), tm });
  }
  chroma(src, w, h, hex, tol) { const n = parseInt(hex.slice(1), 16); return this.run(src, w, h, { key: [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255], kt: tol }); }
}
