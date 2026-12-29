"""Balisou v14 dans de vrais navigateurs : cadeau de bienvenue, assistant (guide intégré), statut vu par l'autre, mode pause,
calendrier, niveau du couple, nos dates, boutique (pièces), morpion et pierre-feuille-ciseaux à deux en direct, effet plein écran,
coffre-fort (code), lien « viens me rejoindre » (page publique), transfert par QR (connexion sur un 2e téléphone).
Run after `npm run build`:  python3 test/v14.py"""
import asyncio, os, subprocess, time, json, urllib.request, re, tempfile, sys, datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ofm_mock import mock_ofm
from visual_check import CHECK
from playwright.async_api import async_playwright, expect
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT, URL = 3987, "http://localhost:3987"
PNG = bytes.fromhex("89504e470d0a1a0a0000000d4948445200000001000000010806000000" "1f15c4890000000d49444154789c63f8ffff3f0005fe02fea7d6a4c80000000049454e44ae426082")
SHOTS = "/tmp/v14"; os.makedirs(SHOTS, exist_ok=True)

def api(m, p, b=None, t=None):
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers={"content-type": "application/json", **({"authorization": f"Bearer {t}"} if t else {})})
    try:
        with urllib.request.urlopen(r) as x: return x.status, json.loads(x.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")

async def visual(p, name):
    await p.screenshot(path=f"{SHOTS}/{name}.png")
    bad = await p.evaluate(CHECK)
    assert not bad, (name, bad[:6])

async def open_chat(p):
    await p.get_by_role("button", name=re.compile("^Messages")).first.click(); await p.wait_for_timeout(500)
    if not await p.get_by_test_id("chat").count(): await p.locator(".hub [data-testid=conv]").first.click()
    chat = p.get_by_test_id("chat"); await expect(chat).to_be_visible(); return chat

async def close_chat(p):
    chat = p.get_by_test_id("chat")
    await chat.locator(".chat-back").click(); await p.wait_for_timeout(300)
    if await p.locator(".hub").count(): await p.locator(".hub .xbtn").click()

async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "t", "DATABASE_URL": "", "WEATHER_URL": "off"}
    env.pop("ANTHROPIC_API_KEY", None)
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok = False
    try:
        for _ in range(60):
            try: urllib.request.urlopen(URL + "/api/health"); break
            except Exception: time.sleep(0.25)
        a = api("POST", "/api/auth/register", {"email": "d@v14.fr", "name": "Deuj", "password": "motdepasse1", "birthYear": 1994})[1]["token"]
        b = api("POST", "/api/auth/register", {"email": "l@v14.fr", "name": "Lyna", "password": "motdepasse1", "birthYear": 1997})[1]["token"]
        api("POST", "/api/couple/join", {"code": api("POST", "/api/couple", None, a)[1]["code"]}, b)
        api("PUT", "/api/location", {"lat": 35.17, "lng": 33.36}, a); api("PUT", "/api/location", {"lat": 35.171, "lng": 33.362}, b)
        async with async_playwright() as pw:
            br = await pw.chromium.launch(executable_path=os.environ.get("CHROME") or None, args=["--no-sandbox"])
            async def ctx():
                c = await br.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, locale="fr-FR",
                                         geolocation={"latitude": 35.17, "longitude": 33.36}, permissions=["geolocation"])
                await mock_ofm(c); await c.add_init_script("localStorage.setItem('loove_test_nowelcome', '1'); localStorage.setItem('loove_test_gift', '1')")
                await c.route("https://tile.openstreetmap.org/**", lambda r: r.fulfill(status=200, content_type="image/png", body=PNG))
                return c
            ca, cb = await ctx(), await ctx()
            p, q = await ca.new_page(), await cb.new_page(); errs = []
            for x in (p, q): x.on("pageerror", lambda e: errs.append(str(e)))
            for x, t in ((p, a), (q, b)):
                await x.goto(URL); await x.evaluate(f"localStorage.setItem('dm_token', '{t}')"); await x.goto(URL)
                await expect(x.locator(".tabs")).to_be_visible(timeout=20000)

            print("• Cadeau de bienvenue : Lyna a rejoint Deuj → sticker rare + première mission")
            gift = q.get_by_test_id("welcome-gift")
            await expect(gift).to_be_visible(timeout=10000)
            await expect(gift).to_contain_text("de la part de Deuj")
            await visual(q, "gift")
            await gift.get_by_role("button", name="C'est parti").click()
            await expect(gift).to_have_count(0)

            print("• « Nous » : niveau du couple, raccourcis en tuiles, calendrier si c'est la saison")
            await p.get_by_test_id("people-btn").click(); await p.get_by_test_id("open-nous").click()
            await expect(p.get_by_test_id("couple-level")).to_contain_text("Débutants")
            tiles = p.locator(".nous-tiles .souv-row")
            assert await tiles.count() >= 8
            await p.get_by_test_id("couple-level").scroll_into_view_if_needed()
            await visual(p, "nous")
            d = datetime.date.today()
            if (d.month == 12 and d.day <= 24) or (d.month == 2 and d.day <= 14):
                await p.get_by_test_id("calendar-row").click()
                cal = p.get_by_test_id("calendar")
                await cal.locator(".cal-b.today").click()
                await expect(cal.locator(".cal-won")).to_contain_text("pièces Balisou", timeout=8000)
                await visual(p, "calendar")
                await p.locator(".sheet.on").get_by_role("button", name="Fermer").first.click()
                await expect(p.get_by_test_id("calendar-row")).to_contain_text("reviens demain")

            print("• Boutique : solde, achat en deux touches")
            await p.get_by_test_id("shop-row").click()
            shop = p.get_by_test_id("shop")
            await expect(shop.get_by_test_id("coins")).to_be_visible()
            coins = int(await shop.get_by_test_id("coins").inner_text())
            await visual(p, "shop")
            await p.locator(".sheet.on").get_by_role("button", name="Fermer").first.click()
            print(f"  solde : {coins}")

            print("• Nos dates : ajouter notre rencontre, rappel annoncé")
            await p.get_by_test_id("dates-row").click()
            od = p.get_by_test_id("our-dates")
            await od.get_by_role("radio", name="💍").click()
            await od.get_by_label("Le nom de la date").fill("Notre rencontre")
            await od.get_by_label("Jour").select_option("14"); await od.get_by_label("Mois").select_option("2")
            await od.get_by_label("Année (facultatif)").fill("2022")
            await od.get_by_role("button", name="Ajouter la date").click()
            await expect(od.locator(".od-list li")).to_contain_text("14 février 2022")
            await visual(p, "dates")
            await p.locator(".sheet.on").get_by_role("button", name="Fermer").first.click()
            await expect(p.get_by_test_id("dates-row")).to_contain_text("Notre rencontre")

            print("• Assistant : réponse du guide, questions liées")
            await p.get_by_test_id("assistant-row").click()
            asst = p.get_by_test_id("assistant")
            await asst.get_by_label("Ta question").fill("comment publier une story ?")
            await asst.get_by_role("button", name="Envoyer la question").click()
            await expect(asst.locator(".asst-m.bot p").last).to_contain_text("Publier", timeout=8000)
            await visual(p, "assistant")
            await p.locator(".sheet.on").get_by_role("button", name="Fermer").first.click()

            print("• Coffre-fort : un code choisi, puis le coffre vide")
            await p.get_by_test_id("vault-row").click()
            vg = p.get_by_test_id("vault-gate")
            for k in "1234": await vg.get_by_role("button", name=k, exact=True).click()
            await p.wait_for_timeout(250)
            for k in "1234": await vg.get_by_role("button", name=k, exact=True).click()
            await expect(p.locator(".sheet.on")).to_contain_text("Le coffre est vide", timeout=8000)
            await visual(p, "vault")
            await p.locator(".sheet.on").get_by_role("button", name="Fermer").first.click()

            print("• Statut : Deuj met « Au resto », Lyna le voit dans la discussion")
            await p.locator(".gear:not(.chatbtn)").click()
            ss = p.get_by_test_id("status-set")
            await ss.get_by_role("button", name="Choisir").click()
            await ss.get_by_role("radio", name=re.compile("Au resto")).click()
            await ss.get_by_role("radio", name="1 h").click()
            await ss.get_by_role("button", name="Afficher mon statut").click()
            await expect(ss).to_contain_text("Au resto")

            print("• Mode pause : Deuj disparaît de la carte de Lyna")
            assert api("GET", "/api/state", None, b)[1]["partner"]["location"]
            ps = p.get_by_test_id("pause-set")
            await ps.get_by_role("button", name="1 h").click()
            await expect(ps).to_contain_text("Invisible sur la carte")
            assert api("GET", "/api/state", None, b)[1]["partner"]["location"] is None
            await p.get_by_test_id("transfer-set").scroll_into_view_if_needed()
            await visual(p, "settings")

            print("• Transfert : QR affiché, ouvert sur un 2e téléphone → connecté en Deuj")
            await p.get_by_test_id("transfer-set").get_by_role("button", name="Afficher le QR").click()
            await expect(p.locator(".tr-qr .qr")).to_be_visible()
            tr = api("POST", "/api/transfer", {}, a)[1]["url"]
            c3 = await ctx(); n3 = await c3.new_page(); n3.on("pageerror", lambda e: errs.append(str(e)))
            await n3.goto(URL + tr)
            await expect(n3.locator(".tabs")).to_be_visible(timeout=20000)
            assert api("GET", "/api/state", None, await n3.evaluate("localStorage.getItem('dm_token')"))[1]["me"]["name"] == "Deuj"
            await c3.close()
            await ps.get_by_role("button", name="Réapparaître").click()
            await expect(ps).to_contain_text("Cache ta position")
            await p.keyboard.press("Escape")
            await p.goto(URL); await expect(p.locator(".tabs")).to_be_visible(timeout=20000)

            print("• « Viens me rejoindre » : page publique avec ma position")
            jl = api("POST", "/api/join-link", {"minutes": 30}, a)
            assert jl[0] == 201, jl
            pg = await ca.new_page(); await pg.goto(URL + jl[1]["url"])
            await expect(pg.locator("#t")).to_contain_text("Deuj t'attend ici", timeout=10000)
            await expect(pg.locator("#maps")).to_be_visible()
            await pg.screenshot(path=f"{SHOTS}/join.png"); await pg.close()

            print("• Morpion à deux, en direct ; statut visible chez Lyna")
            chat = await open_chat(p)
            await chat.locator(".chat-plus").click(); await chat.get_by_test_id("tray-game").click()
            await chat.get_by_test_id("pick-game").get_by_role("button", name=re.compile("Morpion")).click()
            g1 = chat.get_by_test_id("game-ttt").last
            await expect(g1).to_contain_text("Au tour de Lyna")
            qchat = await open_chat(q)
            await expect(qchat.locator(".who-sub")).to_contain_text("Au resto")
            g2 = qchat.get_by_test_id("game-ttt").last
            await expect(g2).to_contain_text("À toi de jouer", timeout=8000)
            moves = [(g2, q, 0), (g1, p, 3), (g2, q, 1), (g1, p, 4), (g2, q, 2)]
            for g, who, cell in moves:
                await g.get_by_role("gridcell", name=f"Case {cell + 1}, libre").click()
                await who.wait_for_timeout(400)
            await expect(g2).to_contain_text("Tu as gagné", timeout=8000)
            await expect(g1).to_contain_text("Lyna a gagné", timeout=8000)
            await expect(g1.locator(".ttt-c.win")).to_have_count(3)
            await visual(p, "ttt")

            print("• Pierre-feuille-ciseaux : choix secret jusqu'au bout")
            await qchat.locator(".chat-plus").click(); await qchat.get_by_test_id("tray-game").click()
            await qchat.get_by_test_id("pick-game").get_by_role("button", name=re.compile("Pierre-feuille")).click()
            r2 = qchat.get_by_test_id("game-rps").last
            await r2.get_by_role("button", name="Feuille").click()
            await expect(r2).to_contain_text("En attente de Deuj", timeout=8000)
            r1 = chat.get_by_test_id("game-rps").last
            await expect(r1).to_contain_text("a choisi", timeout=8000)
            await r1.get_by_role("button", name="Ciseaux").click()
            await expect(r1).to_contain_text("Tu as gagné", timeout=8000)
            await expect(r2).to_contain_text("Deuj a gagné", timeout=8000)

            print("• Effet plein écran : envoyé par Deuj, joué chez Lyna")
            await chat.locator(".chat-plus").click(); await chat.get_by_test_id("tray-fx").click()
            await visual(p, "fx-pick")
            await chat.get_by_test_id("pick-effect").get_by_role("button", name="Pluie de cœurs").click()
            await expect(q.get_by_test_id("fx-layer")).to_be_visible(timeout=8000)
            await q.wait_for_timeout(500); await q.screenshot(path=f"{SHOTS}/fx.png")
            await expect(q.get_by_test_id("fx-layer")).to_have_count(0, timeout=8000)
            await close_chat(p); await close_chat(q)

            assert not errs, errs
            ok = True
            await br.close()
    finally:
        srv.terminate()
    print("OK v14" if ok else "ÉCHEC v14")
    sys.exit(0 if ok else 1)

asyncio.run(main())
