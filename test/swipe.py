"""Swipe between tabs with a finger: the page follows the finger (blur, fade), short swipes snap back,
the map only changes tab from the screen edge. Run after `npm run build`:  python3 test/swipe.py"""
import asyncio, os, re, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright, expect
from ofm_mock import mock_ofm
ROOT = Path(__file__).resolve().parent.parent
PORT, URL = 3982, "http://localhost:3982"

async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "x", "DATABASE_URL": "", "DEMO_KEY": "k"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    for _ in range(150):
        try: urllib.request.urlopen(URL + "/api/health", timeout=1); break
        except Exception: time.sleep(0.2)
    errs, ok = [], False
    try:
        async with async_playwright() as pw:
            kw = {"args": ["--no-sandbox", "--ignore-gpu-blocklist", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]}
            if os.environ.get("CHROME"): kw["executable_path"] = os.environ["CHROME"]
            br = await pw.chromium.launch(**kw)
            ctx = await br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, locale="fr-FR",
                                       permissions=["geolocation"], geolocation={"latitude": 35.1722, "longitude": 33.3650})
            await mock_ofm(ctx)
            p = await ctx.new_page()
            p.on("pageerror", lambda e: errs.append(str(e)))
            cdp = await ctx.new_cdp_session(p)
            async def touch(kind, x, y):
                await cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [] if kind == "touchEnd" else [{"x": x, "y": y}]})
            async def swipe(x0, x1, y=520, steps=10, hold=None):
                await touch("touchStart", x0, y)
                for i in range(1, steps + 1):
                    await touch("touchMove", x0 + (x1 - x0) * i / steps, y + i)
                    await p.wait_for_timeout(16)
                    if hold and i == steps // 2: await hold()
                await touch("touchEnd", x1, y)
                await p.wait_for_timeout(450)
            selected = lambda: p.locator(".tabs [aria-selected=true]")
            await p.goto(f"{URL}/demo?key=k")
            await p.get_by_test_id("people-btn").click(); await p.get_by_test_id("open-nous").click()
            await expect(selected()).to_have_class(re.compile("duo-tab"))

            # mid-gesture: the page follows the finger, blurred and faded
            seen = {}
            async def look():
                seen.update(await p.evaluate("(() => { const v = document.querySelector('.views > .view:not(.off)'); return { t: v.style.transform, f: v.style.filter, o: v.style.opacity }; })()"))
            await swipe(60, 330, hold=look)
            assert re.match(r"translate3d\(\d", seen["t"]) and "blur(" in seen["f"] and float(seen["o"]) < 1, seen
            await expect(selected()).to_have_text(re.compile("Collection"))
            await p.wait_for_timeout(1200)
            while await p.get_by_test_id("reveal").count():  # new pieces of the collection show first
                await p.get_by_test_id("reveal-next").click(); await p.wait_for_timeout(250)
            # in the binder a swipe turns its pages, not the tab
            await swipe(330, 60)
            await expect(selected()).to_have_text(re.compile("Collection"))
            await expect(p.locator(".bd-title")).to_have_text("Explorateur")
            await swipe(60, 330, y=200)  # above the binder: the tabs again
            await expect(selected()).to_have_text(re.compile("Missions"))
            await p.locator(".tabs .nav-collection").click(); await p.wait_for_timeout(400)
            await swipe(60, 330, y=200)
            await expect(selected()).to_have_text(re.compile("Missions"))
            await swipe(60, 330)
            await expect(selected()).to_have_text("Carte")
            print("Nous → Collection → Missions → Carte en balayant ; pendant le geste :", seen)

            # on the map a swipe in the middle moves the map, not the tab; from the right edge it changes tab
            await swipe(300, 80)
            await expect(selected()).to_have_text("Carte")
            await swipe(385, 90)
            await expect(selected()).to_have_text(re.compile("Missions"))
            await swipe(330, 60)
            await expect(selected()).to_have_text(re.compile("Collection"))
            await p.wait_for_timeout(1200)
            while await p.get_by_test_id("reveal").count():
                await p.get_by_test_id("reveal-next").click(); await p.wait_for_timeout(250)
            await swipe(330, 60, y=200)
            await expect(selected()).to_have_text(re.compile("Nous"))
            print("sur la carte : balayage au milieu = carte qui bouge ; depuis le bord = onglet suivant ; puis Missions → Nous")

            # last tab: no further; a short swipe snaps back; swipe right goes back
            await swipe(330, 60)
            await expect(selected()).to_have_text(re.compile("Nous"))
            await swipe(200, 150)
            await expect(selected()).to_have_text(re.compile("Nous"))
            st = await p.evaluate("document.querySelector('.views > .view:not(.off)').style.transform")
            assert st == "", st
            await swipe(60, 330)
            await expect(selected()).to_have_text(re.compile("Collection"))
            # a vertical scroll is not a swipe
            await touch("touchStart", 200, 600)
            for i in range(1, 9): await touch("touchMove", 210, 600 - i * 30); await p.wait_for_timeout(16)
            await touch("touchEnd", 210, 360); await p.wait_for_timeout(400)
            await expect(selected()).to_have_text(re.compile("Collection"))
            print("dernier onglet : on ne va pas plus loin ; geste court = retour en place ; balayage droite = retour ; défilement vertical inchangé")
            ok = True
            await br.close()
    finally:
        srv.terminate()
    print("erreurs :", errs or "aucune")
    ok = ok and not errs
    print("OK" if ok else "ÉCHEC"); raise SystemExit(0 if ok else 1)
asyncio.run(main())
