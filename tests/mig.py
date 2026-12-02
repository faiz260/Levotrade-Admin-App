import json
from playwright.sync_api import sync_playwright
B='http://localhost:4173'
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page()
    pg.goto(B+'/login'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
    d=json.loads(pg.evaluate("localStorage.getItem('levotrade-admin-demo')"))
    for k in ['clientTypes','clients','released']: d.pop(k)
    d['version']=1; d['site']['companyName']='Kept Edit Co'
    pg.evaluate("v=>localStorage.setItem('levotrade-admin-demo', v)", json.dumps(d)); pg.reload(); pg.wait_for_timeout(600)
    d2=json.loads(pg.evaluate("localStorage.getItem('levotrade-admin-demo')"))
    print('MIGRATION', d2['version']==3 and len(d2['clients'])==7 and d2['site']['companyName']=='Kept Edit Co')
    b.close()
