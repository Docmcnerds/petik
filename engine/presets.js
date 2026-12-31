import { assetFile } from '../mesin/aset.js';
// Gaya orisinal Petik. size dalam piksel untuk kanvas selebar 1080.
export const FONTS = {
  Anton: ['anton-400', 400], 'Bebas Neue': ['bebas-neue-400', 400], Poppins: ['poppins-800', 800], 'Poppins Semi': ['poppins-600', 600], Montserrat: ['montserrat-900', 900], 'Montserrat Bold': ['montserrat-700', 700],
  'Archivo Black': ['archivo-black-400', 400], Bangers: ['bangers-400', 400], 'Luckiest Guy': ['luckiest-guy-400', 400], 'Lilita One': ['lilita-one-400', 400], 'Playfair Display': ['playfair-display-700', 700],
  'DM Serif Display': ['dm-serif-display-400', 400], 'Instrument Serif': ['instrument-serif-400', 400], Caveat: ['caveat-700', 700], 'Permanent Marker': ['permanent-marker-400', 400], 'Space Grotesk': ['space-grotesk-700', 700],
  Oswald: ['oswald-700', 700], Syne: ['syne-800', 800], Unbounded: ['unbounded-800', 800], 'Bricolage Grotesque': ['bricolage-grotesque-700', 700], Figtree: ['figtree-700', 700], 'Press Start 2P': ['press-start-2p-400', 400], 'Special Elite': ['special-elite-400', 400],
};
const FONT_DIR = new URL('../fonts/', import.meta.url).href;
export async function loadFonts(assets = []) {
  const jobs = [];
  for (const [n, [f]] of Object.entries(FONTS)) if (!loadFonts[n]) { loadFonts[n] = 1; jobs.push(new FontFace('PTK ' + n, `url(${FONT_DIR}${f}.woff2)`).load().then(x => document.fonts.add(x)).catch(() => { loadFonts[n] = 0; })); }
  for (const a of assets) if (a.kind === 'font' && !loadFonts[a.id]) { loadFonts[a.id] = 1; jobs.push(assetFile(a.id).then(f => f.arrayBuffer()).then(b => new FontFace('PTK ' + a.id, b).load()).then(x => document.fonts.add(x)).catch(() => { loadFonts[a.id] = 0; })); }
  await Promise.all(jobs);
}
export const fontCss = (name, size) => `${size}px "PTK ${name}", "Segoe UI", system-ui, sans-serif`;

export const ANIMS = { none: 'Tanpa animasi', pop: 'Pop', up: 'Naik', drop: 'Jatuh', left: 'Geser', zoom: 'Mengecil masuk', bounce: 'Memantul', spin: 'Berputar', flip: 'Balik', stretch: 'Melar', swing: 'Ayun', type: 'Ketik', fade: 'Muncul halus', wave: 'Ombak', shake: 'Getar' };
export const CATS = { tegas: 'Tegas', kotak: 'Kotak sorot', kata: 'Kata demi kata', elegan: 'Elegan', ceria: 'Ceria', cahaya: 'Cahaya', polos: 'Polos', retro: 'Retro' };

