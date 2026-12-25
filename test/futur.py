"""Les séries futuristes (440 cartes) dans le classeur : sélecteur de séries lisible au-dessus, pages de 9, cartes
au cadre futuriste (trouvées et à trouver), carte en grand ; la boutique de boosters (achat, ouverture, récapitulatif).
Run after `npm run build`:  python3 test/futur.py   (captures dans /tmp/futur)"""
import asyncio, os, subprocess, time, json, urllib.request, tempfile, sys, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ofm_mock import mock_ofm
from visual_check import CHECK
from playwright.async_api import async_playwright, expect
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT, URL = 3991, "http://localhost:3991"
SHOTS = "/tmp/futur"; os.makedirs(SHOTS, exist_ok=True)
random.seed(7)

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
        a = api("POST", "/api/auth/register", {"email": "f@fx.fr", "name": "Deuj", "password": "motdepasse1", "birthYear": 1994})["token"]
        col = api("GET", "/api/collection", None, a)
        assert col["total"] == 494, col["total"]
        fx = [s for s in col["series"] if s.get("futur")]
        assert len(fx) == 10 and all(len(s["items"]) == 44 for s in fx)
        # found in this test: 2 sagas nearly full (every rarity), a few elsewhere, some shiny doubles
        FOUND = {p["id"] for s in fx[:2] for p in s["items"][:40]} | {p["id"] for s in fx[2:] for p in s["items"] if random.random() < 0.5}
        async with async_playwright() as pw:
            br = await pw.chromium.launch(executable_path=os.environ.get("CHROME") or None, args=["--no-sandbox"])
            for theme in ("dark", "light"):
                c = await br.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, locale="fr-FR", color_scheme=theme)
                await mock_ofm(c); await c.add_init_script("localStorage.setItem('loove_test_nowelcome', '1')")
                async def fake(route):
                    r = await route.fetch(); d = await r.json()
                    for s in d["series"]:
                        for p in s["items"]:
                            if p["id"] in FOUND:
                                p.update({"have": True, "at": "2026-12-24T10:00:00Z"})
                                if p["id"].endswith("-07"): p.update({"extra": 2, "shiny": 1})
                                if p["id"].startswith("f-"): p.update({"no": 3 if p["id"].endswith(("-15", "-30")) else 42, "owners": 57})
                    d["found"] = len(FOUND)
                    await route.fulfill(json=d)
                await c.route("**/api/collection*", fake)
                bought = {"n": 0}
                async def buy(route):  # the booster sold for real in the API tests; here: a pack of 5 from Mécas
                    bought["n"] += 1
                    cards = [{"id": p["id"], "name": p["name"], "e": p["e"], "r": p["r"], "series": fx[1]["id"], "shiny": i == 2, "isNew": i % 2 == 0} for i, p in enumerate(fx[1]["items"][5:10])]
                    await route.fulfill(json={"cards": cards, "coins": 380, "pack": "mecas"})
                await c.route("**/api/booster/buy", buy)
                await c.route("**/api/coins", lambda r: r.fulfill(json={"coins": 560, "rules": [], "shop": []}))
                p = await c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
                await p.goto(URL); await p.evaluate(f"localStorage.setItem('dm_token', '{a}')"); await p.goto(URL)
                await expect(p.locator(".tabs")).to_be_visible(timeout=20000)
                await p.locator(".tabs .nav-collection").click()
                colv = p.get_by_test_id("collection")
                await p.wait_for_timeout(1200)
                for _ in range(8):  # the season's own cards may be revealed first (it's Christmas in the tests too)
                    if not await p.get_by_test_id("reveal").count(): break
                    await p.get_by_test_id("reveal-next").click(); await p.wait_for_timeout(300)
                await expect(colv.get_by_test_id("binder")).to_be_visible(timeout=10000)
                # the old tabs under the binder are gone; the series chooser is above, readable
                assert await p.locator(".bd-tabs, .col-rar").count() == 0
                chips = p.get_by_test_id("bd-chip")
                assert await chips.count() == 17, await chips.count()
                await expect(chips.first).to_have_attribute("aria-current", "true")
                print("• Sélecteur de séries : 17 séries, la série ouverte est marquée")
                pages = p.get_by_test_id("binder-page")
                assert await pages.count() == 7 + 50, await pages.count()
                # jump to the first futuristic series
                await chips.nth(7).click(); await p.wait_for_timeout(900)
                await expect(chips.nth(7)).to_have_attribute("aria-current", "true")
                await expect(p.get_by_test_id("bd-title")).to_have_text("La Saga des Dragons · 1/5")
                cur = p.locator(".bd-page.cur")
                await expect(cur.locator(".tcard.fx.have")).to_have_count(8)
                await p.wait_for_timeout(600)
                await colv.get_by_test_id("binder").scroll_into_view_if_needed()
                await p.screenshot(path=f"{SHOTS}/{theme}-neo.png")
                bad = await p.evaluate(CHECK, ".collection"); assert not bad, bad[:6]
                # swipe → page 2 of the same series
                await p.locator(".bd-arrow").last.click(); await p.wait_for_timeout(900)
                await expect(p.get_by_test_id("bd-title")).to_have_text("La Saga des Dragons · 2/5")
                print("• Pages de 9 : la Saga des Dragons sur 5 pages, flèches et titre à jour")
                # the story of the saga: found chapters readable, the others hidden
                await p.locator(".bd-arrow").first.click(); await p.wait_for_timeout(800)
                await p.locator(".bd-page.cur").get_by_test_id("story-open").click()
                st = p.get_by_test_id("story-sheet"); await expect(st).to_be_visible()
                await expect(st).to_contain_text("La Saga des Dragons"); await expect(st).to_contain_text("bergère")
                await expect(st.locator(".st-ch:not(.miss)")).to_have_count(40); await expect(st.locator(".st-ch.miss")).to_have_count(4)
                await p.wait_for_timeout(400); await p.screenshot(path=f"{SHOTS}/{theme}-story.png")
                await st.locator(".st-ch:not(.miss) button").first.click()
                await expect(p.get_by_test_id("piece-sheet")).to_contain_text("Chapitre 1")
                await p.get_by_test_id("piece-sheet").get_by_role("button", name="Fermer").click()
                await st.get_by_role("button", name="Fermer").click(); await expect(st).to_have_count(0)
                print("• L'histoire de la saga : chapitres trouvés lisibles, les autres cachés")
                # every futuristic series, its first page (the drawings, found and to find)
                for i in range(8, 17):
                    await chips.nth(i).click(); await p.wait_for_timeout(700)
                    await expect(chips.nth(i)).to_have_attribute("aria-current", "true")
                    await expect(p.locator(".bd-page.cur .card-art").first).to_be_visible()
                    if theme == "dark": await p.screenshot(path=f"{SHOTS}/{theme}-s{i}.png")
                    await p.locator(".bd-arrow").last.click(); await p.wait_for_timeout(700)
                    if theme == "dark": await p.screenshot(path=f"{SHOTS}/{theme}-s{i}b.png")
                print("• Les 10 séries futuristes s'affichent, dessins compris")
                # a big card (legendary) of the first series
                await chips.nth(7).click(); await p.wait_for_timeout(900)
                for _ in range(4):
                    leg = p.locator(".bd-page.cur .tcard.fx.legendaire.have")
                    if await leg.count(): break
                    await p.locator(".bd-arrow").last.click(); await p.wait_for_timeout(700)
                await leg.first.click()
                sh = p.get_by_test_id("piece-sheet"); await expect(sh).to_be_visible()
                await expect(sh.locator(".tcard.big.fx .card-art.scene")).to_be_visible()
                await p.wait_for_timeout(700); await p.screenshot(path=f"{SHOTS}/{theme}-big.png")
                await expect(sh.get_by_test_id("pc-ed-line")).to_have_text("Exemplaire n° 3 sur 57 dans le monde")
                # a tap on the card: its painting big, with its name and no text; another tap: back to normal
                await sh.get_by_test_id("card-zoom-open").click()
                z = p.get_by_test_id("card-zoom"); await expect(z).to_be_visible()
                await expect(z.locator(".tc-txt")).to_have_count(0); await expect(z.locator(".tc-top b")).to_be_visible()
                await p.wait_for_timeout(500)
                bw = (await z.locator(".tcard").bounding_box())["width"]; assert bw > 340, bw
                await p.screenshot(path=f"{SHOTS}/{theme}-zoom.png")
                await z.click(); await expect(z).to_have_count(0); await expect(sh.locator(".tc-txt")).to_be_visible()
                await sh.get_by_role("button", name="Fermer").click()
                print("• Carte légendaire futuriste en grand")
                # the booster shop
                await p.get_by_test_id("bshop-btn").click()
                bs = p.get_by_test_id("booster-shop"); await expect(bs).to_be_visible()
                await expect(bs.get_by_test_id("bs-coins")).to_have_text("560")
                await expect(bs.locator(".bs-it")).to_have_count(14)
                await p.wait_for_timeout(500); await p.screenshot(path=f"{SHOTS}/{theme}-shop.png")
                bad = await p.evaluate(CHECK, ".bshop"); assert not bad, bad[:6]
                await bs.get_by_test_id("bs-vaisseaux").click()
                await expect(bs.get_by_test_id("bs-vaisseaux")).to_contain_text("Acheter ?")
                assert bought["n"] == 0
                await bs.get_by_test_id("bs-vaisseaux").click()
                pk = p.get_by_test_id("pack"); await expect(pk).to_be_visible()
                await p.wait_for_timeout(400); await p.screenshot(path=f"{SHOTS}/{theme}-pack.png")
                await p.get_by_test_id("pack-tear").click()
                await expect(pk.locator(".tcard.big.fx")).to_be_visible()
                await p.wait_for_timeout(700); await p.screenshot(path=f"{SHOTS}/{theme}-pack-card.png")
                await p.get_by_test_id("pack-skip").click()
                await expect(p.get_by_test_id("pack-sum").locator(".tcard.mini")).to_have_count(5)
                await expect(p.get_by_test_id("pack-sum")).to_contain_text("3 nouvelles cartes")
                await p.wait_for_timeout(500); await p.screenshot(path=f"{SHOTS}/{theme}-pack-sum.png")
                await p.get_by_test_id("pack-done").click()
                await expect(pk).to_have_count(0)
                assert bought["n"] == 1
                print("• Boutique de boosters : double toucher pour acheter, ouverture, « Tout voir », récapitulatif")
                assert not errs, errs
                await c.unroute_all(behavior='ignoreErrors'); await c.close()
            await br.close()
        ok = True
        print("OK futur")
    finally:
        srv.terminate()
    sys.exit(0 if ok else 1)

asyncio.run(main())
