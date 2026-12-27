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
 console.log('android',sh('getprop ro.build.version.release').trim(),sh('getprop ro.product.cpu.abilist').trim());sh('settings put global window_animation_scale 0');
 // the version the workers have today
 console.log(adb('install','old.apk').trim());sh('am start -W -n '+A);await sleep(4000);await link();console.log(await js('navigator.userAgent'));
 await js(`$("cust").value="زبون قديم";$("cust").dispatchEvent(new Event("input"));process("${bc(3650,23050)}",false,"cam");process("${bc(356,20000)}",false,"cam");newOrder();$("cust").value="تاني";$("cust").dispatchEvent(new Event("input"));process("${bc(74,21000)}",false,"cam");save();1`);
 const was=await js('JSON.stringify(orders.list.map(function(o){return [o.n,o.name,o.loc,o.s.map(function(s){return [s.b,s.c,s.w]})]}))');console.log(was);ok(/زبون قديم/.test(was),'orders recorded in the old version');ok(true,'old page wide: '+await js('document.documentElement.scrollWidth+"/"+innerWidth'));await sleep(3000);shot('1-old');
 if(process.env.CAM!=='0'){sh('pm grant '+P+' android.permission.CAMERA');await js('camStart();1');await sleep(12000);console.log('old cam',await js('innerHeight+" "+scrollY+" "+$("cam").getBoundingClientRect().top'));shot('1b-oldcam');await js('camStop(true);1');await sleep(1500)}
 // update over it
 const up=adb('install','-r','new.apk').trim();ok(/Success/.test(up),'installs over the old one',up);console.log(sh('dumpsys package '+P+' | grep -E "versionCode|versionName"').trim());
 adb('logcat','-c');sh('am start -W -n '+A);await sleep(4000);await link();
 const now=await js('JSON.stringify(orders.list.map(function(o){return [o.n,o.name,o.loc,o.s.map(function(s){return [s.b,s.c,s.w]})]}))');ok(now===was,'orders and customers kept',now===was?'':now);
 ok(await js('IS_APP&&typeof NativeScan.bio==="function"&&$("whnav").hidden&&!$("p_scan").hidden'),'opens as a plain scanner, not linked');await sleep(2500);shot('2-new');ok(await js('document.documentElement.scrollWidth<=innerWidth'),'nothing hangs out sideways',await js('document.documentElement.scrollWidth+"/"+innerWidth'));
 // the script on the internet, from inside the app; a made-up phone key, nothing is recorded
 console.log('onLine',await js('navigator.onLine'));let r=await js(`fetch(WH_URL).then(function(r){return r.text()}).catch(function(e){return "net "+e})`);ok(/"v":4/.test(r),'reaches the script (GET)',r.slice(0,120));
 r=await js(`fetch(WH_URL,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({chk:1,key:"zzzzzzzzzzzzzzzzzzzzzzzz"})}).then(function(r){return r.text()}).catch(function(e){return "net "+e})`);ok(/"error":"no"/.test(r),'reaches the script (POST)',r.slice(0,120));
 // back button
 await js('$("gear").click();1');await sleep(2500);shot('3-settings');ok(await js('!$("setb").hidden'),'settings open');sh('input keyevent 4');await sleep(1200);ok(await js('$("setb").hidden')&&top(),'back closes the settings, stays in the app');
 // try-out: the warehouse pages, the lock without a fingerprint on the phone
 await js('$("wh_demo").onclick();whGo("bal");1');await sleep(2500);shot('4-balance');sh('input keyevent 4');await sleep(1000);ok(await js('whPage==="out"')&&top(),'back goes from the balance to صادر');
 await js('whGo("in");1');await sleep(600);await js('$("wl_go").click();1');await sleep(2500);const t=await js('$("wl").textContent');ok(/ما في بصمة/.test(t),'no fingerprint enrolled: says so, stays shut',t.slice(0,60));shot('5-lock-none');
 // the phone's camera
 if(process.env.CAM!=='0'){ sh('pm grant '+P+' android.permission.CAMERA');await js('whGo("out");camStart();1');await sleep(6000);ok(await js('cam.on&&cam.native'),'native camera starts');shot('6-camera');console.log('new cam',await js('innerHeight+" "+scrollY+" "+$("cam").getBoundingClientRect().top'));await sleep(8000);shot('6-camera2');sh('input keyevent 4');await sleep(1500);ok(await js('!cam.on')&&top(),'back closes the camera');}else await js('whGo("out");1');
 // enrol a fingerprint
 sh('locksettings set-pin 1234');sh('am start -a android.settings.FINGERPRINT_ENROLL');await sleep(3000);let done=false,last='';
 for(let i=0;i<60&&!done;i++){const x=ui();const tx=[...x.matchAll(/ text="([^"]+)"/g)].map(m=>m[1]).join('|');if(tx!==last){console.log('  enrol:',tx.slice(0,160));last=tx}
  if(/PIN/.test(tx)&&/password="true"|EditText/.test(x)){sh('input text 1234');sh('input keyevent 66');await sleep(1500);continue}
  if(tapText(x,/^(Done|DONE)$/)){done=true;break}
  if(!tapText(x,/^(I agree|I AGREE|Agree|Next|NEXT|More|MORE|Start|Continue|CONTINUE|OK)$/)){adb('emu','finger','touch','1');await sleep(500);adb('emu','finger','remove')}await sleep(500)}
 shot('7-enrol');const fp=sh('dumpsys fingerprint');console.log('enrolled:',done,(/"count":\s*\d+/.exec(fp)||[''])[0]);
 sh('am start -W -n '+A);await sleep(3000);await link();const inside=await js('typeof orders');
 if(/"count":\s*[1-9]/.test(fp)||done){
  await js('whGo("in");1');await sleep(500);await js('$("wl_go").click();1');await sleep(2500);shot('8-prompt');ok(/ناطر/.test(await js('$("wl").textContent')),'prompt up, page waits');
  sh('input keyevent 4');await sleep(1500);ok(/ما فتح/.test(await js('$("wl").textContent')),'refused prompt stays shut',(await js('$("wl").textContent')).slice(0,60));
  await js('$("wl_go").click();1');await sleep(2500);adb('emu','finger','touch','9');await sleep(1200);adb('emu','finger','remove');ok(await js('$("ws").hidden'),'another finger does not open it');await sleep(800);
  adb('emu','finger','touch','1');await sleep(2000);adb('emu','finger','remove');ok(await js('!$("ws").hidden'),'the right finger opens it');await sleep(1500);shot('9-open');
  sh('input keyevent 3');await sleep(2000);sh('am start -n '+A);await sleep(2000);ok(await js('$("ws").hidden&&!$("wl").hidden'),'leaving the app locks it again');await sleep(2000);shot('10-relock');
 }else ok(false,'could not enrol a fingerprint on this emulator');
 // a permit in try-out mode, date box, and the wipe's own reload
 await js('wp.open=true;whShow(true);wsGo("new");1');await sleep(2500);shot('11-permit');
 sh('am force-stop '+P);sh('am start -W -n '+A);await sleep(3500);await link();ok(await js('JSON.stringify(orders.list.map(function(o){return [o.n,o.name,o.loc,o.s.map(function(s){return [s.b,s.c,s.w]})]}))')===was,'orders still there after closing the app');
 await js('whUrlSaved=WH_URL;whPost=function(){return Promise.resolve({})};whWipe();1');await sleep(4000);await link();ok(await js('orders.list.length===1&&!orders.list[0].s.length&&!$("whm").hidden'),'wipe empties the app and it starts anew',(await js('$("whmb").textContent')).slice(0,60));shot('12-wiped');
 ok(!crash(),'no crash',crash());console.log(bad?'FAILED '+bad:'ALL OK');process.exit(bad?1:0);
})().catch(e=>{console.log('STOPPED',e.message);shot('stopped');console.log(crash()||adb('logcat','-d','-t','80','AndroidRuntime:E','*:S'));process.exit(1)});
