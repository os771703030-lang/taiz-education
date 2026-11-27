(() => {
  'use strict';
  const {request,message,routeForRole}=window.TaizAPI;
  const form=document.getElementById('login-form'), feedback=document.getElementById('form-message'), submit=document.getElementById('submit');
  if(new URLSearchParams(location.search).get('registered')==='1') message(feedback,'تم إنشاء الحساب بنجاح. يمكنك تسجيل الدخول الآن.',true);
  form.addEventListener('submit',async event=>{
    event.preventDefault(); if(submit.disabled)return;
    const data=Object.fromEntries(new FormData(form));
    data.role=document.body.dataset.authRole;
    if(new TextEncoder().encode(data.password).length>72){message(feedback,'كلمة المرور يجب ألا تتجاوز 72 بايت.');return;}
    submit.disabled=true;message(feedback,'');
    try {const result=await request('/api/auth/login',{method:'POST',data}); location.replace(routeForRole(result.user.role));}
    catch(error){message(feedback,error.message);}
    finally{submit.disabled=false;}
  });
})();
