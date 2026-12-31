"""Petik Tautan: mengambil video dari tautan untuk website Petik.

Hanya mendengarkan di komputer ini (127.0.0.1) dan hanya melayani website Petik.
  python tautan.py            menyalakan layanan
  python tautan.py --pasang   mendaftarkan alamat petik-tautan:// supaya website bisa menyalakannya
  python tautan.py --lepas    menghapus pendaftaran itu dan mematikan layanan"""
import json, os, re, secrets, shutil, subprocess, sys, threading, time, urllib.parse, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

VERSI, PORT = 1, 17893
SITUS = {"https://docmcnerds.github.io", "http://localhost:8791", *filter(None, os.environ.get("PETIK_SITUS", "").split(","))}
AKAR = Path(__file__).resolve().parent
KERJA = AKAR / "sementara"
PY = Path(sys.executable).with_name("python.exe") if os.name == "nt" else Path(sys.executable)
SEMBUNYI = {"creationflags": 0x08000000} if os.name == "nt" else {}
DIAM = 3 * 3600  # mati sendiri setelah 3 jam tidak dipakai
FORMAT = ("bv*[vcodec^=avc1][height<=1080]+ba[ext=m4a]/b[vcodec^=avc1][height<=1080]/b[vcodec^=h264][height<=1080]/"
          "bv*[height<=1080]+ba/b[height<=1080]/bv*+ba/b")
tugas, kunci, terakhir = {}, threading.Lock(), time.time()


class Salah(Exception):
    pass


def periksa(u):
    u = str(u or "").strip()
    try:
        p = urllib.parse.urlparse(u if "://" in u else "https://" + u)
        host = (p.hostname or "").lower()
    except ValueError:
        raise Salah("Tautannya tidak valid.")
    if len(u) > 3000 or p.scheme not in ("http", "https") or "." not in host or re.fullmatch(r"[\d.]+", host) or ":" in host or host.endswith((".local", ".internal", ".localhost")):
        raise Salah("Tautannya tidak valid. Tempel alamat lengkap, misalnya https://youtu.be/…")
    return p.geturl()


def ffmpeg():
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return shutil.which("ffmpeg") or "ffmpeg"


def pesan(t):
    t = re.sub(r"\x1b\[[0-9;]*m", "", t)
    s = [b for b in t.splitlines() if b.startswith("ERROR")]
    m = re.sub(r"^ERROR:\s*(\[[^\]]*\]\s*)?", "", s[-1] if s else t.strip()[-300:])
    k = m.lower()
    for pola, isi in (
        (r"private|log ?in|sign in|cookies|members|age.restrict|confirm your age", "Situs itu meminta login, atau videonya privat atau dibatasi. Simpan videonya dari akunmu sendiri, lalu pakai Pilih video."),
        (r"in your country|geo.?restrict|not available from your location", "Video ini tidak tersedia di negaramu."),
        (r"unsupported url|no video|no formats|there is no video", "Tidak ada video di tautan itu. Salin tautan langsung ke videonya."),
        (r"removed|unavailable|does not exist|not found|404|no longer available", "Videonya tidak ditemukan. Mungkin sudah dihapus, atau tautannya terpotong."),
        (r"certificate|internetpositif|internetbaik", "Situs itu tidak bisa dibuka dari internetmu. Kemungkinan diblokir penyedia internet."),
        (r"getaddrinfo|resolve|timed out|connection|unreachable|10054|10060", "Situsnya tidak bisa dihubungi. Periksa internet, lalu coba lagi."),
        (r"no space|errno 28", "Ruang disk tempat Petik Tautan sudah penuh."),
    ):
        if re.search(pola, k):
            return isi
    return "Situs itu menolak pengambilan video. Buka menu titik tiga di proyek ini, pilih Perbarui pengambil video, lalu coba lagi. " + m[:180]


