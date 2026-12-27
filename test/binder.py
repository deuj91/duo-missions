"""Le classeur de cartes (onglet Collection) : uniquement les 10 sagas, 5 pages chacune, tournées d'un glissement ;
cartes trouvées (toutes les raretés), à trouver (dos de carte + silhouette) ; détail en grand ; dévoilement.
Run after `npm run build`:  python3 test/binder.py   (captures dans /tmp/binder)"""
import asyncio, os, subprocess, time, json, urllib.request, tempfile, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ofm_mock import mock_ofm
from visual_check import CHECK
from playwright.async_api import async_playwright, expect
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT, URL = 3989, "http://localhost:3989"
SHOTS = "/tmp/binder"; os.makedirs(SHOTS, exist_ok=True)
# which cards are « found » in this test: the first page of the Dragons, a legendary (new), some in other sagas,
# and old-collection cards that must stay out of the binder
FOUND = {f"f-vaisseaux-{i:02d}" for i in range(1, 16)} | {"f-glitch-01", "f-glitch-03", "f-bio-15", "graine", "plume", "hibou"}
NEW = "f-vaisseaux-15"

def api(m, p, b=None, t=None):
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers={"content-type": "application/json", **({"authorization": f"Bearer {t}"} if t else {})})
    with urllib.request.urlopen(r) as x: return json.loads(x.read() or b"{}")

