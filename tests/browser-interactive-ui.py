from playwright.sync_api import sync_playwright
from pathlib import Path
import os
import tempfile
from bs4 import BeautifulSoup
import json
root=Path(__file__).resolve().parents[1]/'public'
def load(page,file,original=False,query='',fixture=None):
 s=BeautifulSoup(file.read_text(),'html.parser');scripts=[]
 for link in s.find_all('link',rel='stylesheet'):
  style=s.new_tag('style');style.string=(root/link['href'].lstrip('/')).read_text();link.replace_with(style)
 for tag in s.find_all('script',src=True):
  scripts.append(tag['src']);tag.decompose()
 page.set_content(str(s));page.evaluate('''() => { for(const id of ['session-content','editor-content','preview-content','course-content','exercise-content','lesson-content','training-content','progress-content']) {const e=document.getElementById(id);if(e)e.hidden=false;} for(const id of ['session-status','editor-status','preview-status','course-status','exercise-status','lesson-status','training-status','progress-status','courses-status']) {const e=document.getElementById(id);if(e)e.hidden=true;} const n=document.getElementById('user-name');if(n)n.textContent='مستخدم تجريبي';const d=document.getElementById('user-details');if(d)d.textContent='الصف التاسع'; }''')
 if fixture:
  page.evaluate('''data=>{window.requests=[];window.TaizAPI={request:async(p,opt={})=>{requests.push([p,opt]);if(p.endsWith('/ai/generate'))return {data:data.ai||{status:'ok',simulated:true,review_required:true,content:'شرح جديد للتجربة',notes:'راجع الشرح'}};if(opt.method==='PATCH')return {data:{...data.lesson,...opt.data}};const result=data.responses[p.split('?')[0]];if(result===undefined)throw Error('Unexpected '+p);return {data:result};},message:(e,t,ok=false)=>{e.textContent=t;e.hidden=!t;e.classList.toggle('success',ok);},getProgressScope:()=>null,clearProgressScope:()=>{}}}''',fixture)
 for src in scripts:
  if src.endswith(('modern-ui.js','interactive-ui.js')) or original and src.split('/')[-1] not in ['api.js','session.js']:
   page.add_script_tag(content=(root/src.lstrip('/')).read_text().replace('location.search',json.dumps(query)))
