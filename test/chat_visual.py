"""Chat, look and feel on an iPhone screen: every state of the message box is photographed and checked for texts
that overlap, spill out or get cut; touching a quoted message slides the conversation up to it (no jump).
Run after `npm run build`:  python3 test/chat_visual.py   (screenshots in /tmp/chat_visual)"""
import asyncio, os, subprocess, time, json, urllib.request, re, tempfile, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ofm_mock import mock_ofm
from playwright.async_api import async_playwright, expect
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT, URL = 3974, "http://localhost:3974"
OUT = "/tmp/chat_visual"; os.makedirs(OUT, exist_ok=True)
def api(m, p, b=None, t=None):
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers={"content-type": "application/json", **({"authorization": f"Bearer {t}"} if t else {})})
    try:
        with urllib.request.urlopen(r) as x: return x.status, json.loads(x.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")

# overlapping siblings, text running out of its box, buttons squeezed below a usable size, things off screen
CHECK = """(sel) => {
  const bad = [], vw = innerWidth;
  const vis = e => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && r.width > 0 && r.height > 0; };
  const label = e => (typeof e.className === 'string' && e.className ? '.' + e.className.split(' ')[0] : e.tagName.toLowerCase()) + ' «' + (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 28) + '»';
  const clipped = e => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p); if (o.overflowX !== 'visible' || o.overflowY !== 'visible') return true; } return false; };
  const rects = e => getComputedStyle(e).display.startsWith('inline') && !getComputedStyle(e).display.includes('block') && !getComputedStyle(e).display.includes('flex') && !getComputedStyle(e).display.includes('grid') ? [...e.getClientRects()] : [e.getBoundingClientRect()];
  for (const root of document.querySelectorAll(sel)) {
    const all = [root, ...root.querySelectorAll('*')].filter(vis);
    for (const e of all) {
      const r = e.getBoundingClientRect(), s = getComputedStyle(e);
      if ((r.right > vw + 1 || r.left < -1) && !clipped(e)) bad.push('hors écran: ' + label(e));
      if (s.textOverflow !== 'ellipsis' && !['auto', 'scroll', 'hidden', 'clip'].includes(s.overflowX) && e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && e.children.length === 0) bad.push('texte qui déborde: ' + label(e));
      if (['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA'].includes(e.tagName) && (r.height < 30 || r.width < 30)) bad.push('trop petit (' + Math.round(r.width) + 'x' + Math.round(r.height) + '): ' + label(e));
      const kids = [...e.children].filter(vis).filter(k => !['absolute', 'fixed'].includes(getComputedStyle(k).position) && !k.matches('svg *') && getComputedStyle(k).animationName === 'none');
      for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
        for (const a of rects(kids[i])) for (const b of rects(kids[j])) {
          const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (ox > 2 && oy > 2) { bad.push('chevauchement: ' + label(kids[i]) + ' / ' + label(kids[j])); i = j = 1e9; }
        }
      }
    }
  }
  return [...new Set(bad)];
}"""

async def main():
    env = {**os.environ, "PORT": str(PORT), "PGLITE_DIR": tempfile.mkdtemp(), "JWT_SECRET": "t", "DATABASE_URL": "", "WEATHER_URL": "off"}
    srv = subprocess.Popen(["node", "server/index.js"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    ok, problems = False, []
    try:
        for _ in range(60):
            try: urllib.request.urlopen(URL + "/api/health"); break
            except Exception: time.sleep(0.25)
        a = api("POST", "/api/auth/register", {"email": "cv1@v.fr", "name": "Deuj", "password": "motdepasse1", "birthYear": 1994})[1]["token"]
        b = api("POST", "/api/auth/register", {"email": "cv2@v.fr", "name": "Lynoush", "password": "motdepasse1", "birthYear": 1997})[1]["token"]
        api("POST", "/api/friends", {"code": api("GET", "/api/invite", None, a)[1]["code"]}, b)
        st = api("GET", "/api/state", None, a)[1]
        conv = next(c["id"] for c in st["convs"] if c["kind"] == "dm") if "convs" in st else None
        if not conv:  # the conversations come with the circle data
            conv = next(c["id"] for c in st["circle"]["convs"] if c["kind"] == "dm")
        first = api("POST", "/api/messages", {"conv": conv, "body": "Ce soir on se fait un resto libanais au port ?"}, b)[1]
        for i in range(28):
            api("POST", "/api/messages", {"conv": conv, "body": f"Message {i + 1} " + ("un peu plus long pour remplir l'écran comme une vraie discussion" if i % 3 else "ok")}, a if i % 2 else b)
        api("POST", "/api/messages", {"conv": conv, "body": "Carrément, je réserve pour 21 h 🥙", "replyTo": first["id"]}, a)
        async with async_playwright() as pw:
            br = await pw.chromium.launch(executable_path=os.environ.get("CHROME") or None, args=["--no-sandbox"])
            for lang, tag in (("fr-FR", "fr"), ("es-ES", "es"), ("ar", "ar")):
                c = await br.new_context(viewport={"width": 375, "height": 740}, device_scale_factor=2, has_touch=True, is_mobile=True, locale=lang)
                await mock_ofm(c); await c.add_init_script("localStorage.setItem('loove_test_nowelcome', '1')")
                p = await c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
                await p.goto(URL); await p.evaluate(f"localStorage.setItem('dm_token', '{a}')"); await p.goto(f"{URL}/?chat=1&conv={conv}")
                chat = p.get_by_test_id("chat"); await expect(chat).to_be_visible(timeout=20000)
                await p.wait_for_timeout(900)
                async def shot(name, sel=".chat"):
                    await p.wait_for_timeout(350)
                    await p.screenshot(path=f"{OUT}/{tag}-{name}.png")
                    for x in await p.evaluate(CHECK, sel): problems.append(f"[{tag}] {name}: {x}")
                await shot("1-discussion", ".chat-h, .chat-in, .chat-list .msg")
                # the typing box goes down to the bottom edge: no band under it
                bx = await chat.locator(".chat-in").bounding_box()
                assert abs(bx["y"] + bx["height"] - 740) <= 1, bx
                # a message's options close when touching anywhere else
                await chat.locator(".msg .b-text").nth(3).click()
                await expect(chat.locator(".react-bar")).to_be_visible()
                await chat.locator(".chat-who").click()  # elsewhere on the screen
                await expect(chat.locator(".react-bar")).to_have_count(0)
                await chat.locator(".msg .b-text").nth(3).click(); await expect(chat.locator(".react-bar")).to_be_visible()
                await chat.locator(".msg .b-text").nth(5).click()  # another message: its own options
                await expect(chat.locator(".react-bar")).to_have_count(1)
                await chat.locator(".msg .b-text").nth(5).click()  # the same one again: closed
                await expect(chat.locator(".react-bar")).to_have_count(0)
                box = chat.locator(".chat-in textarea")
                plus = chat.locator(".chat-plus")
                await plus.click(); await shot("2-plus", ".chat-tray, .chat-in")
                await plus.click()
                await chat.get_by_test_id("ttl-btn").click(); await shot("3-sablier", ".chat-ttl")
                await chat.get_by_test_id("ttl-btn").click()
                await box.fill("Pense à prendre les clés 🔑 et le chargeur, on part tôt demain matin !")
                await plus.click(); await chat.locator(".chat-tray button").nth(2).click()
                await expect(chat.locator(".sched-edit")).to_be_visible(); await shot("4-programmer", ".sched-edit, .chat-in")
                await chat.get_by_test_id("sched-go").click()
                await expect(chat.locator(".sched-edit")).to_have_count(0)
                await expect(chat.get_by_test_id("sched-strip")).to_be_visible()
                await box.fill("Et rappelle-moi d'appeler ta mère pour son anniversaire 🎂")
                await plus.click(); await chat.locator(".chat-tray button").nth(2).click(); await chat.get_by_test_id("sched-go").click()
                await expect(chat.locator(".sched-edit")).to_have_count(0)
                await chat.get_by_test_id("sched-strip").click(); await shot("5-programmes", ".sched-strip, .chat-in")
                await chat.get_by_test_id("sched-strip").click()
                # reply bar
                await chat.locator(".msg .b-text").last.click()
                rep = chat.locator(".react-bar button, [aria-label='Répondre à ce message']").last
                if lang == "fr-FR": await chat.get_by_role("button", name="Répondre à ce message").click()
                else: await chat.locator("[data-testid=react-reply], .react-bar .reply, button:has-text('↩')").first.click()
                await expect(chat.get_by_test_id("reply-bar")).to_be_visible(); await shot("6-reponse", ".reply-bar, .chat-in")
                await chat.locator(".reply-bar .chat-replyx").click()
                await plus.click(); await chat.locator(".chat-tray button").nth(1).click()
                await expect(chat.get_by_test_id("stickers")).to_be_visible(); await shot("7-stickers", "[data-testid=stickers]")
                await chat.get_by_test_id("stickers").locator(".stk-x").click()
                await expect(chat.get_by_test_id("stickers")).to_have_count(0)
                if lang == "fr-FR":
                    # the quote: the list slides up to the first message, it does not jump there
                    lst = chat.locator(".chat-list")
                    await lst.evaluate("e => e.scrollTop = e.scrollHeight"); await p.wait_for_timeout(300)
                    q = chat.get_by_test_id("quote").last
                    await q.click()
                    tops = []
                    for _ in range(14):
                        tops.append(await lst.evaluate("e => e.scrollTop")); await p.wait_for_timeout(45)
                    moves = [t for i, t in enumerate(tops[1:]) if abs(t - tops[i]) > 1]
                    assert len(moves) >= 4, f"pas de glissement : {tops}"
                    await p.wait_for_timeout(700)
                    tgt = await chat.locator(".msg", has_text="resto libanais").first.bounding_box()
                    lb = await lst.bounding_box()
                    assert lb["y"] <= tgt["y"] and tgt["y"] + tgt["height"] <= lb["y"] + lb["height"], (tgt, lb)
                    await shot("8-citation", ".chat-list .msg")
                    print(f"• Citation : la discussion glisse jusqu'au message ({len(moves)} images de mouvement)")
                # stories: « + Story » on the map, the new story with its place, then watching it
                await chat.locator(".chat-back").click()
                await expect(chat).to_have_count(0)
                if await p.get_by_role("dialog", name=re.compile(".")).count(): await p.keyboard.press("Escape")
                await p.locator(".tabs [role=tab]").first.click()
                await expect(p.get_by_test_id("home-story")).to_be_visible()
                await shot("9-carte", ".mapctl, .fab.add")
                async with p.expect_file_chooser() as fc:
                    await p.get_by_test_id("home-story").click()
                await (await fc.value).set_files(os.path.join(ROOT, "test", "fixtures", "gps.jpg"))
                await expect(p.get_by_test_id("story-place-toggle")).to_have_attribute("aria-pressed", "true", timeout=10000)
                await p.get_by_label(re.compile("Légende|Leyenda|التعليق|Caption|.")).last.fill("Coucher de soleil à Paphos 🌅")
                await shot("10-story-nouvelle", ".sty-compose-bar")
                await p.get_by_test_id("story-send").click()
                await expect(p.get_by_test_id("story-compose")).to_have_count(0, timeout=10000)
                await p.locator(".tabs [role=tab]").nth(2).click()
                await p.get_by_test_id("story-mine").first.click()
                await expect(p.get_by_test_id("story-place")).to_be_visible(timeout=10000)
                await p.wait_for_timeout(600)
                await shot("11-story-vue", ".sty-head, .sty-place, .sty-caption, .sty-views")
                await p.get_by_test_id("story-place").click()
                await expect(p.locator(".placecard")).to_be_visible(timeout=10000)
                await shot("12-story-carte", ".placecard")
                await p.evaluate("fetch('/api/stories', { headers: { authorization: 'Bearer ' + localStorage.getItem('dm_token') } }).then(r => r.json()).then(d => Promise.all(d.stories.flatMap(g => g.stories).map(x => fetch('/api/stories/' + x.id, { method: 'DELETE', headers: { authorization: 'Bearer ' + localStorage.getItem('dm_token') } }))))")
                assert not errs, errs
                print(f"• {tag} : 12 états photographiés")
                await c.close()
            await br.close()
        for x in problems: print("  ✗", x)
        ok = not problems
    finally:
        srv.terminate()
    print("OK chat_visual" if ok else f"ÉCHEC chat_visual : {len(problems)} problème(s)")
    sys.exit(0 if ok else 1)

asyncio.run(main())
