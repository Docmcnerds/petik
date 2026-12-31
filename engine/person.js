// Pemisah orang dari latar, berjalan di perangkat memakai MediaPipe.
let seg = null, loading = null, last = 0, failed = false;
export const personReady = () => !!seg;
export const personFailed = () => failed;
export function loadPerson() {
  return loading ||= (async () => {
    const { FilesetResolver, ImageSegmenter } = await import('../vendor/mediapipe/vision_bundle.mjs');
    const fs = await FilesetResolver.forVisionTasks(new URL('../vendor/mediapipe/wasm', import.meta.url).href);
    seg = await ImageSegmenter.createFromOptions(fs, { baseOptions: { modelAssetPath: new URL('../vendor/mediapipe/selfie_segmenter.tflite', import.meta.url).href, delegate: 'CPU' }, runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false });
  })().catch(e => { failed = true; loading = null; throw e; });
}
const small = document.createElement('canvas'), mask = document.createElement('canvas');
export function cutout(src, W, H, out) {
  if (!seg) return false;
  const k = 256 / Math.max(W, H), w = Math.round(W * k), h = Math.round(H * k);
  if (small.width !== w || small.height !== h) { small.width = mask.width = w; small.height = mask.height = h; }
  small.getContext('2d', { willReadFrequently: true }).drawImage(src, 0, 0, w, h);
  last = Math.max(last + 1, Math.round(performance.now()));
  const r = seg.segmentForVideo(small, last), m = r.confidenceMasks[0], a = m.getAsFloat32Array(), id = new ImageData(w, h);
  for (let i = 0; i < a.length; i++) id.data[i * 4 + 3] = Math.max(0, Math.min(1, (a[i] - .35) / .4)) * 255;
  r.close();
  mask.getContext('2d').putImageData(id, 0, 0);
  const x = out.getContext('2d'); x.globalCompositeOperation = 'copy'; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(mask, 0, 0, W, H); x.globalCompositeOperation = 'source-in'; x.drawImage(src, 0, 0, W, H); x.globalCompositeOperation = 'source-over';
  return true;
}
