/* App files: newest first, saved copy when offline. Photos, fonts and the pose tracker: saved after first use. */
const SHELL_CACHE='tempo-shell-v8',MEDIA='tempo-media-v1';
const SHELL=['./','./index.html','./styles.css','./icons.js','./engine.js','./fonts/inter.woff2','./fonts/archivo.woff2','./tracker.js','./app.js','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png','./icon-maskable-512.png','./exercises.json'];
const KEEP=['cdn.jsdelivr.net','huggingface.co','raw.githubusercontent.com'];
self.addEventListener('install',e=>e.waitUntil(caches.open(SHELL_CACHE).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('tempo-')&&x!==SHELL_CACHE&&x!==MEDIA).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
const put=(name,req,res)=>{if(res&&(res.ok||res.type==='opaque')){const copy=res.clone();caches.open(name).then(c=>c.put(req,copy)).catch(()=>{})}return res};
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;const url=new URL(e.request.url),mine=url.origin===location.origin;
  if(!mine&&!KEEP.includes(url.hostname))return;
  if(!mine||url.pathname.includes('/photos/')||url.pathname.endsWith('exercises.json')){e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request).then(r=>put(MEDIA,e.request,r))));return}
  e.respondWith(fetch(e.request).then(r=>put(SHELL_CACHE,e.request,r)).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(hit=>hit||(e.request.mode==='navigate'?caches.match('./index.html'):Response.error()))));
});
