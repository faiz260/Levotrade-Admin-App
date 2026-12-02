import re, json
from playwright.sync_api import sync_playwright
B='http://localhost:4173'; ok=0; bad=[]; errs=[]
def check(n,c):
    global ok
    if c: ok+=1; print('PASS',n)
    else: bad.append(n); print('FAIL',n)
def db(pg): return json.loads(pg.evaluate("localStorage.getItem('levotrade-admin-demo')"))
def row_menu(pg, text, item):
    pg.locator('tr', has_text=text).first.get_by_role('button').last.click(); pg.wait_for_timeout(200)
    pg.get_by_role('menuitem', name=item).click(); pg.wait_for_timeout(300)
def cb(pg, mid): return pg.locator(f'tr[data-module="{mid}"] input[type=checkbox]')
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1440,'height':900})
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.goto(B+'/login'); pg.evaluate('localStorage.clear()'); pg.reload()
    pg.get_by_role('button', name='Fill in').click(); pg.get_by_role('button', name='Sign in').click(); pg.wait_for_timeout(900)

    # ---- Client Types AC-01
    pg.goto(B+'/client-types'); pg.wait_for_timeout(700)
    check('CT-AC01 four types', all(pg.locator('tr', has_text=n).count()>0 for n in ['Exporter','Clearing Agent','Importer','Trader']))
    check('CT-AC01 no add button', pg.get_by_role('button', name=re.compile('^Add')).count()==0)
    pg.locator('tr', has_text='Exporter').first.get_by_role('button').last.click(); pg.wait_for_timeout(200)
    items=[x.strip() for x in pg.get_by_role('menuitem').all_inner_texts()]
    check('CT-AC01 only Edit action '+str(items), len(items)==1 and 'Edit' in items[0]); pg.keyboard.press('Escape')

    # ---- AC-04 cascade + AC-02 gating
    pg.goto(B+'/client-types/EX/edit'); pg.wait_for_timeout(700)
    cb(pg,'ex-products').click(); pg.wait_for_timeout(300)
    check('CT-AC04 cascade warning lists children', pg.get_by_text(re.compile('Unchecking Products will also disable dependent modules: .*Storage.*Print Stock')).count()>0)
    pg.get_by_role('button', name=re.compile('^Uncheck')).click(); pg.wait_for_timeout(300)
    check('CT-AC04 children unchecked', not cb(pg,'ex-storage').is_checked() and not cb(pg,'ex-proforma').is_checked() and not cb(pg,'ex-shipments').is_checked())
    check('CT-AC02 storage locked', cb(pg,'ex-storage').is_disabled() and cb(pg,'ex-print-stock').is_disabled())
    check('CT-AC02 lock message', pg.get_by_text('Select prerequisite module Products first to enable Print Stock.').count()>0)
    # AC-03 forward auto-select
    cb(pg,'ex-products').click(); pg.wait_for_timeout(300)
    check('CT forward auto-select core Storage', cb(pg,'ex-storage').is_checked() and pg.locator('tr[data-module="ex-storage"]', has_text='Auto-selected').count()>0)
    check('CT print stock unlocked not auto', (not cb(pg,'ex-print-stock').is_disabled()) and not cb(pg,'ex-print-stock').is_checked())
    cb(pg,'ex-customers').is_checked()
    cb(pg,'ex-proforma').click(); pg.wait_for_timeout(200)
    check('CT core chain Commercial+Packing auto', cb(pg,'ex-commercial').is_checked() and cb(pg,'ex-packing').is_checked())
    pg.get_by_role('button', name='Save').click(); pg.wait_for_timeout(400)
    check('CT-AC03 confirm lists auto-selected', pg.get_by_text('Auto-selected dependencies:').count()>0 and pg.get_by_text('Removed:').count()>0)
    pg.get_by_role('button', name='Confirm & Save').click(); pg.wait_for_timeout(1300)
    d=db(pg); ex=[t for t in d['clientTypes'] if t['id']=='EX'][0]
    check('CT template saved', 'ex-shipments' not in ex['modules'] and 'ex-storage' in ex['modules'])
    a=[x for x in d['activity'] if x['module']=='client-types'][0]
    check('CT audit has cascaded entries', any('cascaded' in (c.get('to') or '') for c in a['changes']))
    tmpl_len=len(ex['modules'])
    pg.goto(B+'/client-types/IM'); pg.wait_for_timeout(500)
    check('CT importer edit disabled', pg.get_by_role('button', name='Edit').is_disabled())

    # ---- Clients form AC-02/03 + validation
    pg.goto(B+'/clients/new'); pg.wait_for_timeout(600)
    pg.locator('#f-industries').click(); pg.wait_for_timeout(200)
    check('CL-AC02 nine industries', pg.locator('#f-industries-list [role=option]').count()==9); pg.keyboard.press('Escape')
    pg.locator('#f-shipmentModes').click(); pg.wait_for_timeout(200)
    check('CL-AC02 four shipment modes', pg.locator('#f-shipmentModes-list [role=option]').count()==4)
    pg.get_by_role('option', name='Containerize').click(); pg.get_by_role('option', name='RO-RO').click(); pg.keyboard.press('Escape')
    opts=pg.locator('#f-plan option').all_inner_texts()
    check('CL-AC03 plan Monthly/Yearly only '+str(opts), [o for o in opts if o.strip() and 'Select' not in o]==['Monthly','Yearly'])
    pg.fill('#f-name','Karachi Harbour Clearing'); pg.wait_for_timeout(200)
    check('subdomain suggested', pg.input_value('#f-subdomain')=='karachi-harbour-clearing')
    pg.fill('#f-subdomain','mukhi')
    pg.select_option('#f-clientType','CA'); pg.select_option('#f-plan','Monthly')
    pg.locator('#f-industries').click(); pg.get_by_role('option', name='Rice').click(); pg.keyboard.press('Escape')
    pg.select_option('#f-cityId', label='Karachi')
    pg.fill('#f-adminName','Zara Khan'); pg.fill('#f-adminEmail','IMRAN@mukhiexports.pk'); pg.fill('#f-adminPhone','300 1112233')
    pg.get_by_role('button', name='Save').click(); pg.wait_for_timeout(400)
    check('sub-domain in use', pg.get_by_text('Sub-domain is invalid or already in use.').count()>0)
    check('admin email unique', pg.get_by_text(re.compile('Admin email already registered')).count()>0)
    check('NTN required PK', pg.get_by_text('Enter a valid NTN.').count()>0)
    check('CHAL required CA', pg.get_by_text('CHAL Number is required for Clearing Agents.').count()>0)
    pg.fill('#f-subdomain','khc'); pg.fill('#f-adminEmail','zara@khclearing.pk'); pg.fill('#f-ntn','9912345-1'); pg.fill('#f-chal','CHAL-KHI-2001')
    pg.get_by_role('button', name='Save').click(); pg.wait_for_timeout(1500)
    check('client created -> detail', 'Karachi Harbour Clearing' in pg.locator('h1').first.inner_text() and pg.get_by_text('Pending Activation').count()>0)
    d=db(pg); nc=[c for c in d['clients'] if c['subdomain']=='khc'][0]
    ca_t=[t for t in d['clientTypes'] if t['id']=='CA'][0]
    check('CT-AC05 inherits template', sorted(nc['modules'])==sorted(ca_t['modules']) and len(nc['modules'])==15)
    check('token 48h', abs((__import__('datetime').datetime.fromisoformat(nc['token']['expiresAt'].replace('Z','+00:00'))-__import__('datetime').datetime.fromisoformat(nc['token']['issuedAt'].replace('Z','+00:00'))).total_seconds()-172800)<2)
    # activation by Client Admin
    tok=nc['token']['value']
    pg.goto(B+'/activate/'+tok); pg.wait_for_timeout(500)
    pg.locator('input[type=password]').nth(0).fill('Harbour#2026'); pg.locator('input[type=password]').nth(1).fill('Harbour#2026')
    pg.get_by_role('button', name='Activate workspace').click(); pg.wait_for_timeout(1200)
    check('activation succeeds', pg.get_by_text('Workspace activated').count()>0)
    d=db(pg); nc=[c for c in d['clients'] if c['subdomain']=='khc'][0]
    check('client activated', nc['activation']=='active' and nc['token'] is None)
    pg.goto(B+f"/clients/{nc['id']}/edit"); pg.wait_for_timeout(500)
    check('email locked after activation', pg.locator('#f-adminEmail').count()==0 and pg.get_by_text('Locked once the Client Admin activated').count()>0)

    # ---- AC-06 expired + resend
    pg.goto(B+'/activate/ahb3m8r1zq0w'); pg.wait_for_timeout(500)
    check('CL-AC06 expired denied', pg.get_by_text('Activation link has expired. Please contact your LevoAdmin to resend link.').count()>0)
    pg.goto(B+'/clients'); pg.wait_for_timeout(700)
    check('expired tag in grid', 'Link expired' in pg.locator('tr', has_text='Al-Habib').inner_text())
    row_menu(pg,'Al-Habib','Resend Activation Link'); pg.wait_for_timeout(400)
    check('resend toast', pg.get_by_text('Activation link has been resent to the Client Admin.').count()>0)
    d=db(pg); c4=[c for c in d['clients'] if c['id']=='c4'][0]
    check('new token fresh 48h', c4['token']['value']!='ahb3m8r1zq0w')
    pg.goto(B+'/activate/ahb3m8r1zq0w'); pg.wait_for_timeout(400)
    check('old token invalidated', pg.get_by_text('This link is no longer valid').count()>0)
    pg.goto(B+'/activate/'+c4['token']['value']); pg.wait_for_timeout(400)
    check('new token works', pg.get_by_text('Activate your workspace').count()>0)
    pg.goto(B+'/clients'); pg.wait_for_timeout(600)
    pg.locator('tr', has_text='Mukhi Exports').first.get_by_role('button').last.click(); pg.wait_for_timeout(200)
    check('no resend for activated', pg.get_by_role('menuitem', name='Resend Activation Link').count()==0); pg.keyboard.press('Escape')

    # ---- AC-04 live module disassociation + re-association
    pg.goto(B+'/clients/c1/permissions'); pg.wait_for_timeout(700)
    cb(pg,'ex-expenses').click(); pg.wait_for_timeout(200)
    cb(pg,'ex-remittance').click(); pg.wait_for_timeout(200)
    pg.get_by_role('button', name='Save').click(); pg.wait_for_timeout(400)
    check('CL-AC04 live warning text', pg.get_by_text(re.compile('Disassociating this active module will immediately restrict workspace access')).count()>0)
    pg.get_by_role('button', name='Disassociate & Save').click(); pg.wait_for_timeout(1300)
    d=db(pg); c1=[c for c in d['clients'] if c['id']=='c1'][0]
    check('expenses soft-hidden, records kept', 'ex-expenses' not in c1['modules'] and c1['revoked'].get('ex-expenses',{}).get('records',0)>0 and c1['records'].get('ex-expenses',0)>0)
    check('remittance restored', 'ex-remittance' in c1['modules'] and 'ex-remittance' not in c1['revoked'])
    check('restored toast', pg.get_by_text(re.compile('320 records restored')).count()>0)
    check('template untouched', sorted([t for t in d['clientTypes'] if t['id']=='EX'][0]['modules'])==sorted(ex['modules']))
    check('modules tab shows retained', pg.get_by_text(re.compile('records retained')).count()>0)

    # ---- CL-FR-07 publish + sync
    pg.goto(B+'/client-types/EX?tab=catalog'); pg.wait_for_timeout(700)
    pg.get_by_role('tab', name=re.compile('Not released')).click(); pg.wait_for_timeout(300)
    row_menu(pg,'Letters of Credit','Publish to All Clients')
    pg.get_by_role('button', name='Publish').click(); pg.wait_for_timeout(700)
    d=db(pg)
    exc=[c for c in d['clients'] if c['clientType']=='EX']
    check('CL-AC05 published to all EX incl custom', all('ex-lc' in c['modules'] for c in exc) and len(exc)==4)
    pg.goto(B+'/client-types/EX'); pg.wait_for_timeout(500)
    pg.get_by_role('button', name='Sync to Existing Clients').click(); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='Sync clients').click(); pg.wait_for_timeout(700)
    d=db(pg); t=[t for t in d['clientTypes'] if t['id']=='EX'][0]
    check('sync makes clients match template', all(sorted(c['modules'])==sorted(t['modules']) for c in d['clients'] if c['clientType']=='EX'))

    # ---- tenant status
    pg.goto(B+'/clients/c3'); pg.wait_for_timeout(500)
    pg.get_by_role('button', name='Deactivate').first.click(); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='Deactivate').last.click(); pg.wait_for_timeout(500)
    check('deactivate toast BRD', pg.get_by_text('Tenant workspace deactivated. User logins are now blocked.').count()>0)
    pg.fill('input[placeholder="Search for anything"]','oceangate'); pg.wait_for_timeout(500)
    check('search finds client', pg.get_by_text('Ocean Gate').count()>0)
    print('ERRORS', errs[:8]); b.close()
print(ok,'passed',len(bad),'failed',bad)
