"""« Mes dates »: add one for me, share another; the other person sees it live, can take it off.
Run after `npm run build`:  python3 test/agenda.py"""
import asyncio, json, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL = 3995, "http://localhost:3995"
errors = []

def step(t): print("•", t)

def api(method, path, body=None, token=None):
    req = urllib.request.Request(URL + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"content-type": "application/json", **({"authorization": f"Bearer {token}"} if token else {})})
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")

async def until(page, js, timeout=15000):
    end = time.time() + timeout / 1000
    while time.time() < end:
        if await page.evaluate(js): return
        await page.wait_for_timeout(200)
    raise AssertionError(f"jamais vrai : {js}")

async def toast(page, *subs, timeout=8000):
    end = time.time() + timeout / 1000
    while time.time() < end:
        if any(all(x in t for x in subs) for t in await page.evaluate("window.__toasts || []")): return
        await page.wait_for_timeout(150)
    raise AssertionError(f"pas de toast {subs}: {await page.evaluate('window.__toasts || []')}")

async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "x", "DATABASE_URL": "", "DEMO_KEY": "k"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    for _ in range(150):
        try: urllib.request.urlopen(URL + "/api/health", timeout=1); break
        except Exception: time.sleep(0.2)
    ok = False
    try:
        async with async_playwright() as pw:
            kw = {"args": ["--no-sandbox", "--ignore-gpu-blocklist", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]}
            if os.environ.get("CHROME"): kw["executable_path"] = os.environ["CHROME"]
            br = await pw.chromium.launch(**kw)
            async def phone(who):
                ctx = await br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="fr-FR", timezone_id="Asia/Nicosia",
                                           permissions=["geolocation"], geolocation={"latitude": 35.176, "longitude": 33.36})
                await mock_ofm(ctx)
                await ctx.route(re.compile(r"nominatim|commons\.wikimedia|overpass"), lambda r: r.fulfill(json={}))
                p = await ctx.new_page()
                p.on("pageerror", lambda e: errors.append(f"{who}: {e}"))
                p.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errors.append(f"{who}: {m.text}"))
                await p.add_init_script("""window.__toasts = []; new MutationObserver(() => document.querySelectorAll('.toast').forEach(t => window.__toasts.includes(t.innerText) || window.__toasts.push(t.innerText))).observe(document, {subtree: true, childList: true, characterData: true})""")
                return ctx, p
            cm, moi = await phone("moi"); cl, lea = await phone("léa")
            await moi.goto(f"{URL}/demo?key=k"); await lea.goto(f"{URL}/demo?key=k&as=lea")
            await expect(moi.locator(".tabs")).to_be_visible(); await expect(lea.locator(".tabs")).to_be_visible()
            mtok = await moi.evaluate("localStorage.dm_token"); ltok = await lea.evaluate("localStorage.dm_token")
            me_id = api("GET", "/api/state", None, mtok)[1]["me"]["id"]; lea_id = api("GET", "/api/state", None, ltok)[1]["me"]["id"]
            otok = api("POST", "/api/auth/register", {"birthYear": 1994, "email": "oujdi@test.fr", "password": "motdepasse1", "name": "Oujdi"})[1]["token"]
            assert api("POST", "/api/friends", {"code": api("GET", "/api/invite", None, mtok)[1]["code"]}, otok)[0] == 201
            oid = api("GET", "/api/state", None, otok)[1]["me"]["id"]
            from datetime import date, timedelta
            await moi.wait_for_timeout(18000) # a new server draws its card thumbnails first (~15 s, once)
            for p in (moi, lea): p.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
            j = lambda n: (date.today() + timedelta(days=n)).isoformat()
            async def pane(p):
                await p.get_by_test_id("people-btn").click(); await p.get_by_test_id("agenda-open").click(); await expect(p.get_by_test_id("agenda")).to_be_visible()
            step("Une date pour moi seul, avec l'heure")
            await pane(moi); await moi.get_by_test_id("agenda-add").click()
            f = moi.get_by_test_id("agenda-form")
            await f.get_by_label("Le nom de la date").fill("Dentiste"); await f.get_by_label("Le jour").fill(j(15)); await f.get_by_label("L'heure").fill("14:30")
            await expect(f.get_by_role("button", name="1 h avant")).to_have_attribute("aria-pressed", "true")
            await moi.wait_for_timeout(400); await moi.screenshot(path=str(SHOTS / "agenda_form.png"))
            await f.get_by_test_id("agenda-save").click()
            await expect(moi.get_by_test_id("agenda-item")).to_contain_text("dans 15 jours")
            assert api("GET", "/api/agenda", None, ltok)[1]["dates"] == []
            step("Une date partagée : Léa la voit tout de suite")
            await pane(lea); await expect(lea.get_by_test_id("agenda-item")).to_have_count(0)
            await moi.get_by_test_id("agenda-add").click()
            await f.get_by_label("Le nom de la date").fill("Visite de l'appartement"); await f.get_by_label("Le jour").fill(j(1)); await f.get_by_label(re.compile("Léa")).check(); await f.get_by_label(re.compile("Oujdi")).check()
            await expect(f.get_by_test_id("agenda-who")).to_contain_text("mêmes rappels")
            await f.get_by_label("Note").fill("12 rue des Lilas, apporter le dossier")
            await f.get_by_test_id("agenda-save").click()
            await expect(moi.get_by_test_id("agenda-item")).to_have_count(2); await expect(moi.get_by_test_id("agenda-item").first).to_contain_text("demain")
            await moi.wait_for_timeout(400); await moi.screenshot(path=str(SHOTS / "agenda_list.png"))
            it = lea.get_by_test_id("agenda-item"); await expect(it).to_have_count(1, timeout=9000); await expect(it).to_contain_text("Moi, Oujdi")
            await expect(it.get_by_role("button", name=re.compile("Modifier"))).to_have_count(0)
            await lea.screenshot(path=str(SHOTS / "agenda_lea.png"))
            step("Je la déplace, puis Léa la retire de sa liste")
            await moi.get_by_test_id("agenda-item").first.get_by_role("button", name=re.compile("Modifier")).click()
            await f.get_by_label("Le jour").fill(j(3)); await f.get_by_test_id("agenda-save").click()
            await expect(moi.get_by_test_id("agenda")).to_be_visible(timeout=15000)
            await expect(it).to_contain_text("dans 3 jours", timeout=9000)
            await it.get_by_role("button", name=re.compile("Retirer")).click(); await expect(it).to_have_count(0)
            await expect(moi.get_by_test_id("agenda-item").first).not_to_contain_text("Léa", timeout=9000)
            step("Le menu et « Nous » montrent la prochaine ; ouvrir depuis une notification")
            await moi.goto(URL + "/?agenda=1"); await expect(moi.get_by_test_id("agenda")).to_be_visible(timeout=15000)
            await moi.goto(URL); await moi.get_by_test_id("people-btn").click(); await expect(moi.get_by_test_id("agenda-open")).to_contain_text("dans 3 jours")
            await moi.get_by_test_id("open-nous").click(); await expect(moi.get_by_test_id("agenda-row")).to_contain_text("Visite")
            ok = True
            await br.close()
    finally:
        srv.terminate()
    assert ok and not errors, errors
    print("\nOK : Mes dates, rappels et partage.")

asyncio.run(main())
