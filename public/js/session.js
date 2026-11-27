(() => {
  'use strict';
  const {request,message,routeForRole}=window.TaizAPI;
  const $=id=>document.getElementById(id), content=$('session-content'), status=$('session-status'), retry=$('retry-session'), logout=$('logout');
  const expected=document.querySelector('[data-role]').dataset.role;
  let checking=false;
  async function verify(){
    if(checking)return;checking=true;content.hidden=true;status.hidden=false;retry.hidden=true;status.textContent='جاري التحقق من تسجيل الدخول...';
    try{const {user}=await request('/api/auth/me');if(user.role!==expected){location.replace(routeForRole(user.role));return;}
      $('user-name').textContent=user.full_name||user.username;
      $('user-details').textContent=expected==='student'?[user.grade_name,user.section_name?'الشعبة '+user.section_name:''].filter(Boolean).join(' · '):'حساب معلم';
      status.hidden=true;content.hidden=false;
    }catch(error){if(error.status===401||error.status===403){location.replace('/auth/'+expected+'-login.html');return;}status.textContent=error.message;retry.hidden=false;}
    finally{checking=false;}
  }
  retry.addEventListener('click',verify);
  logout.addEventListener('click',async()=>{logout.disabled=true;message($('logout-message'),'');try{await request('/api/auth/logout',{method:'POST',data:{}});content.hidden=true;location.replace('/auth/'+expected+'-login.html');}catch(error){message($('logout-message'),error.message);logout.disabled=false;}});
  // Other tabs share the authentication cookie, not the current page's data.
  function invalidate(){content.hidden=true;window.TaizAPI.clearProgressScope();location.reload();}
  window.addEventListener('taiz-session-changed',invalidate);
  window.addEventListener('storage',e=>{if(e.key==='taiz-session-change')invalidate();});
  window.addEventListener('pagehide',()=>{content.hidden=true;window.TaizAPI.clearProgressScope();});
  document.addEventListener('visibilitychange',async()=>{
    if(document.hidden||content.hidden||checking)return;
    try{const {user}=await request('/api/auth/me');if(user.role!==expected)invalidate();}
    catch(e){if([401,403].includes(e.status)){content.hidden=true;location.replace('/auth/'+expected+'-login.html');}}
  });
  window.addEventListener('pageshow',()=>verify());
})();
