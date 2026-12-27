"""Recherche à la voix (micro) comme sur iPhone : Safari donne des résultats « provisoires » et ne marque jamais le dernier
comme final → le texte s'affiche pendant qu'on parle, puis la recherche part ; erreurs expliquées (dictée bloquée).
Carte (« Que cherches-tu ? ») et musique (« Nous »). Run after `npm run build`:  python3 test/voice.py"""
import asyncio, os, subprocess, time, json, urllib.request, tempfile, sys, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ofm_mock import mock_ofm
from playwright.async_api import async_playwright, expect
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT, URL = 3993, "http://localhost:3993"
# a SpeechRecognition that behaves like iOS Safari: interim results only, then « end »
FAKE = """
window.__sayMode = 'ios';
class FakeRec {
  start() {
    const words = window.__say || 'pharmacie';
    if (window.__sayMode === 'blocked') { setTimeout(() => { this.onerror?.({ error: 'service-not-allowed' }); this.onend?.(); }, 100); return; }
    const parts = [words.slice(0, 4), words];
    parts.forEach((t, i) => setTimeout(() => {
      const res = [[{ transcript: t }]]; res[0].isFinal = false;
      this.onresult?.({ results: res });
    }, 150 * (i + 1)));
  }
  stop() { setTimeout(() => this.onend?.(), 50); }
  abort() {}
}
window.webkitSpeechRecognition = FakeRec; window.SpeechRecognition = FakeRec;
"""

def api(m, p, b=None, t=None):
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers={"content-type": "application/json", **({"authorization": f"Bearer {t}"} if t else {})})
    with urllib.request.urlopen(r) as x: return json.loads(x.read() or b"{}")

async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "t", "DATABASE_URL": "", "WEATHER_URL": "off"}
    env.pop("YOUTUBE_KEY", None)
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok = False
    try:
        for _ in range(60):
            try: urllib.request.urlopen(URL + "/api/health"); break
            except Exception: time.sleep(0.25)
        a = api("POST", "/api/auth/register", {"email": "v@vo.fr", "name": "Deuj", "password": "motdepasse1", "birthYear": 1994})["token"]
        b = api("POST", "/api/auth/register", {"email": "l@vo.fr", "name": "Lyna", "password": "motdepasse1", "birthYear": 1996})["token"]
        api("POST", "/api/couple/join", {"code": api("POST", "/api/couple", None, a)["code"]}, b)
        async with async_playwright() as pw:
            br = await pw.chromium.launch(executable_path=os.environ.get("CHROME") or None, args=["--no-sandbox"])
            c = await br.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, locale="fr-FR",
                                     geolocation={"latitude": 35.17, "longitude": 33.36}, permissions=["geolocation"])
            await mock_ofm(c); await c.add_init_script("localStorage.setItem('loove_test_nowelcome', '1')"); await c.add_init_script(FAKE)
            asked = []
            async def places(route):
                asked.append(route.request.url)
                await route.fulfill(json={"places": []})
            await c.route("**/api/places/search*", places)
            await c.route("https://www.youtube.com/**", lambda r: r.fulfill(status=200, content_type="text/html", body="<title>YouTube</title>"))
            p = await c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
            await p.goto(URL); await p.evaluate(f"localStorage.setItem('dm_token', '{a}')"); await p.goto(URL)
            await expect(p.locator(".tabs")).to_be_visible(timeout=20000)

            print("• Carte : micro → « pharmacie » s'écrit pendant qu'on parle, puis la recherche part (sans résultat final, comme sur iPhone)")
            await p.get_by_role("button", name="Rechercher un lieu autour de moi").click()
            await p.get_by_role("button", name="Dicter la recherche").click()
            await expect(p.locator(".msearch .listening")).to_be_visible()
            await expect(p.locator(".msearch input")).to_have_value("pharmacie", timeout=4000)
            for _ in range(40):
                if asked: break
                await p.wait_for_timeout(100)
            assert asked and "q=pharmacie" in asked[0], asked
            await expect(p.locator(".msearch .listening")).to_have_count(0)

            print("• Dictée bloquée par le téléphone : un message explique quoi faire")
            await p.evaluate("window.__sayMode = 'blocked'")
            await p.get_by_role("button", name="Dicter la recherche").click()
            await expect(p.locator(".toast").last).to_contain_text("Dictée bloquée", timeout=4000)
            await p.get_by_role("button", name="Fermer la recherche").click()

            print("• Musique (« Nous ») : micro → « daft punk » → YouTube s'ouvre avec la recherche")
            await p.evaluate("window.__sayMode = 'ios'; window.__say = 'daft punk'")
            await p.get_by_test_id("music-btn").click()
            pl = p.get_by_test_id("playlist")
            async with c.expect_page() as yt:
                await pl.get_by_role("button", name="Chercher à la voix").click()
            assert "search_query=daft%20punk" in (await yt.value).url, (await yt.value).url
            await (await yt.value).close()
            await expect(pl.get_by_test_id("music-q")).to_have_value("daft punk")
            await expect(pl.get_by_test_id("music-out")).to_contain_text("daft punk")
            await p.screenshot(path="/tmp/music.png")
            assert not errs, errs
            ok = True
            await br.close()
    finally:
        srv.terminate()
    print("OK voix" if ok else "ÉCHEC voix")
    sys.exit(0 if ok else 1)

asyncio.run(main())
