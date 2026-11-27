"""Optional real Chromium test: pip install playwright; playwright install chromium.
Uses a temporary browser profile, static files and synthetic HTTP fixtures only; no Groq or MariaDB.
Run: python tests/browser-progress.py [path-to-chromium]
"""
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlparse, parse_qs
from datetime import datetime, timezone, timedelta
import sys, json, mimetypes
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1] / 'public'
base='http://localhost:3000'
state={'account':'a','version':'c'*64}
options=[{'id':'A','text':'أربعة'},{'id':'B','text':'خمسة'}]
question={'question_id':'4','question_text':'كم حاصل جمع اثنين واثنين؟','question_type':'multiple_choice','options':options,'sort_order':1}
remedial={'status':'ok','remediation_id':'d'*64,'cached':False,'simulated':True,'analysis':{'possible_reason':'ربما حدث خطأ في الجمع.','target_concept':'الجمع'},'learning':{'explanation':'نجمع العددين.','example':'واحد زائد واحد يساوي اثنين.'},'remedial_question':{'question_text':'كم واحد زائد اثنين؟','question_type':'multiple_choice','options':[{'id':c,'text':str(i)} for i,c in enumerate('ABCD',1)],'hint':'اجمع العددين.'}}

def lessons():
    return [{'lesson_id':'1','title':'الجمع','subject_id':'2','subject_name':'الرياضيات','lesson_version':'e'*64,'exercises':[{'exercise_id':'3','title':'تدريب الجمع','exercise_version':state['version'],'questions_count':1}]},{'lesson_id':'6','title':'درس قراءة','subject_id':'2','subject_name':'الرياضيات','lesson_version':'f'*64,'exercises':[]}]

