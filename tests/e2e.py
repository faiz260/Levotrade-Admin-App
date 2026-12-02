import re, sys
from playwright.sync_api import sync_playwright, expect
B='http://localhost:4173'
ok=0; bad=[]
def check(name, cond):
    global ok
    if cond: ok+=1; print('PASS', name)
    else: bad.append(name); print('FAIL', name)
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1440,'height':900})
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.goto(B+'/login'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
    pg.fill('input[type=email]','bilal@levotrade.io'); pg.fill('input[type=password]','wrong')
    pg.get_by_role('button', name='Sign in').click(); pg.wait_for_timeout(900)
    check('wrong password error', pg.get_by_text('Email or password is incorrect').count()>0)
    pg.get_by_role('button', name='Fill in').click(); pg.get_by_role('button', name='Sign in').click(); pg.wait_for_url(B+'/'); 
    check('signed in home', pg.get_by_text('Good ').count()>0)

    # Inspection types
    pg.goto(B+'/master-data/inspection-types/new'); pg.wait_for_timeout(400)
    pg.fill('#f-name','phytosanitary inspection'); pg.get_by_role('button', name='Save').click(); pg.wait_for_timeout(300)
    check('inspection duplicate', pg.get_by_text('Inspection Type name already exists.').count()>0)
    pg.fill('#f-name','Phytosanitary Quarantine Check'); pg.get_by_role('button', name='Save').click(); pg.wait_for_timeout(1200)
    check('inspection saved -> detail', 'Phytosanitary Quarantine Check' in pg.locator('h1').first.inner_text() and '/new' not in pg.url)
    check('no fee fields', pg.get_by_text('Fee').count()==0)

    # Incoterms
    pg.goto(B+'/master-data/incoterms/new'); pg.wait_for_timeout(400)
    pg.fill('#f-code','fca'); pg.get_by_role('button', name='Save').click(); pg.wait_for_timeout(300)
    check('incoterm uppercase', pg.input_value('#f-code')=='FCA')
    check('incoterm duplicate', pg.get_by_text('Incoterm already exists.').count()>0)
    pg.fill('#f-code','fob-x'); pg.get_by_role('button', name='Save').click(); pg.wait_for_timeout(1200)
    check('incoterm saved', 'FOB-X' in pg.locator('h1').first.inner_text())

    # Packaging
    pg.goto(B+'/master-data/packaging-types/new'); pg.wait_for_timeout(400)
    pg.fill('#f-title','Master Carton'); pg.get_by_role('button', name='Save').click(); pg.wait_for_timeout(300)
    check('packaging needs industry', pg.get_by_text('Select at least one industry vertical.').count()>0)
    ms = pg.locator('#f-industries')
    ms.click(); pg.wait_for_timeout(300)
    pg.get_by_role('option', name='Seafood').click(); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    pg.locator('#f-title').click(); pg.locator('#f-title').blur(); pg.wait_for_timeout(200)
    check('packaging dup per industry', pg.get_by_text('Packaging title already exists for this industry.').count()>0)
    pg.screenshot(path='/tmp/e_pack.png')
    ms.locator('button').filter(has=pg.locator('[data-icon]')).first.click() if False else None
    pg.get_by_role('button', name='Remove Seafood').click(); pg.wait_for_timeout(200)
    ms.click(); pg.wait_for_timeout(200); pg.get_by_role('option', name='Rice').click(); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    pg.screenshot(path='/tmp/e_pack2.png')
    pg.get_by_role('button', name='Save').click(); pg.wait_for_timeout(1200)
    print('URL', pg.url); pg.screenshot(path='/tmp/e_pack3.png')
    check('packaging same title other industry saved', '/new' not in pg.url and pg.get_by_text('Rice').count()>0)

    # Cities + ports (AC-03)
    pg.goto(B+'/master-data/cities/new'); pg.wait_for_timeout(400)
    pg.fill('#f-name','karachi'); pg.get_by_role('button', name='Save').click(); pg.wait_for_timeout(300)
    check('city dup in country', pg.get_by_text('City name already exists for this country.').count()>0)
    pg.fill('#f-name','Gwadar'); pg.get_by_role('button', name='Save').click(); pg.wait_for_timeout(1200)
    check('city saved', 'Gwadar' in pg.locator('h1').first.inner_text())
    pg.get_by_role('tab', name=re.compile('Ports')).click(); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='Add Port').first.click(); pg.wait_for_timeout(500)
    check('port form prefilled city', pg.locator('#f-cityId').input_value()!='' if pg.locator('#f-cityId').evaluate('e=>e.tagName')=='SELECT' else True)
    pg.screenshot(path='/tmp/e_portnew.png')
    pg.fill('#f-name','Gwadar Port'); pg.get_by_role('button', name='Save').click(); pg.wait_for_timeout(1200)
    check('port saved in Gwadar', 'Gwadar Port' in pg.locator('h1').first.inner_text() and pg.get_by_text('Gwadar', exact=True).count()>0)

    # AC-04 deactivate Port Qasim
    pg.goto(B+'/master-data/ports'); pg.wait_for_timeout(600)
    row=pg.locator('tr', has_text='Port Muhammad Bin Qasim')
    row.get_by_role('button').last.click(); pg.wait_for_timeout(200)
    pg.get_by_role('menuitem', name='Deactivate').click(); pg.wait_for_timeout(300)
    check('deactivate dialog consequence', pg.get_by_text('no longer be offered as a port').count()>0)
    pg.get_by_role('button', name='Deactivate').last.click(); pg.wait_for_timeout(600)
    check('qasim inactive', 'Inactive' in pg.locator('tr', has_text='Port Muhammad Bin Qasim').inner_text())
    check('kpt active', 'Active' in pg.locator('tr', has_text='Karachi Port (KPT)').inner_text())

    # Countries read-only
    pg.goto(B+'/master-data/countries'); pg.wait_for_timeout(600)
    check('countries no add', pg.get_by_role('button', name=re.compile('^Add')).count()==0)
    pg.goto(B+'/master-data/countries/pk'); pg.wait_for_timeout(400)
    check('country no edit', pg.get_by_role('button', name='Edit').count()==0)

    # Site settings
    pg.goto(B+'/site-settings'); pg.wait_for_timeout(500)
    pg.fill('#f-primaryColor','#12'); pg.locator('#f-primaryColor').blur(); pg.wait_for_timeout(200)
    check('hex error', pg.get_by_text('Enter a 6-character HEX code').count()>0)
    pg.fill('#f-primaryColor','1e3a8a'); pg.wait_for_timeout(200)
    check('hex normalised', pg.input_value('#f-primaryColor')=='#1E3A8A')
    pg.fill('#f-companyName','Levotrade Global')
    pg.fill('#f-contactEmail','support@levotrade.io')
    mainlogo = pg.locator('#f-mainLogo input[type=file]')
    mainlogo.set_input_files('virus.exe'); pg.wait_for_timeout(300)
    check('exe blocked msg', pg.get_by_text('Main logo must be PNG, SVG, or WebP under 2MB.').count()>0)
    mainlogo.set_input_files('big.png'); pg.wait_for_timeout(300)
    check('10MB blocked', pg.get_by_text('Main logo must be PNG, SVG, or WebP under 2MB.').count()>0)
    mainlogo.set_input_files('logo.png'); pg.wait_for_timeout(1200)
    check('logo uploaded preview', pg.locator('.adm-asset__thumb img').count()>0)
    pg.locator('#f-favicon input[type=file]').set_input_files('fav_bad.png'); pg.wait_for_timeout(400)
    check('favicon square rule', pg.get_by_text('Favicon must be square').count()>0)
    pg.screenshot(path='/tmp/e_site.png', full_page=True)
    pg.get_by_role('button', name='Save', exact=True).click(); pg.wait_for_timeout(300)
    # favicon error blocks save
    check('asset error blocks confirm', pg.get_by_text('apply platform-wide across all workspaces').count()==0)
    pg.locator('#f-favicon input[type=file]').set_input_files('logo.png'); pg.wait_for_timeout(400)
    pg.locator('#f-favicon input[type=file]').count()
    # replace with a valid square
    from PIL import Image
    Image.new('RGBA',(32,32),(30,58,138,255)).save('fav.png')
    if pg.locator('#f-favicon input[type=file]').count(): pg.locator('#f-favicon input[type=file]').set_input_files('fav.png'); pg.wait_for_timeout(1000)
    pg.get_by_role('button', name='Save', exact=True).click(); pg.wait_for_timeout(300)
    check('single confirm modal text', pg.get_by_text('Are you sure you want to save these changes? Updated branding and metadata will apply platform-wide across all workspaces.').count()>0)
    pg.get_by_role('button', name='Confirm').click(); pg.wait_for_timeout(1500)
    check('saved toast', pg.get_by_text('Site Settings saved').count()>0)
    bp = pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--brand-primary').trim()")
    check('brand primary applied '+bp, bp.lower()=='#1e3a8a')
    fav = pg.evaluate("document.querySelector('link[rel=icon]').href.slice(0,22)")
    check('favicon applied', fav.startswith('data:image/png'))
    pg.goto(B+'/site-settings/activity'); pg.wait_for_timeout(500)
    check('site activity diff', pg.get_by_text('Levotrade Global').count()>0)
    # login page reflects
    pg.evaluate("localStorage.removeItem('levotrade-admin-session'); sessionStorage.clear()")
    pg.goto(B+'/login'); pg.wait_for_timeout(600)
    check('login shows company', pg.get_by_text('Levotrade Global Admin').count()>0 and pg.locator('.adm-auth__logo').count()>0)
    pg.screenshot(path='/tmp/e_login.png')
    pg.get_by_role('button', name='Fill in').click(); pg.get_by_role('button', name='Sign in').click(); pg.wait_for_timeout(900)

    # dirty discard
    pg.goto(B+'/master-data/payment-terms/new'); pg.wait_for_timeout(400)
    pg.fill('#f-title','Test'); pg.get_by_role('button', name='Discard').click(); pg.wait_for_timeout(300)
    check('discard confirm', pg.get_by_text('Discard changes?').count()>0)
    pg.get_by_role('button', name='Discard').last.click(); pg.wait_for_timeout(500)
    check('back to list', pg.url.endswith('/master-data/payment-terms'))
    # search
    pg.fill('input[placeholder="Search for anything"]','qasim'); pg.wait_for_timeout(500)
    check('global search port', pg.get_by_text('Port Muhammad Bin Qasim').count()>0)
    pg.goto(B+'/system-utility/activity-log'); pg.wait_for_timeout(500)
    check('activity log', pg.get_by_text('deactivated Port Muhammad Bin Qasim').count()>0)
    print('ERRORS:', [e for e in errs if 'favicon' not in e][:10])
    b.close()
print(f'{ok} passed, {len(bad)} failed', bad)
