const {execFileSync,execSync}=require('child_process'),fs=require('fs');
const adb=(...a)=>{try{return execFileSync('adb',a,{encoding:'utf8',maxBuffer:5e7,timeout:120000})}catch(e){return 'ERR '+(e.stdout||'')+(e.stderr||'')}},sh=c=>adb('shell',c),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const P='com.obada.rollsscanner',A=P+'/.MainActivity';let bad=0;const ok=(c,m,x)=>{console.log((c?'ok   ':'FAIL ')+m+(x!==undefined?'  '+x:''));if(!c)bad++};
const shot=n=>{try{fs.writeFileSync('shots/'+n+'.png',execFileSync('adb',['exec-out','screencap','-p'],{maxBuffer:5e7}))}catch(e){}};
const top=()=>/com\.obada\.rollsscanner/.test(sh('dumpsys activity activities | grep -E "ResumedActivity|mFocusedApp" | head -2'));
let ws,id=0,wait={};
async function link(){if(ws)try{ws.close()}catch(e){}for(let i=0;i<60;i++){const pid=sh('pidof '+P).trim();if(/^\d+$/.test(pid)&&sh('cat /proc/net/unix').includes('webview_devtools_remote_'+pid)){adb('forward','tcp:9333','localabstract:webview_devtools_remote_'+pid);try{const l=await (await fetch('http://127.0.0.1:9333/json')).json(),p=l.find(x=>x.type==='page');if(p){ws=new WebSocket(p.webSocketDebuggerUrl.replace(/ws:\/\/[^/]*/,'ws://127.0.0.1:9333'));await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});ws.onmessage=m=>{const d=JSON.parse(m.data);if(wait[d.id]){wait[d.id](d);delete wait[d.id]}};return}}catch(e){}}await sleep(1000)}throw Error('no webview socket')}
const js=async e=>{const n=++id,r=await Promise.race([new Promise(r=>{wait[n]=r;ws.send(JSON.stringify({id:n,method:'Runtime.evaluate',params:{expression:e,awaitPromise:true,returnByValue:true}}))}),sleep(40000).then(()=>({result:{exceptionDetails:'timeout'}}))]);if(r.result.exceptionDetails)throw Error(JSON.stringify(r.result.exceptionDetails).slice(0,400));return r.result.result.value};
const crash=()=>{const l=adb('logcat','-d','-b','crash');return l.includes(P)?l.slice(0,3000):''};
const ui=()=>{sh('uiautomator dump /sdcard/u.xml');return adb('exec-out','cat','/sdcard/u.xml')};
const tapText=(x,re)=>{for(const m of x.matchAll(/<node [^>]*>/g)){const t=(/ text="([^"]*)"/.exec(m[0])||[])[1]||'',b=/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(m[0]);if(b&&re.test(t)&&/enabled="true"/.test(m[0])){sh('input tap '+((+b[1]+ +b[3])>>1)+' '+((+b[2]+ +b[4])>>1));return t}}return ''};
const bc=(c,g)=>{let v='9'+String(c).padStart(6,'0')+String(g).padStart(5,'0'),s=0;for(let i=0;i<12;i++)s+=+v[i]*(i%2?3:1);return v+(10-s%10)%10};
(async()=>{
 console.log('android',sh('getprop ro.build.version.release').trim());sh('settings put global window_animation_scale 0');
 // off the network for good: nothing here may reach his sheet
 sh('cmd connectivity airplane-mode enable');sh('svc wifi disable');sh('svc data disable');await sleep(4000);
 console.log(adb('install','old.apk').trim());sh('am start -W -n '+A);await sleep(5000);await link();const off=await js('navigator.onLine===false');ok(off,'no network');if(!off)throw Error('network on');
 const G='JSON.stringify(orders.list.map(function(o){return [o.n,o.name,o.loc,o.mv||"",o.nw||0,o.s.map(function(s){return [s.b,s.c,s.w,s.q,s.xw||0]})]}))',W='JSON.stringify([wh.on,wh.pin,wh.who,wh.w,wh.dev,wh.key,wh.can,wh.see,wh.f,wh.low.on,wh.low.kg,wh.bio,whUrl()===WH_URL])',Q='JSON.stringify(whQ.map(function(x){return [x.k,x.op]}))',E='JSON.stringify(whEff())';
 // a linked phone as the workers have it: made-up key and password, no network
 await js('wh.pin="xxxx";wh.who="عامل";wh.on=true;wh.can=2;wh.see=1;wh.t=Date.now();wh.bal={75:{1:[1700000000000,12,250000],2:[1700000000000,3,60000]},3650:{1:[1700000000000,40,900000]}};wh.low.kg=55;whSave();whShow();renderTabs();cfg.snd=false;cfg.gap=0.6;cfgSave();setTheme("light");1');
 await js('whGo("out");$("cust").value="زبون قديم";$("cust").dispatchEvent(new Event("input"));process("'+bc(3650,23050)+'",false,"cam");process("'+bc(75,20000)+'",false,"cam");newOrder();$("cust").value="تاني";$("cust").dispatchEvent(new Event("input"));process("'+bc(356,21000)+'",false,"cam");whGo("ret");process("'+bc(75,20500)+'",false,"cam");save();1');await sleep(500);
 await js('wp.open=true;whShow(true);whGo("in");wsGo("new");pf=pfNew();pf.pn="1950";pf.ms="410";pf.rows=[{c:"75",raw:"400",n:"18",g:"390",pap:""},{c:"3650",raw:"300",n:"13",g:"290",pap:""}];pfKeep();pfDraw();$("wf_go").click();1');await sleep(900);
 await js('wsGo("new");pf=pfNew();pf.pn="1951";pf.ms="411";pf.rows=[{c:"356",raw:"500+20",n:"",g:"",pap:""},{c:"74",raw:"",n:"",g:"",pap:""}];pfKeep();pfDraw();1');await sleep(500);
 const was={G:await js(G),W:await js(W),Q:await js(Q),E:await js(E)},P1=await js('prmAll().map(function(p){return p.pn+":"+p.ms+":"+p.g+":"+p.n}).join()');console.log('old',was.G.length,JSON.parse(was.Q).length+' waiting',P1);ok(JSON.parse(was.Q).length>=6&&/1950:410:680000:31/.test(P1),'the old version holds orders, a queue and a permit');shot('1-old');await sleep(4000);
 const upd=adb('install','-r','new.apk').trim();ok(/Success/.test(upd),'installs over 71',upd);console.log(sh('dumpsys package '+P+' | grep -E "versionCode|versionName"').trim());
 for(const n of ['first start','second start']){sh('am force-stop '+P);sh('am start -W -n '+A);await sleep(5000);await link();
  for(const [k,x,m] of [['G',G,'orders, customers, rolls'],['W',W,'linked as before: key, name, password, rights'],['Q',Q,'what waits for the sheet'],['E',E,'balance']]){const v=await js(x);ok(v===was[k],n+': '+m+' kept',v===was[k]?'':v.slice(0,300)+' <> '+was[k].slice(0,300))}
  ok(await js('cfg.snd===false&&cfg.gap===0.6&&cfg.calc!==false&&cfg.fla===true&&cfg.drag===true&&document.documentElement.getAttribute("data-theme")==="light"'),n+': settings kept, new switches on');ok(await js('!$("whnav").hidden&&!$("p_scan").hidden&&$("whm").hidden'),n+': opens on the scan page, no question')}
 shot('2-new');ok(await js('prmAll().map(function(p){return p.pn+":"+p.ms+":"+p.g+":"+p.n}).join()')===P1,'the old permit reads the same',await js('prmAll().map(function(p){return p.pn+":"+p.ms+":"+p.g+":"+p.n}).join()'));
 ok(await js('pf.pn+"|"+pf.rows.map(function(r){return r.c+":"+r.ms+":"+r.raw}).join()')==='1951|356:411:500+20,74:411:','the half written permit: its message on both colours',await js('JSON.stringify(pf)'));
 console.log('message',JSON.stringify(await js('waBuild()')));
 await js('whGo("out");process("'+bc(75,20100)+'",false,"cam");1');await sleep(400);ok(JSON.parse(await js(Q)).length===JSON.parse(was.Q).length+1,'a new roll joins the queue');shot('3-after');
 ok(!crash(),'no crash',crash());console.log(bad?'FAILED '+bad:'ALL OK');process.exit(bad?1:0);
})().catch(e=>{console.log('STOPPED',e.message);shot('stopped');console.log(crash());process.exit(1)});
