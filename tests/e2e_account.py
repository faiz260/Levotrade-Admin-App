"""Chat 3: Home dashboard, Account Settings, unsaved-changes guard, v2 -> v3 migration."""
import re, json
from playwright.sync_api import sync_playwright
B = 'http://localhost:4173'; ok = 0; bad = []; errs = []
def check(n, c):
    global ok
    if c: ok += 1; print('PASS', n)
    else: bad.append(n); print('FAIL', n)
def db(pg): return json.loads(pg.evaluate("localStorage.getItem('levotrade-admin-demo')"))
def login(pg, email, pw):
    pg.goto(B + '/login'); pg.wait_for_timeout(300)
    pg.fill('input[type=email]', email); pg.fill('input[type=password]', pw)
    pg.get_by_role('button', name='Sign in').click(); pg.wait_for_timeout(1000)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1440, 'height': 900})
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto(B + '/login'); pg.evaluate('localStorage.clear()'); pg.reload()
    login(pg, 'bilal@levotrade.io', 'demo1234')

    # Home dashboard
    check('home needs attention', pg.get_by_text('Al-Habib Clearing Services: activation link expired').count() > 0)
    check('home recent activity', pg.get_by_role('heading', name='Recent activity').count() > 0)
    check('home stat exporters', pg.get_by_text('Exporter clients').count() > 0)
    pg.get_by_role('button', name='Resend Link').click(); pg.wait_for_timeout(500)
    check('home resend clears expired row', pg.get_by_text('Al-Habib Clearing Services: activation link expired').count() == 0 and pg.get_by_text('Al-Habib Clearing Services: waiting for activation').count() > 0)

    # Account settings via user menu
    pg.locator('button.lt-user').click(); pg.wait_for_timeout(300)
    pg.get_by_role('menuitem', name='Account Settings').click(); pg.wait_for_timeout(600)
    check('account page', pg.url.endswith('/account-settings') and pg.get_by_text('Platform Operations Lead').count() > 0)
    check('sidebar not on Home', pg.locator('[aria-current="page"]', has_text='Home').count() == 0)
    pg.get_by_role('button', name='Edit Profile').click(); pg.wait_for_timeout(500)
    pg.fill('#f-name', 'Bilal H. Khan'); pg.fill('#f-email', 'not-an-email'); pg.get_by_role('button', name='Save').click(); pg.wait_for_timeout(300)
    check('profile email validation', pg.get_by_text('Enter a valid email address').count() > 0)
    pg.fill('#f-email', 'bilal.khan@levotrade.io'); pg.get_by_role('button', name='Save').click(); pg.wait_for_timeout(1200)
    check('profile saved', pg.get_by_text('bilal.khan@levotrade.io').count() > 0)
    check('user menu shows new name', pg.locator('button.lt-user').get_attribute('aria-label').startswith('Bilal H. Khan'))
    d = db(pg)
    check('past activity re-attributed', not any(a['user'] == 'Bilal Hassan' for a in d['activity']))

    # Password
    pg.goto(B + '/account-settings/password'); pg.wait_for_timeout(500)
    pg.fill('#f-current', 'wrong'); pg.fill('#f-next', 'weak'); pg.fill('#f-confirm', 'weak2'); pg.get_by_role('button', name='Save').click(); pg.wait_for_timeout(300)
    check('pw rules error', pg.get_by_text('Your password doesn’t meet every rule below').count() > 0)
    check('pw mismatch error', pg.get_by_text('The passwords don’t match').count() > 0)
    pg.fill('#f-next', 'Levo#Admin2026'); pg.fill('#f-confirm', 'Levo#Admin2026'); pg.get_by_role('button', name='Save').click(); pg.wait_for_timeout(400)
    check('pw current incorrect', pg.get_by_text('Current password is incorrect').count() > 0)
    pg.fill('#f-current', 'demo1234'); pg.get_by_role('button', name='Save').click(); pg.wait_for_timeout(1200)
    check('pw changed', pg.get_by_text('Password changed').count() > 0)
    pg.evaluate("localStorage.removeItem('levotrade-admin-session'); sessionStorage.clear()")
    login(pg, 'bilal@levotrade.io', 'demo1234')
    check('old email/password refused', pg.get_by_text('Email or password is incorrect').count() > 0)
    check('demo hint shows new email', pg.get_by_text('bilal.khan@levotrade.io').count() > 0)
    login(pg, 'bilal.khan@levotrade.io', 'Levo#Admin2026')
    check('new credentials sign in', '/login' not in pg.url)

    # Unsaved-changes guard
    pg.goto(B + '/master-data/ports/new'); pg.wait_for_timeout(500)
    pg.fill('#f-name', 'Draft Port')
    pg.locator('.lt-app__nav').get_by_text('Cities', exact=True).click(); pg.wait_for_timeout(400)
    check('sidebar asks discard', pg.get_by_text('Discard changes?').count() > 0)
    pg.get_by_role('button', name='Keep editing').click(); pg.wait_for_timeout(300)
    check('keep editing stays', pg.url.endswith('/master-data/ports/new') and pg.input_value('#f-name') == 'Draft Port')
    pg.locator('nav[aria-label="Breadcrumb"] a, .lt-breadcrumb a').filter(has_text='Ports').first.click(); pg.wait_for_timeout(400)
    check('breadcrumb asks discard', pg.get_by_text('Discard changes?').count() > 0)
    pg.get_by_role('button', name='Discard').last.click(); pg.wait_for_timeout(500)
    check('discard leaves', pg.url.endswith('/master-data/ports'))
    pg.locator('.lt-app__nav').get_by_text('Cities', exact=True).click(); pg.wait_for_timeout(400)
    check('clean page no prompt', pg.url.endswith('/master-data/cities') and pg.get_by_text('Discard changes?').count() == 0)
    pg.goto(B + '/site-settings'); pg.wait_for_timeout(500)
    pg.fill('#f-tagline', 'Changed tagline')
    pg.locator('.lt-app__nav').get_by_text('Ports', exact=True).click(); pg.wait_for_timeout(400)
    check('site settings guarded', pg.get_by_text('Discard changes?').count() > 0)
    pg.get_by_role('button', name='Keep editing').click()

    # Migration v2 -> v3
    d = db(pg); d.pop('account'); d['version'] = 2; d['clients'][0]['name'] = 'Kept Client Edit'
    pg.evaluate("v=>localStorage.setItem('levotrade-admin-demo', v)", json.dumps(d)); pg.reload(); pg.wait_for_timeout(600)
    d2 = db(pg)
    check('migration v2->v3', d2['version'] == 3 and d2['account']['email'] == 'bilal@levotrade.io' and d2['clients'][0]['name'] == 'Kept Client Edit')
    print('ERRORS', [e for e in errs if 'beforeunload' not in e][:8]); b.close()
print(ok, 'passed', len(bad), 'failed', bad)