const D = { font: 'Poppins', size: 78, color: '#FFFFFF', hl: '#FFD84D', reveal: 'page', anim: 'pop', max: 4, upper: false, stroke: '#000000', sw: 0, shadow: .45, lh: 1.16 };
const rows = [
  // Tegas
  ['petik', 'Petik', 'tegas', { font: 'Bricolage Grotesque', size: 88, hl: '#FF8FA8', sw: 12, anim: 'pop' }],
  ['baliho', 'Baliho', 'tegas', { font: 'Anton', size: 104, upper: true, sw: 12, hl: '#FFD84D', anim: 'pop' }],
  ['headline', 'Headline', 'tegas', { font: 'Archivo Black', size: 78, upper: true, sw: 10, hl: '#5BE3A5', anim: 'up' }],
  ['orasi', 'Orasi', 'tegas', { font: 'Montserrat', size: 80, upper: true, sw: 12, hl: '#FF5D5D', max: 3, anim: 'zoom' }],
  ['tiang', 'Tiang', 'tegas', { font: 'Bebas Neue', size: 122, upper: true, sw: 9, hl: '#6FD3FF', anim: 'stretch' }],
  ['palang', 'Palang', 'tegas', { font: 'Oswald', size: 92, upper: true, sw: 10, hl: '#FFB13D', anim: 'left' }],
  ['tribun', 'Tribun', 'tegas', { font: 'Poppins', size: 82, sw: 12, hl: '#B7F26B', anim: 'bounce' }],
  ['hantam', 'Hantam', 'tegas', { font: 'Anton', size: 124, upper: true, sw: 14, hl: '#FF4B3E', max: 2, anim: 'shake' }],
  ['megafon', 'Megafon', 'tegas', { font: 'Unbounded', size: 62, sw: 10, hl: '#FFD84D', max: 3, anim: 'zoom' }],
  // Kotak sorot
  ['stabilo', 'Stabilo', 'kotak', { font: 'Poppins', size: 76, box: '#FFE14A', boxText: '#1A1A1A', sw: 8, anim: 'none' }],
  ['label', 'Label merah', 'kotak', { font: 'Montserrat', size: 74, box: '#E8344E', boxText: '#FFFFFF', upper: true, sw: 8, anim: 'pop' }],
  ['stiker', 'Stiker', 'kotak', { font: 'Lilita One', size: 86, bg: '#FFFFFF', color: '#17322B', hl: '#E5396B', shadow: .2, anim: 'pop' }],
  ['daun', 'Daun', 'kotak', { font: 'Bricolage Grotesque', size: 78, box: '#2F8F6B', boxText: '#FFFFFF', sw: 8, anim: 'up' }],
  ['laut', 'Laut', 'kotak', { font: 'Poppins', size: 74, box: '#2B6BFF', boxText: '#FFFFFF', sw: 8, anim: 'none' }],
  ['anggur', 'Anggur', 'kotak', { font: 'Syne', size: 72, box: '#7A3FF2', boxText: '#FFFFFF', sw: 8, anim: 'pop' }],
  ['arsip', 'Arsip', 'kotak', { font: 'Special Elite', size: 66, bg: '#F2ECDD', color: '#22201C', hl: '#B3261E', shadow: 0, anim: 'fade' }],
  ['papan', 'Papan tulis', 'kotak', { font: 'Caveat', size: 100, bg: '#1F4438', color: '#F3FFF9', hl: '#FFE27A', shadow: 0, anim: 'fade' }],
  ['malam', 'Kartu malam', 'kotak', { font: 'Figtree', size: 66, bg: '#101418E0', color: '#B9C4C9', hl: '#FFFFFF', shadow: 0, max: 6, anim: 'fade' }],
  ['tiket', 'Tiket', 'kotak', { font: 'Space Grotesk', size: 70, bg: '#FF8A3D', color: '#2A1204', hl: '#FFFFFF', shadow: 0, anim: 'left' }],
  ['kaca', 'Kaca', 'kotak', { font: 'Figtree', size: 68, bg: '#FFFFFF3D', color: '#FFFFFF', hl: '#FFF3B0', shadow: .3, max: 5, anim: 'fade' }],
  // Kata demi kata
  ['satu', 'Satu kata', 'kata', { font: 'Poppins', size: 128, max: 1, sw: 14, anim: 'pop' }],
  ['satu-kapital', 'Satu kapital', 'kata', { font: 'Anton', size: 178, max: 1, upper: true, sw: 16, color: '#FFFFFF', hl: '#FFFFFF', anim: 'zoom' }],
  ['satu-warna', 'Satu berwarna', 'kata', { font: 'Archivo Black', size: 122, max: 1, upper: true, sw: 12, cycle: ['#FFD84D', '#FF7A9A', '#6FE3FF', '#A8F06A'], anim: 'bounce' }],
  ['satu-kotak', 'Satu kotak', 'kata', { font: 'Montserrat', size: 104, max: 1, box: '#FFFFFF', boxText: '#111111', upper: true, anim: 'flip' }],
  ['satu-serif', 'Satu serif', 'kata', { font: 'Instrument Serif', size: 160, max: 1, anim: 'fade' }],
  ['menyusun', 'Menyusun', 'kata', { font: 'Poppins', size: 84, reveal: 'word', max: 5, sw: 10, anim: 'up' }],
  ['mengetik', 'Mengetik', 'kata', { font: 'Space Grotesk', size: 74, reveal: 'word', max: 6, anim: 'type', sw: 6 }],
  ['berjatuhan', 'Berjatuhan', 'kata', { font: 'Luckiest Guy', size: 88, reveal: 'word', max: 4, sw: 12, anim: 'drop' }],
  ['ayunan', 'Ayunan', 'kata', { font: 'Lilita One', size: 92, reveal: 'word', max: 4, sw: 12, hl: '#8CEBFF', anim: 'swing' }],
  ['kartu-kata', 'Kartu kata', 'kata', { font: 'Figtree', size: 78, reveal: 'word', max: 3, wordBg: '#FFFFFF', color: '#15211D', hl: '#E5396B', shadow: .15, anim: 'pop' }],
  // Elegan
  ['sampul', 'Sampul majalah', 'elegan', { font: 'Playfair Display', size: 84, hl: '#FFFFFF', color: '#FFFFFFC7', anim: 'fade' }],
  ['campur', 'Campur huruf', 'elegan', { font: 'Figtree', size: 74, fontB: 'Instrument Serif', scaleB: 1.38, hl: '#FFFFFF', color: '#FFFFFF', anim: 'fade', reveal: 'word', max: 5 }],
  ['kutipan', 'Kutipan', 'elegan', { font: 'DM Serif Display', size: 86, hl: '#FFE6B3', anim: 'up', max: 5 }],
  ['galeri', 'Galeri', 'elegan', { font: 'Instrument Serif', size: 104, hl: '#FFFFFF', color: '#FFFFFFB0', anim: 'fade', max: 5 }],
  ['tanda', 'Garis bawah', 'elegan', { font: 'Figtree', size: 76, under: '#FF8FA8', hl: '#FFFFFF', anim: 'none', max: 5 }],
  ['dokumenter', 'Dokumenter', 'elegan', { font: 'Poppins Semi', size: 56, hl: '#FFFFFF', color: '#FFFFFFD9', max: 7, anim: 'fade' }],
  ['presentasi', 'Presentasi', 'elegan', { font: 'Bricolage Grotesque', size: 94, hl: '#FFFFFF', color: '#FFFFFF66', max: 4, anim: 'none', shadow: .3 }],
  ['bisik', 'Bisik', 'elegan', { font: 'Caveat', size: 108, hl: '#FFF1C2', anim: 'fade', max: 5 }],
  // Ceria
  ['permen', 'Permen', 'ceria', { font: 'Lilita One', size: 94, color: '#FFFFFF', hl: '#FF6FB1', stroke: '#5A1B6B', sw: 16, anim: 'bounce' }],
  ['komik', 'Komik', 'ceria', { font: 'Bangers', size: 110, upper: true, hl: '#FFE14A', sw: 14, anim: 'spin' }],
  ['mainan', 'Mainan', 'ceria', { font: 'Luckiest Guy', size: 88, hl: '#6BE8FF', stroke: '#143A7A', sw: 16, anim: 'pop' }],
  ['pelangi', 'Pelangi', 'ceria', { font: 'Poppins', size: 84, cycle: ['#FF6B6B', '#FFC94D', '#5BE3A5', '#6FB8FF', '#C38BFF'], sw: 12, anim: 'wave' }],
  ['spidol', 'Spidol', 'ceria', { font: 'Permanent Marker', size: 84, hl: '#FF9A3D', sw: 9, anim: 'swing' }],
  ['jeli', 'Jeli', 'ceria', { font: 'Unbounded', size: 60, hl: '#B9FF66', stroke: '#0F4B3A', sw: 14, anim: 'stretch', max: 3 }],
  ['rambutan', 'Rambutan', 'ceria', { font: 'Lilita One', size: 94, color: '#FFF4E3', hl: '#C9F26B', stroke: '#A3182F', sw: 18, anim: 'bounce' }],
  // Cahaya
  ['neon', 'Papan neon', 'cahaya', { font: 'Syne', size: 82, color: '#FFFFFF', hl: '#FFFFFF', glow: '#FF3DA6', anim: 'fade' }],
  ['laser', 'Laser', 'cahaya', { font: 'Oswald', size: 94, upper: true, glow: '#2BE4FF', hl: '#D9FBFF', anim: 'left' }],
  ['kunang', 'Kunang-kunang', 'cahaya', { font: 'Figtree', size: 78, glow: '#FFD84D', color: '#FFFFFFB3', hl: '#FFF3C4', anim: 'none' }],
  ['bara', 'Bara', 'cahaya', { font: 'Anton', size: 108, upper: true, glow: '#FF5A1F', hl: '#FFD2A8', anim: 'up' }],
  ['aurora', 'Aurora', 'cahaya', { font: 'Unbounded', size: 60, grad: ['#8CFFD2', '#8FB7FF'], glow: '#3E8BFF', anim: 'fade', max: 3 }],
  ['emas', 'Emas', 'cahaya', { font: 'Playfair Display', size: 90, grad: ['#FFF3C4', '#D8982B'], hl: '#FFFFFF', sw: 0, anim: 'up' }],
  // Polos
  ['bersih', 'Bersih', 'polos', { font: 'Figtree', size: 70, hl: '#FFFFFF', anim: 'none', max: 6, sw: 6 }],
  ['berita', 'Teks berita', 'polos', { font: 'Poppins Semi', size: 54, bg: '#000000B8', hl: '#FFFFFF', shadow: 0, anim: 'none', max: 7 }],
  ['kuning', 'Kuning klasik', 'polos', { font: 'Figtree', size: 68, color: '#FFE34D', hl: '#FFE34D', sw: 8, anim: 'none', max: 6 }],
  ['redup', 'Redup terang', 'polos', { font: 'Figtree', size: 78, color: '#FFFFFF70', hl: '#FFFFFF', anim: 'none', max: 5 }],
  ['mini', 'Mini', 'polos', { font: 'Space Grotesk', size: 50, sw: 5, hl: '#FFFFFF', anim: 'none', max: 7 }],
  ['garis', 'Hanya garis', 'polos', { font: 'Montserrat', size: 86, outline: true, upper: true, stroke: '#FFFFFF', sw: 5, hl: '#FFFFFF', anim: 'none' }],
  // Retro
  ['piksel', 'Piksel', 'retro', { font: 'Press Start 2P', size: 48, hl: '#7CFF6B', stroke: '#0B1B3A', sw: 14, anim: 'type', reveal: 'word', max: 4, lh: 1.5 }],
  ['mesin-tik', 'Mesin tik', 'retro', { font: 'Special Elite', size: 72, sw: 7, hl: '#FFFFFF', anim: 'type', reveal: 'word', max: 6 }],
  ['kaset', 'Kaset', 'retro', { font: 'Bebas Neue', size: 112, upper: true, ghost: ['#FF2E63', '#24E1FF'], hl: '#FFFFFF', shadow: 0, anim: 'shake' }],
  ['bioskop', 'Bioskop lama', 'retro', { font: 'DM Serif Display', size: 82, color: '#F6E3B4', hl: '#FFFFFF', sw: 6, anim: 'fade', max: 5 }],
  ['disko', 'Disko', 'retro', { font: 'Bangers', size: 112, grad: ['#FF7AC6', '#FFB13D'], stroke: '#3A0F54', sw: 14, anim: 'swing' }],
];
export const CAPS = Object.fromEntries(rows.map(([id, name, cat, o]) => [id, { ...D, ...o, id, name, cat }]));

