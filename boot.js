window.__CC_BOOTED__=false;
window.__ccShowBootError=message=>{const box=document.getElementById('bootError');if(!box)return;box.textContent='Command Center did not start. '+message+' Check that app.js and its imported files (dates.js, research-view.js, settings-view.js, integrations-view.js, weather-view.js, recurrence.js, and storage.js) are present, then refresh. Your saved browser data has not been erased.';box.style.display='block'};
window.addEventListener('error',event=>{if(!window.__CC_BOOTED__)window.__ccShowBootError(event.message||'A startup script failed to load.')},true);
window.addEventListener('unhandledrejection',event=>{if(!window.__CC_BOOTED__)window.__ccShowBootError(String(event.reason?.message||event.reason||'A startup promise failed.'))});
window.addEventListener('load',()=>setTimeout(()=>{if(!window.__CC_BOOTED__)window.__ccShowBootError('The app script did not finish starting. If you recently updated the site, close and reopen the Home Screen app or clear its website data.')},8000));
import('./app.js').catch(error=>window.__ccShowBootError(error?.message||'The app module could not be loaded.'))
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
