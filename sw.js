const C="rolls-v1",F=["./","index.html","manifest.webmanifest","icon-192.png","icon-512.png"],PH="permit-photo";
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x.indexOf("rolls-")===0).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
/* a permit's picture shared from WhatsApp: it stays on the phone, and the page opens on it */
async function share(r){let n=0;try{const f=(await r.formData()).getAll("photo").filter(x=>x&&x.size);n=f.length;if(n)await (await caches.open(PH)).put("photo",new Response(f[0],{headers:{"Content-Type":f[0].type||"image/jpeg"}}))}catch(x){n=0}return Response.redirect("./?photo="+n,303)}
self.addEventListener("fetch",e=>{
  if(e.request.method==="POST"&&/\/share$/.test(new URL(e.request.url).pathname)){e.respondWith(share(e.request));return}
  if(e.request.method!=="GET")return;
  /* the picture reader's own files: big, and a new version gets a new folder, so they are fetched once */
  if(/\/read\/\d+\//.test(e.request.url)){e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(r=>{if(r.ok){const c=r.clone();caches.open(C).then(x=>x.put(e.request,c))}return r})));return}
  /* the page itself is always asked for fresh, so an update shows at once and not after the 10 minutes GitHub lets browsers keep it */const q=e.request.mode==="navigate"?fetch(e.request.url,{cache:"no-cache"}):fetch(e.request);e.respondWith(q.then(r=>{const c=r.clone();caches.open(C).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match("index.html"))))});
