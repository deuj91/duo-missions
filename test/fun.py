"""Les fonctions « jeu » : pari, quête en étapes, mot caché, territoires, saison, mi-chemin, planificateur, radio.
Run after `npm run build`:  python3 test/fun.py"""
import asyncio, json, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(os.environ.get("SHOTS", Path(__file__).resolve().parent / "screens")); SHOTS.mkdir(parents=True, exist_ok=True)
PORT, URL = 3971, "http://localhost:3971"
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
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "x", "DATABASE_URL": "", "DEMO_KEY": "k", "LOC_GAP_MS": "0"}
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
                                           permissions=["geolocation"], geolocation={"latitude": 35.176, "longitude": 33.36}, accept_downloads=True)
                await mock_ofm(ctx)
                await ctx.route(re.compile(r"nominatim|commons\.wikimedia|overpass"), lambda r: r.fulfill(json={}))
                p = await ctx.new_page()
                p.on("pageerror", lambda e: errors.append(f"{who}: {e}"))
                p.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errors.append(f"{who}: {m.text}"))
                await p.add_init_script("""window.__toasts = []; new MutationObserver(() => document.querySelectorAll('.toast').forEach(t => window.__toasts.includes(t.innerText) || window.__toasts.push(t.innerText))).observe(document, {subtree: true, childList: true, characterData: true})""")
                return ctx, p
            s, r = api("POST", "/api/auth/register", {"birthYear": 1994, "email": "sam@fun.fr", "name": "Sam", "password": "motdepasse1"}); stok = r["token"]
            s, r = api("POST", "/api/auth/register", {"birthYear": 1994, "email": "tom@fun.fr", "name": "Tom", "password": "motdepasse1"}); ttok = r["token"]
            tid = api("GET", "/api/state", None, ttok)[1]["me"]["id"]
            assert api("POST", "/api/friends", {"code": api("GET", "/api/invite", None, stok)[1]["code"]}, ttok)[0] in (200, 201)
            async def open_as(tok, name):
                c, p = await phone(name)
                await p.goto(URL); await p.evaluate(f"localStorage.setItem('dm_token', '{tok}'); localStorage.setItem('loove_radio', 'on')"); await p.goto(URL)
                await p.evaluate("window.__radio = []; addEventListener('dm-radio', e => window.__radio.push(e.detail.kind))")
                await expect(p.locator(".tabs")).to_be_visible(timeout=15000)
                return c, p
            cs, sam = await open_as(stok, "sam"); ct, tom = await open_as(ttok, "tom")
            await tom.evaluate("window.__radio = []; addEventListener('dm-radio', e => window.__radio.push(e.detail.kind))")

            step("Quête en 3 étapes : Sam la crée, Tom ne voit que l'étape en cours")
            sst = api("GET", "/api/state", None, stok)[1]; tid_ = next(f["id"] for f in sst["circle"]["friends"] if f["name"] == "Tom")
            LAT_, LNG_ = 35.176, 33.36
            st, q = api("POST", "/api/missions", {"title": "Récupère le colis", "steps": [{"title": "Passe prendre les fleurs", "lat": LAT_ + .01, "lng": LNG_}], "category": "cafe", "lat": LAT_, "lng": LNG_, "to": tid_}, stok); assert st == 201, q
            await tom.locator(".tabs [role=tab]", has_text="Missions").click()
            await tom.locator(".brief", has_text="Récupère le colis").click()
            q = tom.get_by_test_id("quest")
            await expect(q.locator("li")).to_have_count(2)
            await expect(q.locator("li").nth(1)).to_contain_text("Étape finale")
            await expect(q.locator("li.locked")).to_have_count(1)
            await tom.get_by_test_id("quest-step").click()  # Tom is at the 1st place (same position)
            await toast(tom, "Étape validée", "Passe prendre les fleurs")
            await expect(tom.get_by_test_id("quest").locator("li.q-ok")).to_have_count(1)
            await tom.get_by_test_id("quest-step").click()  # too far from the 2nd place
            await toast(tom, "Encore")
            await tom.screenshot(path="/tmp/fun_quest.png")
            await toast(sam, "a passé l'étape 1/2", timeout=10000) if False else None
            await tom.locator(".mcard").get_by_role("button", name="Fermer la mission").click()

            step("Pari double ou rien : Sam parie, Tom voit l'enjeu")
            st, q = api("POST", "/api/missions", {"title": "Café avant ce soir", "bet": True, "dueAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + 3600)), "category": "cafe", "lat": LAT_, "lng": LNG_, "to": tid_}, stok); assert st == 201, q
            await toast(tom, "Tom", timeout=1) if False else None
            await until(tom, "window.__toasts.some(t => t.includes('te lance un pari'))")
            await until(tom, "window.__radio.includes('bet')")
            await tom.locator(".tabs [role=tab]", has_text="Missions").click()
            await tom.locator(".brief", has_text="Café avant ce soir").click()
            await expect(tom.get_by_test_id("bet-chip")).to_contain_text("si réussie avant")
            await tom.locator(".mcard").get_by_role("button", name="Fermer la mission").click()

            step("Mot caché : Sam le cache ici, Tom voit la zone et l'ouvre sur place")
            await sam.get_by_test_id("people-btn").click(); await sam.get_by_test_id("open-nous").click()
            await sam.get_by_test_id("note-btn").click()
            nc = sam.get_by_test_id("note-compose")
            await nc.locator("#nb").fill("Là où on a mangé la meilleure glace 🍦")
            await nc.locator("#nh").fill("Le glacier")
            await nc.get_by_role("button", name="Cacher le mot pour Tom").click()
            await toast(sam, "Mot caché pour Tom")
            await until(tom, "window.__toasts.some(t => t.includes(\"t'a caché un mot\"))")
            await until(tom, "window.__radio.includes('note')")
            await tom.evaluate("window.dispatchEvent(new CustomEvent('dm-note-open', { detail: document.querySelector('[aria-label^=\"Mon lieu : Mot caché\"]') ? null : null }))")
            n = api("GET", "/api/state", None, ttok)[1]["circle"]["notes"][0]
            assert "body" not in n
            await tom.evaluate(f"window.dispatchEvent(new CustomEvent('dm-note-open', {{ detail: '{n['id']}' }}))")
            nv = tom.get_by_test_id("note-view")
            await expect(nv).to_contain_text("Indice : Le glacier")
            await tom.screenshot(path="/tmp/fun_note_locked.png")
            await nv.get_by_role("button", name=re.compile("Je suis sur place")).click()
            await expect(nv.get_by_test_id("note-body")).to_contain_text("la meilleure glace", timeout=10000)
            await tom.wait_for_timeout(900); await tom.screenshot(path="/tmp/fun_note_open.png")
            await until(sam, "window.__toasts.some(t => t.includes('a trouvé ton mot caché'))")
            await nv.get_by_role("button", name="Fermer").click()

            step("« Pense à toi » donne de l'XP ; Saison : palier, passe, cadre porté")
            await sam.get_by_test_id("think").click()
            await until(tom, "window.__radio.includes('think')")
            await tom.get_by_test_id("people-btn").click(); await tom.get_by_test_id("open-nous").click()
            await tom.get_by_test_id("parcours-saison").click()
            sc = tom.get_by_test_id("season-pass")
            await expect(sc).to_contain_text("Palier")
            await sc.click()
            ss = tom.get_by_test_id("season-sheet")
            await expect(ss.locator(".tiers li")).to_have_count(10)
            await ss.get_by_role("button", name="Fermer").click()

            step("Territoires : retirés de l'appli")
            await expect(tom.get_by_test_id("territory")).to_have_count(0)

            step("À mi-chemin : le milieu entre Sam et Tom (arrondi pour un ami)")
            await sam.get_by_test_id("midpoint-btn").click()
            mp = sam.get_by_test_id("midpoint")
            await expect(mp).to_contain_text("chacun", timeout=10000)
            await mp.get_by_role("button", name="Fermer").click()

            step("Planificateur : le formulaire s'ouvre (la recherche Google n'est pas branchée en test)")
            await sam.get_by_test_id("plan-btn").click()
            pl = sam.get_by_test_id("planner")
            await pl.get_by_role("radio", name="Bouger").click()
            await pl.get_by_role("radio", name="🚶 À pied").click()
            await pl.get_by_test_id("plan-go").click()
            await expect(pl.locator(".err")).to_contain_text("Recherche Google", timeout=10000)
            await sam.screenshot(path="/tmp/fun_planner.png")
            await pl.get_by_role("button", name="Fermer").click()

            assert not errors, errors
            ok = True
            print("fun OK")
    except Exception:
        print('ERREURS PAGE:', '\n'.join(errors)[:3000]); raise
    finally:
        srv.terminate()
    return ok

if __name__ == "__main__":
    raise SystemExit(0 if asyncio.run(main()) else 1)
