"""Balisou v11 dans de vrais navigateurs : intro et accueil, année de naissance (13 ans), page d'aide qu'on peut quitter,
réponses citées, stickers, messages programmés, stories (photo, like, réponse), appel vidéo entre deux téléphones,
fidélité, et l'app en espagnol, grec et arabe. Run after `npm run build`:  python3 test/v11.py"""
import asyncio, os, subprocess, time, json, urllib.request, urllib.parse, re, tempfile, base64, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ofm_mock import mock_ofm
from playwright.async_api import async_playwright, expect
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT, URL = 3973, "http://localhost:3973"
def api(m, p, b=None, t=None):
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers={"content-type": "application/json", **({"authorization": f"Bearer {t}"} if t else {})})
    try:
        with urllib.request.urlopen(r) as x: return x.status, json.loads(x.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")
ARGS = ["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"]

async def phone(br, token, lang="fr-FR"):
    c = await br.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, locale=lang,
                             geolocation={"latitude": 35.17, "longitude": 33.36}, permissions=["geolocation", "camera", "microphone"])
    await mock_ofm(c)
    await c.add_init_script("localStorage.setItem('loove_test_nowelcome', '1')")
    p = await c.new_page(); p.errors = []
    p.on("pageerror", lambda e: p.errors.append(str(e)))
    await p.goto(URL); await p.evaluate(f"localStorage.setItem('dm_token', '{token}')"); await p.goto(URL)
    await expect(p.locator(".tabs")).to_be_visible(timeout=20000)
    return c, p

async def open_chat(p, name):
    await p.get_by_role("button", name=re.compile("^Messages")).first.click()
    await p.wait_for_timeout(500)
    if not await p.get_by_test_id("chat").count():
        await p.locator(".hub").get_by_text(name).first.click()
    await expect(p.get_by_test_id("chat")).to_be_visible()