def overflow(page):return page.evaluate('document.documentElement.scrollWidth')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox']);n=0;issues=[]
 for file in sorted(root.rglob('*.html')):
  page=b.new_page(viewport={'width':1440,'height':900});page.set_default_timeout(2500);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));load(page,file)
  for w in [320,390,768,1024,1440]:
   page.set_viewport_size({'width':w,'height':900});o=overflow(page)
   if o>w+1:issues.append((str(file.relative_to(root)),w,o))
   else:n+=1
  if errors:issues.append((str(file.relative_to(root)),errors))
  if file==root/'index.html':page.screenshot(path=str(Path(tempfile.gettempdir())/'ui91-home.png'),full_page=True)
  page.close()
 print('LAYOUT:',n,'/',5*len(list(root.rglob('*.html'))),'issues:',issues,flush=True)
 lesson={'lesson_id':'1','subject_id':'2','grade_name':'التاسع','status':'draft','title':'المعادلات الخطية','unit_name':'الجبر','lesson_date':'2026-11-27','body':'شرح المعادلات بمجهول واحد.','files_count':0,'exercises_count':0}
 fixture={'lesson':lesson,'responses':{'/api/teacher/lessons/1':lesson,'/api/teacher/courses/details':{'subject_id':'2','grade_name':'التاسع','subject_name':'الرياضيات'},'/api/teacher/lessons/1/files':[],'/api/teacher/lessons/1/exercises':[],'/api/teacher/lessons/1/readiness':{'status':'draft','ready':True,'grade_name':'التاسع','checks':{'basic_data_valid':True,'has_content':True,'exercises_valid':True,'questions_valid':True,'files_valid':True},'counts':{'files':0,'exercises':0,'questions':0},'issues':[]}}}
 for w in [320,768,1440]:
  page=b.new_page(viewport={'width':w,'height':900});page.set_default_timeout(3500);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));load(page,root/'teacher/lesson-editor.html',True,'?lesson_id=1',fixture)
  page.get_by_role('tab',name='المحتوى').click();page.locator('#lesson-body').fill('نص جديد');page.get_by_role('tab',name='الملفات').click();page.get_by_role('tab',name='المحتوى').click();assert page.locator('#lesson-body').input_value()=='نص جديد'
  page.locator('#save-lesson').click();page.wait_for_function("document.querySelector('#editor-message').textContent.includes('تم حفظ')")
  page.get_by_role('button',name='فتح المساعد').click();assert page.locator('#ui-ai-drawer').is_visible();assert overflow(page)<=w+1
  page.get_by_role('button',name='تبسيط الشرح',exact=True).click();page.get_by_role('button',name='توليد مقترح').click();page.get_by_text('المحتوى المقترح — قابل للتعديل').wait_for();page.locator('#teacher-ai-panel input[type=checkbox]').check();page.get_by_role('button',name='إدراج في محرر الدرس (دون حفظ)').click();assert page.locator('#lesson-body').input_value()=='شرح جديد للتجربة'
  if w==1440:page.screenshot(path=str(Path(tempfile.gettempdir())/'ui91-teacher.png'))
  page.get_by_role('button',name='إغلاق',exact=True).click();assert not page.locator('#ui-ai-drawer').is_visible();page.get_by_role('tab',name='الملفات').click();page.get_by_role('button',name='إضافة ملفات',exact=True).click();assert page.locator('dialog.ix-upload').is_visible();page.locator('#file-input').set_input_files({'name':'sample.pdf','mimeType':'application/pdf','buffer':b'%PDF-1.4 test'});assert not page.locator('#upload-files').is_disabled();page.locator('dialog.ix-upload').get_by_role('button',name='إغلاق').click();assert not page.locator('dialog.ix-upload').is_visible();page.get_by_role('tab',name='التدريبات').click();page.locator('#add-exercise').click();assert page.locator('#exercise-dialog').is_visible();page.locator('#cancel-exercise').click();assert not page.locator('#exercise-dialog').is_visible()
  page.get_by_role('tab',name='البيانات الأساسية').click();page.locator('#lesson-title').fill('');page.get_by_role('tab',name='المحتوى').click();page.locator('#save-lesson').click();assert page.locator('#lesson-title').is_visible();assert not errors,errors
  print('TEACHER EDITOR:',w,'PASS tabs, persistence, save, AI proposal, native modal, invalid field',flush=True);page.close()
 # Real student UI scripts with mocked server and no persisted account scope.
 from datetime import datetime, timezone, timedelta
 q={'question_id':'5','question_type':'multiple_choice','question_text':'ما قيمة المجهول؟','sort_order':1,'options':[{'id':'A','text':'أربعة'},{'id':'B','text':'ستة'}]}
 training={'exercise_id':'44','lesson_id':'1','title':'تدريب المعادلات','lesson_title':'المعادلات الخطية','exercise_version':'a'*64,'questions_count':1,'questions':[q]}
 grade={'exercise_id':'44','lesson_id':'1','title':training['title'],'total_questions':1,'correct_count':0,'incorrect_count':1,'percentage':0,'results':[{'question_id':'5','question_text':q['question_text'],'selected_answer':'B','selected_answer_text':'ستة','correct_answer':'A','correct_answer_text':'أربعة','is_correct':False,'explanation':'اقسم الطرفين على المعامل.','concept':'عزل المجهول'}],'attempt':{'token':'a'*64+'.'+'b'*64,'expires_at':(datetime.now(timezone.utc)+timedelta(minutes=30)).isoformat()}}
 remedial={'status':'ok','remediation_id':'c'*64,'cached':False,'simulated':True,'analysis':{'possible_reason':'ربما حدث خلط في عملية القسمة.','target_concept':'عزل المجهول'},'learning':{'explanation':'اقسم الطرفين على معامل المجهول.','example':'في المعادلة 2x=8، يكون المجهول 4.'},'remedial_question':{'question_text':'ما قيمة x إذا كان 3x=9؟','question_type':'multiple_choice','options':[{'id':i,'text':t} for i,t in zip('ABCD',['1','3','6','9'])],'hint':'راجع القسمة على المعامل.'}}
 rgrade={'remediation_id':'c'*64,'selected_answer':'B','correct_answer':'B','is_correct':True,'explanation':'نقسم 9 على 3.','simulated':True}
 for w in [320,1440]:
  page=b.new_page(viewport={'width':w,'height':900});page.set_default_timeout(3500);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));load(page,root/'student/exercise.html',True,'?exercise_id=44',{'responses':{'/api/student/exercises/44':training,'/api/student/exercises/44/submit':grade,'/api/student/exercises/44/remediate':remedial,'/api/student/exercises/44/remediate/submit':rgrade}})
  page.locator('#option-list input[value=B]').check();page.locator('#next-question').click();page.locator('#prepare-answers').click();page.get_by_role('button',name='ساعدني على فهم خطئي').click();page.get_by_role('button',name='تعلم الطريقة').click();page.locator('dialog.ix-remedial').get_by_role('button',name='إغلاق').click();page.get_by_role('button',name='متابعة المعالجة الذكية').click();assert page.get_by_role('button',name='جرب بنفسك').is_visible();page.get_by_role('button',name='جرب بنفسك').click();
  if w==320:page.wait_for_timeout(350);page.screenshot(path=str(Path(tempfile.gettempdir())/'ui91-student.png'))
  page.locator('.remedial-quiz input[value=B]').check();page.get_by_role('button',name='تحقق من إجابتي').click();page.get_by_text('أحسنت! إجابة صحيحة.').wait_for();page.get_by_role('button',name='العودة إلى نتيجتي').click();page.get_by_role('button',name='عرض نتيجة التدريب العلاجي').click();page.get_by_text('أحسنت! إجابة صحيحة.').wait_for();assert page.evaluate("requests.filter(x=>x[0].endsWith('/remediate')).length")==1;assert overflow(page)<=w+1;assert not errors,errors
  print('STUDENT EXERCISE:',w,'PASS original grade, AI, remedial grade',flush=True);page.close()
 # Question editor: verify a modal can open above the AI dialog on small screens.
 e={'exercise_id':'44','lesson_id':'1','subject_id':'2','grade_name':'التاسع','title':'تدريب المعادلات','lesson_title':'المعادلات الخطية','questions_count':0,'status':'draft','lesson_status':'draft'}
 question={**q,'correct_answer':'A','explanation':'تفسير السؤال','concept':'مفهوم'}
 for w in [320,1440]:
  page=b.new_page(viewport={'width':w,'height':900});page.set_default_timeout(3500);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));load(page,root/'teacher/exercise-editor.html',True,'?exercise_id=44',{'ai':{'status':'ok','simulated':True,'review_required':True,'questions':[question,{**question,'question_text':'سؤال ثان للتجربة'}]},'responses':{'/api/teacher/exercises/44':e,'/api/teacher/courses/details':{'subject_id':'2','subject_name':'الرياضيات','grade_name':'التاسع'},'/api/teacher/exercises/44/questions':[]}})
  page.get_by_role('button',name='فتح المساعد').click();page.get_by_role('button',name='توليد مقترح').click();page.locator('.ix-review-nav').get_by_role('button',name='التالي').click();assert page.get_by_text('2. سؤال ثان للتجربة').is_visible();page.locator('.ix-review-nav').get_by_role('button',name='السابق').click();page.locator('.teacher-ai-question:visible input[type=checkbox]').check();page.get_by_role('button',name='فتح السؤال للتعديل والحفظ').click();assert page.locator('#question-dialog').is_visible();assert page.locator('#question-text').input_value()==q['question_text'];assert overflow(page)<=w+1;page.locator('#cancel-question').click();page.get_by_role('button',name='إغلاق',exact=True).click();assert not errors,errors
  print('TEACHER QUESTION:',w,'PASS AI to native question editor',flush=True);page.close()
 # Course page: test quick modal and original menu actions with mocked API.
 page=b.new_page(viewport={'width':390,'height':850});page.set_default_timeout(3500);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));load(page,root/'teacher/course.html',True,'?grade_name=التاسع&subject_id=2',{'responses':{'/api/teacher/courses/details':{'grade_name':'التاسع','subject_name':'الرياضيات'},'/api/teacher/lessons':[lesson]}})
 page.wait_for_selector('#lessons-list .lesson-card');page.locator('#new-lesson').evaluate("a=>a.href='http://localhost:3000/teacher/lesson-editor.html?grade_name=التاسع&subject_id=2'");page.locator('#new-lesson').click();page.locator('dialog.ix-quick').wait_for();page.locator('dialog.ix-quick input').first.fill('درس تجريبي');page.locator('dialog.ix-quick').get_by_role('button',name='إغلاق').click();page.locator('dialog.ix-quick').wait_for(state='detached');page.locator('#lessons-list summary').click();page.locator('#lessons-list').get_by_role('button',name='حذف').click();assert page.locator('#delete-dialog').is_visible();page.locator('#cancel-delete').click();assert not errors,errors;print('COURSE: PASS quick-create modal, overflow, original deletion confirmation',flush=True);page.close()
 # Test new native confirmation without performing a deletion.
 page=b.new_page(viewport={'width':320,'height':800});load(page,root/'teacher/course.html');page.evaluate("window.answer=null;void TaizInteractive.confirmAction('تأكيد تجريبي').then(v=>window.answer=v)");page.locator('dialog.ix-confirm').get_by_role('button',name='إلغاء').click();page.wait_for_function('window.answer===false');page.evaluate("window.answer=null;void TaizInteractive.confirmAction('تأكيد تجريبي').then(v=>window.answer=v)");page.locator('dialog.ix-confirm').get_by_role('button',name='تأكيد الحذف').click();page.wait_for_function('window.answer===true');print('CONFIRM: PASS cancel/accept native dialogs',flush=True);page.close()
 b.close()
