// manual entry on صادر and مرتجع: does the phone's keyboard ever show? app v71, app new, Chrome with the page of v71 and the new one
const {execFileSync}=require('child_process'),fs=require('fs');
const adb=(...a)=>{try{return execFileSync('adb',a,{encoding:'utf8',maxBuffer:5e7,timeout:180000})}catch(e){return 'ERR '+(e.stdout||'')+(e.stderr||'')}},sh=c=>adb('shell',c),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const P='com.obada.rollsscanner';let bad=0;const ok=(c,m,x)=>{console.log((c?'ok   ':'FAIL ')+m+(x!==undefined?'  '+x:''));if(!c)bad++},say=m=>console.log('ok   '+m);
const shot=n=>{try{fs.writeFileSync('shots/'+n+'.png',execFileSync('adb',['exec-out','screencap','-p'],{maxBuffer:5e7}))}catch(e){}};
let ws,id=0,wait={};
async function link(sock,want){if(ws)try{ws.close()}catch(e){}for(let i=0;i<40;i++){const s=sock();if(s){adb('forward','tcp:9333','localabstract:'+s);try{const l=await (await fetch('http://127.0.0.1:9333/json')).json(),p=l.find(x=>x.type==='page'&&want.test(x.url));if(p){ws=new WebSocket(p.webSocketDebuggerUrl.replace(/ws:\/\/[^/]*/,'ws://127.0.0.1:9333'));await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});ws.onmessage=m=>{const d=JSON.parse(m.data);if(wait[d.id]){wait[d.id](d);delete wait[d.id]}};return}}catch(e){}}await sleep(1000)}throw Error('no page')}
const js=async e=>{const n=++id,r=await Promise.race([new Promise(r=>{wait[n]=r;ws.send(JSON.stringify({id:n,method:'Runtime.evaluate',params:{expression:e,returnByValue:true}}))}),sleep(30000).then(()=>({result:{exceptionDetails:'timeout'}}))]);if(r.result.exceptionDetails)throw Error(JSON.stringify(r.result.exceptionDetails).slice(0,400));return r.result.result.value};
const appSock=()=>{const p=sh('pidof '+P).trim();return /^\d+$/.test(p)&&sh('cat /proc/net/unix').includes('webview_devtools_remote_'+p)?'webview_devtools_remote_'+p:''},chSock=()=>sh('cat /proc/net/unix').includes('chrome_devtools_remote')?'chrome_devtools_remote':'';
const ui=()=>{sh('uiautomator dump /sdcard/u.xml');return adb('exec-out','cat','/sdcard/u.xml')};
const tapText=re=>{for(const m of ui().matchAll(/<node [^>]*>/g)){const t=(/ text="([^"]*)"/.exec(m[0])||[])[1]||'',b=/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(m[0]);if(b&&re.test(t)){sh('input tap '+((+b[1]+ +b[3])>>1)+' '+((+b[2]+ +b[4])>>1));say('closed '+t);return}}};
let ox=0,oy=0,dpr=1;
async function place(){let m;for(let i=0;i<12&&!m;i++){m=/class="android.webkit.WebView"[^>]*bounds="\[(\d+),(\d+)\]/.exec(ui());if(!m)await sleep(1500)}ox=+m[1];oy=+m[2];dpr=await js('devicePixelRatio')}
const tap=async(sel,w=1300)=>{const r=JSON.parse(await js('(function(){var r=document.querySelector('+JSON.stringify(sel)+').getBoundingClientRect();return JSON.stringify([r.left+r.width/2,r.top+r.height/2-(visualViewport?visualViewport.offsetTop:0)])})()'));if(cdpTap){await cdp('Input.synthesizeTapGesture',{x:Math.round(r[0]),y:Math.round(r[1]),duration:60,gestureSourceType:'touch'})}else sh('input tap '+Math.round(ox+r[0]*dpr)+' '+Math.round(oy+r[1]*dpr));await sleep(w)};
let cdpTap=false;/* Chrome's own bar slides away on scrolling, so there the tap is given in the page's measures */const cdp=async(method,params)=>{const n=++id,r=await Promise.race([new Promise(r=>{wait[n]=r;ws.send(JSON.stringify({id:n,method,params}))}),sleep(8000).then(()=>({error:'timeout'}))]);if(r.error)console.log('ok   cdp '+JSON.stringify(r.error))};
const ime=()=>/mInputShown=true/.test(sh('dumpsys input_method'));
async function round(name,isNew,pic){
 await place();const H=await js('visualViewport.height');
 await js('$("wh_demo").onclick();document.documentElement.setAttribute("data-theme","light");window.L=[];(visualViewport||window).addEventListener("resize",function(){L.push(Math.round(visualViewport.height))});1');await sleep(900);
 say(name+' boxes '+await js('JSON.stringify(["mc","mw","mq","scan"].map(function(i){var e=$(i);return i+":"+e.readOnly+":"+e.inputMode}))')+' '+(/config: (\S+)/.exec(sh('am get-config'))||['',''])[1]);const up=[];const step=async(n,f)=>{await js('L.length=0;1');await f();const l=JSON.parse(await js('JSON.stringify([L,visualViewport.height])')),k=l[1]<H-120,j=!k&&l[0].some(h=>h<H-120);if(k||j){up.push(n+(j?' (moment)':''));return true}return false};
 const see=async s=>{await js('$('+JSON.stringify(s)+').scrollIntoView({block:"center"});1');await sleep(350)},num=async s=>{for(const c of s)if(isNew||await js('!$("pc").hidden'))await tap('#pc_k [data-p="'+c+'"]',130);else sh('input text '+c)};
 for(const pg of ['out','ret']){
  const T=pg==='out'?'صادر: ':'مرتجع: ';await js('pcShut();whGo("'+pg+'");window.scrollTo(0,0);$("manp").open=false;1');await sleep(600);await see('manp');
  await step(T+'open the section',()=>tap('#manp summary'));await see('mc');
  await step(T+'tap the code',()=>tap('#mc'));if(pg==='out')shot(pic+'-code');await step(T+'type the code',()=>num('75'));if(pg==='out')shot(pic+'-code75');
  await step(T+'code to weight',async()=>{if(await js('!$("pc").hidden'))await tap('#pc_go',900);else await tap('#mw')});await step(T+'type weights',()=>num('20+21'));
  await step(T+'weight to count',()=>tap('#mq'));await step(T+'count to code',()=>tap('#mc'));await step(T+'code to count',()=>tap('#mq'));await step(T+'إضافة',()=>tap('#ma',1500));
  ok(await js('(function(){var s=scans[scans.length-1];return !!s&&s.c===75&&s.w===41&&s.q===2&&!$("mc").value})()'),name+' '+T+'2 rolls recorded',await js('JSON.stringify(scans[scans.length-1]||0)'));
  await see('mc');await step(T+'إضافة with nothing: error',()=>tap('#ma'));await step(T+'close with the arrow or back',async()=>{if(await js('!$("pc").hidden'))await tap('#pc_x',1200);else{sh('input keyevent 4');await sleep(900)}});
  await see('mc');await step(T+'code again',()=>tap('#mc'));if(name.startsWith('app')||await js('$("pc").hidden')){await step(T+'after back',async()=>{sh('input keyevent 4');await sleep(1200)})}else await js('pcShut();1');
  await see('mc');await step(T+'weight first, no code: error',async()=>{await tap('#mw');await num('30');if(await js('!$("pc").hidden'))await tap('#pc_go',1200)});await js('pcShut();$("mc").value="";$("mw").value="";pc.x={};document.activeElement.blur();1');await sleep(600);
  // fast hands: no waits between code and weight
  await see('mc');await step(T+'fast',async()=>{await tap('#mc',250);await num('356');if(await js('!$("pc").hidden'))await tap('#pc_go',150);else await tap('#mw',150);await num('22.5');await tap('#ma',1200)});
  if(isNew)ok(await js('(function(){var s=scans[scans.length-1];return s.c===356&&s.w===22.5})()'),name+' '+T+'fast: nothing lost',await js('JSON.stringify(scans[scans.length-1])'));
 }
 if(isNew)ok(!up.length,name+': the phone keyboard never showed',up.join(' | '));else say(name+' KEYBOARD SHOWED AT: '+(up.join(' | ')||'nowhere'));
 if(isNew){// the scanner still types, a letter box still gets the keyboard
  const bc=(c,g)=>{let v='9'+String(c).padStart(6,'0')+String(g).padStart(5,'0'),t=0;for(let i=0;i<12;i++)t+=+v[i]*(i%2?3:1);return v+(10-t%10)%10};
  await js('whGo("out");window.scrollTo(0,0);1');await sleep(400);sh('input text '+bc(3650,22400));await sleep(900);ok(await js('scans[scans.length-1].b==="'+bc(3650,22400)+'"'),name+' scanner after manual entry');
  await see('mc');await tap('#mc');sh('input text '+bc(3650,22900));await sleep(1200);ok(await js('scans[scans.length-1].b==="'+bc(3650,22900)+'"&&!$("mc").value'),name+' scanner while the code box is open',await js('JSON.stringify([scans[scans.length-1],$("mc").value])'));
  await js('window.scrollTo(0,0);1');await sleep(400);await tap('#cust',1800);ok(await js('visualViewport.height')<H-120,name+' the customer name still gets the keyboard',await js('visualViewport.height')+' of '+H);sh('input keyevent 4');await sleep(700);await js('document.activeElement.blur();$("mc").value="";document.documentElement.setAttribute("data-theme","dark");1');await see('mc');await tap('#mc');for(const c of '3650')await tap('#pc_k [data-p="'+c+'"]',130);await sleep(400);shot(pic+'-dark');await js('pcShut();$("mc").value="";document.documentElement.setAttribute("data-theme","light");1');await see('mc');await tap('#mc');for(const c of '3650')await tap('#pc_k [data-p="'+c+'"]',130);await sleep(400);shot(pic+'-light');
 }
}
(async()=>{
 console.log('android',sh('getprop ro.build.version.release').trim());sh('settings put global window_animation_scale 0');sh('settings put secure show_ime_with_hard_keyboard 1');
 for(const [f,n,isNew,pic] of [['old.apk','app 71',false,'1'],['new.apk','app new',true,'2']]){console.log(adb('install','-r',f).trim());sh('am force-stop '+P);sh('pm grant '+P+' android.permission.CAMERA');sh('am start -W -n '+P+'/.MainActivity');await sleep(5000);try{await link(appSock,/./);await round(n,isNew,pic)}catch(e){ok(false,n+' stopped '+e.message);shot(pic+'-stopped')}}
 sh('am force-stop '+P);const ch=sh('pm list packages com.android.chrome').includes('chrome');say('chrome on this phone: '+ch+' '+(/versionName=\S+/.exec(sh('dumpsys package com.android.chrome'))||[''])[0]);
 if(ch){cdpTap=true;adb('reverse','tcp:8099','tcp:8099');sh('am set-debug-app --persistent com.android.chrome');sh('pm grant com.android.chrome android.permission.POST_NOTIFICATIONS');sh('echo "chrome --disable-fre --no-default-browser-check --no-first-run --disable-notifications --disable-translate --disable-features=Translate,TranslateUI" > /data/local/tmp/chrome-command-line');
  for(const [u,n,isNew,pic] of [['old.html','link 71',false,'3'],['index.html','link new',true,'4']]){sh('am force-stop com.android.chrome');sh('am start -W -a android.intent.action.VIEW -d http://localhost:8099/'+u+' com.android.chrome');await sleep(9000);tapText(/^(No thanks|Not now|Skip|Accept & continue|Use without an account|Got it|No, thanks)$/i);await sleep(1500);tapText(/^(No thanks|Not now|Skip|Got it|No, thanks)$/i);await sleep(1500);shot(pic+'-start');try{await link(chSock,new RegExp(u));await round(n,isNew,pic)}catch(e){ok(false,n+' stopped '+e.message);shot(pic+'-stopped')}}}
 console.log(bad?'FAILED '+bad:'ALL OK');process.exit(bad?1:0);
})().catch(e=>{console.log('STOPPED',e.message);process.exit(1)});