def bunuh(p):
    if p and p.poll() is None:
        if os.name == "nt":
            subprocess.run(["taskkill", "/PID", str(p.pid), "/T", "/F"], capture_output=True, **SEMBUNYI)
        else:
            p.kill()


def hapus(d):  # berkas bisa masih dipegang proses yang baru saja dihentikan
    for _ in range(20):
        shutil.rmtree(d, ignore_errors=True)
        if not d.exists():
            return
        time.sleep(.3)


def ambil(t):
    d = KERJA / t["id"]
    try:
        d.mkdir(parents=True, exist_ok=True)
        if shutil.disk_usage(d).free < 3e9:
            raise Salah("Ruang disk tempat Petik Tautan tinggal sedikit. Kosongkan minimal 3 GB dulu.")
        c = [str(PY), "-I", "-X", "utf8", "-m", "yt_dlp", "--ignore-config", "--no-playlist", "--no-simulate", "--progress", "--newline", "--no-warnings", "--color", "never",
             "--retries", "5", "--fragment-retries", "5", "--socket-timeout", "30", "--concurrent-fragments", "4", "--max-filesize", "12G",
             "--match-filters", "!is_live", "--ffmpeg-location", ffmpeg(), "-f", FORMAT, "--merge-output-format", "mp4", "-o", str(d / "video.%(ext)s"),
             "--progress-template", "download:MAJU %(progress.downloaded_bytes)s %(progress.total_bytes)s %(progress.total_bytes_estimate)s",
             "--print", "before_dl:JUDUL %(title)j", "--print", "after_move:BERKAS %(filepath)j"]
        deno = PY.with_name("deno.exe" if os.name == "nt" else "deno")
        if deno.exists():
            c += ["--js-runtimes", f"deno:{deno}"]
        if t["dari"] or t["sampai"]:
            c += ["--download-sections", f"*{t['dari']}-{t['sampai'] or 'inf'}"]
        p = t["proses"] = subprocess.Popen(c + ["--", t["url"]], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, text=True, encoding="utf-8", errors="replace", **SEMBUNYI)
        if t["batal"]:
            bunuh(p)
        log, lalu, bagian, berkas = [], 0, 0, None
        for b in p.stdout:
            b = b.strip()
            if b.startswith("MAJU "):
                n, a, e = [float(x) if re.fullmatch(r"[\d.]+", x) else 0 for x in (b.split() + ["", "", ""])[1:4]]
                if n < lalu * .5:
                    bagian += 1
                lalu, tot = n, a or e
                if tot:
                    x = min(1, n / tot)
                    t["maju"] = max(t["maju"], .9 * x if not bagian else .9 + .08 * x)
                t["mb"], t["dariMb"] = round(n / 1e6), round(tot / 1e6)
            elif b.startswith("JUDUL "):
                t["judul"] = str(json.loads(b[6:]) or "")[:200]
            elif b.startswith("BERKAS "):
                berkas = Path(json.loads(b[7:]))
            elif b:
                log = (log + [b])[-30:]
        kode = p.wait()
        if t["batal"]:
            return
        if any("does not pass filter" in x for x in log):
            raise Salah("Itu siaran langsung yang belum selesai. Tunggu sampai siarannya berakhir.")
        if kode or not berkas or not berkas.exists():
            if any("larger than max-filesize" in x for x in log):
                raise Salah("Videonya lebih dari 12 GB. Isi menit mulai dan selesai untuk mengambil sebagian saja.")
            raise Salah(pesan("\n".join(log)))
        t.update(berkas=berkas, ukuran=berkas.stat().st_size, maju=1, keadaan="siap")
    except Salah as e:
        t.update(keadaan="gagal", galat=str(e))
    except Exception as e:
        t.update(keadaan="gagal", galat=f"Petik Tautan bermasalah: {e}"[:300])
    finally:
        t["selesai"] = time.time()
        if t["batal"] or t["keadaan"] == "gagal":
            hapus(d)


def buang(t):
    t["batal"] = True
    bunuh(t.get("proses"))
    tugas.pop(t["id"], None)
    hapus(KERJA / t["id"])


