const CACHE='command-center-v18';
const ROOT=new URL('./',self.registration.scope);
const ASSETS=['','index.html','styles.css','app.js','manifest.webmanifest','icon.svg','icon-180.png','icon-192.png','icon-512.png','osu-mark-reference.png','campus-photo.jpg'].map(p=>new URL(p,ROOT).href);
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{let client=list.find(c=>c.url.startsWith(ROOT.href));if(client)return client.focus();return clients.openWindow(ROOT.href)}))});
self.addEventListener('fetch',event=>{const req=event.request,url=new URL(req.url);if(req.method!=='GET'||url.origin!==location.origin||!url.href.startsWith(ROOT.href))return;event.respondWith(fetch(req).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(req,copy))}return response}).catch(()=>caches.match(req).then(response=>response||((req.mode==='navigate')?caches.match(new URL('index.html',ROOT).href):undefined))))});
