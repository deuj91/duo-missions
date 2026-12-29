"""Balisou v15 : booster du jour (ouverture, 3 cartes), récompense des 7 jours, carte éphémère du moment, échanges (interface), titres.
Run after `npm run build`:  python3 test/v15.py   (captures dans /tmp/v15)"""
import asyncio, os, subprocess, time, json, urllib.request, tempfile, sys, re, datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ofm_mock import mock_ofm
from visual_check import CHECK
from playwright.async_api import async_playwright, expect
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT, URL = 3996, "http://localhost:3996"
SHOTS = "/tmp/v15"; os.makedirs(SHOTS, exist_ok=True)

def api(m, p, b=None, t=None):
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers={"content-type": "application/json", **({"authorization": f"Bearer {t}"} if t else {})})
    try:
        with urllib.request.urlopen(r) as x: return x.status, json.loads(x.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")

async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "t", "DATABASE_URL": "", "WEATHER_URL": "off"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok = False
    try:
        for _ in range(60):
            try: urllib.request.urlopen(URL + "/api/health"); break
            except Exception: time.sleep(0.25)
        a = api("POST", "/api/auth/register", {"email": "d@v15.fr", "name": "Deuj", "password": "motdepasse1", "birthYear": 1994})[1]["token"]
        b = api("POST", "/api/auth/register", {"email": "o@v15.fr", "name": "Oujdi", "password": "motdepasse1", "birthYear": 1995})[1]["token"]
        api("POST", "/api/friends", {"code": api("GET", "/api/invite", None, a)[1]["code"]}, b)
        ib = api("GET", "/api/state", None, b)[1]["me"]["id"]
        async with async_playwright() as pw:
            br = await pw.chromium.launch(executable_path=os.environ.get("CHROME") or None, args=["--no-sandbox"])
            c = await br.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, locale="fr-FR")
            await mock_ofm(c); await c.add_init_script("localStorage.setItem('loove_test_nowelcome', '1')")
            # the trade screens: Oujdi's doubles and an offer from him (the swap itself is tested on the server)
            sent = []
            async def with_(route): await route.fulfill(json={"mine": [{"id": "graine", "name": "La Graine", "e": "🌱", "r": "commune", "n": 1}], "theirs": [{"id": "couronne", "name": "La Couronne de la ville", "e": "👑", "r": "legendaire", "n": 1, "missing": True}]})
            async def trades(route):
                if route.request.method == "POST": sent.append(route.request.post_data_json); await route.fulfill(status=201, json={"id": "t2"}); return
                await route.fulfill(json={"trades": [{"id": "t1", "from": {"id": ib, "name": "Oujdi"}, "to": {"id": "me", "name": "Deuj"}, "give": {"id": "phare", "name": "Le Phare", "e": "🗼", "r": "legendaire"}, "want": {"id": "graine", "name": "La Graine", "e": "🌱", "r": "commune"}, "status": "pending", "at": "2026-12-25T09:00:00Z"}], "mine": [{"id": "graine", "name": "La Graine", "e": "🌱", "r": "commune", "n": 1}]})
            async def accept(route): sent.append(route.request.url); await route.fulfill(json={"ok": True})
            await c.route("**/api/trades/with/*", with_)
            await c.route(re.compile(r".*/api/trades$"), trades)
            await c.route("**/api/trades/t1/accept", accept)
            p = await c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
            await p.goto(URL); await p.evaluate(f"localStorage.setItem('dm_token', '{a}')"); await p.goto(URL)
            await expect(p.locator(".tabs")).to_be_visible(timeout=20000)
            await p.evaluate("window.__looveMe = 'me'")
            await p.locator(".tabs .nav-collection").click()
            rv = p.get_by_test_id("reveal")
            await p.wait_for_timeout(1200)
            for _ in range(8):
                if not await rv.count(): break
                await p.get_by_test_id("reveal-next").click(); await p.wait_for_timeout(300)
            col = p.get_by_test_id("collection")
            await expect(col.get_by_test_id("booster-btn")).to_contain_text("2 à ouvrir")  # the daily one + the welcome booster (joined through an invitation)
            bad = await p.evaluate(CHECK, ".collection"); assert not bad, bad[:6]
            await p.screenshot(path=f"{SHOTS}/top.png")

            print("• Booster du jour : on déchire, 3 cartes se retournent, elles vont dans le classeur")
            await col.get_by_test_id("booster-btn").click()
            pk = p.get_by_test_id("pack")
            await expect(pk.get_by_test_id("pack-tear")).to_be_visible()
            await p.wait_for_timeout(700); await p.screenshot(path=f"{SHOTS}/pack.png")
            await pk.get_by_test_id("pack-tear").click()
            names = []
            for i in range(3):
                await expect(pk.locator(".tcard.big, [data-testid=pack-veil]").first).to_be_visible()
                if await pk.get_by_test_id("pack-veil").count(): await pk.get_by_test_id("pack-veil").click()
                await expect(pk.locator(".tcard.big")).to_be_visible()
                names.append(await pk.locator(".tcard.big").get_attribute("aria-label"))
                if i == 0: await p.wait_for_timeout(800); await p.screenshot(path=f"{SHOTS}/card.png")
                await pk.get_by_test_id("pack-next").click(); await p.wait_for_timeout(200)
            await expect(pk.get_by_test_id("pack-sum").locator(".tcard.mini")).to_have_count(3)  # all three at a glance
            await pk.get_by_test_id("pack-done").click()
            await expect(pk).to_have_count(0)
            await expect(col.get_by_test_id("booster-btn")).to_contain_text("À ouvrir !")  # the welcome booster is still there
            first = names[0].split(",")[0]  # in the binder now (the page may not be drawn yet: asked to the server)
            cl = await p.evaluate("fetch('/api/collection', { headers: { authorization: 'Bearer ' + localStorage.getItem('dm_token') } }).then(r => r.json())")
            assert any(x.get("have") and x.get("name") == first for sr in cl["series"] for x in sr["items"]), first

            print("• Récompense du jour : jour 1 récupéré, 20 pièces")
            await col.get_by_test_id("daily-btn").click()
            dl = p.get_by_test_id("daily")
            await expect(dl.locator(".dl-track li")).to_have_count(7)
            await dl.get_by_test_id("daily-claim").click()
            await expect(dl.locator(".cal-won")).to_contain_text("+20 pièces")
            await p.screenshot(path=f"{SHOTS}/daily.png")
            await p.locator(".sheet.on").get_by_role("button", name="Fermer").first.click()
            await expect(col.get_by_test_id("daily-btn")).to_contain_text("Récupéré")

            d = datetime.date.today()
            if (d.month, d.day) in [(12, 24), (12, 25), (12, 31), (1, 1), (2, 13), (2, 14), (6, 20), (6, 21), (9, 22), (9, 23), (10, 30), (10, 31)]:
                print("• Carte éphémère : la bannière, « Récupérer », la carte arrive avec son édition")
                lb = col.get_by_test_id("limited")
                await expect(lb).to_contain_text("Édition limitée")
                await lb.get_by_test_id("limited-claim").click()
                await pk.get_by_test_id("pack-tear").click()
                await expect(pk.locator(".tcard.big, [data-testid=pack-veil]").first).to_be_visible()
                if await pk.get_by_test_id("pack-veil").count(): await pk.get_by_test_id("pack-veil").click()
                await expect(pk.locator(".tcard.big.limited, .tcard.big")).to_be_visible()
                await pk.get_by_test_id("pack-next").click()
                await expect(col.get_by_test_id("limited")).to_have_count(0)
                await col.get_by_test_id("bd-chip").filter(has_text="Éphémères").click(); await p.wait_for_timeout(900)
                await expect(col.locator(".bd-page.cur .tcard.limited.have")).to_have_count(1)
                await expect(col.locator(".bd-page.cur .tcard.limited.have .tc-foot")).to_contain_text(f"ÉDITION {d.year}")
                await p.screenshot(path=f"{SHOTS}/ephemeres.png")

            print("• Échanges : une proposition reçue (accepter), en proposer une à Oujdi")
            await col.get_by_test_id("trades-btn").click()
            tr = p.get_by_test_id("trades")
            await expect(tr.get_by_test_id("trade")).to_contain_text("Oujdi te donne 🗼 Le Phare")
            await tr.get_by_test_id("trade-accept").click()
            await expect(p.locator(".toast").last).to_contain_text("Échange fait", timeout=5000)
            await tr.get_by_role("button", name="Oujdi").click()
            await tr.get_by_role("button", name=re.compile("La Couronne de la ville")).click()
            await tr.get_by_role("button", name=re.compile("^La Graine")).click()
            await expect(tr.get_by_test_id("trade-send")).to_contain_text("Proposer La Graine contre La Couronne de la ville")
            await p.screenshot(path=f"{SHOTS}/trades.png")
            await tr.get_by_test_id("trade-send").click()
            await expect(p.locator(".toast").last).to_contain_text("Proposition envoyée", timeout=5000)
            assert {"to": ib, "give": "graine", "want": "couronne"} in sent, sent
            await p.locator(".sheet.on").get_by_role("button", name="Fermer").first.click()

            print("• Titres : « Première étincelle » choisi, visible par Oujdi")
            await p.get_by_test_id("people-btn").click(); await p.get_by_test_id("open-nous").click()
            await p.get_by_test_id("parcours-titres").click()
            await p.get_by_test_id("titles-row").click()
            ti = p.get_by_test_id("titles")
            await ti.get_by_role("button", name=re.compile("Première étincelle")).click()
            await expect(ti.get_by_role("button", name=re.compile("Première étincelle"))).to_have_attribute("aria-pressed", "true")
            await p.screenshot(path=f"{SHOTS}/titles.png")
            ia = api("GET", "/api/state", None, a)[1]["me"]["id"]
            assert [f for f in api("GET", "/api/state", None, b)[1]["circle"]["friends"] if f["id"] == ia][0]["title"] == "Première étincelle"
            assert not errs, errs
            ok = True
            await br.close()
    finally:
        srv.terminate()
    print("OK v15" if ok else "ÉCHEC v15")
    sys.exit(0 if ok else 1)

asyncio.run(main())
