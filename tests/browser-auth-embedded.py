# Offline rendering and form interaction test, no browser network navigation.
from playwright.sync_api import sync_playwright
from bs4 import BeautifulSoup
from pathlib import Path
import os,json
root=Path(__file__).resolve().parents[1]/'public'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
 count=0
 for role in ['student','teacher']:
  for mode in ['register','login']:
   page=b.new_page(viewport={'width':320,'height':850});page.set_default_timeout(4000);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   s=BeautifulSoup((root/f'auth/{role}-{mode}.html').read_text(),'html.parser'); scripts=[]
   for link in s.find_all('link',rel='stylesheet'):
    style=s.new_tag('style');style.string=(root/link['href'].lstrip('/')).read_text();link.replace_with(style)
   for tag in s.find_all('script',src=True):scripts.append(tag['src']);tag.decompose()
   page.set_content(str(s))
   page.evaluate('''() => {window.requests=[];window.destination=null;window.TaizAPI={request:async(path,opt={})=>{requests.push([path,opt.data]);if(path==='/api/schools')return {data:[{school_id:'1',name:'مدرسة اختبار'}]};if(path.endsWith('/classes'))return {data:[{class_id:'2',grade_name:'التاسع',section_name:'أ'}]};if(path.endsWith('/register'))return {success:true};if(path.endsWith('/login')){if(opt.data.username!==opt.data.role+'1')throw new Error('بيانات الدخول غير صحيحة');return {user:{role:opt.data.role}};}throw Error('unexpected');},message:(el,t,ok=false)=>{el.textContent=t;el.hidden=!t;el.classList.toggle('success',ok);},routeForRole:r=>'/'+r+'/'};}''')
   for src in scripts:
    if src.endswith('/api.js'):continue
    code=(root/src.lstrip('/')).read_text().replace('location.replace(', 'window.setDestination(').replace('location.search', '""')
    page.evaluate('window.setDestination = (path) => {window.destination=path}')
    page.add_script_tag(content=code)
   if mode=='register':
    page.locator('#school').select_option('1');page.wait_for_function('!document.querySelector("#submit").disabled');assert page.locator('#grade').count()==(1 if role=='student' else 0)
    page.locator('#full_name').fill('اسم تجريبي');page.locator('#username').fill(role+'1');page.locator('#password').fill('SyntheticPassword123');page.locator('#confirm_password').fill('SyntheticPassword123');page.locator('#submit').click();page.wait_for_function('destination!==null')
    assert page.evaluate('destination')==f'/auth/{role}-login.html?registered=1';data=page.evaluate('requests.at(-1)[1]');assert data['role']==role and ('class_id' in data)==(role=='student')
   else:
    page.locator('#username').fill(('teacher' if role=='student' else 'student')+'1');page.locator('#password').fill('SyntheticPassword123');page.locator('#submit').click();page.get_by_text('بيانات الدخول غير صحيحة').wait_for();assert page.evaluate('destination') is None
    page.locator('#username').fill(role+'1');page.locator('#submit').click();page.wait_for_function('destination!==null');assert page.evaluate('destination')==f'/{role}/';assert page.evaluate('requests.at(-1)[1].role')==role
   for w in [320,390,768,1024,1440]:
    page.set_viewport_size({'width':w,'height':850});assert page.evaluate('document.documentElement.scrollWidth')<=w+1;count+=1
   assert not errors,errors
   print('PASS',role,mode,flush=True);page.close()
 print('PASS 4 forms; 20/'+str(count)+' layout checks; mock API and navigation',flush=True);b.close()
