"""Music: search (fake YouTube), and the player that goes on in the background (fake Audius with real sound).
Run after `npm run build`:  python3 test/music.py"""
import asyncio, io, json, math, os, re, struct, subprocess, tempfile, threading, time, urllib.request, wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL = 3997, "http://localhost:3997"
errors = []
def step(t): print("•", t)

b = io.BytesIO(); w = wave.open(b, "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(8000)
w.writeframes(b"".join(struct.pack("<h", int(3000 * math.sin(i / 5))) for i in range(8000 * 4))); w.close(); WAV = b.getvalue()

class Fake(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        p = self.path
        if p.startswith("/au/tracks/") and "/stream" in p:
            self.send_response(200); self.send_header("content-type", "audio/wav"); self.send_header("content-length", str(len(WAV))); self.end_headers(); self.wfile.write(WAV); return
        if p.startswith("/au/"):
            d = {"data": [{"id": f"abc{i}", "title": t, "duration": 180, "is_streamable": True, "permalink": f"/a/{i}", "user": {"name": a}} for i, (t, a) in enumerate([("Nuit calme", "Lo"), ("Marée haute", "Sel"), ("Un très long titre qui ne tient pas sur une seule ligne", "Un collectif au nom interminable")])]}
        elif p.startswith("/wd"): d = {"query": {"search": []}}
        elif p.startswith("/y/search"): d = {"items": [{"id": {"videoId": f"song000000{i}"}, "snippet": {"title": f"Tube {i} (Clip officiel)", "channelTitle": "Star"}} for i in range(4)]}
        else: d = {"items": []}
        out = json.dumps(d).encode(); self.send_response(200); self.send_header("content-type", "application/json"); self.end_headers(); self.wfile.write(out)

async def main():
    fake = ThreadingHTTPServer(("127.0.0.1", 0), Fake); threading.Thread(target=fake.serve_forever, daemon=True).start()
    F = f"http://127.0.0.1:{fake.server_port}"
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "x", "DATABASE_URL": "", "DEMO_KEY": "k", "YOUTUBE_KEY": "k", "YOUTUBE_URL": F + "/y", "WIKIDATA_URL": F + "/wd", "AUDIUS_URL": F + "/au"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    for _ in range(150):
        try: urllib.request.urlopen(URL + "/api/health", timeout=1); break
        except Exception: time.sleep(0.2)
    ok = False
    try:
        async with async_playwright() as pw:
            kw = {"args": ["--no-sandbox", "--ignore-gpu-blocklist", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]}
            if os.environ.get("CHROME"): kw["executable_path"] = os.environ["CHROME"]
            br = await pw.chromium.launch(**kw)
            ctx = await br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="fr-FR", timezone_id="Asia/Nicosia", bypass_csp=True)  # the fake server is http
            await mock_ofm(ctx)
            await ctx.route(re.compile(r"nominatim|commons\.wikimedia|overpass"), lambda r: r.fulfill(json={}))
            await ctx.route(re.compile(r"youtube-nocookie|ytimg"), lambda r: r.fulfill(body="<p>lecteur</p>", content_type="text/html"))
            p = await ctx.new_page(); p.set_default_timeout(25000); expect.set_options(timeout=25000)
            p.on("pageerror", lambda e: errors.append(str(e)))
            await p.goto(f"{URL}/demo?key=k"); await expect(p.locator(".tabs")).to_be_visible()
            await p.get_by_test_id("music-btn").click()
            await p.get_by_test_id("music-q").fill("tube"); await p.get_by_test_id("music-go").click()
            await expect(p.get_by_test_id("music-results").locator("li")).to_have_count(4)
            await expect(p.get_by_test_id("music-yt")).to_contain_text("YouTube")
            await p.get_by_test_id("music-results").locator("button").first.click()
            await expect(p.get_by_test_id("music-continue")).to_contain_text("Spotify"); await p.wait_for_timeout(500)
            await p.screenshot(path=str(SHOTS / "music_all.png")); step("recherche, lecteur YouTube, bouton vers les autres applis")
            await p.get_by_test_id("side-free").click()
            await expect(p.get_by_test_id("free-results").locator("li")).to_have_count(3)
            await p.get_by_test_id("free-results").locator("button").first.click()
            await expect(p.get_by_test_id("bg-player")).to_contain_text("Nuit calme")
            await expect(p.get_by_test_id("bg-toggle")).to_have_attribute("aria-label", "Pause")
            assert await p.evaluate("navigator.mediaSession.metadata.title") == "Nuit calme"
            await expect(p.get_by_test_id("music-now")).to_have_count(0)
            await p.wait_for_timeout(700); await p.screenshot(path=str(SHOTS / "music_free.png")); step("musique libre : joue, titre donné à l'écran verrouillé, YouTube fermé")
            other = await ctx.new_page(); await other.goto("about:blank"); await other.bring_to_front(); await asyncio.sleep(4.5)
            await p.bring_to_front()
            await expect(p.get_by_test_id("bg-player")).to_contain_text("Marée haute"); assert await p.evaluate("navigator.mediaSession.metadata.title") == "Marée haute"
            step("la page derrière une autre : le morceau suivant s'est lancé tout seul")
            await p.evaluate("dispatchEvent(new CustomEvent('dm-call', {detail: {kind: 'call_ring', id: 'x', call: {id: 'x', video: false, state: 'ring'}, name: 'Léa'}}))")
            await expect(p.get_by_test_id("bg-toggle")).to_have_attribute("aria-label", "Lecture"); step("un appel arrive : la musique se met en pause")
            assert not errors, errors
            ok = True
    finally:
        srv.terminate(); fake.shutdown()
    print("OK" if ok else "ÉCHEC")
asyncio.run(main())