export const HOOKS = Object.fromEntries([
  ['kertas', 'Kertas', { font: 'Bricolage Grotesque', size: 70, shape: 'block', bg: '#FFFFFF', color: '#15211D' }],
  ['kertas-gelap', 'Kertas gelap', { font: 'Bricolage Grotesque', size: 70, shape: 'block', bg: '#12181A', color: '#FFFFFF' }],
  ['merah', 'Papan merah', { font: 'Montserrat', size: 66, shape: 'block', bg: '#D92B45', color: '#FFFFFF', upper: true }],
  ['jambu', 'Jambu', { font: 'Lilita One', size: 80, shape: 'pill', bg: '#F0567A', color: '#FFFFFF' }],
  ['selotip', 'Selotip', { font: 'Permanent Marker', size: 70, shape: 'tape', bg: '#FFE9A8', color: '#2A2210' }],
  ['breaking', 'Kabar kilat', { font: 'Oswald', size: 74, shape: 'news', bg: '#FFFFFF', color: '#111111', accent: '#D3122E', upper: true }],
  ['balon', 'Balon obrolan', { font: 'Figtree', size: 64, shape: 'bubble', bg: '#FFFFFF', color: '#111111' }],
  ['besar', 'Besar bergaris', { font: 'Anton', size: 106, shape: 'none', color: '#FFFFFF', stroke: '#000000', sw: 14, upper: true }],
  ['kuning-besar', 'Kuning besar', { font: 'Archivo Black', size: 82, shape: 'none', color: '#FFE14A', stroke: '#000000', sw: 14, upper: true }],
  ['mawar', 'Serif lembut', { font: 'Playfair Display', size: 84, shape: 'none', color: '#FFFFFF', shadow: .6 }],
  ['tiket-hook', 'Karcis', { font: 'Space Grotesk', size: 66, shape: 'ticket', bg: '#FF8A3D', color: '#2A1204' }],
  ['pena', 'Tulisan tangan', { font: 'Caveat', size: 104, shape: 'none', color: '#FFFFFF', shadow: .7 }],
  ['neon-hook', 'Neon', { font: 'Syne', size: 78, shape: 'frame', color: '#FFFFFF', glow: '#FF3DA6', accent: '#FF3DA6' }],
  ['kutip', 'Tanda petik', { font: 'Instrument Serif', size: 92, shape: 'quote', bg: '#12312B', color: '#FFFFFF', accent: '#F0567A' }],
  ['kapsul', 'Kapsul biru', { font: 'Poppins', size: 62, shape: 'pill', bg: '#2B6BFF', color: '#FFFFFF' }],
  ['geser', 'Kotak geser', { font: 'Archivo Black', size: 70, shape: 'geser', bg: '#FFFFFF', color: '#15211D', accent: '#F0567A' }],
  ['geser-kuning', 'Geser kuning', { font: 'Bricolage Grotesque', size: 76, shape: 'geser', bg: '#FFE14A', color: '#1A1A1A', accent: '#15211D' }],
  ['kuas', 'Sapuan stabilo', { font: 'Poppins', size: 70, shape: 'kuas', bg: '#FFE14A', color: '#1A1A1A' }],
  ['kuas-hijau', 'Sapuan hijau', { font: 'Montserrat', size: 66, shape: 'kuas', bg: '#1F7355', color: '#FFFFFF', upper: true }],
  ['jendela', 'Jendela', { font: 'Figtree', size: 62, shape: 'jendela', bg: '#F4F8F6', color: '#15211D', accent: '#12312B' }],
  ['garis-hook', 'Garis tegas', { font: 'Syne', size: 80, shape: 'garis', color: '#FFFFFF', accent: '#5BE3A5', shadow: .6 }],
  ['dua-warna', 'Dua warna', { font: 'Anton', size: 104, shape: 'none', color: '#FFFFFF', color2: '#FFD84D', stroke: '#000000', sw: 14, upper: true }],
  ['dua-merah', 'Dua warna merah', { font: 'Montserrat', size: 78, shape: 'none', color: '#FFFFFF', color2: '#FF5D5D', stroke: '#000000', sw: 13, upper: true }],
  ['tab', 'Tab miring', { font: 'Oswald', size: 82, shape: 'miring', bg: '#2B6BFF', color: '#FFFFFF', upper: true }],
  ['tab-hitam', 'Tab hitam', { font: 'Bebas Neue', size: 104, shape: 'miring', bg: '#111716', color: '#FFE14A', upper: true }],
  ['catatan', 'Catatan tempel', { font: 'Caveat', size: 92, shape: 'catatan', bg: '#FFF1A6', color: '#2A2210' }],
  ['mesin-tik-hook', 'Naskah tik', { font: 'Special Elite', size: 64, shape: 'block', bg: '#F2ECDD', color: '#22201C' }],
  ['piksel-hook', 'Layar piksel', { font: 'Press Start 2P', size: 44, shape: 'geser', bg: '#0B1B3A', color: '#7CFF6B', accent: '#7CFF6B' }],
  ['emas-hook', 'Emas', { font: 'DM Serif Display', size: 92, shape: 'none', color: '#FFFFFF', grad: ['#FFF3C4', '#D8982B'], shadow: .7 }],
  ['permen-hook', 'Permen', { font: 'Luckiest Guy', size: 88, shape: 'none', color: '#FFFFFF', stroke: '#C2255C', sw: 18 }],
  ['kaca-hook', 'Kaca gelap', { font: 'Figtree', size: 64, shape: 'pill', bg: '#101418B8', color: '#FFFFFF' }],
  ['komik-hook', 'Ledakan', { font: 'Bangers', size: 100, shape: 'burst', bg: '#FFE14A', color: '#B3121F', upper: true }],
].map(([id, name, o]) => [id, { id, name, ...o }]));