async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "t", "DATABASE_URL": "", "WEATHER_URL": "off"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok = False
    try:
        for _ in range(60):
            try: urllib.request.urlopen(URL + "/api/health"); break
            except Exception: time.sleep(0.25)
        a = api("POST", "/api/auth/register", {"email": "c@bd.fr", "name": "Deuj", "password": "motdepasse1", "birthYear": 1994})["token"]
        async with async_playwright() as pw:
            br = await pw.chromium.launch(executable_path=os.environ.get("CHROME") or None, args=["--no-sandbox"])
            for theme in ("dark", "light"):
                c = await br.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, locale="fr-FR", color_scheme=theme)
                await mock_ofm(c); await c.add_init_script("localStorage.setItem('loove_test_nowelcome', '1')")
                async def fake(route):
                    first = "fresh=1" in route.request.url and not fake.seen
                    if "fresh=1" in route.request.url: fake.seen = True
                    r = await route.fetch(); d = await r.json()
                    for s in d["series"]:
                        for p in s["items"]:
                            if p["id"] in FOUND:
                                p.update({"have": True, "at": "2026-12-24T10:00:00Z", "isNew": p["id"] == NEW and theme == "dark" and first})
                                if p.pop("secret", None): p.update({"name": "Le Hibou", "e": "🦉", "how": "Être actif entre minuit et 4 h"})
                    d["found"] = len(FOUND)
                    await route.fulfill(json=d)
                fake.seen = False
                await c.route("**/api/collection*", fake)
                p = await c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
                await p.goto(URL); await p.evaluate(f"localStorage.setItem('dm_token', '{a}')"); await p.goto(URL)
                await expect(p.locator(".tabs")).to_be_visible(timeout=20000)
                await p.locator(".tabs .nav-collection").click()
                col = p.get_by_test_id("collection")
                if theme == "dark":
                    print("• Dévoilement : la nouvelle carte (légendaire) en grand")
                    rv = p.get_by_test_id("reveal")
                    await expect(rv).to_be_visible(timeout=8000)
                    for _ in range(6):  # other new cards may come first (the season's ones)
                        if await rv.locator(".tcard.big.legendaire.have").count(): break
                        await p.get_by_test_id("reveal-next").click(); await p.wait_for_timeout(300)
                    await expect(rv.locator(".tcard.big.legendaire.have")).to_be_visible()
                    await p.wait_for_timeout(800); await p.screenshot(path=f"{SHOTS}/reveal.png")
                    for _ in range(6):
                        if not await rv.count(): break
                        await p.get_by_test_id("reveal-next").click(); await p.wait_for_timeout(300)
                    await expect(rv).to_have_count(0)
                print(f"• [{theme}] Classeur en premier : uniquement les 10 sagas, 50 pages, 9 pochettes par page")
                bk = col.get_by_test_id("binder")
                first_el = await col.evaluate("e => [...e.children].find(x => x.offsetHeight > 0)?.className || ''")
                assert "binder" in first_el, first_el
                await expect(bk.get_by_test_id("binder-page")).to_have_count(50)
                await expect(col.locator(".col-count")).to_contain_text("18 cartes sur 440")
                await expect(col.get_by_test_id("bd-chip")).to_have_count(10)
                for old in ["Premiers pas", "Explorateur", "Secrets", "Éphémères"]:
                    await expect(col.get_by_test_id("bd-chip").filter(has_text=old)).to_have_count(0)
                assert await bk.get_by_test_id("binder-page").first.locator(".tcard").count() == 9
                await expect(col.locator(".bd-title")).to_have_text("La Saga des Dragons · 1/5")
                await p.screenshot(path=f"{SHOTS}/{theme}-page1.png")
                bad = await p.evaluate(CHECK, ".collection"); assert not bad, bad[:6]

                print(f"• [{theme}] Glisser de droite à gauche → page suivante")
                await bk.evaluate("e => e.scrollIntoView({ block: 'center' })"); await p.wait_for_timeout(400)
                box = await bk.bounding_box()
                y = box["y"] + min(box["height"] / 2, 260)
                cdp = await c.new_cdp_session(p)
                async def swipe(x0, x1):
                    await cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x0, "y": y}]})
                    for k in range(1, 13):
                        await cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x0 + (x1 - x0) * k / 12, "y": y}]})
                        await p.wait_for_timeout(16)
                    await cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
                    await p.wait_for_timeout(900)
                await swipe(box["x"] + box["width"] - 30, box["x"] + 40)
                await expect(col.locator(".bd-title")).to_have_text("La Saga des Dragons · 2/5")
                assert await p.locator(".tabs .nav-collection[aria-selected=true]").count() == 1, "le glissement a changé d'onglet"
                await p.screenshot(path=f"{SHOTS}/{theme}-page2.png")
                await swipe(box["x"] + 40, box["x"] + box["width"] - 30)
                await expect(col.locator(".bd-title")).to_have_text("La Saga des Dragons · 1/5")
                await col.get_by_test_id("bd-chip").filter(has_text="La Forêt Enchantée").click(); await p.wait_for_timeout(900)
                await expect(col.locator(".bd-title")).to_have_text("La Forêt Enchantée · 1/5")
                await expect(col.locator(".bd-chip.on")).to_contain_text("2/44")

                print(f"• [{theme}] Toucher une carte → en grand, qui s'incline sous le doigt")
                await col.get_by_test_id("bd-chip").filter(has_text="La Saga des Dragons").click(); await p.wait_for_timeout(900)
                await col.locator('[aria-label^="Ember,"]').click()
                sh = p.get_by_test_id("piece-sheet")
                await expect(sh).to_be_visible()
                big = sh.locator(".tcard.big")
                bb = await big.bounding_box()
                await p.mouse.move(bb["x"] + bb["width"] * .85, bb["y"] + bb["height"] * .2)
                await p.wait_for_timeout(300)
                bad = await p.evaluate(CHECK, ".pc-sheet-in"); assert not bad, bad[:6]
                await p.screenshot(path=f"{SHOTS}/{theme}-detail.png")
                await sh.get_by_role("button", name="Fermer").click()
                assert not errs, errs
                await c.close()
            ok = True
            await br.close()
    finally:
        srv.terminate()
    print("OK classeur" if ok else "ÉCHEC classeur")
    sys.exit(0 if ok else 1)

asyncio.run(main())
