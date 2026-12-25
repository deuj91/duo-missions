"""Le classeur de cartes (onglet Collection) : 7 pages, une par série, tournées d'un glissement de droite à gauche ;
cartes trouvées (toutes les raretés), à trouver (dos de carte + silhouette), secrètes ; détail en grand ; dévoilement.
Run after `npm run build`:  python3 test/binder.py   (captures dans /tmp/binder)"""
import asyncio, os, subprocess, time, json, urllib.request, tempfile, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ofm_mock import mock_ofm
from visual_check import CHECK
from playwright.async_api import async_playwright, expect
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT, URL = 3989, "http://localhost:3989"
SHOTS = "/tmp/binder"; os.makedirs(SHOTS, exist_ok=True)
# which cards are « found » in this test: a bit of every rarity, a full page (Premiers pas), a secret one, one new
FOUND = {"graine", "plume", "lanterne", "boussole", "micro", "cle", "roue", "epingle", "jumelles", "couronne", "montgolfiere", "braise", "eternel", "hibou", "comete", "alliance", "citrouille"}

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
                                p.update({"have": True, "at": "2026-12-24T10:00:00Z", "isNew": p["id"] == "couronne" and theme == "dark" and first})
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
                print(f"• [{theme}] Classeur : 17 séries sur 57 pages, 9 pochettes par page (la couverture + 8 cartes)")
                bk = col.get_by_test_id("binder")
                await expect(bk.get_by_test_id("binder-page")).to_have_count(57)
                await expect(col.locator(".col-count")).to_contain_text("sur 494")
                await expect(col.get_by_test_id("bd-chip")).to_have_count(17)
                assert await bk.get_by_test_id("binder-page").first.locator(".tcard").count() == 9
                await expect(bk.get_by_test_id("binder-page").first.locator(".cv-done")).to_contain_text("Complète")
                await expect(col.locator(".bd-title")).to_have_text("Premiers pas")
                await p.screenshot(path=f"{SHOTS}/{theme}-page1.png")
                bad = await p.evaluate(CHECK, ".collection"); assert not bad, bad[:6]

                print(f"• [{theme}] Glisser de droite à gauche → page suivante (avec la page qui tourne)")
                await bk.evaluate("e => e.scrollIntoView({ block: 'center' })"); await p.wait_for_timeout(400)
                box = await bk.bounding_box()
                y = box["y"] + min(box["height"] / 2, 260)
                cdp = await c.new_cdp_session(p)
                async def swipe(x0, x1, mid_shot=None):
                    await cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x0, "y": y}]})
                    for k in range(1, 13):
                        await cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x0 + (x1 - x0) * k / 12, "y": y}]})
                        await p.wait_for_timeout(16)
                        if mid_shot and k == 6: await p.screenshot(path=mid_shot)
                    await cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
                    await p.wait_for_timeout(900)
                await swipe(box["x"] + box["width"] - 30, box["x"] + 40, f"{SHOTS}/{theme}-turning.png" if theme == "dark" else None)
                await expect(col.locator(".bd-title")).to_have_text("Explorateur")
                await expect(col.locator(".bd-chip.on")).to_contain_text("Explorateur")
                await expect(col.locator(".bd-chip.on")).to_contain_text("3/8")
                assert await p.locator(".tabs .nav-collection[aria-selected=true]").count() == 1, "le glissement a changé d'onglet"
                await p.screenshot(path=f"{SHOTS}/{theme}-page2.png")
                print(f"• [{theme}] Glisser de gauche à droite → retour ; sélecteur de séries et flèches")
                await swipe(box["x"] + 40, box["x"] + box["width"] - 30)
                await expect(col.locator(".bd-title")).to_have_text("Premiers pas")
                await col.get_by_test_id("bd-chip").filter(has_text="Secrets").click(); await p.wait_for_timeout(900)
                await expect(col.locator(".bd-title")).to_have_text("Secrets")
                await p.screenshot(path=f"{SHOTS}/{theme}-secrets.png")
                await col.get_by_role("button", name="Page suivante").click(); await p.wait_for_timeout(900)
                await expect(col.locator(".bd-title")).to_have_text("Éphémères")
                await expect(col.get_by_role("button", name="Page suivante")).to_be_enabled()  # the futuristic series follow
                await col.get_by_role("button", name="Page précédente").click(); await p.wait_for_timeout(900)
                await col.get_by_role("button", name="Page précédente").click(); await p.wait_for_timeout(900)
                await expect(col.locator(".bd-title")).to_have_text("Fêtes et saisons")

                print(f"• [{theme}] Toucher une carte → en grand, qui s'incline sous le doigt")
                await col.get_by_test_id("bd-chip").filter(has_text="Amitié").click(); await p.wait_for_timeout(900)
                await col.get_by_role("button", name="Le Lien éternel, Légendaire, trouvée").click()
                sh = p.get_by_test_id("piece-sheet")
                await expect(sh).to_contain_text("Trouvée le")
                big = sh.locator(".tcard.big")
                bb = await big.bounding_box()
                await p.mouse.move(bb["x"] + bb["width"] * .85, bb["y"] + bb["height"] * .2)
                await p.wait_for_timeout(300)
                assert (await big.evaluate("e => e.style.getPropertyValue('--ry')")) not in ("", "0deg")
                bad = await p.evaluate(CHECK, ".pc-sheet-in"); assert not bad, bad[:6]
                await p.screenshot(path=f"{SHOTS}/{theme}-detail.png")
                await sh.get_by_role("button", name="Fermer").click()
                await col.get_by_role("button", name="Le Perroquet, Rare, à trouver : Envoyer 300 messages").click()
                await expect(sh).to_contain_text("Envoyer 300 messages")
                await p.screenshot(path=f"{SHOTS}/{theme}-locked.png")
                await sh.get_by_role("button", name="Fermer").click()
                if theme == "dark":
                    print("• Illustrations : chaque carte dessinée en grand")
                    for sname, cname in [("Premiers pas", "La Graine"), ("Explorateur", "La Montgolfière"), ("Amitié", "La Comète"), ("Cœur à cœur", "L'Alliance"), ("Fêtes et saisons", "La Citrouille"), ("Secrets", "Le Hibou")]:
                        await col.get_by_test_id("bd-chip").filter(has_text=sname).first.click(); await p.wait_for_timeout(800)
                        await col.locator(f"[aria-label^=\"{cname},\"]").click()
                        await expect(sh.locator(".tcard.big .card-art")).to_be_visible()
                        await p.wait_for_timeout(900)
                        await sh.locator(".tcard.big").screenshot(path=f"{SHOTS}/art-{cname[-6:].strip()}.png")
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