export const BEHIND = Object.fromEntries([
  ['raksasa', 'Raksasa', { font: 'Anton', size: 330, color: '#FFFFFF', upper: true, anim: 'up' }],
  ['jambu-raya', 'Jambu raya', { font: 'Archivo Black', size: 230, color: '#FF5C85', upper: true, anim: 'zoom' }],
  ['kerangka', 'Kerangka', { font: 'Montserrat', size: 250, color: '#FFFFFF', outline: 7, upper: true, anim: 'left' }],
  ['bertumpuk', 'Bertumpuk', { font: 'Bebas Neue', size: 330, color: '#FFFFFF', repeat: 3, upper: true, anim: 'up' }],
  ['sastra', 'Sastra', { font: 'Instrument Serif', size: 340, color: '#FFF1D6', anim: 'fade' }],
  ['pijar', 'Pijar', { font: 'Unbounded', size: 190, color: '#FFFFFF', glow: '#FF8A3D', anim: 'zoom' }],
  ['mentega', 'Mentega', { font: 'Lilita One', size: 290, color: '#FFE07A', anim: 'bounce' }],
  ['berjalan', 'Teks berjalan', { font: 'Anton', size: 300, color: '#FFFFFF', upper: true, marquee: true }],
].map(([id, name, o]) => [id, { id, name, ...o }]));

