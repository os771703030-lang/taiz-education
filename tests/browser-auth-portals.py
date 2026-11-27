# UI-only tests: all HTTP requests intercepted by Playwright. No real credentials or backend.
from playwright.sync_api import sync_playwright
from pathlib import Path
import os,json,mimetypes
from urllib.parse import urlparse
root=Path(__file__).resolve().parents[1]/'public'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
 page=b.new_page(viewport={'width':320,'height':850}); page.set_default_timeout(4000); requests=[]; errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 def respond(route):
  q=route.request; path=urlparse(q.url).path
  if path.startswith('/api/'):
   data=q.post_data_json if q.method=='POST' else None; requests.append((path,data)); status=200
   if path=='/api/schools':payload={'success':True,'data':[{'school_id':'1','name':'مدرسة اختبار'}]}
   elif path=='/api/schools/1/classes':payload={'success':True,'data':[{'class_id':'2','grade_name':'التاسع','section_name':'أ'}]}
   elif path=='/api/auth/register':payload={'success':True};status=201
   elif path=='/api/auth/login':
    if data['username']!=data['role']+'1':payload={'success':False,'message':'بيانات الدخول غير صحيحة أو الحساب غير متاح.'};status=401
    else:payload={'success':True,'user':{'role':data['role']}}
   else:payload={'success':False,'message':'not mocked'};status=401
   route.fulfill(status=status,content_type='application/json',body=json.dumps(payload,ensure_ascii=False));return
  f=root/path.lstrip('/'); f=f/'index.html' if f.is_dir() else f
  if path in ['/student/','/teacher/']:route.fulfill(content_type='text/html',body='<p>Mock dashboard</p>');return
  if f.is_file():route.fulfill(path=str(f),content_type=mimetypes.guess_type(str(f))[0] or 'text/plain');return
  route.fulfill(status=404,body='not found')
 page.route('http://localhost:3000/**',respond)
 count=0
 for role in ['student','teacher']:
  page.goto('http://localhost:3000/');page.locator(f'a[href="/auth/{role}-login.html"]').click();assert page.locator('body').get_attribute('data-auth-role')==role
  page.locator(f'a[href="/auth/{role}-register.html"]').click();page.locator('#school').select_option('1');page.wait_for_function('!document.querySelector("#submit").disabled')
  assert page.locator('#grade').count()==(1 if role=='student' else 0)
  for w in [320,390,768,1024,1440]:
   page.set_viewport_size({'width':w,'height':850});assert page.evaluate('document.documentElement.scrollWidth')<=w+1;count+=1
  page.locator('#full_name').fill('اسم تجريبي');page.locator('#username').fill(role+'1');page.locator('#password').fill('SyntheticPassword123');page.locator('#confirm_password').fill('SyntheticPassword123');page.locator('#submit').click();page.wait_for_url('**/'+role+'-login.html?registered=1')
  reg=[d for path,d in requests if path=='/api/auth/register'][-1];assert reg['role']==role and ('class_id' in reg)==(role=='student');assert page.locator('#form-message').is_visible()
  for w in [320,390,768,1024,1440]:
   page.set_viewport_size({'width':w,'height':850});assert page.evaluate('document.documentElement.scrollWidth')<=w+1;count+=1
  page.locator('#username').fill(('teacher' if role=='student' else 'student')+'1');page.locator('#password').fill('SyntheticPassword123');page.locator('#submit').click();page.get_by_text('بيانات الدخول غير صحيحة أو الحساب غير متاح.').wait_for();assert role+'-login.html' in page.url
  page.locator('#username').fill(role+'1');page.locator('#submit').click();page.wait_for_url('**/'+role+'/');assert requests[-1][1]['role']==role
  print('PASS browser registration, role payload, wrong portal, successful login:',role,flush=True)
 for mode in ['login','register']:
  page.goto('http://localhost:3000/auth/'+mode+'.html');assert page.locator('.portal-choice').count()==2
 assert not errors,errors
 print('PASS auth layouts:',count,'/20; legacy chooser links; no JS page errors',flush=True)
 b.close()
