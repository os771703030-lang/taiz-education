(() => {
  'use strict';
  const $=id=>document.getElementById(id), {request}=window.TaizAPI;
  const list=$('student-file-list'), note=$('file-note'), retry=$('retry-files'), refresh=$('refresh-files'), dialog=$('student-file-dialog'), media=$('file-preview-media'), previewStatus=$('file-preview-status');
  const formats={'application/pdf':'PDF','image/jpeg':'JPG','image/png':'PNG','image/webp':'WEBP','video/mp4':'MP4'};
  const isId=id=>typeof id==='string'&&/^[1-9]\d{0,19}$/.test(id)&&BigInt(id)<=18446744073709551615n;
  const fileUrl=(id,action)=>'/api/student/files/'+encodeURIComponent(id)+'/'+action;
  let lessonId=null,generation=0,loading=false,loaded=false,zoom=0,activeMedia=null;
  const levels=[100,125,150,200];
  function element(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
  function sizeText(bytes){return bytes>=1048576?(bytes/1048576).toFixed(2)+' MiB':bytes>=1024?(bytes/1024).toFixed(1)+' KiB':bytes+' B';}
  function clearMedia(){
    if(activeMedia){activeMedia.onerror=null;activeMedia.onload=null;activeMedia.onloadedmetadata=null;if(activeMedia.tagName==='VIDEO'){activeMedia.pause();activeMedia.removeAttribute('src');activeMedia.load();}else activeMedia.removeAttribute('src');activeMedia=null;}
    media.replaceChildren();media.setAttribute('aria-busy','false');previewStatus.textContent='';$('preview-download').removeAttribute('href');$('file-zoom').hidden=true;
  }
  function closePreview(){clearMedia();if(dialog.open)dialog.close();}
  dialog.addEventListener('close',()=>{if(!dialog.open)clearMedia();});
  dialog.addEventListener('cancel',e=>{e.preventDefault();closePreview();});
  $('close-file-preview').addEventListener('click',closePreview);
  function updateZoom(){if(!activeMedia||activeMedia.tagName!=='IMG')return;activeMedia.classList.remove('zoom-125','zoom-150','zoom-200');if(zoom)activeMedia.classList.add('zoom-'+levels[zoom]);$('zoom-level').textContent=levels[zoom]+'%';$('zoom-out').disabled=zoom===0;$('zoom-in').disabled=zoom===levels.length-1;}
  $('zoom-out').addEventListener('click',()=>{zoom=Math.max(0,zoom-1);updateZoom();});$('zoom-in').addEventListener('click',()=>{zoom=Math.min(levels.length-1,zoom+1);updateZoom();});
  function preview(file){
    closePreview();$('file-preview-title').textContent=file.original_name;$('preview-download').href=fileUrl(file.file_id,'download');
    const video=file.mime_type==='video/mp4';const el=element(video?'video':'img');activeMedia=el;
    media.append(el);previewStatus.textContent=video?'اضغط زر التشغيل لبدء الفيديو.':'جاري تحميل الصورة...';media.setAttribute('aria-busy',String(!video));
    el.onerror=()=>{if(activeMedia!==el)return;media.setAttribute('aria-busy','false');previewStatus.textContent='تعذر فتح الملف. قد يكون غير متاح أو أن الاتصال ضعيف. حاول إعادة فتحه أو تنزيله.';};
    if(video){el.controls=true;el.preload='none';el.playsInline=true;el.autoplay=false;el.onloadedmetadata=()=>{if(activeMedia===el)previewStatus.textContent='';};}
    else{el.alt=file.original_name;zoom=0;$('file-zoom').hidden=false;updateZoom();el.onload=()=>{if(activeMedia===el){media.setAttribute('aria-busy','false');previewStatus.textContent='';}};}
    dialog.showModal();el.src=fileUrl(file.file_id,'view');
  }
  function link(label,id,action,cls){const a=element('a',cls,label);a.href=fileUrl(id,action);a.target='_blank';a.rel='noopener noreferrer';return a;}
  function card(file){
    const kind=formats[file.mime_type], article=element('article','student-file-card'),info=element('div','student-file-info'),data=element('div');
    info.append(element('span','student-file-type',kind),data);data.append(element('h3','',file.original_name),element('p','muted small',sizeText(file.size_bytes)));article.append(info);
    const actions=element('div','student-file-actions');
    if(kind==='PDF')actions.append(link('معاينة PDF',file.file_id,'view','button secondary'));
    else{const btn=element('button','button secondary',kind==='MP4'?'تشغيل الفيديو':'معاينة الصورة');btn.type='button';btn.addEventListener('click',()=>preview(file));actions.append(btn);}
    actions.append(link('تنزيل',''+file.file_id,'download','button primary'));article.append(actions);return article;
  }
  function reset(){generation++;lessonId=null;loaded=false;loading=false;list.replaceChildren();note.textContent='';retry.hidden=true;refresh.disabled=false;list.setAttribute('aria-busy','false');closePreview();}
  function bind(id,count){reset();lessonId=id;note.textContent='افتح تبويب الملفات لاسترجاع المرفقات.';if(!count)note.textContent='لا توجد ملفات مرفقة بحسب بيانات الدرس.';}
  async function load(){
    if(!lessonId||loading||$('session-content').hidden||$('panel-files').hidden)return;
    const run=++generation,id=lessonId;loading=true;loaded=false;refresh.disabled=true;retry.hidden=true;list.replaceChildren();note.textContent='جاري استرجاع قائمة الملفات...';list.setAttribute('aria-busy','true');closePreview();
    try{
      const {data}=await request('/api/student/lessons/'+encodeURIComponent(id)+'/files');
      if(run!==generation||$('session-content').hidden)return;
      const seen=new Set();if(!Array.isArray(data)||data.some(f=>!f||!isId(f.file_id)||f.lesson_id!==id||typeof f.original_name!=='string'||!Object.hasOwn(formats,f.mime_type)||!Number.isSafeInteger(f.size_bytes)||f.size_bytes<=0||seen.has(f.file_id)||!seen.add(f.file_id)))throw new Error('بيانات المرفقات غير صالحة.');
      const frag=document.createDocumentFragment();for(const f of data)frag.append(card(f));list.replaceChildren(frag);
      const count=data.length.toLocaleString('ar');$('file-count').textContent='('+count+')';$('tab-files').textContent='الملفات ('+count+')';$('go-files').hidden=!data.length;
      note.textContent=data.length?'اختر الملف الذي تريد معاينته أو تنزيله.':'لا توجد ملفات تعليمية مرفقة.';loaded=true;
    }catch(error){if(run!==generation||$('session-content').hidden)return;if([401,403].includes(error.status)){location.replace('/auth/student-login.html');return;}note.textContent=error.status===404?'هذا الدرس أو ملفاته غير متاح حالياً.':error.message;retry.hidden=false;}
    finally{if(run===generation){loading=false;refresh.disabled=false;list.setAttribute('aria-busy','false');}}
  }
  refresh.addEventListener('click',load);retry.addEventListener('click',load);
  window.TaizStudentFiles={bind,reset,open:()=>{if(!loaded)load();},closePreview};
})();
