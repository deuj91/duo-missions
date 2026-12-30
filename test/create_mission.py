"""A mission is what to get and where, nothing else. Run after `npm run build`:  python3 test/create_mission.py"""
import asyncio, json, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL = 3994, "http://localhost:3994"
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
            await moi.wait_for_timeout(18000)  # a new server draws its card thumbnails first (~15 s, once)
            step("Deux champs : quoi, où")
            await moi.get_by_role("button", name="Nouvelle mission").click()
            s = moi.locator(".sheet.on"); await expect(moi.locator("#mt")).to_be_visible()
            await moi.wait_for_timeout(500); await moi.screenshot(path=str(SHOTS / "mission_new.png"))
            assert await s.locator("input:visible, textarea:visible, select:visible").count() == 2
            send = s.get_by_role("button", name=re.compile("Envoyer la mission")); await expect(send).to_be_disabled()
            await expect(send).to_be_in_viewport()
            await moi.fill("#mt", "Le colis au nom de Léa au comptoir du fond, avec sa carte d'identité et le code"); await expect(send).to_be_disabled()
            step("Le lieu en touchant la carte")
            await s.get_by_role("button", name="Toucher la carte").click(); await expect(moi.locator(".pickbar")).to_be_visible()
            await moi.mouse.click(250, 420); await expect(moi.locator(".place.set")).to_be_visible(); await expect(send).to_be_enabled()
            await moi.wait_for_timeout(500); await moi.screenshot(path=str(SHOTS / "mission_ready.png"))
            await s.get_by_role("button", name="Changer").click(); await expect(send).to_be_disabled()
            await s.get_by_role("button", name="Ma position").click(); await send.click()
            await expect(moi.locator(".toast", has_text="Mission envoyée")).to_be_visible(timeout=30000)
            m = [x for x in api("GET", "/api/state", None, ltok)[1]["missions"] if x["title"].startswith("Le colis")]
            assert len(m) == 1 and m[0]["description"].endswith("et le code") and m[0]["category"] == "courses", m
            ok = True
            await br.close()
    finally:
        srv.terminate()
    assert ok and not errors, errors
    print("\nOK : une mission en deux champs.")

asyncio.run(main())
