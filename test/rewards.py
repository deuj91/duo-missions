"""Les récompenses v16 dans un vrai navigateur : avatars du couple (« Nous ») et éditeur, « Personnaliser » (traînée,
sonnerie, thème de carte), la carte en thème Néon avec la traînée qui suit et s'efface, les emotes animées (envoyées
par Deuj, jouées chez Lyna), le cadre de story, et la boutique avec ses nouveaux rayons.
Les achats eux-mêmes sont vérifiés dans les tests d'API ; ici, les objets sont déjà « à moi » (état simulé).
Run after `npm run build`:  python3 test/rewards.py   (captures dans /tmp/rewards)"""
import asyncio, os, subprocess, time, json, urllib.request, re, tempfile, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ofm_mock import mock_ofm
from visual_check import CHECK
from playwright.async_api import async_playwright, expect
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT, URL = 3993, "http://localhost:3993"
PNG = bytes.fromhex("89504e470d0a1a0a0000000d4948445200000001000000010806000000" "1f15c4890000000d49444154789c63f8ffff3f0005fe02fea7d6a4c80000000049454e44ae426082")
FIX = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures")
SHOTS = "/tmp/rewards"; os.makedirs(SHOTS, exist_ok=True)
OWNED = ["trail-neon", "trail-coeurs", "sframe-or", "sframe-holo", "outfit-couronne", "outfit-spatial", "outfit-meche", "burst-danse", "burst-trophee", "maptheme-neon", "ring-cristal"]
LOOK_A = {"skin": 1, "hair": "meche", "hairColor": 0, "top": "spatial", "topColor": 1, "acc": "couronne"}
LOOK_B = {"skin": 3, "hair": "long", "hairColor": 4, "top": "robe", "topColor": 0, "acc": "aucun"}