class Layanan(BaseHTTPRequestHandler):
    protocol_version, server_version, sys_version = "HTTP/1.1", "PetikTautan", ""

    def log_message(self, *a):
        pass

    def boleh(self):
        # Alamat tujuan dan asal permintaan diperiksa, jadi website lain tidak bisa memakai layanan ini.
        return self.headers.get("Host") in (f"127.0.0.1:{PORT}", f"localhost:{PORT}") and self.headers.get("Origin") in SITUS

    def kepala(self, kode, jenis, panjang):
        self.send_response(kode)
        if self.boleh():
            self.send_header("Access-Control-Allow-Origin", self.headers["Origin"])
            self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE")
            self.send_header("Access-Control-Allow-Headers", "content-type")
            self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Vary", "Origin")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Type", jenis)
        self.send_header("Content-Length", str(panjang))
        self.end_headers()

    def balas(self, o, kode=200):
        b = json.dumps(o).encode()
        self.kepala(kode, "application/json", len(b))
        self.wfile.write(b)

    def do_OPTIONS(self):
        self.kepala(204 if self.boleh() else 403, "text/plain", 0)

    def layani(self):
        global terakhir
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            n = -1
        if not 0 <= n <= 20000:
            self.close_connection = True
            return self.balas({"galat": "Permintaan terlalu besar."}, 413)
        isi = self.rfile.read(n)
        if not self.boleh():
            return self.balas({"galat": "Hanya untuk website Petik."}, 403)
        terakhir = time.time()
        jalan = [self.command, *self.path.split("?")[0].strip("/").split("/")]
        try:
            b = json.loads(isi) if isi else {}
            if not isinstance(b, dict):
                raise ValueError
        except ValueError:
            return self.balas({"galat": "Permintaan tidak terbaca."}, 400)
        if jalan == ["GET", "halo"]:
            return self.balas({"petik": VERSI})
        if jalan == ["POST", "ambil"]:
            try:
                url, w = periksa(b.get("url")), [max(0, min(360000, int(b.get(k) or 0))) for k in ("dari", "sampai")]
                if w[1] and w[1] <= w[0]:
                    raise Salah("Menit selesai harus sesudah menit mulai.")
            except (Salah, TypeError, ValueError) as e:
                return self.balas({"galat": str(e) if isinstance(e, Salah) else "Permintaan tidak terbaca."}, 400)
            with kunci:
                if sum(x["keadaan"] == "jalan" for x in tugas.values()) >= 4:
                    return self.balas({"galat": "Masih ada 4 video yang diambil. Tunggu salah satunya selesai."}, 429)
                t = {"id": secrets.token_hex(8), "url": url, "dari": w[0], "sampai": w[1], "keadaan": "jalan", "maju": 0, "mb": 0, "dariMb": 0, "judul": "", "galat": "", "ukuran": 0, "batal": False, "selesai": 0}
                tugas[t["id"]] = t
            threading.Thread(target=ambil, args=(t,), daemon=True).start()
            return self.balas({"id": t["id"]})
        if jalan == ["POST", "perbarui"]:
            if any(x["keadaan"] == "jalan" for x in tugas.values()):
                return self.balas({"galat": "Tunggu sampai video yang sedang diambil selesai."}, 409)
            try:
                r = subprocess.run([str(PY), "-I", "-m", "pip", "--disable-pip-version-check", "install", "--no-cache-dir", "-q", "-U", "yt-dlp[default]"], capture_output=True, timeout=240, **SEMBUNYI)
                return self.balas({"ok": True} if not r.returncode else {"galat": "Gagal memperbarui. Periksa internet, lalu coba lagi."}, 500 if r.returncode else 200)
            except (subprocess.TimeoutExpired, OSError):
                return self.balas({"galat": "Gagal memperbarui. Periksa internet, lalu coba lagi."}, 500)
        t = tugas.get(jalan[2]) if len(jalan) == 3 else None
        if t and jalan[:2] == ["GET", "tugas"]:
            return self.balas({k: t[k] for k in ("keadaan", "maju", "mb", "dariMb", "judul", "galat", "ukuran")} | {"akhiran": t["berkas"].suffix if t.get("berkas") else ""})
        if t and jalan[:2] == ["DELETE", "tugas"]:
            threading.Thread(target=buang, args=(t,)).start()
            return self.balas({"ok": True})
        if t and jalan[:2] == ["GET", "berkas"] and t["keadaan"] == "siap":
            with open(t["berkas"], "rb") as f:
                self.kepala(200, "video/webm" if t["berkas"].suffix == ".webm" else "video/mp4", t["ukuran"])
                while k := f.read(1 << 20):
                    self.wfile.write(k)
                    terakhir = time.time()
            return
        self.balas({"galat": "Tidak ditemukan."}, 404)

    def aman(self):
        try:
            self.layani()
        except (ConnectionError, TimeoutError):
            self.close_connection = True

    do_GET = do_POST = do_DELETE = aman


