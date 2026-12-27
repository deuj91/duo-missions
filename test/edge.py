"""Edge cases: GPS refused, 320px screen, API unreachable, dev mode (React StrictMode).
Run after `npm run build`:  python3 test/edge.py"""
import asyncio, os, re, subprocess, time, urllib.request, tempfile, json
from playwright.async_api import async_playwright, expect
import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ofm_mock import mock_ofm
from pathlib import Path
ROOT=str(Path(__file__).resolve().parent.parent)
CHROME=os.environ.get('CHROME')
def wait(url):
    for _ in range(100):
        try: urllib.request.urlopen(url,timeout=1); return
        except Exception: time.sleep(0.2)
    raise SystemExit('no server '+url)
async def main():
    env={**os.environ,'PORT':'3998','PGLITE_DIR':tempfile.mkdtemp(),'JWT_SECRET':'x','DATABASE_URL':''}
    srv=subprocess.Popen(['node','server/index.js'],cwd=ROOT,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.STDOUT)
    wait('http://localhost:3998/api/health')
    # seed a couple via API
    def call(m,u,b=None,t=None):
        r=urllib.request.Request('http://localhost:3998/api'+u,method=m,data=json.dumps(b).encode() if b else None,headers={'content-type':'application/json',**({'authorization':'Bearer '+t} if t else {})})
        return json.loads(urllib.request.urlopen(r).read())
    a=call('POST','/auth/register',{'birthYear':1994,'email':'a@x.fr','name':'Alex','password':'motdepasse1'})['token']
    b=call('POST','/auth/register',{'birthYear':1994,'email':'b@x.fr','name':'Bea','password':'motdepasse1'})['token']
    code=call('POST','/couple',None,a)['code']; call('POST','/couple/join',{'code':code},b)
    call('POST','/missions',{'title':'Un titre de mission vraiment très long pour tester le retour','description':'x'*280,'category':'surprise','points':2500,'lat':35.17,'lng':33.36,'address':'A'*140},a)
    dev=subprocess.Popen(['node','node_modules/vite/bin/vite.js','client','--port','5199','--strictPort'],cwd=ROOT,env={**os.environ,'API_URL':'http://localhost:3998'},stdout=subprocess.DEVNULL,stderr=subprocess.STDOUT)
    errs=[]
    try:
      await run(srv,dev,a,b,errs)
    finally:
      dev.terminate(); srv.terminate()
    print('ERREURS:',errs or 'aucune')
async def run(srv,dev,a,b,errs):
    shots=Path(ROOT)/'test'/'screens'; shots.mkdir(parents=True,exist_ok=True)
    async with async_playwright() as pw:
        br=await pw.chromium.launch(**({'executable_path':CHROME} if CHROME else {}),args=['--no-sandbox', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        # 1) GPS refused, 320px screen (iPhone SE), production build, nobody has a profile photo
        ctx=await br.new_context(viewport={'width':320,'height':568},is_mobile=True,has_touch=True,locale='fr-FR')
        await mock_ofm(ctx); await ctx.route(re.compile('fonts\.g|nominatim'),lambda r:r.abort())
        await ctx.add_init_script(f"localStorage.setItem('dm_token','{b}')")
        p=await ctx.new_page(); p.on('pageerror',lambda e:errs.append('prod '+str(e)))
        await p.goto('http://localhost:3998'); await expect(p.locator('.tabs')).to_be_visible()
        await expect(p.locator('.locwarn')).to_contain_text('Localisation désactivée',timeout=8000); await expect(p.locator('.geoerr')).to_have_count(0)
        await expect(p.locator('.ctl.locate')).to_be_disabled()
        for name in ['Missions','Nous','Carte']:
            await p.locator('.tabs [role=tab]',has_text=name).click()
            w=await p.evaluate('document.documentElement.scrollWidth')
            assert w<=320, f'{name}: la page déborde ({w}px)'
        await p.get_by_test_id("people-btn").click(); await p.get_by_test_id("open-nous").click()
        await expect(p.locator('.portrait .silhouette')).to_have_count(2)
        await p.screenshot(path=str(shots/'edge-320-duo.png'))
        tabs_w=await p.evaluate("document.querySelector('.tabs').scrollWidth - document.querySelector('.tabs').clientWidth")
        print('320px: onglets qui dépassent de',tabs_w,'px (défilement horizontal)')
        await p.locator('.tabs [role=tab]',has_text='Missions').click()
        await p.locator('.brief').first.click()
        await expect(p.locator('.mcard')).to_be_visible()
        await expect(p.locator('.mcard .more', has_text='Lire tout le message')).to_be_visible()
        await p.screenshot(path=str(shots/'edge-320-card.png'))
        await p.locator('.fab.add').click()
        await expect(p.get_by_role('button',name='Ma position')).to_be_disabled()
        await p.locator('.sheet.on .x').click()
        # 2) API down -> friendly error, then it works again
        await p.locator('.tabs [role=tab]',has_text='Missions').click(); await p.locator('.brief').first.click()
        await ctx.route('**/api/missions/**',lambda r:r.abort())
        await p.locator('.mcard').get_by_role('button',name="C'est fait !").click()
        await p.locator('.mcard').get_by_role('button',name='Envoyer sans photo').click()
        await expect(p.locator('.toast.bad')).to_contain_text('Pas de connexion',timeout=5000)
        await ctx.unroute('**/api/missions/**')
        await p.locator('.mcard').get_by_role('button',name='Envoyer sans photo').click()
        await expect(p.locator('.toast',has_text='Envoyée pour validation')).to_be_visible()
        # 4) dev mode (React StrictMode runs effects twice) through the Vite proxy
        wait('http://localhost:5199')
        ctx2=await br.new_context(viewport={'width':390,'height':844},permissions=['geolocation'],geolocation={'latitude':35.17,'longitude':33.36},locale='fr-FR')
        await mock_ofm(ctx2); await ctx2.route(re.compile('fonts\.g'),lambda r:r.abort())
        await ctx2.add_init_script(f"localStorage.setItem('dm_token','{a}')")
        q=await ctx2.new_page(); q.on('pageerror',lambda e:errs.append('dev '+str(e)))
        q.on('console',lambda m: errs.append('dev console '+m.text) if m.type=='error' and 'Failed to load' not in m.text else None)
        await q.goto('http://localhost:5199'); await expect(q.locator('.tabs')).to_be_visible(timeout=20000)
        await q.locator('.tabs [role=tab]',has_text='Carte').click()
        await expect(q.locator('.pin-wrap .pin:not(.draft)')).to_have_count(1)
        for name in ['Missions','Nous','Carte']: await q.locator('.tabs [role=tab]',has_text=name).click()
        await q.get_by_test_id("people-btn").click(); await q.get_by_test_id("open-nous").click()
        print('mode dev : cartes =',await q.evaluate("document.querySelectorAll('.maplibregl-map').length"))
        await br.close()
asyncio.run(main())
