"""Balisou v19 dans un vrai navigateur : événement de 48 h (bandeau, 8 cartes, booster gratuit), vitrine (3 cartes),
film de fin de saga (titre, chapitres, fin, revoir). Run after `npm run build`:  python3 test/v19.py"""
import asyncio, os, subprocess, time, json, urllib.request, tempfile, sys, datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ofm_mock import mock_ofm
from visual_check import CHECK
from playwright.async_api import async_playwright, expect
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT, URL = 3993, "http://localhost:3993"
SHOTS = "/tmp/v19"; os.makedirs(SHOTS, exist_ok=True)

def api(m, p, b=None, t=None):
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers={"content-type": "application/json", **({"authorization": f"Bearer {t}"} if t else {})})
    with urllib.request.urlopen(r) as x: return json.loads(x.read() or b"{}")

async def main():
    start = datetime.datetime(2026, 12, 25, 16, tzinfo=datetime.timezone.utc).timestamp() * 1000
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "t", "DATABASE_URL": "", "WEATHER_URL": "off", "ADMIN_EMAILS": "v19@v19.fr",
           "EVENT_NOW_OFFSET_MS": str(int(start + 5 * 3600e3 - time.time() * 1000))}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(80):
            try: urllib.request.urlopen(URL + "/api/health"); break
            except Exception: time.sleep(0.25)
        t = api("POST", "/api/auth/register", {"email": "v19@v19.fr", "name": "Deuj", "password": "motdepasse1", "birthYear": 1994})["token"]
        api("POST", "/api/admin/unlock-cards", {}, t)
        async with async_playwright() as pw:
            br = await pw.chromium.launch(executable_path=os.environ.get("CHROME") or None, args=["--no-sandbox"])
            c = await br.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, locale="fr-FR")
            await mock_ofm(c); await c.add_init_script(f"localStorage.setItem('dm_token','{t}');localStorage.setItem('loove_test_nowelcome','1');localStorage.setItem('loove_test_nogift','1')")
            p = await c.new_page(); errs = []
            p.on("pageerror", lambda e: errs.append(str(e)))
            await p.goto(URL); await expect(p.locator(".tabs")).to_be_visible(timeout=20000)
            await p.locator(".tabs .nav-collection").click()
            print("• Événement : bandeau avec le temps restant, 8 cartes, booster gratuit, doublons en pièces")
            bn = p.get_by_test_id("event-banner")
            await expect(bn).to_contain_text("Les Dragons de Givre"); await expect(bn).to_contain_text("encore")
            await p.wait_for_timeout(500); await p.screenshot(path=f"{SHOTS}/banner.png")
            await bn.click()
            sh = p.get_by_test_id("event-sheet"); await expect(sh).to_be_visible()
            await expect(sh.get_by_test_id("ev-card")).to_have_count(8)
            await expect(sh.get_by_test_id("event-left")).to_contain_text("ne reviendront jamais")
            await p.wait_for_timeout(400); await p.screenshot(path=f"{SHOTS}/event.png")
            bad = await p.evaluate(CHECK, ".ev-sheet"); assert not bad, bad[:6]
            await sh.get_by_test_id("event-open").click()
            pk = p.get_by_test_id("pack"); await pk.get_by_test_id("pack-tear").click()
            for _ in range(3):
                # a great pull keeps its secret: the card trembles face down until touched
                await expect(pk.locator(".tcard.big, [data-testid=pack-veil]").first).to_be_visible()
                if await pk.get_by_test_id("pack-veil").count(): await pk.get_by_test_id("pack-veil").click()
                await expect(pk.locator(".tcard.big")).to_be_visible()
                nx = pk.get_by_test_id("pack-next")
                if await nx.count(): await nx.click(); await p.wait_for_timeout(200)
            await pk.get_by_test_id("pack-done").click(); await expect(pk).to_have_count(0)
            await expect(sh.locator(".ev-card.have").first).to_be_visible()
            await expect(sh.get_by_test_id("event-buy")).to_contain_text("150 pièces")
            await sh.locator(".ev-card.have").first.click()
            await expect(p.locator(".ev-zoom")).to_contain_text("Exemplaire n° 1 sur 1")
            await p.screenshot(path=f"{SHOTS}/event-card.png")
            await p.locator(".ev-zoom").get_by_role("button", name="Fermer").click()
            await sh.get_by_role("button", name="Fermer").click(); await expect(sh).to_have_count(0)
            print("• Vitrine : 3 cartes au plus, la plus ancienne laisse sa place")
            vs = p.get_by_test_id("showcase"); await expect(vs).to_contain_text("Mettre en vitrine")
            chips = p.get_by_test_id("bd-chip")
            for i in range(await chips.count()):
                if "Dragons" in await chips.nth(i).inner_text(): await chips.nth(i).click(); break
            await p.wait_for_timeout(900)
            for k in range(4):
                await p.locator(".bd-page.cur [data-testid=piece]").nth(k).click()
                ps = p.get_by_test_id("piece-sheet"); await ps.get_by_test_id("showcase-toggle").click()
                await expect(ps.get_by_test_id("showcase-toggle")).to_contain_text("Dans ma vitrine")
                await ps.get_by_role("button", name="Fermer").click()
            await expect(vs.locator(".sc-slot:not(.empty)")).to_have_count(3)
            assert len(api("GET", "/api/collection", None, t)["showcase"]) == 3
            await vs.scroll_into_view_if_needed(); await p.wait_for_timeout(300); await p.screenshot(path=f"{SHOTS}/showcase.png")
            print("• Film de fin de saga : titre, chapitres qui défilent, fin, revoir")
            for _ in range(3):
                if await p.locator(".bd-page.cur").get_by_test_id("story-open").count(): break
                await p.locator(".bd-arrow").first.click(); await p.wait_for_timeout(600)
            await p.locator(".bd-page.cur").get_by_test_id("story-open").click()
            st = p.get_by_test_id("story-sheet"); await st.get_by_test_id("film-open").click()
            fm = p.get_by_test_id("saga-film"); await expect(fm).to_contain_text("La Saga des Dragons")
            await p.wait_for_timeout(2900); await expect(fm.locator(".sf-cap")).to_contain_text("Chapitre 1")
            await p.wait_for_timeout(900); await p.screenshot(path=f"{SHOTS}/film.png")
            for _ in range(44): await fm.click(position={"x": 300, "y": 400}); await p.wait_for_timeout(40)
            await expect(fm.get_by_test_id("film-replay")).to_be_visible(); await p.screenshot(path=f"{SHOTS}/film-end.png")
            await expect(st).to_be_visible()  # the story stays behind
            await fm.get_by_test_id("film-replay").click(); await expect(fm.locator(".sf-title h2")).to_have_text("La Saga des Dragons")
            await fm.get_by_role("button", name="Fermer le film").click(); await expect(fm).to_have_count(0)
            assert not errs, errs
            await br.close()
        print("OK v19")
    finally: srv.terminate()

asyncio.run(main())