def api(m, p, b=None, t=None):
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers={"content-type": "application/json", **({"authorization": f"Bearer {t}"} if t else {})})
    try:
        with urllib.request.urlopen(r) as x: return x.status, json.loads(x.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")

async def visual(p, name, sel=None):
    await p.screenshot(path=f"{SHOTS}/{name}.png")
    bad = await p.evaluate(CHECK, sel) if sel else await p.evaluate(CHECK)
    assert not bad, (name, bad[:6])

async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "t", "DATABASE_URL": "", "WEATHER_URL": "off"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok = False
    try:
        for _ in range(60):
            try: urllib.request.urlopen(URL + "/api/health"); break
            except Exception: time.sleep(0.25)
        a = api("POST", "/api/auth/register", {"email": "d@rw.fr", "name": "Deuj", "password": "motdepasse1", "birthYear": 1994})[1]["token"]
        b = api("POST", "/api/auth/register", {"email": "l@rw.fr", "name": "Lyna", "password": "motdepasse1", "birthYear": 1997})[1]["token"]
        api("POST", "/api/couple/join", {"code": api("POST", "/api/couple", None, a)[1]["code"]}, b)
        api("PUT", "/api/location", {"lat": 35.17, "lng": 33.36}, a); api("PUT", "/api/location", {"lat": 35.1712, "lng": 33.3622}, b)
        sent = {}
        async with async_playwright() as pw:
            br = await pw.chromium.launch(executable_path=os.environ.get("CHROME") or None, args=["--no-sandbox", "--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
            async def ctx(mine):
                c = await br.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, locale="fr-FR",
                                         geolocation={"latitude": 35.17, "longitude": 33.36}, permissions=["geolocation"])
                await mock_ofm(c); await c.add_init_script("localStorage.setItem('loove_test_nowelcome', '1'); localStorage.setItem('loove_test_nogift', '1')")
                await c.route("https://tile.openstreetmap.org/**", lambda r: r.fulfill(status=200, content_type="image/png", body=PNG))
                if mine:
                    async def state(route):
                        r = await route.fetch(); d = await r.json()
                        d["me"]["owned"] = sorted(set(d["me"].get("owned", []) + OWNED))
                        d["me"]["look"] = sent.get("look") or LOOK_A
                        d["me"]["trail"] = sent.get("trail", "neon")
                        if d.get("partner"): d["partner"]["look"] = LOOK_B; d["partner"]["trail"] = "coeurs"
                        await route.fulfill(json=d)
                    await c.route("**/api/state", state)
                    async def put(route):
                        body = json.loads(route.request.post_data or "{}")
                        if route.request.url.endswith("/api/avatar"): sent["look"] = body["look"]; await route.fulfill(json={"look": body["look"]})
                        else: sent["trail"] = body.get("id"); await route.fulfill(json={"trail": body.get("id")})
                    await c.route("**/api/avatar", put); await c.route("**/api/trail", put)
                return c
            ca, cb = await ctx(True), await ctx(False)
            p, q = await ca.new_page(), await cb.new_page(); errs = []
            for x in (p, q): x.on("pageerror", lambda e: errs.append(str(e)))
            for x, t in ((p, a), (q, b)):
                await x.goto(URL); await x.evaluate(f"localStorage.setItem('dm_token', '{t}')"); await x.goto(URL)
                await expect(x.locator(".tabs")).to_be_visible(timeout=20000)

            print("• « Nous » : nos deux avatars sur leur scène")
            await p.get_by_test_id("people-btn").click(); await p.get_by_test_id("open-nous").click()
            stage = p.get_by_test_id("duo-stage")
            await expect(stage.locator("svg.av3d")).to_have_count(2)
            await stage.scroll_into_view_if_needed(); await p.wait_for_timeout(600)
            await visual(p, "nous-avatars", ".avatar-card")
            print("• Éditeur d'avatar : coiffure, tenue, accessoire ; les objets payants non achetés renvoient à la boutique")
            await p.get_by_test_id("avatar-edit").click()
            ed = p.get_by_test_id("avatar-editor"); await expect(ed).to_be_visible()
            await ed.get_by_role("tab", name="Accessoire").click()
            await ed.get_by_role("radio", name="Visière néon, 220 pièces dans la boutique").click()  # not owned
            await expect(p.get_by_test_id("shop")).to_be_visible(timeout=5000)
            await p.get_by_role("dialog", name="Boutique Balisou").get_by_role("button", name="Fermer").click()
            await expect(p.get_by_test_id("shop")).to_have_count(0); await expect(ed).to_be_visible()
            await ed.get_by_role("radio", name="Auréole, 200 pièces dans la boutique").count()
            await ed.get_by_role("radio", name="Lunettes").click()
            await ed.get_by_role("tab", name="Tenue", exact=True).click(); await ed.get_by_role("radio", name="Kimono, 220 pièces dans la boutique").count()
            await ed.get_by_role("radio", name="Combinaison spatiale").click()
            await ed.get_by_role("tab", name="Couleur de la tenue").click(); await ed.get_by_role("radio", name="Couleur de la tenue 3").click()
            await p.wait_for_timeout(400); await visual(p, "avatar-editor", ".av-edit")
            await ed.get_by_test_id("avatar-save").click()
            await expect(ed).to_have_count(0)
            assert sent["look"]["acc"] == "lunettes" and sent["look"]["top"] == "spatial" and sent["look"]["topColor"] == 2, sent

            print("• Personnaliser : traînée, sonnerie, thème de carte")
            await p.get_by_test_id("personalize-row").click()
            pz = p.get_by_test_id("personalize"); await expect(pz).to_be_visible()
            await pz.get_by_test_id("pz-trail").get_by_role("radio", name="Cœurs").click()
            await expect(pz.get_by_test_id("pz-trail").get_by_role("radio", name="Cœurs")).to_have_attribute("aria-checked", "true")
            assert sent["trail"] == "coeurs"
            await pz.get_by_test_id("pz-ring").get_by_role("radio", name="Cristal").click()
            assert await p.evaluate("localStorage.getItem('loove_ring')") == "cristal"
            await expect(pz.get_by_test_id("pz-ring").get_by_role("radio", name="Arcade, 150 pièces dans la boutique")).to_be_visible()
            await pz.get_by_test_id("pz-maptheme").get_by_role("radio", name="Néon").click()
            assert await p.evaluate("localStorage.getItem('dm_maptheme')") == "neon"
            await p.wait_for_timeout(300); await visual(p, "personalize", ".pz")
            await p.get_by_role("dialog", name="Personnaliser").get_by_role("button", name="Fermer").click()
            await expect(pz).to_have_count(0)

            print("• La carte en thème Néon ; ma traînée suit mes pas et s'efface à l'arrière")
            await p.locator(".tabs .nav-map").click()
            m = p.locator(".map[data-ready='1']")
            if await m.count() or await p.locator(".map").first.count():
                await p.wait_for_timeout(2500)
                theme = await p.evaluate("document.querySelector('.map')?.dataset.theme || ''")
                if theme:  # the vector map (WebGL) is there
                    assert theme == "neon", theme
                    assert await p.evaluate("document.querySelector('.map').dataset.style") == "night"
                    for i in range(1, 9):
                        await ca.set_geolocation({"latitude": 35.17 + i * 0.00012, "longitude": 33.36 + i * 0.00009}); await p.wait_for_timeout(700)
                    n = await p.evaluate("(window.__looveTrail?.sizes() || {}).me || 0")
                    assert n >= 3, n
                    await p.screenshot(path=f"{SHOTS}/map-neon-trail.png")
                    # the compass: a soft beam where I face (phone turned towards the east → 90°)
                    ev = await p.evaluate("'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation'")
                    for _ in range(12):
                        await p.evaluate(f"window.dispatchEvent(new DeviceOrientationEvent('{ev}', {{ alpha: 270, beta: 0, gamma: 0, absolute: true }}))"); await p.wait_for_timeout(120)
                    await expect(p.locator(".me-dir")).to_have_count(1)
                    tr = await p.evaluate("document.querySelector('.me-dir').style.transform")
                    ang = float(tr.split('(')[1].split('deg')[0]) % 360
                    assert 85 <= ang <= 95, tr
                    print(f"  (faisceau : {tr})")
                    await p.wait_for_timeout(600); bb = await p.locator(".me-wrap").first.bounding_box()
                    await p.screenshot(path=f"{SHOTS}/beam.png", clip={"x": bb["x"] - 70, "y": bb["y"] - 70, "width": bb["width"] + 140, "height": bb["height"] + 140})
                    print(f"  (traînée : {n} points)")
                else: print("  (carte de secours sans WebGL : thème et traînée non visibles ici)")

            print("• Emote animée : Deuj envoie « Câlin », Lyna la voit en plein écran")
            await p.get_by_role("button", name=re.compile("^Messages")).first.click(); await p.wait_for_timeout(500)
            if not await p.get_by_test_id("chat").count(): await p.locator(".hub [data-testid=conv]").first.click()
            chat = p.get_by_test_id("chat"); await expect(chat).to_be_visible()
            await q.get_by_role("button", name=re.compile("^Messages")).first.click(); await q.wait_for_timeout(500)
            if not await q.get_by_test_id("chat").count(): await q.locator(".hub [data-testid=conv]").first.click()
            await expect(q.get_by_test_id("chat")).to_be_visible()
            await chat.locator(".chat-plus").click(); await chat.get_by_test_id("tray-fx").click()
            pick = chat.get_by_test_id("pick-effect")
            await expect(pick.locator(".emote-thumb")).to_have_count(8)
            await expect(pick.get_by_test_id("fx-mdr")).to_have_class(re.compile("locked"))
            await p.wait_for_timeout(300); await visual(p, "emote-pick", ".fun-pick")
            await pick.get_by_test_id("fx-calin").click()
            await p.wait_for_timeout(300); await p.screenshot(path=f"{SHOTS}/emote-sender.png")
            await expect(q.get_by_test_id("emote")).to_be_visible(timeout=8000)
            await q.wait_for_timeout(1300); await q.screenshot(path=f"{SHOTS}/emote-calin.png")
            await expect(q.get_by_test_id("fx-layer")).to_have_count(0, timeout=8000)
            await expect(p.get_by_test_id("fx-layer")).to_have_count(0, timeout=8000)
            await chat.locator(".chat-plus").click(); await chat.get_by_test_id("tray-fx").click()
            await chat.get_by_test_id("pick-effect").get_by_test_id("fx-highfive").click()
            await expect(q.get_by_test_id("emote")).to_be_visible(timeout=8000)
            await q.wait_for_timeout(1400); await q.screenshot(path=f"{SHOTS}/emote-highfive.png")
            await expect(q.get_by_test_id("fx-layer")).to_have_count(0, timeout=8000)
            for e in ("trophee", "danse"):  # bought ones play at once on the sender's phone too
                await p.evaluate(f"window.dispatchEvent(new CustomEvent('dm-effect', {{ detail: '{e}' }}))")
                await expect(p.get_by_test_id("emote")).to_be_visible(); await p.wait_for_timeout(1500); await p.screenshot(path=f"{SHOTS}/emote-{e}.png")
                await expect(p.get_by_test_id("fx-layer")).to_have_count(0, timeout=8000)
            await chat.locator(".chat-back").click(); await p.wait_for_timeout(300)
            if await p.locator(".hub").count(): await p.locator(".hub .xbtn").click()

            print("• Story avec cadre « Or » : choix du cadre, aperçu, envoyé avec la story")
            async def story(route):
                if route.request.method == "POST":  # the frame isn't really bought on the server here: noted, then sent without it
                    body = json.loads(route.request.post_data or "{}"); sent["story"] = body.pop("frame", None)
                    return await route.continue_(post_data=json.dumps(body))
                await route.continue_()
            await ca.route("**/api/stories", story)
            await p.get_by_test_id("people-btn").click(); await p.get_by_test_id("open-nous").click()
            await p.get_by_test_id("story-file").first.set_input_files(os.path.join(FIX, "lea.jpg"))
            comp = p.get_by_test_id("story-compose"); await expect(comp).to_be_visible(timeout=8000)
            fr = comp.get_by_test_id("story-frames"); await expect(fr).to_be_visible()
            await fr.get_by_role("radio", name="Or").click()
            await expect(comp.get_by_test_id("story-frame")).to_have_class(re.compile("f-or"))
            await p.wait_for_timeout(800); await p.screenshot(path=f"{SHOTS}/story-frame.png")
            await comp.get_by_test_id("story-send").click()
            await expect(comp).to_have_count(0, timeout=8000)
            assert sent.get("story") == "or", sent

            print("• Boutique : les nouveaux rayons (emotes, avatar, traînées, thèmes, cadres, sonneries)")
            await p.get_by_test_id("shop-row").click()
            shop = p.get_by_test_id("shop"); await expect(shop).to_be_visible()
            for t in ["Emotes animées", "Avatar : tenues et accessoires", "Traînées sur la carte", "Thèmes de carte", "Cadres de story", "Sonneries"]:
                await expect(shop.get_by_role("heading", name=t)).to_be_visible()
            await expect(shop.get_by_test_id("shop-burst-danse")).to_contain_text("120")
            await shop.get_by_role("heading", name="Emotes animées").scroll_into_view_if_needed(); await p.wait_for_timeout(400)
            await visual(p, "shop-rewards", ".shop")
            await shop.get_by_role("heading", name="Traînées sur la carte").scroll_into_view_if_needed(); await p.wait_for_timeout(300)
            await p.screenshot(path=f"{SHOTS}/shop-rewards2.png")

            assert not errs, errs
            ok = True
            await br.close()
    finally:
        srv.terminate()
    print("OK rewards" if ok else "ÉCHEC rewards")
    sys.exit(0 if ok else 1)

asyncio.run(main())
