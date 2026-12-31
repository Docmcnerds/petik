# Petik

Studio clipper pribadi yang berjalan sepenuhnya di browser. Video panjang masuk, klip vertikal siap posting keluar. Tidak ada server: video, proyek, dan kunci API tetap di perangkatmu.

## Yang bisa dilakukan

- Ambil video dari tautan YouTube, TikTok, Instagram, Facebook, X, Google Drive, Dropbox, atau berkas video langsung, utuh maupun sebagian menitnya saja.
- Transkrip otomatis dengan waktu per kata, lalu saran momen terbaik (bisa dibantu ChatGPT, Claude, Gemini, atau OpenRouter). Kata yang diragukan ditandai, bisa didengar, dan dibetulkan sekali untuk semua klip.
- Split kamera dan layar untuk video streaming. Dua kotak digeser di video asli, hasilnya terlihat langsung, dan bisa dipakai di semua klip sekaligus.
- Bingkai yang mengikuti wajah, potongan jeda otomatis, caption bergaya, hook, B-roll, musik, warna, dan efek kamera.
- Watermark sendiri yang menempel otomatis di setiap klip. Tidak ada teks pembuka, kartu penutup, atau ajakan yang ditambahkan tanpa diminta.
- Caption dua bahasa, Indonesia dan Inggris, yang berganti dengan satu klik. Terjemahannya berjalan di perangkat.
- Unggah dan jadwal ke YouTube dan Halaman Facebook, serta kirim ke TikTok, dengan teks yang berbeda untuk tiap platform.
- Analisis tayangan, pola panjang video, jam tayang, dan gaya hook dari akun yang tersambung.
- Catatan kampanye klip dengan perkiraan bayaran per 1.000 tayangan.
- Gambar sampul, hashtag, dan nama berkas yang dibuat otomatis untuk setiap klip.
- Video iklan dan video dari ide, dengan suara Indonesia (Akal Voice) atau Inggris (Kokoro).

## Perangkat

| Perangkat | Browser | Penyimpanan |
| --- | --- | --- |
| Windows, Mac, Linux | Chrome atau Edge terbaru | Folder pilihanmu, termasuk di drive lain, atau ruang browser |
| iPhone, iPad | Safari 26 atau lebih baru | Ruang browser |

Model AI diunduh sekali saat pertama dipakai: transkrip 100 sampai 570 MB tergantung pilihan dan perangkat, suara Indonesia 151 MB, suara Inggris 92 MB, penerjemah sekitar 110 MB per arah. Biarkan tab tetap terbuka selama video diproses.

## Batasan

- YouTube, TikTok, Instagram, dan situs sejenis menolak permintaan dari browser. Tautannya butuh Petik Tautan di PC Windows. Di ponsel, simpan videonya ke perangkat dulu.
- Proyek tidak tersinkron antarperangkat.

## Petik Tautan

Program kecil di folder [pembantu](pembantu) yang mengambilkan video untuk website memakai [yt-dlp](https://github.com/yt-dlp/yt-dlp) dan ffmpeg. Unduh lewat dialog yang muncul saat menempel tautan, ekstrak, lalu klik dua kali `Nyalakan Petik Tautan.bat`. Butuh Python 3.10 ke atas.

- Hanya mendengarkan di `127.0.0.1:17893` dan hanya melayani situs ini. Salinan sendiri bisa ditambahkan lewat variabel `PETIK_SITUS`.
- Mendaftarkan alamat `petik-tautan://` untuk pengguna Windows saat ini, supaya website bisa menyalakannya. Alamat itu tidak menerima perintah apa pun.
- Mati sendiri setelah 3 jam tidak dipakai. `Lepas Petik Tautan.bat` mematikan dan menghapus pendaftarannya.

Ambil hanya video milikmu atau yang sudah diizinkan pemiliknya.

## Menyambungkan akun

Panduan lengkapnya ada di halaman Akun di dalam aplikasi. Ringkasnya:

| Platform | Yang dibutuhkan | Batasan dari platformnya |
| --- | --- | --- |
| YouTube | Client ID OAuth jenis Web application | Masuk ulang setiap sekitar satu jam pemakaian |
| Facebook | App ID dengan Facebook Login | Hanya Halaman, bukan profil pribadi. Aplikasinya harus dalam mode Live |
| TikTok | Client key dan [perantara](perantara/tiktok.js) di Cloudflare Workers | Tanpa audit, videonya dikirim ke kotak masuk TikTok atau tayang privat |

Alamat pengalihan untuk ketiganya adalah `masuk.html` di situs ini. ID aplikasi bisa diisi di halaman Akun, atau di `sosial.json` bila kamu menyajikan salinan sendiri. Jangan pernah menaruh client secret di repo ini.

## Menjalankan salinan sendiri

Semua berkasnya statis. Sajikan folder ini dengan server web apa pun lewat HTTPS atau `localhost`.

## Lisensi pihak ketiga

Daftarnya ada di [LISENSI.md](LISENSI.md).
