"""Cartes : booster spectaculaire (déchirure, retournement 3D, flash de rareté, légendaire), saga complétée
(cérémonie, carte de Maître, sceaux), reflet qui suit l'inclinaison, accueil « Nous » (carte du jour, sagas à deux,
trouvailles de l'autre, compagnon).  Run after `npm run build`:  python3 test/cards_fx.py   (captures + vidéo dans /tmp/fx)"""
import asyncio, os, subprocess, time, json, urllib.request, tempfile, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ofm_mock import mock_ofm
from visual_check import CHECK
from playwright.async_api import async_playwright, expect
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT, URL = 3991, "http://localhost:3991"
SHOTS = "/tmp/fx"; os.makedirs(SHOTS, exist_ok=True)
VIDEO = os.environ.get("VIDEO") == "1"

def api(m, p, b=None, t=None):
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers={"content-type": "application/json", **({"authorization": f"Bearer {t}"} if t else {})})
    try:
        with urllib.request.urlopen(r) as x: return x.status, json.loads(x.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")

PULL = [
    {"id": "f-vaisseaux-02", "name": "", "r": "commune", "isNew": True, "series": "vaisseaux"},
    {"id": "f-vaisseaux-08", "name": "", "r": "epique", "isNew": True, "series": "vaisseaux"},
    {"id": "f-vaisseaux-15", "name": "", "r": "legendaire", "isNew": True, "series": "vaisseaux", "no": 3},
]

async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "t", "DATABASE_URL": "", "WEATHER_URL": "off", "ADMIN_EMAILS": "l@fx.fr", "ART_AUTOGEN": "0"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(80):
            try: urllib.request.urlopen(URL + "/api/health"); break
            except Exception: time.sleep(0.25)
        a = api("POST", "/api/auth/register", {"email": "d@fx.fr", "name": "Deuj", "password": "motdepasse1", "birthYear": 1994})[1]["token"]
        b = api("POST", "/api/auth/register", {"email": "l@fx.fr", "name": "Lyna", "password": "motdepasse1", "birthYear": 1996})[1]["token"]
        api("POST", "/api/couple/join", {"code": api("POST", "/api/couple", None, a)[1]["code"]}, b)
        # the real names of the pulled cards
        node = "import('./shared/futur.js').then(m=>{const all=m.FUTUR.flatMap(s=>s.items);console.log(JSON.stringify(Object.fromEntries(all.map(p=>[p.id,p.name]))))})"
        names = json.loads(subprocess.run(["node", "-e", node], cwd=ROOT, capture_output=True, text=True).stdout)
        for c in PULL: c["name"] = names[c["id"]]
        async with async_playwright() as pw:
            br = await pw.chromium.launch(executable_path=os.environ.get("CHROME") or None, args=["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
            kw = {"record_video_dir": SHOTS, "record_video_size": {"width": 390, "height": 844}} if VIDEO else {}
            c = await br.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, locale="fr-FR", permissions=["accelerometer", "gyroscope", "magnetometer"], **kw)
            await mock_ofm(c); await c.add_init_script("localStorage.setItem('loove_test_nowelcome', '1')")
            errs = []
            p = await c.new_page(); p.on("pageerror", lambda e: errs.append(str(e)))

            print("• Lyna complète toutes les sagas : la cérémonie démarre seule, carte de Maître, sceau")
            await p.goto(URL); await p.evaluate(f"localStorage.setItem('dm_token', '{b}')"); await p.goto(URL)
            await expect(p.locator(".tabs")).to_be_visible(timeout=20000)
            assert api("POST", "/api/admin/unlock-cards", {}, b)[0] == 200
            await p.locator(".tabs .nav-collection").click()
            rw = p.get_by_test_id("saga-reward")
            await expect(rw).to_be_visible(timeout=15000)
            await expect(rw.get_by_test_id("master-card")).to_be_visible()
            await expect(rw).to_contain_text("Dompteur de dragons")
            await p.wait_for_timeout(1400); await p.screenshot(path=f"{SHOTS}/saga-done.png")
            for _ in range(10):  # every saga in a row here (an admin got them all at once)
                if not await rw.count(): break
                await rw.get_by_test_id("saga-reward-ok").click(); await p.wait_for_timeout(900)
            col = p.get_by_test_id("collection")
            await expect(col.locator(".col-seals .seal.on")).to_have_count(10, timeout=15000)
            pocket = col.get_by_test_id("master-pocket").first
            await expect(pocket).to_be_visible()
            await p.screenshot(path=f"{SHOTS}/binder-master.png")
            await pocket.click()
            await expect(p.get_by_test_id("master-zoom")).to_be_visible(); await p.wait_for_timeout(700)
            await p.screenshot(path=f"{SHOTS}/master-zoom.png")
            print("• Le reflet suit l'inclinaison du téléphone")
            for gx, gy in [(-25, -15), (25, 15)]:
                await p.evaluate(f"window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', {{ beta: {60 + gy}, gamma: {gx}, alpha: 0 }}))")
                await p.wait_for_timeout(500)
            assert await p.evaluate("document.documentElement.classList.contains('gyro')")
            mx = await p.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--mx')")
            assert mx.strip() not in ("", "50%"), mx
            await p.screenshot(path=f"{SHOTS}/master-tilt.png")
            await p.get_by_test_id("master-zoom").click()

            print("• Deuj ouvre son booster : déchirure, cartes qui se retournent, légendaire")
            async def opened(route): await route.fulfill(json={"cards": PULL})
            await c.route("**/api/booster/open", opened)
            await p.evaluate(f"localStorage.setItem('dm_token', '{a}')"); await p.goto(URL)
            await expect(p.locator(".tabs")).to_be_visible(timeout=20000)
            await p.locator(".tabs .nav-collection").click()
            rv = p.get_by_test_id("reveal")
            await p.wait_for_timeout(1000)
            for _ in range(8):
                if not await rv.count(): break
                await p.get_by_test_id("reveal-next").click(); await p.wait_for_timeout(300)
            col = p.get_by_test_id("collection")
            await col.get_by_test_id("booster-btn").click()
            pk = p.get_by_test_id("pack")
            await pk.get_by_test_id("pack-tear").click()
            await p.wait_for_timeout(250); await p.screenshot(path=f"{SHOTS}/tear.png")
            for i, cd in enumerate(PULL):
                if cd["r"] in ("epique", "legendaire"):
                    await expect(pk.get_by_test_id("pack-veil")).to_be_visible(); await p.wait_for_timeout(600)
                    await pk.get_by_test_id("pack-veil").click()
                await expect(pk.locator(".flip3d .tcard.big")).to_be_visible()
                if cd["r"] == "legendaire":
                    await expect(pk.locator(".pk-stamp")).to_have_text("LÉGENDAIRE")
                    await expect(p.locator(".pack-wrap.quake")).to_have_count(1)
                    await p.wait_for_timeout(450); await p.screenshot(path=f"{SHOTS}/flip-mid.png")
                    await p.wait_for_timeout(1000); await p.screenshot(path=f"{SHOTS}/legendary.png")
                    await p.wait_for_timeout(1200)
                else:
                    await p.wait_for_timeout(1300)
                await pk.get_by_test_id("pack-next").click(); await p.wait_for_timeout(300)
            await expect(pk.get_by_test_id("pack-sum")).to_be_visible()
            await pk.get_by_test_id("pack-done").click()

            print("• Accueil « Nous » : carte du jour, nos sagas à deux, ce que Lyna a trouvé, le compagnon")
            await p.get_by_test_id("people-btn").click(); await p.get_by_test_id("open-nous").click()
            hub = p.get_by_test_id("hub")
            await expect(hub).to_be_visible(timeout=10000)
            await expect(hub.get_by_test_id("hub-today")).to_contain_text("Carte du jour")
            await expect(hub.locator(".chub-saga").first).to_be_visible()
            await expect(hub.get_by_test_id("hub-recent")).to_contain_text("Lyna a trouvé")
            await expect(hub.locator(".chub-legend")).to_contain_text("Lyna")
            await hub.evaluate("e => e.scrollIntoView({ block: 'start' })"); await p.wait_for_timeout(600)
            bad = await p.evaluate(CHECK, ".chub"); assert not bad, bad[:6]
            await p.screenshot(path=f"{SHOTS}/hub.png")
            await hub.get_by_test_id("hub-today").click()
            await expect(p.locator(".tabs .nav-collection[aria-selected=true]")).to_have_count(1)
            await c.close(); await br.close()
        assert not errs, errs
        print("\nOK : booster spectaculaire, saga complétée, reflet au gyroscope, accueil vivant.")
    finally:
        srv.terminate()

asyncio.run(main())