def route(r):
    p=urlparse(r.request.url);path=p.path
    if not path.startswith('/api/'):
        f=(ROOT/path.lstrip('/')).resolve()
        if ROOT in f.parents and f.is_file():r.fulfill(path=str(f),content_type=mimetypes.guess_type(f)[0] or 'text/plain',headers={'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:"});return
        r.fulfill(status=404,body='Not found');return
    who=state['account'];scope=who*64 if who else None
    expected=r.request.headers.get('x-taiz-progress-scope'); headers={'X-Taiz-Progress-Scope':scope} if scope else {}
    def respond(data,status=200):r.fulfill(status=status,headers=headers,json=data)
    if path=='/api/auth/logout':
        state['account']=None;respond({'success':True});return
    if not scope:respond({'success':False,'message':'unauthorized'},401);return
    if expected and expected!=scope:respond({'success':False,'code':'SESSION_CHANGED','message':'session changed'},409);return
    if path=='/api/auth/me':respond({'success':True,'user':{'role':'student','user_id':'10' if who=='a' else '11','school_id':'20','class_id':'30','full_name':'طالب اختبار '+who,'grade_name':'التاسع','section_name':'أ'}});return
    if path=='/api/student/progress/catalog':
        q=parse_qs(p.query).get('lesson_id');respond({'success':True,'data':[l for l in lessons() if not q or l['lesson_id']==q[0]]});return
    if path in ('/api/student/lessons/1','/api/student/lessons/6'):
        l=next(l for l in lessons() if l['lesson_id']==path.split('/')[-1]);respond({'success':True,'data':{**l,'grade_name':'التاسع','unit_name':'الحساب','teacher_name':'معلم اصطناعي','lesson_date':'2026-11-27','body':'محتوى تجريبي','files_count':0,'exercises_count':len(l['exercises'])}});return
    if path=='/api/student/lessons':respond({'success':True,'data':[{'unit_name':'الحساب','lessons':[{'lesson_id':l['lesson_id'],'title':l['title']} for l in lessons()]}]});return
    if path=='/api/student/exercises/3':respond({'success':True,'data':{'exercise_id':'3','lesson_id':'1','lesson_title':'الجمع','title':'تدريب الجمع','exercise_version':state['version'],'questions_count':1,'questions':[question]}});return
    if path=='/api/student/exercises/3/submit':
        choice=r.request.post_data_json['answers'][0]['selected_answer'];correct=choice=='A'
        data={'exercise_id':'3','lesson_id':'1','title':'تدريب الجمع','total_questions':1,'correct_count':int(correct),'incorrect_count':int(not correct),'percentage':100 if correct else 0,'results':[{'question_id':'4','question_text':question['question_text'],'selected_answer':choice,'selected_answer_text':options[0 if correct else 1]['text'],'correct_answer':'A','correct_answer_text':'أربعة','is_correct':correct,'explanation':'نجمع العددين.','concept':'الجمع'}]}
        if not correct:data['attempt']={'token':'1'*64+'.'+'2'*64,'expires_at':(datetime.now(timezone.utc)+timedelta(minutes=30)).isoformat()}
        respond({'success':True,'data':data});return
    if path=='/api/student/exercises/3/remediate':respond({'success':True,'data':remedial});return
    if path=='/api/student/exercises/3/remediate/submit':respond({'success':True,'data':{'remediation_id':remedial['remediation_id'],'selected_answer':'C','correct_answer':'C','is_correct':True,'explanation':'واحد زائد اثنين يساوي ثلاثة.','simulated':True}});return
    respond({'success':False,'message':'Unexpected fixture request: '+path},404)

n=0
def passed(text):
    global n;n+=1;print(f'PASS BROWSER {n}: {text}',flush=True)

def go(page,path):page.goto(base+path);expect(page.locator('#session-content')).to_be_visible(timeout=10000)
def progress(page):go(page,'/student/progress.html');expect(page.locator('#progress-content')).to_be_visible(timeout=10000)
def value(page,selector,text):expect(page.locator(selector)).to_have_text(text)
def grade(page,choice):
    go(page,'/student/exercise.html?exercise_id=3');expect(page.locator('#quiz-view')).to_be_visible();page.locator(f'input[name="selected-answer"][value="{choice}"]').check();page.locator('#next-question').click();page.locator('#prepare-answers').click();expect(page.locator('#results-view')).to_be_visible();expect(page.locator('#local-save-status')).to_contain_text('تم حفظ نتيجة التدريب محلياً')

def context(browser,profile):
    return browser.launch_persistent_context(profile,headless=True,executable_path=sys.argv[1] if len(sys.argv)>1 else None,args=['--no-sandbox'])

def page_in(ctx):
    ctx.route(base+'/**',route);p=ctx.pages[0] if ctx.pages else ctx.new_page();return p

with sync_playwright() as pw, TemporaryDirectory() as profile:
    ctx=context(pw.chromium,profile);page=page_in(ctx)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    progress(page);value(page,'#p-attempts','٠');value(page,'#p-lessons','٠ / ٢');passed('empty progress renders in real Chromium')
    go(page,'/student/lesson.html?lesson_id=1');expect(page.locator('#local-lesson-status')).to_contain_text('0 من 1');expect(page.locator('#mark-lesson-done')).to_be_hidden()
    go(page,'/student/lesson.html?lesson_id=6');expect(page.locator('#mark-lesson-done')).to_be_visible();page.locator('#mark-lesson-done').click();expect(page.locator('#local-lesson-status')).to_contain_text('الدرس منجز');progress(page);value(page,'#p-lessons','١ / ٢');value(page,'#p-opened','٢');passed('lesson visits and manual completion without exercises')
    grade(page,'B');page.get_by_role('button',name='ساعدني على فهم خطئي').click();expect(page.locator('input[name="remedial-4"][value="C"]')).to_be_visible();page.locator('input[name="remedial-4"][value="C"]').check();page.get_by_role('button',name='تحقق من إجابتي').click();expect(page.locator('#local-save-status')).to_contain_text('تم حفظ نتيجة التدريب العلاجي');progress(page);value(page,'#p-lessons','٢ / ٢');value(page,'#p-attempts','١');value(page,'#p-average','٠%');value(page,'#p-remedial','١ / ١');passed('automatic traditional and remedial writes, original score unchanged')
    grade(page,'A');progress(page);value(page,'#p-attempts','٢');value(page,'#p-average','١٠٠%');expect(page.locator('.progress-history-item')).to_have_count(2);passed('repeated attempts retained and latest score selected')
    records=page.evaluate("""async()=>{const s=window.TaizAPI.getProgressScope();return await window.TaizProgressStore.read(s)}""");raw=json.dumps(records,ensure_ascii=False);assert len(records['attempts'])==2 and len(records['remedial'])==1;assert all(word not in raw for word in ['correct_answer','selected_answer','attempt_token','question_text','full_name','password']);passed('stored records omit private answers, account names and tokens')
    ctx.close();ctx=context(pw.chromium,profile);page=page_in(ctx);progress(page);value(page,'#p-attempts','٢');value(page,'#p-remedial','١ / ١');passed('real persistent IndexedDB survives browser restart')
    other=ctx.new_page();progress(other);state['account']='b';other.evaluate("localStorage.setItem('taiz-session-change','synthetic-change-1')");expect(page.locator('#p-attempts')).to_have_text('٠',timeout=10000);progress(other);value(other,'#p-lessons','٠ / ٢');state['account']='a';other.evaluate("localStorage.setItem('taiz-session-change','synthetic-change-2')");expect(page.locator('#p-attempts')).to_have_text('٢',timeout=10000);passed('shared browser account switch clears old view and restores only correct partition')
    state['version']='9'*64;progress(page);value(page,'#p-lessons','١ / ٢');value(page,'#p-exercises','٠ / ١');value(page,'#p-attempts','٢');expect(page.locator('.progress-stale')).to_have_count(2);passed('updated exercise invalidates completion but preserves old history')
    page.set_viewport_size({'width':390,'height':844});assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');passed('mobile layout without horizontal overflow')
    # Force storage failure only in a new document; existing grading must still work.
    page.add_init_script("Object.defineProperty(window,'indexedDB',{get(){throw new Error('storage denied')}})")
    go(page,'/student/exercise.html?exercise_id=3');page.locator('input[name="selected-answer"][value="A"]').check();page.locator('#next-question').click();page.locator('#prepare-answers').click();expect(page.locator('#results-view')).to_be_visible();expect(page.locator('#local-save-status')).to_contain_text('تعذر حفظ النتيجة');passed('storage failure does not block traditional grading')
    ctx.close();assert not errors,errors
    print(f'BROWSER PROGRESS RESULT: {n}/10 PASS. Real Chromium and IndexedDB; synthetic HTTP only.')
