"""v12 on an iPhone screen, in French, Spanish and Arabic: the Balisou counter, pinned bar, typing dots, live location,
voice speed and text, the story choice, a text story with its audience, close friends, souvenirs. Every state is
photographed (/tmp/v12_visual) and checked for overlaps, overflowing text, buttons too small, things off screen."""
import asyncio, os, subprocess, time, json, urllib.request, re, tempfile, base64, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ofm_mock import mock_ofm
from visual_check import CHECK
from playwright.async_api import async_playwright, expect
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT, URL = 3976, "http://localhost:3976"
OUT = "/tmp/v12_visual"; os.makedirs(OUT, exist_ok=True)
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==")
def api(m, p, b=None, t=None):
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers={"content-type": "application/json", **({"authorization": f"Bearer {t}"} if t else {})})
    try:
        with urllib.request.urlopen(r) as x: return x.status, json.loads(x.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")

async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "t", "DATABASE_URL": "", "WEATHER_URL": "off"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    problems, ok = [], False
    try:
        for _ in range(60):
            try: urllib.request.urlopen(URL + "/api/health"); break
            except Exception: time.sleep(0.25)
        a = api("POST", "/api/auth/register", {"email": "x1@v.fr", "name": "Deuj", "password": "motdepasse1", "birthYear": 1994})[1]["token"]
        b = api("POST", "/api/auth/register", {"email": "x2@v.fr", "name": "Lynoush", "password": "motdepasse1", "birthYear": 1997})[1]["token"]
        f = api("POST", "/api/auth/register", {"email": "x3@v.fr", "name": "Samira", "password": "motdepasse1", "birthYear": 1996})[1]["token"]
        api("POST", "/api/couple/join", {"code": api("POST", "/api/couple", None, a)[1]["code"]}, b)
        api("POST", "/api/friends", {"code": api("GET", "/api/invite", None, a)[1]["code"]}, f)
        conv = f"couple:{api('GET', '/api/state', None, a)[1]['couple']['id']}"
        since = (__import__("datetime").date.today() - __import__("datetime").timedelta(days=487)).isoformat()
        api("PUT", "/api/couple/since", {"date": since}, a)
        m1 = api("POST", "/api/messages", {"conv": conv, "body": "Le code de la porte d'entrée de l'immeuble : 4512 B, deuxième étage à gauche"}, b)[1]
        api("POST", "/api/messages/" + m1["id"] + "/pin", {}, a)
        voice = 'data:audio/webm;base64,' + base64.b64encode(bytes([0x1a, 0x45, 0xdf, 0xa3]) + bytes(3000)).decode()
        api("POST", "/api/messages", {"conv": conv, "media": {"kind": "voice", "data": voice, "secs": 14}, "transcript": "Coucou mon cœur, je sors du travail, on se retrouve au port vers 20 heures pour le resto ?"}, b)
        api("POST", "/api/messages", {"conv": conv, "live": {"minutes": 60, "lat": 35.172, "lng": 33.362}}, b)
        api("POST", "/api/messages", {"conv": conv, "live": {"minutes": 15, "lat": 35.17, "lng": 33.36}}, a)
        async with async_playwright() as pw:
            br = await pw.chromium.launch(executable_path=os.environ.get("CHROME") or None, args=["--no-sandbox"])
            for lang, tag in (("fr-FR", "fr"), ("es-ES", "es"), ("ar", "ar")):
                c = await br.new_context(viewport={"width": 375, "height": 740}, device_scale_factor=2, has_touch=True, is_mobile=True, locale=lang,
                                         geolocation={"latitude": 35.17, "longitude": 33.36}, permissions=["geolocation"])
                await mock_ofm(c); await c.add_init_script("localStorage.setItem('loove_test_nowelcome', '1')")
                await c.route("https://tile.openstreetmap.org/**", lambda r: r.fulfill(status=200, content_type="image/png", body=PNG))
                p = await c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
                await p.goto(URL); await p.evaluate(f"localStorage.setItem('dm_token', '{a}')"); await p.goto(URL)
                await expect(p.locator(".tabs")).to_be_visible(timeout=20000)
                async def shot(name, sel):
                    await p.wait_for_timeout(400)
                    await p.screenshot(path=f"{OUT}/{tag}-{name}.png")
                    for x in await p.evaluate(CHECK, sel): problems.append(f"[{tag}] {name}: {x}")
                await p.get_by_test_id("people-btn").click(); await p.get_by_test_id("open-nous").click()
                await expect(p.get_by_test_id("together")).to_be_visible()
                await shot("1-nous", "[data-testid=together], .souv-row, .stories-bar")
                await p.get_by_test_id("together").get_by_role("button").last.click()
                await shot("2-date", "[data-testid=together]")
                await p.get_by_test_id("together").locator(".btn.ghost").click()
                await p.get_by_role("button", name=re.compile("^Messages|^Mensajes|^الرسائل|^Messages")).first.click()
                await p.wait_for_timeout(500)
                if not await p.get_by_test_id("chat").count(): await p.locator(".hub [data-testid=conv]").first.click()
                chat = p.get_by_test_id("chat"); await expect(chat).to_be_visible()
                await p.wait_for_timeout(800)
                await shot("3-discussion", ".chat-h, .pin-bar, .chat-list .msg, .chat-in")
                await chat.get_by_test_id("voice-tx").first.click()
                await shot("4-vocal", ".chat-list .msg")
                await chat.locator(".chat-plus").click(); await chat.get_by_test_id("tray-live").click()
                await shot("5-position", ".live-pick, .chat-in")
                await chat.get_by_test_id("live-pick").locator(".chat-replyx").click()
                # Lynoush types
                api("POST", "/api/typing", {"conv": conv}, b)
                await expect(chat.get_by_test_id("typing")).to_be_visible(timeout=6000)
                await chat.locator(".chat-list").evaluate("e => e.scrollTop = e.scrollHeight")
                await shot("6-ecrit", ".chat-list .msg, .typing-row")
                await chat.locator(".chat-back").click(); await p.wait_for_timeout(400)
                if await p.locator(".hub").count():
                    await shot("7-liste", ".convs")
                    await p.locator(".hub .xbtn").click()
                await p.get_by_test_id("people-btn").click(); await p.get_by_test_id("open-nous").click()
                await p.get_by_test_id("story-mine").first.click()
                try: await expect(p.get_by_test_id("story-choose")).to_be_visible(timeout=6000)
                except Exception:
                    await p.screenshot(path=f"{OUT}/{tag}-FAIL.png"); raise
                await shot("8-choix", "[data-testid=story-choose]")
                await p.get_by_test_id("story-pick-text").click()
                await p.get_by_test_id("story-text").fill("Joyeux Noël à tous ceux que j'aime 🎄✨ Profitez bien de vos familles")
                await shot("9-story-texte", ".sty-aud, .sty-compose-bar")
                await p.get_by_test_id("story-audience").get_by_role("radio").last.click()
                await p.wait_for_timeout(600)
                if not await p.get_by_test_id("close-list").count(): await p.get_by_test_id("story-close-edit").click()
                await expect(p.get_by_test_id("close-list")).to_be_visible()
                await shot("10-proches", ".sheet.on")
                await p.get_by_test_id("close-list").locator("input").first.set_checked(True); await p.get_by_test_id("close-save").click()
                await p.get_by_test_id("story-send").click()
                await expect(p.get_by_test_id("story-compose")).to_have_count(0, timeout=10000)
                await p.get_by_test_id("story-mine").first.click()
                await expect(p.get_by_test_id("story-viewer")).to_be_visible()
                await shot("11-story-vue", ".sty-head, .sty-text p, .sty-views")
                await p.get_by_test_id("story-viewer").locator(".sty-head .sty-icon").last.click()
                await p.get_by_test_id("souvenirs-row").click()
                await shot("12-souvenirs", ".sheet.on")
                api_stories = api("GET", "/api/stories", None, a)[1]["stories"]
                for g in api_stories:
                    for s in g["stories"]: api("DELETE", f"/api/stories/{s['id']}", None, a)
                assert not errs, errs
                print(f"• {tag} : 12 états photographiés")
                await c.close()
            await br.close()
        for x in problems: print("  ✗", x)
        ok = not problems
    finally:
        srv.terminate()
    print("OK v12_visual" if ok else f"ÉCHEC v12_visual : {len(problems)} problème(s)")
    sys.exit(0 if ok else 1)

asyncio.run(main())