export const FILTERS = Object.fromEntries([
  ['asli', 'Asli', {}], ['cerah', 'Cerah', { b: .06, c: .06, s: .12 }], ['sinema', 'Sinema', { c: .12, s: -.02, sh: [-.05, .02, .07], hi: [.07, .02, -.06] }], ['hangat', 'Hangat', { t: .22, s: .06 }], ['dingin', 'Dingin', { t: -.22, s: -.03 }],
  ['pudar', 'Pudar', { f: .1, s: -.18, c: -.05 }], ['hitamputih', 'Hitam putih', { s: -1, c: .1 }], ['noir', 'Noir', { s: -1, c: .4, b: -.04, v: .3 }], ['kenangan', 'Kenangan', { f: .07, t: .16, s: -.12, g: .12, v: .2 }],
  ['senja', 'Senja', { hi: [.13, .03, -.08], sh: [.05, -.02, .05], s: .1 }], ['hutan', 'Hutan', { sh: [-.04, .05, -.01], hi: [.02, .04, -.03], s: -.05, c: .06 }], ['dramatis', 'Dramatis', { c: .32, s: -.14, v: .25 }], ['malam-kota', 'Malam kota', { sh: [-.02, -.01, .12], hi: [.08, -.02, .08], s: .16 }],
  ['susu', 'Susu', { b: .08, f: .06, c: -.12, s: -.08 }], ['pop', 'Warna pop', { s: .42, c: .12 }], ['dokumen', 'Dokumenter', { s: -.32, c: .15, f: .03, g: .08 }],
].map(([id, name, o]) => [id, { id, name, ...o }]));
export const FX = { none: 'Tanpa efek', rgb: 'Warna bergeser', vhs: 'Kaset VHS', pixel: 'Mosaik', mirror: 'Cermin', scan: 'Garis layar', duo: 'Dua warna', half: 'Titik cetak', soft: 'Lembut berkilau', tremor: 'Getaran', sharp: 'Tajam' };
export const TRANS = { none: 'Potong langsung', fade: 'Larut', black: 'Lewat hitam', flash: 'Kilat putih', left: 'Geser kiri', right: 'Geser kanan', up: 'Geser atas', down: 'Geser bawah', whip: 'Sabetan', zoomIn: 'Zoom masuk', zoomOut: 'Zoom keluar', spin: 'Putar', wipe: 'Sapu', wipeUp: 'Sapu naik', diag: 'Sapu miring', circle: 'Lingkaran', blinds: 'Tirai', door: 'Pintu', glitch: 'Gangguan', shake: 'Guncang', pixel: 'Mosaik', stretch: 'Melar', card: 'Tumpuk kartu', burn: 'Film terbakar', split: 'Belah dua' };
export const CAMS = { none: 'Diam', punch: 'Zoom tiap kalimat', slow: 'Zoom perlahan', pulse: 'Zoom di kata penting', sway: 'Mengayun', hand: 'Kamera tangan', follow: 'Ikut teks' };
export const BMODES = { full: 'Penuh', top: 'Setengah atas', bottom: 'Setengah bawah', card: 'Kartu tengah', pip: 'Pojok', behind: 'Di belakang orang' };
export const BANIMS = { none: 'Langsung', fade: 'Larut', slideUp: 'Naik', slideLeft: 'Geser', zoom: 'Zoom', pop: 'Pop', wipe: 'Sapu', flip: 'Balik', drop: 'Jatuh', circle: 'Lingkaran' };
export const LAYOUTS = { fill: 'Penuh layar', blur: 'Latar kabur', fit: 'Latar polos', box: 'Kotak', split: 'Dua orang', gaming: 'Split kamera + layar', frame: 'Bingkai sosmed' };
export const FRAMES = { post: 'Postingan', browser: 'Peramban', phone: 'Ponsel', rec: 'Kamera merekam', chat: 'Obrolan' };
export const MASKS = { none: 'Tanpa bentuk', round: 'Sudut bulat', circle: 'Lingkaran', bars: 'Bar bioskop', arch: 'Lengkung', torn: 'Kertas sobek' };
export const ASPECTS = { '9:16': [1080, 1920], '4:5': [1080, 1350], '1:1': [1080, 1080], '16:9': [1920, 1080] };