class Server(ThreadingHTTPServer):
    allow_reuse_address = os.name != "nt"  # di Windows, opsi ini membuat dua layanan bisa berebut satu pintu
    daemon_threads = True

    def handle_error(self, *a):
        pass


def jaga(s):
    while True:
        time.sleep(60)
        for t in list(tugas.values()):
            if t["selesai"] and time.time() - t["selesai"] > 3600:
                buang(t)
        if time.time() - terakhir > DIAM and not any(t["keadaan"] == "jalan" for t in tugas.values()):
            return s.shutdown()


SKEMA = r"Software\Classes\petik-tautan"


def pasang():
    import winreg
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, SKEMA) as k:
        winreg.SetValueEx(k, "", 0, winreg.REG_SZ, "URL:Petik Tautan")
        winreg.SetValueEx(k, "URL Protocol", 0, winreg.REG_SZ, "")
    # Isi tautan sengaja tidak diteruskan, jadi alamat petik-tautan:// hanya bisa menyalakan layanan.
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, SKEMA + r"\shell\open\command") as k:
        winreg.SetValueEx(k, "", 0, winreg.REG_SZ, f'"{PY.with_name("pythonw.exe")}" -I "{Path(__file__).resolve()}"')


def lepas():
    import winreg
    for k in (r"\shell\open\command", r"\shell\open", r"\shell", ""):
        try:
            winreg.DeleteKey(winreg.HKEY_CURRENT_USER, SKEMA + k)
        except FileNotFoundError:
            pass
    try:
        os.kill(int((AKAR / "nomor.txt").read_text()), 15) if hidup() else None
    except (OSError, ValueError):
        pass


def hidup():
    try:
        q = urllib.request.Request(f"http://127.0.0.1:{PORT}/halo", headers={"Origin": "https://docmcnerds.github.io"})
        return "petik" in json.load(urllib.request.build_opener(urllib.request.ProxyHandler({})).open(q, timeout=3))
    except Exception:
        return False


if __name__ == "__main__":
    if "--pasang" in sys.argv:
        pasang()
    elif "--lepas" in sys.argv:
        lepas()
    elif "--cek" in sys.argv:
        for _ in range(20):
            if hidup():
                sys.exit(0)
            time.sleep(.5)
        sys.exit(1)
    else:
        try:
            s = Server(("127.0.0.1", PORT), Layanan)
        except OSError:
            sys.exit(0 if hidup() else 1)
        shutil.rmtree(KERJA, ignore_errors=True)
        (AKAR / "nomor.txt").write_text(str(os.getpid()))
        threading.Thread(target=jaga, args=(s,), daemon=True).start()
        try:
            s.serve_forever()
        except KeyboardInterrupt:
            pass
        for t in list(tugas.values()):
            buang(t)
        (AKAR / "nomor.txt").unlink(missing_ok=True)
