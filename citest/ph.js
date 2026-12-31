const http=require('http'),fs=require('fs'),path=require('path'),pp=require('puppeteer-core');let bad=0;const ok=(c,m,x)=>{console.log((c?'ok   ':'FAIL ')+m+(x!==undefined?'  '+(typeof x==='string'?x:JSON.stringify(x)):''));if(!c)bad++};
const root=path.resolve(__dirname,'..'),T={'.html':'text/html','.js':'text/javascript','.webmanifest':'application/manifest+json','.png':'image/png','.gz':'application/gzip','.jpg':'image/jpeg'};let up=true,hits=[];
http.createServer((q,r)=>{if(!up){q.socket.destroy();return}const u=new URL(q.url,'http://x');hits.push(q.method+' '+u.pathname);let f=u.pathname.replace(/^\/rolls-scanner\//,'')||'index.html';f=path.join(root,f);if(q.method!=='GET'||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return}r.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)}).listen(8099);
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),U='http://localhost:8099/rolls-scanner/';
(async()=>{
 fs.mkdirSync('shots',{recursive:true});
 const b=await pp.launch({executablePath:process.env.CH||'/usr/bin/google-chrome',headless:true,protocolTimeout:40000,args:['--no-sandbox']}),p=await b.newPage();console.log(await b.version());
 await p.setViewport({width:393,height:780,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 const errs=[];p.on('pageerror',e=>errs.push('page '+e.message));p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED|ERR_CONNECTION|favicon/.test(m.text()))errs.push('console '+m.text())});
 const shot=n=>p.screenshot({path:'shots/'+n+'.png'}),ev=(f,...a)=>p.evaluate(f,...a);
 await p.goto(U);await sleep(1500);await ev(()=>navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready).then(()=>1));await p.reload();await sleep(1200);ok(await ev(()=>!!navigator.serviceWorker.controller),'service worker holds the page');
 const enter=()=>ev(()=>{document.getElementById('wh_demo').click();wh.bio=false;wp.open=true;whSave()});await enter();await sleep(800);
 await ev(()=>{whGo('in');wsGo('new')});await sleep(700);ok(await ev(()=>!document.getElementById('p_in').hidden&&!!document.getElementById('wf_ph')),'new permit is open, with the picture button');await shot('1-form');
 // the picture button
 const [ch]=await Promise.all([p.waitForFileChooser(),p.tap('#wf_ph')]);await ch.accept([path.join(__dirname,'permit.jpg')]);let t=Date.now();
 await sleep(400);ok(await ev(()=>PH.on()),'picture shows');await shot('2-reading');
 const done=async()=>{for(let i=0;i<450;i++){const s=await ev(()=>PH.say);if(s&&!/عم اقرا/.test(s))return s;await sleep(200)}return 'timeout'};
 const say=await done();console.log('read in',Date.now()-t,'ms:',say);const r=await ev(()=>({pn:pf.pn,dy:pf.dy,w:pf.w,rows:pf.rows.map(r=>[r.c,r.n,r.g,JSON.stringify(r.q)])}));
 ok(r.pn==='1907'&&r.w===2&&r.rows.length===2&&r.rows[0].slice(0,3).join()==='75,30,612.34'&&r.rows[1].slice(0,3).join()==='817,12,254.06','read right in the browser',r);await sleep(300);await shot('3-filled');
 ok(await ev(()=>document.documentElement.scrollWidth<=innerWidth),'nothing wider than the screen');
 // stays above while he scrolls down, and nothing of the form hides under it
 await ev(()=>window.scrollTo(0,600));await sleep(300);const y=await ev(()=>{const a=document.getElementById('ph').getBoundingClientRect(),h=document.querySelector('.top').getBoundingClientRect();return [a.top,a.bottom,h.bottom,innerHeight,scrollY]});ok(y[0]>=y[2]-2&&y[0]<=y[2]+2&&y[1]<y[3]*.62,'picture stays on top while scrolling',y);await shot('4-scrolled');
 // a box: pad below, picture above, the box between them
 await ev(()=>window.scrollTo(0,0));await sleep(200);await ev(()=>window.scrollBy(0,pfBox(1,'raw').getBoundingClientRect().top-phFoot()-40));await p.tap('[data-r="1"][data-k="raw"]');await sleep(700);
 const z=await ev(()=>{const a=pfBox(1,'raw').getBoundingClientRect(),i=document.getElementById('ph').getBoundingClientRect(),k=document.getElementById('pc').getBoundingClientRect();return {pic:[i.top,i.bottom],box:[a.top,a.bottom],pad:[k.top,k.bottom],h:innerHeight,ty:document.body.className}});ok(z.box[0]>=z.pic[1]&&z.box[1]<=z.pad[0],'the box shows between the picture and the pad',z);await shot('5-typing');
 for(const k of ['2','8','0'])await p.tap('#pc_k [data-p="'+k+'"]');ok(await ev(()=>pf.rows[1].raw)==='280','pad types with the picture open');
 // two fingers
 const c=await p.createCDPSession(),R=await ev(()=>{const a=document.getElementById('ph_v').getBoundingClientRect();return [a.left+a.width/2,a.top+a.height/2]}),s0=await ev(()=>[PH.s,PH.x,PH.y]);const F=d=>[{x:R[0]-d,y:R[1],id:1},{x:R[0]+d,y:R[1],id:2}];
 await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:F(25)});for(let d=30;d<=90;d+=10){await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:F(d)});await sleep(30)}await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await sleep(200);
 const s1=await ev(()=>[PH.s,PH.x,PH.y,visualViewport.scale]);ok(s1[0]>s0[0]*1.8&&Math.abs(s1[3]-1)<.01,'two fingers zoom the picture, not the page',[s0,s1]);await shot('6-zoomed');
 await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:R[0],y:R[1],id:1}]});for(let d=10;d<=60;d+=10){await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:R[0]-d,y:R[1]-d/2,id:1}]});await sleep(30)}await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await sleep(200);const s2=await ev(()=>[PH.s,PH.x,PH.y,scrollY]);ok(s2[0]===s1[0]&&(Math.abs(s2[1]-s1[1])>20||Math.abs(s2[2]-s1[2])>10),'one finger moves it',s2);
 ok(await ev(()=>pc.el===pfBox(1,'raw')),'the pad is still on the same box');
 // split
 await ev(()=>pcShut());await sleep(300);await ev(()=>window.scrollBy(0,document.querySelector('[data-sp="0"]').getBoundingClientRect().top-phFoot()-40));await p.tap('[data-sp="0"]');await sleep(700);await ev(()=>{const e=pfBox(1,'g');e.focus()});await sleep(400);for(const k of ['2','0','0'])await p.tap('#pc_k [data-p="'+k+'"]');await sleep(200);ok(await ev(()=>pf.rows.length===3&&pf.rows[0].g==='412.34'&&pf.rows[1].g==='200'),'split: the rest stays on the first line',await ev(()=>pf.rows.map(r=>r.g)));await shot('7-split');
 // reload keeps both and doesn't read again
 await p.reload();await sleep(1500);await ev(()=>{wp.open=true;whGo('in');wsGo('new')});await sleep(700);ok(await ev(()=>PH.on()&&pf.rows.length===3&&pf.pn==='1907'&&!PH.job),'kept after a reload');
 // shared from another app: the form the phone posts, over a permit in the middle
 const post=async()=>{await ev(()=>{const f=document.createElement('form');f.method='POST';f.enctype='multipart/form-data';f.action='./share';const i=document.createElement('input');i.type='file';i.name='photo';i.id='zz';f.appendChild(i);document.body.appendChild(f)});const h=await p.$('#zz');await h.uploadFile(path.join(__dirname,'permit.jpg'));await Promise.all([p.waitForNavigation(),ev(()=>document.getElementById('zz').form.submit())]);await sleep(1500)};
 await post();ok(await ev(()=>location.search===''&&!document.getElementById('whm').hidden),'shared over an open permit: he is asked',await ev(()=>document.getElementById('whm').textContent));await shot('8-asked');
 await ev(()=>{[...document.querySelectorAll('#whmb button')].find(b=>/لإذن جديد/.test(b.textContent)).click()});console.log(await done());ok(await ev(()=>pf.pn==='1907'&&pf.rows.length===2&&whPage==='in'),'shared picture is read into a new permit');
 // shared while وارد is locked by the fingerprint: nothing shows until it opens, then the picture is on the stickers
 await ev(()=>{phDrop();pf=pfNew();pfKeep();wh.bio=true;whSave()});await post();ok(await ev(()=>!document.getElementById('wl').hidden&&!document.getElementById('ph').getBoundingClientRect().height),'locked: no picture');console.log(await done());await sleep(300);await shot('91-locked');await p.tap('#wl_skip');await sleep(700);
 const L=await ev(()=>({on:PH.on(),pn:pf.pn,n:pf.rows.length,s:PH.s*PH.w,y:PH.y,W:innerWidth}));ok(L.on&&L.pn==='1907'&&L.n===2&&L.s>=L.W-1&&L.y<-50,'after the fingerprint: picture on the stickers, boxes filled',L);await shot('92-unlocked');
 // paste
 await b.defaultBrowserContext().overridePermissions('http://localhost:8099',['clipboard-read','clipboard-write','clipboard-sanitized-write']);await ev(()=>navigator.clipboard.writeText('٢٨٠٫٥ كيلو'));await ev(()=>window.scrollBy(0,pfBox(0,'raw').getBoundingClientRect().top-phFoot()-40));await p.tap('[data-r="0"][data-k="raw"]');await sleep(500);await p.tap('#pc_v');await sleep(400);ok(await ev(()=>pf.rows[0].raw==='280.5'&&pc.el===pfBox(0,'raw')),'paste key',await ev(()=>pf.rows[0].raw));await shot('93-paste');await ev(()=>navigator.clipboard.writeText('مرحبا'));await p.tap('#pc_v');await sleep(400);ok(await ev(()=>pf.rows[0].raw==='280.5'&&/مش رقم/.test(document.getElementById('pc_n').textContent)),'a word changes nothing');await shot('94-paste-no');await p.keyboard.down('Control');await p.keyboard.press('v');await p.keyboard.up('Control');await ev(()=>pcShut());
 ok(!hits.some(h=>/^POST/.test(h)),'the picture never left the phone (no POST reached the server)');
 // no internet
 up=false;await ev(()=>phDrop());await sleep(300);await p.reload().catch(e=>console.log(e.message));await sleep(1500);await ev(()=>{wp.open=true;pf=pfNew();pfKeep();whGo('in');wsGo('new')});await sleep(400);const [c2]=await Promise.all([p.waitForFileChooser(),p.tap('#wf_ph')]);await c2.accept([path.join(__dirname,'permit.jpg')]);await sleep(500);console.log(await done());ok(await ev(()=>pf.pn==='1907'&&pf.rows.length===2),'reads with no internet');
 // record, picture goes
 const n0=await ev(()=>caches.open('permit-photo').then(c=>c.keys()).then(k=>k.length));await ev(()=>phAct('del'));await sleep(400);const n1=await ev(()=>caches.open('permit-photo').then(c=>c.keys()).then(k=>k.length));ok(n0===1&&n1===0,'put away = gone from the phone',[n0,n1]);
 const e=errs.filter(x=>!/Failed to load resource|Failed to fetch|docs.google/.test(x));ok(!e.length,'no errors',e.slice(0,5));
 await b.close();process.exit(bad?1:0);
})().catch(e=>{console.log('CRASH',e.stack);process.exit(1)});