async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "t", "DATABASE_URL": "", "WEATHER_URL": "off"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok = False
    try:
        for _ in range(60):
            try: urllib.request.urlopen(URL + "/api/health"); break
            except Exception: time.sleep(0.25)
        async with async_playwright() as pw:
            br = await pw.chromium.launch(executable_path=os.environ.get("CHROME") or None, args=ARGS)

            print("• Inscription : la date de naissance complète est demandée, moins de 13 ans refusé, l'année reste privée")
            c0 = await br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="fr-FR")
            await c0.add_init_script("localStorage.setItem('loove_test_nowelcome', '1')")
            g = await c0.new_page(); await g.goto(URL)
            await g.fill("#name", "Ado")
            await g.select_option("#birth", "10"); await g.get_by_label("Mois de naissance").select_option("3")
            yr = str(time.localtime().tm_year - 11)
            await expect(g.get_by_test_id("birth-year").locator(f"option[value='{yr}']")).to_have_count(0)  # too young: not even proposed
            await g.select_option("#birth-year", str(time.localtime().tm_year - 20))
            await g.get_by_role("button", name="Continuer").click(); await g.fill("#email", "ado@v11.fr"); await g.fill("#pw", "motdepasse1"); await g.click("button[type=submit]")
            await expect(g.locator(".tabs")).to_be_visible(timeout=20000)
            assert api("POST", "/api/auth/register", {"email": "kid@v11.fr", "name": "Kid", "password": "motdepasse1", "birthDate": "01-01", "birthYear": time.localtime().tm_year - 10})[0] == 403

            print("• Page Confidentialité et aide : un bouton ramène dans Balisou")
            await g.goto(URL + "/confidentialite")
            await g.get_by_role("link", name="‹ Retour à Balisou").first.click()
            await expect(g.locator(".tabs")).to_be_visible(timeout=20000)
            await c0.close()

            # two friends, accounts made without the year (older accounts): the app asks it once
            a = api("POST", "/api/auth/register", {"email": "va@v11.fr", "name": "Deuj", "password": "motdepasse1"})[1]["token"]
            b = api("POST", "/api/auth/register", {"email": "vb@v11.fr", "name": "Lyna", "password": "motdepasse1", "birthYear": 1997, "birthDate": "05-06"})[1]["token"]
            api("POST", "/api/friends", {"code": api("GET", "/api/invite", None, a)[1]["code"]}, b)
            ca, pa = await phone(br, a)
            print("• Ancien compte : l'année est demandée une fois, puis l'app s'ouvre")
            gate = pa.get_by_test_id("year-gate")
            await expect(gate).to_be_visible(timeout=10000)
            await gate.locator("#yg-birth").select_option("14"); await gate.get_by_label("Mois de naissance").select_option("6")
            await gate.locator("#yg-year").select_option("1994")
            await gate.get_by_role("button", name="Continuer").click()
            await expect(gate).to_have_count(0, timeout=10000)
            cb, pb = await phone(br, b)

            print("• Fidélité : la carte du palier dans « Nous »")
            await pa.get_by_test_id("people-btn").click(); await pa.get_by_test_id("open-nous").click()
            await pa.get_by_test_id("parcours-fidelite").click()
            await expect(pa.get_by_test_id("loyalty-card")).to_contain_text("Palier Bronze")
            await pa.get_by_test_id("loyalty-card").click()
            await expect(pa.get_by_test_id("loyalty-sheet")).to_contain_text("Stories vidéo de 60 secondes")
            await pa.keyboard.press("Escape")
            await expect(pa.get_by_test_id("loyalty-sheet")).to_have_count(0)

            print("• Stories : Deuj publie une photo avec légende, Lyna la voit, l'aime et y répond")
            jpg = os.path.join(ROOT, "test", "fixtures", "lucas.jpg")
            # straight from the home screen: the « + Story » button on the map opens the gallery
            await pa.locator(".tabs [role=tab]", has_text="Carte").click()
            async with pa.expect_file_chooser() as fc:
                await pa.get_by_test_id("home-story").click()
                await pa.get_by_test_id("story-pick-media").click()
            await (await fc.value).set_files(jpg)
            await expect(pa.get_by_test_id("story-compose")).to_be_visible()
            # where it was taken: found by itself (the phone's position), can be removed and put back
            chip = pa.get_by_test_id("story-place-toggle")
            await expect(chip).to_have_attribute("aria-pressed", "true", timeout=10000)
            await chip.click(); await expect(chip).to_have_attribute("aria-pressed", "false"); await expect(chip).to_contain_text("Sans lieu")
            await chip.click(); await expect(chip).to_have_attribute("aria-pressed", "true")
            await pa.get_by_label("Légende").fill("Coucher de soleil 🌅")
            await pa.get_by_test_id("story-send").click()
            await expect(pa.get_by_test_id("story-compose")).to_have_count(0, timeout=10000)
            await pb.get_by_test_id("people-btn").click(); await pb.get_by_test_id("open-nous").click()
            ring = pb.locator(".sty-ring.new").first
            await expect(ring).to_be_visible(timeout=10000)
            await ring.click()
            viewer = pb.get_by_test_id("story-viewer")
            await expect(viewer).to_contain_text("Coucher de soleil 🌅")
            await expect(viewer.locator("img.sty-media")).to_be_visible(timeout=10000)
            await pb.get_by_test_id("story-like").click()
            await expect(pb.get_by_test_id("story-like")).to_have_attribute("aria-pressed", "true")
            await pb.get_by_test_id("story-reply").fill("Magnifique 😍")
            await pb.get_by_role("button", name="Envoyer la réponse").click()
            # the place of the story: touching it opens the map there, with the address card
            await expect(pb.get_by_test_id("story-place")).to_be_visible()
            await pb.get_by_test_id("story-place").click()
            await expect(viewer).to_have_count(0)
            await expect(pb.locator(".tabs [role=tab][aria-selected=true]")).to_contain_text("Carte")
            await expect(pb.locator(".placecard")).to_be_visible(timeout=10000)
            await pb.locator(".placecard").get_by_role("button", name=re.compile("Fermer")).first.click()
            # the author sees who viewed and liked
            await pa.get_by_test_id("people-btn").click(); await pa.get_by_test_id("open-nous").click()
            await pa.get_by_test_id("story-mine").first.click()
            await expect(pa.get_by_test_id("story-views")).to_contain_text("1 vue", timeout=10000)
            await expect(pa.get_by_test_id("story-views")).to_contain_text("❤️ 1")
            await pa.get_by_role("button", name="Fermer la story").click()

            print("• Discussion : la réponse à la story y est, citation, sticker, message programmé")
            await open_chat(pa, "Lyna")
            await expect(pa.locator(".b-quote.from-story")).to_contain_text("Story", timeout=10000)
            await expect(pa.locator(".b-text").filter(has_text="Magnifique 😍")).to_be_visible()
            # answer that message from its menu
            await pa.locator(".msg .b-text", has_text="Magnifique").first.click()
            await pa.get_by_role("button", name="Répondre à ce message").click()
            await expect(pa.get_by_test_id("reply-bar")).to_contain_text("Magnifique")
            await pa.get_by_role("textbox", name=re.compile("^Message à")).fill("Merci ❤️")
            await pa.locator(".chat-send").click()
            await expect(pa.locator(".msg", has_text="Merci ❤️").locator(".b-quote")).to_contain_text("Magnifique")
            # 1:1 chat: no quick replies, no poll / view-once in the tray; view-once lives in the ⏳ menu
            assert await pa.locator(".chat-quick").count() == 0
            await pa.get_by_role("button", name=re.compile("Plus d'options")).click()
            tray = pa.locator(".chat-tray")
            await expect(tray.get_by_role("button", name="Photo")).to_be_visible()
            assert await tray.get_by_role("button", name=re.compile("Sondage|Vue unique")).count() == 0
            await pa.get_by_role("button", name=re.compile("Plus d'options")).click()
            await pa.get_by_test_id("ttl-btn").click()
            await pa.get_by_test_id("once-toggle").click()
            await expect(pa.get_by_role("textbox", name=re.compile("^Message à"))).to_have_attribute("placeholder", re.compile("Vue unique"))
            await pa.get_by_test_id("ttl-btn").click()
            await pa.get_by_test_id("once-toggle").click()
            await expect(pa.get_by_test_id("ttl-menu")).to_have_count(0)
            await expect(pa.get_by_role("textbox", name=re.compile("^Message à"))).not_to_have_attribute("placeholder", re.compile("Vue unique"))
            # a sticker
            await pa.get_by_role("button", name=re.compile("Plus d'options")).click()
            await pa.get_by_role("button", name="Stickers").click()
            await pa.get_by_test_id("stickers").get_by_role("button", name="Sticker Je t'aime").click()
            await expect(pa.locator(".msg.has-sticker").last).to_contain_text("Je t'aime")
            assert await pa.get_by_test_id("stickers").count() == 0
            # programmed for later
            await pa.get_by_role("textbox", name=re.compile("^Message à")).fill("Bonne nuit 🌙")
            await pa.get_by_role("button", name=re.compile("Plus d'options")).click()
            await pa.get_by_role("button", name="Programmer").click()
            await pa.get_by_test_id("sched-go").click()
            await expect(pa.get_by_test_id("sched-strip")).to_contain_text("1 message programmé")
            await pa.get_by_test_id("sched-strip").click()
            await pa.get_by_role("button", name=re.compile("Annuler le message programmé")).click()
            await expect(pa.get_by_test_id("sched-strip")).to_have_count(0)

            print("• Appel vidéo : Deuj appelle, le téléphone de Lyna sonne, elle répond, l'image passe, on raccroche")
            await pa.get_by_test_id("call-video").click()
            await expect(pa.get_by_test_id("call")).to_be_visible()
            await expect(pb.get_by_test_id("call-accept")).to_be_visible(timeout=10000)
            await pb.get_by_test_id("call-accept").click()
            await expect(pa.get_by_test_id("call-status")).to_have_text(re.compile(r"^0:0\d$"), timeout=20000)
            await expect(pb.get_by_test_id("call-status")).to_have_text(re.compile(r"^0:0\d$"), timeout=20000)
            for _ in range(60):  # the other's picture arrives (checked without eval: the app's rules forbid it)
                if await pa.evaluate("() => (document.querySelector('.call-remote')?.videoWidth || 0) > 0"): break
                await pa.wait_for_timeout(500)
            else: raise AssertionError("pas d'image de l'autre")
            await pa.wait_for_timeout(1500)
            await pb.get_by_test_id("call-hang").click()
            await expect(pa.get_by_test_id("call")).to_have_count(0, timeout=10000)
            await expect(pa.locator(".b-text").filter(has_text=re.compile(r"🎥 Appel vidéo · \d+ s"))).to_be_visible(timeout=10000)

            print("• Langues : espagnol, grec, arabe (de droite à gauche)")
            for code, word, rtl in [("es", "Mapa", False), ("el", "Χάρτης", False), ("ar", "الخريطة", True)]:
                await pb.evaluate(f"localStorage.setItem('loove_lang', '{code}')"); await pb.goto(URL)
                await expect(pb.locator(".tabs")).to_be_visible(timeout=20000)
                await expect(pb.locator(".tabs").get_by_text(word)).to_be_visible(timeout=10000)
                d = await pb.evaluate("document.documentElement.dir")
                assert (d == "rtl") == rtl, (code, d)
                await pb.screenshot(path=f"/tmp/v11-{code}.png")
            st, er = api("PUT", "/api/messages/ttl", {"conv": "x", "hours": 3}, b)
            assert st in (400, 404)

            errs = pa.errors + pb.errors
            assert not errs, errs
            ok = True
            await br.close()
    finally:
        srv.terminate()
    print("OK v11" if ok else "ÉCHEC")

asyncio.run(main())
