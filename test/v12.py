"""Balisou v12 dans de vrais navigateurs, à deux téléphones (un couple, Deuj et Lyna, et une amie, Sam) :
double-tap ❤️ sur un message (pas sur les stories), « … écrit », épingler un message et une discussion, position en direct,
vocal ×1,5 / ×2 avec son texte, compteur de jours Balisou, story texte, story pour le couple seulement, proches,
bulles des stories sur la carte, souvenirs. Run after `npm run build`:  python3 test/v12.py"""
import asyncio, os, subprocess, time, json, urllib.request, re, tempfile, base64, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ofm_mock import mock_ofm
from playwright.async_api import async_playwright, expect
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT, URL = 3975, "http://localhost:3975"
def api(m, p, b=None, t=None):
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers={"content-type": "application/json", **({"authorization": f"Bearer {t}"} if t else {})})
    try:
        with urllib.request.urlopen(r) as x: return x.status, json.loads(x.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")

async def phone(br, token):
    c = await br.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, locale="fr-FR",
                             geolocation={"latitude": 35.17, "longitude": 33.36}, permissions=["geolocation"])
    await mock_ofm(c)
    await c.add_init_script("localStorage.setItem('loove_test_nowelcome', '1')")
    await c.route("https://tile.openstreetmap.org/**", lambda r: r.fulfill(status=200, content_type="image/png", body=base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==")))
    p = await c.new_page(); p.errors = []
    p.on("pageerror", lambda e: p.errors.append(str(e)))
    await p.goto(URL); await p.evaluate(f"localStorage.setItem('dm_token', '{token}')"); await p.goto(URL)
    await expect(p.locator(".tabs")).to_be_visible(timeout=20000)
    return c, p

async def open_chat(p):
    await p.get_by_role("button", name=re.compile("^Messages")).first.click()
    await p.wait_for_timeout(500)
    if not await p.get_by_test_id("chat").count():
        await p.locator(".hub [data-testid=conv]").first.click()
    await expect(p.get_by_test_id("chat")).to_be_visible()

async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "t", "DATABASE_URL": "", "WEATHER_URL": "off"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok = False
    try:
        for _ in range(60):
            try: urllib.request.urlopen(URL + "/api/health"); break
            except Exception: time.sleep(0.25)
        a = api("POST", "/api/auth/register", {"email": "da@v12.fr", "name": "Deuj", "password": "motdepasse1", "birthYear": 1994})[1]["token"]
        b = api("POST", "/api/auth/register", {"email": "ly@v12.fr", "name": "Lyna", "password": "motdepasse1", "birthYear": 1997})[1]["token"]
        f = api("POST", "/api/auth/register", {"email": "sa@v12.fr", "name": "Sam", "password": "motdepasse1", "birthYear": 1996})[1]["token"]
        code = api("POST", "/api/couple", None, a)[1]["code"]; api("POST", "/api/couple/join", {"code": code}, b)
        api("POST", "/api/friends", {"code": api("GET", "/api/invite", None, a)[1]["code"]}, f)
        st = api("GET", "/api/state", None, a)[1]; conv = f"couple:{st['couple']['id']}"
        first = api("POST", "/api/messages", {"conv": conv, "body": "Le code de la porte : 4512"}, b)[1]
        api("POST", "/api/messages", {"conv": conv, "body": "Merci ❤️"}, a)
        voice = 'data:audio/webm;base64,' + base64.b64encode(bytes([0x1a, 0x45, 0xdf, 0xa3]) + bytes(3000)).decode()
        api("POST", "/api/messages", {"conv": conv, "media": {"kind": "voice", "data": voice, "secs": 3}, "transcript": "On se retrouve au port à 20 heures"}, b)
        async with async_playwright() as pw:
            br = await pw.chromium.launch(executable_path=os.environ.get("CHROME") or None, args=["--no-sandbox"])
            ca, pa = await phone(br, a)
            cb, pb = await phone(br, b)

            print("• Compteur Balisou : on choisit la date, les jours s'affichent sur les anneaux, dans « Nous », la discussion et la liste")
            await pa.get_by_test_id("people-btn").click(); await pa.get_by_test_id("open-nous").click()
            tg = pa.get_by_test_id("together")
            await expect(tg).to_contain_text("Depuis quand êtes-vous ensemble")
            since = (__import__("datetime").date.today() - __import__("datetime").timedelta(days=120)).isoformat()
            await pa.get_by_test_id("together-date").fill(since)
            await pa.get_by_test_id("together-save").click()
            await expect(tg.get_by_test_id("loove-days")).to_contain_text("120")
            await expect(tg).to_contain_text("Ensemble depuis")
            await expect(tg).to_contain_text("avant vos 200 jours")

            print("• Double-tap sur un message = ❤️ (et un seul tap ouvre toujours les options)")
            await open_chat(pa)
            chat = pa.get_by_test_id("chat")
            await expect(chat.locator(".chat-who").get_by_test_id("loove-days")).to_contain_text("120")
            bub = chat.locator(".msg", has_text="code de la porte")
            await bub.dblclick()
            await expect(chat.locator(".reacts", has_text="❤️").first).to_be_visible()
            await expect(chat.locator(".react-bar")).to_have_count(0)
            await bub.click(); await expect(chat.locator(".react-bar")).to_be_visible()

            print("• Épingler : le message passe en haut chez les deux, un tap y remonte")
            await chat.get_by_test_id("rb-pin").click()
            await expect(chat.get_by_test_id("pin-bar")).to_contain_text("code de la porte")
            await open_chat(pb)
            chatb = pb.get_by_test_id("chat")
            await expect(chatb.get_by_test_id("pin-bar")).to_contain_text("code de la porte", timeout=10000)

            print("• « … écrit » : Lyna tape, Deuj voit les trois points, ils partent quand elle envoie")
            await chatb.locator(".chat-in textarea").fill("J'arrive dans 5 min")
            await expect(chat.get_by_test_id("typing")).to_contain_text("écrit", timeout=8000)
            await chatb.get_by_role("button", name="Envoyer", exact=True).click()
            await expect(chat.locator(".b-text", has_text="J'arrive dans 5 min")).to_be_visible(timeout=8000)
            await expect(chat.get_by_test_id("typing")).to_have_count(0, timeout=8000)

            print("• Vocal : vitesse ×1,5 puis ×2, et le texte sous le vocal")
            sp = chat.get_by_test_id("voice-speed").first
            await expect(sp).to_have_text("×1"); await sp.click(); await expect(sp).to_have_text("×1,5"); await sp.click(); await expect(sp).to_have_text("×2")
            await chat.get_by_test_id("voice-tx").first.click()
            await expect(chat.locator(".v-tx-body")).to_have_text("On se retrouve au port à 20 heures")

            print("• Position en direct : 15 min, la mini-carte s'affiche chez les deux, elle bouge, on arrête")
            await chat.locator(".chat-plus").click(); await chat.get_by_test_id("tray-live").click()
            await chat.get_by_test_id("live-pick").get_by_role("button", name="15 min").click()
            card = chat.get_by_test_id("live-card").last
            await expect(card).to_contain_text("Position en direct"); await expect(card).to_contain_text("encore 15 min")
            await expect(chatb.get_by_test_id("live-card").last).to_contain_text("Deuj", timeout=10000)
            await ca.set_geolocation({"latitude": 35.175, "longitude": 33.365})
            await pa.wait_for_timeout(1500)
            await card.get_by_test_id("live-stop").click()
            await expect(card).to_contain_text("Partage terminé")
            await expect(chatb.get_by_test_id("live-card").last).to_contain_text("Partage terminé", timeout=10000)

            print("• Épingler une discussion (appui long dans la liste) : elle passe en premier avec 📌")
            await chat.locator(".chat-back").click()
            await pa.wait_for_timeout(400)
            if not await pa.locator(".hub").count():
                await pa.get_by_role("button", name=re.compile("^Messages")).first.click()
            hub = pa.locator(".hub")
            if await hub.count():
                row = hub.get_by_test_id("conv").first
                await row.dispatch_event("contextmenu")
                await pa.get_by_test_id("conv-pin").click()
                await expect(hub.locator("li.pinned")).to_have_count(1, timeout=8000)
                await expect(hub.locator("li.pinned .cv-pin")).to_be_visible()
                await hub.get_by_role("button", name="Fermer les discussions").click()
            else:
                await pa.get_by_test_id("chat").locator(".chat-back").click()

            print("• Story texte pour le couple seulement : Lyna la voit, Sam non ; double-tap sur une story ne like pas")
            await pa.get_by_test_id("people-btn").click(); await pa.get_by_test_id("open-nous").click()
            await pa.get_by_test_id("story-mine").first.click()
            await pa.get_by_test_id("story-pick-text").click()
            await pa.get_by_test_id("story-text").fill("Joyeux Noël mon cœur 🎄")
            await pa.get_by_test_id("story-bg").click()
            await pa.get_by_test_id("story-audience").get_by_role("radio", name="💞 Mon couple").click()
            await pa.get_by_test_id("story-send").click()
            await expect(pa.get_by_test_id("story-compose")).to_have_count(0, timeout=10000)
            sid = api("GET", "/api/stories", None, b)[1]["stories"]
            assert any(s["caption"].startswith("Joyeux Noël") for g in sid for s in g["stories"]), sid
            assert not any(s["caption"].startswith("Joyeux Noël") for g in api("GET", "/api/stories", None, f)[1]["stories"] for s in g["stories"])
            await pb.get_by_test_id("chat").locator(".chat-back").click()
            await pb.wait_for_timeout(400)
            if await pb.locator(".hub").count(): await pb.locator(".hub").get_by_role("button", name="Fermer les discussions").click()
            await pb.get_by_test_id("people-btn").click(); await pb.get_by_test_id("open-nous").click()
            await pb.wait_for_timeout(800)
            await pb.get_by_test_id("stories-bar").get_by_role("button", name=re.compile("Story de Deuj")).first.click()
            v = pb.get_by_test_id("story-viewer")
            await expect(v.locator(".sty-text")).to_contain_text("Joyeux Noël mon cœur")
            await v.locator(".sty-tap.r").dblclick()  # quick taps go forward, they never like
            await expect(v).to_have_count(0, timeout=5000)
            assert not any(x["liked"] for g in api("GET", "/api/stories", None, b)[1]["stories"] for x in g["stories"])

            print("• Proches : Deuj choisit Sam, une photo « Proches » avec son lieu ; elle apparaît en bulle sur la carte de Sam")
            await pa.get_by_test_id("story-mine").first.click()  # mine exists: opens my story
            await pa.get_by_test_id("story-viewer").get_by_role("button", name="Fermer la story").click()
            await pa.locator(".sty-plus").first.click()
            async with pa.expect_file_chooser() as fc:
                await pa.get_by_test_id("story-pick-media").click()
            await (await fc.value).set_files(os.path.join(ROOT, "test", "fixtures", "lucas.jpg"))
            await expect(pa.get_by_test_id("story-place-toggle")).to_have_attribute("aria-pressed", "true", timeout=10000)
            await pa.get_by_test_id("story-audience").get_by_role("radio", name="⭐ Proches").click()
            await expect(pa.get_by_test_id("close-list")).to_be_visible()  # empty list: opens by itself
            await pa.get_by_test_id("close-list").get_by_label("Sam").check()
            await pa.get_by_test_id("close-save").click()
            await pa.get_by_test_id("story-send").click()
            await expect(pa.get_by_test_id("story-compose")).to_have_count(0, timeout=10000)
            cf, pf = await phone(br, f)
            await pf.locator(".tabs [role=tab]", has_text="Carte").click()
            pin = pf.locator("[data-testid=story-pin], .story-pin-wrap").first
            await expect(pin).to_be_visible(timeout=15000)
            await pin.click()
            await expect(pf.get_by_test_id("story-viewer")).to_be_visible(timeout=8000)
            await expect(pf.get_by_test_id("story-place")).to_be_visible()
            await pf.get_by_test_id("story-viewer").get_by_role("button", name="Fermer la story").click()

            print("• Souvenirs : la page s'ouvre depuis « Nous » (vide au début : tout passe là après 24 h)")
            await pa.get_by_test_id("souvenirs-row").click()
            await expect(pa.get_by_test_id("souvenirs")).to_contain_text("une fois leurs 24 heures passées")

            for p in (pa, pb, pf): assert not p.errors, p.errors
            ok = True
            await br.close()
    finally:
        srv.terminate()
    print("OK v12" if ok else "ÉCHEC v12")
    sys.exit(0 if ok else 1)

asyncio.run(main())