export const PACKS = [
  { id: 'podcast', name: 'Podcast hangat', note: 'Caption tegas, zoom tiap kalimat, warna hangat', style: { cap: { preset: 'petik' }, hook: { preset: 'kertas' }, color: { filter: 'hangat', mix: .7 }, cam: { style: 'punch', amount: .1 }, trans: { type: 'none' }, mode: 'fill' } },
  { id: 'debat', name: 'Debat panas', note: 'Huruf besar merah, guncang, kontras tinggi', style: { cap: { preset: 'orasi' }, hook: { preset: 'merah' }, color: { filter: 'dramatis', mix: .8 }, cam: { style: 'pulse', amount: .16 }, trans: { type: 'shake' }, mode: 'fill' } },
  { id: 'gaming', name: 'Gaming', note: 'Facecam di atas, permainan di bawah', style: { cap: { preset: 'mainan', y: .44 }, hook: { preset: 'komik-hook', y: .1 }, color: { filter: 'pop', mix: .6 }, cam: { style: 'none' }, trans: { type: 'glitch' }, mode: 'gaming' } },
  { id: 'edukasi', name: 'Edukasi rapi', note: 'Stabilo, latar bersih, mudah dibaca', style: { cap: { preset: 'stabilo' }, hook: { preset: 'balon' }, color: { filter: 'cerah', mix: .8 }, cam: { style: 'slow', amount: .08 }, trans: { type: 'fade' }, mode: 'fill' } },
  { id: 'sinematik', name: 'Sinematik', note: 'Serif lembut, bar bioskop, larut', style: { cap: { preset: 'campur' }, hook: { preset: 'mawar' }, color: { filter: 'sinema', mix: 1, vignette: .25 }, cam: { style: 'slow', amount: .12 }, trans: { type: 'fade' }, mode: 'fill', mask: 'bars' } },
  { id: 'jualan', name: 'Jualan', note: 'Stiker, warna pop, bar kemajuan', style: { cap: { preset: 'stiker' }, hook: { preset: 'jambu' }, color: { filter: 'pop', mix: .5 }, cam: { style: 'punch', amount: .1 }, bar: { on: true }, trans: { type: 'zoomIn' } } },
  { id: 'cerita', name: 'Cerita malam', note: 'Redup, kata muncul satu per satu', style: { cap: { preset: 'menyusun' }, hook: { preset: 'pena' }, color: { filter: 'malam-kota', mix: .7, vignette: .35 }, cam: { style: 'slow', amount: .15 }, trans: { type: 'black' }, mode: 'fill' } },
  { id: 'kabar', name: 'Kabar kilat', note: 'Gaya papan berita, latar kabur', style: { cap: { preset: 'berita' }, hook: { preset: 'breaking', y: .14 }, color: { filter: 'asli' }, cam: { style: 'none' }, trans: { type: 'wipe' }, mode: 'blur' } },
  { id: 'retro', name: 'Retro kaset', note: 'VHS, huruf berbayang, butiran film', style: { cap: { preset: 'kaset' }, hook: { preset: 'selotip' }, color: { filter: 'kenangan', mix: 1, fx: 'vhs', grain: .2 }, cam: { style: 'hand', amount: .06 }, trans: { type: 'glitch' }, mode: 'fill' } },
];
export const EMOJI = { uang: '💸', duit: '💸', gaji: '💰', kaya: '🤑', miskin: '🪙', bisnis: '📈', kerja: '💼', cinta: '❤️', sayang: '❤️', sedih: '😢', nangis: '😭', marah: '😡', kesal: '😤', takut: '😨', kaget: '😱', gila: '🤯', lucu: '😂', ketawa: '😂', senang: '😄', bahagia: '😊', api: '🔥', panas: '🔥', keren: '😎', waktu: '⏰', jam: '⏰', rumah: '🏠', mobil: '🚗', motor: '🏍️', makan: '🍽️', kopi: '☕', tidur: '😴', capek: '😩', otak: '🧠', pikir: '🤔', ide: '💡', rahasia: '🤫', salah: '❌', benar: '✅', juara: '🏆', menang: '🏆', target: '🎯', musik: '🎵', lagu: '🎵', foto: '📸', video: '🎬', hp: '📱', telepon: '📞', buku: '📚', belajar: '📚', sekolah: '🏫', anak: '🧒', ibu: '👩', ayah: '👨', teman: '🤝', dunia: '🌍', hujan: '🌧️', matahari: '☀️', sehat: '💪', sakit: '🤒', dokter: '🩺', obat: '💊', doa: '🤲', money: '💸', love: '❤️', fire: '🔥', brain: '🧠', time: '⏰', win: '🏆', idea: '💡', secret: '🤫' };
