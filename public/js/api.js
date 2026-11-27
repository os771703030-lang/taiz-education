(() => {
  'use strict';
  let progressScope=null;
  const scopePattern=/^[a-f0-9]{64}$/;
  function clearProgressScope(){progressScope=null;}
  function notifySessionChange(){try{localStorage.setItem('taiz-session-change',Date.now()+':'+Math.random());}catch(_){/* storage may be unavailable */}}
  function sessionChanged(){clearProgressScope();window.dispatchEvent(new Event('taiz-session-changed'));const e=new Error('تغير الحساب. أعد فتح الصفحة.');e.status=409;e.code='SESSION_CHANGED';throw e;}
  async function request(path, options = {}) {
    const { method = 'GET', data, timeoutMs = 20000 } = options;
    if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 120000) throw new Error('مهلة الاتصال غير صالحة.');
    const init = { method, credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(timeoutMs) };
    const scoped=path==='/api/auth/me'||path.startsWith('/api/student/'), expected=scoped?progressScope:null;
    if(expected)init.headers['X-Taiz-Progress-Scope']=expected;
    if (data !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(data); }
    let response;
    try { response = await fetch(path, init); } catch { const error = new Error('تعذر الاتصال بالخادم. تحقق من الاتصال وحاول مجدداً.'); if (init.signal.aborted) error.code = 'CLIENT_TIMEOUT'; throw error; }
    let payload;
    try { payload = await response.json(); } catch { const error = new Error('استجابة غير متوقعة من الخادم.'); if (init.signal.aborted) error.code = 'CLIENT_TIMEOUT'; throw error; }
    const returned=response.headers?.get('X-Taiz-Progress-Scope');
    if(scoped&&expected&&(progressScope!==expected||payload.code==='SESSION_CHANGED'||(response.ok&&returned!==expected)))sessionChanged();
    if(response.ok&&payload.success!==false&&path==='/api/auth/me')progressScope=payload.user?.role==='student'&&scopePattern.test(returned||'')?returned:null;
    if(response.ok&&payload.success!==false&&['/api/auth/login','/api/auth/logout'].includes(path)){clearProgressScope();notifySessionChange();}
    if (!response.ok || payload.success === false) {
      const error = new Error(payload.message || 'تعذر تنفيذ الطلب. حاول مجدداً.');
      error.status = response.status; if (typeof payload.code === 'string' && /^[A-Z_]{1,64}$/.test(payload.code)) error.code = payload.code; error.details = Array.isArray(payload.errors) ? payload.errors : []; throw error;
    }
    return payload;
  }
  function message(element, value, success = false) { element.textContent = value; element.classList.toggle('success', success); element.hidden = !value; }
  function routeForRole(role) { if (role === 'student') return '/student/'; if (role === 'teacher') return '/teacher/'; throw new Error('نوع الحساب غير معروف.'); }
  window.TaizAPI = { request, message, routeForRole, getProgressScope:()=>progressScope, clearProgressScope };
})();
