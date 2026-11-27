/* Presentation only: no network calls, no new storage and no change to existing application events. */
(() => {
 'use strict';
 const $=id=>document.getElementById(id), make=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
 const button=(text,cls,fn)=>{const b=make('button',text,cls);b.type='button';if(fn)b.addEventListener('click',fn);return b;};
 const paths={home:['M3 10 12 3l9 7v10H3z','M9 20v-7h6v7'],courses:['M4 4h6v16H4z','M14 4h6v16h-6z','M6 8h2m8 0h2'],progress:['M3 3v18h18','M7 16v-4m5 4V8m5 8V5'],account:['M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0','M4 21v-2a8 8 0 0 1 16 0v2'],logout:['M10 4H4v16h6','M9 12h12m-4-4 4 4-4 4'],menu:['M4 5h16M4 12h16M4 19h16'],spark:['M12 2l2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8z']};
 function icon(name){const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('class','ui-nav-icon');s.setAttribute('aria-hidden','true');for(const d of paths[name]||[]){const p=document.createElementNS(s.namespaceURI,'path');p.setAttribute('d',d);s.append(p);}return s;}
 const sidebar=document.querySelector('.student-sidebar,.sidebar');
 if(sidebar){const nav=sidebar.querySelector('nav');nav.id=nav.id||'ui-main-nav';const links=[...nav.querySelectorAll('a,button')];
  for(const a of links){const label=a.textContent.trim();const kind=a.id==='logout'?'logout':label==='تقدمي'?'progress':label==='حسابي'?'account':label==='مقرراتي'?'courses':'home';a.dataset.uiNav=kind;a.setAttribute('aria-label',label);a.title=label;a.replaceChildren(icon(kind),make('span',label,'ui-nav-label'));}
  let heading=sidebar.querySelector('.sidebar-head');if(!heading){heading=make('div',undefined,'ui-nav-heading');const title=sidebar.querySelector('.sidebar-title');if(title){title.before(heading);heading.append(title);}else sidebar.prepend(heading);}else heading.classList.add('ui-nav-heading');
  const toggle=button(undefined,'ui-collapse',()=>{const collapsed=document.body.classList.toggle('ui-collapsed');toggle.setAttribute('aria-expanded',String(!collapsed));toggle.title=collapsed?'توسيع القائمة':'طي القائمة';toggle.setAttribute('aria-label',toggle.title);});toggle.append(icon('menu'));toggle.setAttribute('aria-controls',nav.id);toggle.setAttribute('aria-expanded','true');toggle.title='طي القائمة';toggle.setAttribute('aria-label',toggle.title);heading.append(toggle);
  function active(){const path=location.pathname,hash=location.hash;let kind=path.includes('progress.html')?'progress':/\/(student|teacher)\/(?:index\.html)?$/.test(path)?hash==='#account'?'account':hash==='#courses-heading'?'courses':'home':'courses';for(const a of links){if(a.dataset.uiNav===kind)a.setAttribute('aria-current',kind==='home'||kind==='progress'?'page':'location');else a.removeAttribute('aria-current');}}
  active();window.addEventListener('hashchange',active);
 }
 for(const group of document.querySelectorAll('[data-ui-tabs]')){
  const key=group.dataset.uiTabs,panes=[...group.parentElement.querySelectorAll('[data-ui-pane]')].filter(p=>p.dataset.uiPane===key);if(!panes.length)continue;
  group.setAttribute('role','tablist');const tabs=[];
  function select(i,focus=false){panes.forEach((p,j)=>{p.hidden=i!==j;tabs[j].setAttribute('aria-selected',String(i===j));tabs[j].tabIndex=i===j?0:-1;});if(focus)tabs[i].focus();}
  panes.forEach((pane,i)=>{const b=button(pane.dataset.uiLabel,'',()=>select(i));b.id=pane.id+'-tab';b.setAttribute('role','tab');b.setAttribute('aria-controls',pane.id);pane.setAttribute('role','tabpanel');pane.setAttribute('aria-labelledby',b.id);pane.tabIndex=0;group.append(b);tabs.push(b);b.addEventListener('keydown',e=>{let j;if(e.key==='ArrowLeft')j=(i+1)%tabs.length;else if(e.key==='ArrowRight')j=(i+tabs.length-1)%tabs.length;else if(e.key==='Home')j=0;else if(e.key==='End')j=tabs.length-1;else return;e.preventDefault();select(j,true);});});select(0);
  // Show the correct pane before native constraint validation focuses a required field.
  group.parentElement.addEventListener('invalid',e=>{const i=panes.findIndex(p=>p.contains(e.target));if(i>=0)select(i);},true);
 }
 const ai=$('teacher-ai-panel');
 if(ai){const launch=make('div',undefined,'ui-ai-launch'),caption=make('p','مساعد الذكاء الاصطناعي'),drawer=make('dialog',undefined,'ui-ai-drawer'),head=make('div',undefined,'ui-ai-close'),title=make('span','مساحة المساعد الذكي');drawer.id='ui-ai-drawer';drawer.setAttribute('aria-label','مساحة المساعد الذكي');drawer.hidden=true;launch.hidden=ai.hidden;
  const trigger=button('فتح المساعد','button primary',()=>open(!drawer.classList.contains('ui-open')));trigger.prepend(icon('spark'));trigger.setAttribute('aria-controls',drawer.id);trigger.setAttribute('aria-expanded','false');
  const close=button('إغلاق','button secondary',()=>open(false,true));head.append(title,close);launch.append(caption,trigger);ai.before(launch,drawer);drawer.append(head,ai);
  const narrow=window.matchMedia('(max-width:1099px)');
  function open(show,restore=false){if(show&&ai.hidden)return;if(show){drawer.hidden=false;drawer.classList.add('ui-open');if(!drawer.open){if(narrow.matches)drawer.showModal();else drawer.show();}document.body.classList.add('ui-ai-active');trigger.setAttribute('aria-expanded','true');close.focus();}else{if(drawer.open)drawer.close();drawer.hidden=true;drawer.classList.remove('ui-open');document.body.classList.remove('ui-ai-active');trigger.setAttribute('aria-expanded','false');if(restore&&trigger.getClientRects().length)trigger.focus();}}
  narrow.addEventListener('change',()=>{if(drawer.open)open(false,true);});
  drawer.addEventListener('cancel',e=>{e.preventDefault();open(false,true);});
  function sync(){launch.hidden=ai.hidden;if(ai.hidden)open(false);}
  new MutationObserver(sync).observe(ai,{attributes:true,attributeFilter:['hidden']});sync();
  drawer.addEventListener('keydown',e=>{if(e.key==='Escape'&&!narrow.matches&&!Array.from(document.querySelectorAll('dialog[open]')).some(d=>d!==drawer)){e.preventDefault();open(false,true);}});
  // Keep the AI panel in the original form and never reparent generated fields or remove a running request.
  const pane=launch.closest('[data-ui-pane]');if(pane)new MutationObserver(()=>{if(pane.hidden)open(false);}).observe(pane,{attributes:true,attributeFilter:['hidden']});
  const session=$('session-content');if(session)new MutationObserver(()=>{if(session.hidden)open(false);}).observe(session,{attributes:true,attributeFilter:['hidden']});
 }
 const norm=value=>value.normalize('NFKC').replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[أإآ]/g,'ا').toLocaleLowerCase('ar').trim();
 function listTools(id,label,filterStatus=false,limit=12){const list=$(id);if(!list)return;const tools=make('div',undefined,'ui-search'),input=make('input');input.type='search';input.placeholder=label;input.setAttribute('aria-label',label);input.autocomplete='off';const count=make('span','', 'ui-count');count.setAttribute('role','status');tools.append(input);let state=null;if(filterStatus){state=make('select');state.setAttribute('aria-label','حالة الدرس');for(const [v,t] of [['','كل الحالات'],['published','منشور'],['draft','مسودة']]){const o=make('option',t);o.value=v;state.append(o);}tools.append(state);}tools.append(count);list.before(tools);const paging=make('div',undefined,'ui-pagination'),prev=button('السابق','button secondary',()=>{page--;render();}),next=button('التالي','button secondary',()=>{page++;render();}),pageLabel=make('span','', 'small muted');pageLabel.setAttribute('role','status');paging.append(prev,pageLabel,next);list.after(paging);let page=0;
  function render(){const query=norm(input.value),items=[...list.children].filter(x=>!x.classList.contains('add-card'));const matches=items.filter(x=>(!query||norm(x.textContent).includes(query))&&(!state?.value||x.querySelector('.lesson-state')?.classList.contains(state.value)));let pages=Math.max(1,Math.ceil(matches.length/limit));page=Math.max(0,Math.min(page,pages-1));const visible=new Set(matches.slice(page*limit,(page+1)*limit));for(const x of items){x.classList.toggle('ui-filtered',!visible.has(x));if(query&&visible.has(x)&&x.tagName==='DETAILS')x.open=true;}count.textContent=matches.length+' من '+items.length;pageLabel.textContent='صفحة '+(page+1)+' من '+pages;prev.disabled=page===0;next.disabled=page===pages-1;paging.hidden=pages===1;tools.hidden=items.length===0;}
  function reset(){page=0;render();}input.addEventListener('input',reset);state?.addEventListener('change',reset);new MutationObserver(render).observe(list,{childList:true});render();
 }
 listTools('courses-list','ابحث عن مقرر');listTools('lessons-list','ابحث عن درس أو وحدة',true,8);listTools('units-list','ابحث عن وحدة أو درس',false,8);listTools('questions-list','ابحث عن سؤال',false,6);
 // A brief visual confirmation complements existing accessible inline status messages.
 let timer;const toast=make('div',undefined,'ui-toast');toast.hidden=true;toast.setAttribute('aria-hidden','true');document.body.append(toast);const seen=new WeakMap();
 function checkMessages(){for(const m of document.querySelectorAll('.message.success:not([hidden])')){const t=m.textContent.trim();if(!t||!m.getClientRects().length||m.closest('dialog[open]'))continue;if(seen.get(m)===t)continue;seen.set(m,t);toast.textContent=t;toast.hidden=false;clearTimeout(timer);timer=setTimeout(()=>{toast.hidden=true;},3500);}}
 new MutationObserver(records=>{if(records.some(r=>r.target!==toast&&!toast.contains(r.target)))checkMessages();}).observe(document.querySelector('main'),{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','class']});
})();
