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
 sh('pm grant '+P+' android.permission.CAMERA');
 console.log('android',sh('getprop ro.build.version.release').trim(),sh('getprop ro.product.cpu.abilist').trim());sh('settings put global window_animation_scale 0');
 // the version the workers have today
 console.log(adb('install','old.apk').trim());sh('am start -W -n '+A);await sleep(4000);await link();console.log(await js('navigator.userAgent'));
 await js(`$("cust").value="زبون قديم";$("cust").dispatchEvent(new Event("input"));process("${bc(3650,23050)}",false,"cam");process("${bc(356,20000)}",false,"cam");newOrder();$("cust").value="تاني";$("cust").dispatchEvent(new Event("input"));process("${bc(74,21000)}",false,"cam");save();1`);
 const was=await js('JSON.stringify(orders.list.map(function(o){return [o.n,o.name,o.loc,o.s.map(function(s){return [s.b,s.c,s.w]})]}))');console.log(was);ok(/زبون قديم/.test(was),'orders recorded in the old version');ok(true,'old page wide: '+await js('document.documentElement.scrollWidth+"/"+innerWidth'));await sleep(3000);shot('1-old');
 if(process.env.CAM!=='0'){sh('pm grant '+P+' android.permission.CAMERA');await js('camStart();1');await sleep(12000);console.log('old cam',await js('innerHeight+" "+scrollY+" "+$("cam").getBoundingClientRect().top'));shot('1b-oldcam');await js('camStop(true);1');await sleep(1500)}
 // update over it
 const up=adb('install','-r','new.apk').trim();ok(/Success/.test(up),'installs over the old one',up);console.log(sh('dumpsys package '+P+' | grep -E "versionCode|versionName"').trim());
 sh('pm grant '+P+' android.permission.CAMERA');adb('logcat','-c');sh('logcat -G 8M');sh('am start -W -n '+A);await sleep(4000);await link();
 const now=await js('JSON.stringify(orders.list.map(function(o){return [o.n,o.name,o.loc,o.s.map(function(s){return [s.b,s.c,s.w]})]}))');ok(now===was,'orders and customers kept',now===was?'':now);
 ok(await js('IS_APP&&typeof NativeScan.bio==="function"&&$("whnav").hidden&&!$("p_scan").hidden'),'opens as a plain scanner, not linked');await sleep(2500);shot('2-new');ok(await js('document.documentElement.scrollWidth<=innerWidth'),'nothing hangs out sideways',await js('document.documentElement.scrollWidth+"/"+innerWidth'));

 const pid0=sh('pidof '+P).trim();const why=()=>{console.log('pid was',pid0,'now',sh('pidof '+P).trim());console.log(sh("logcat -d -b events | grep -E 'rollsscanner|am_low|am_kill|am_proc_died|wm_.*(pause|stop|finish)' | tail -40"));console.log(sh("logcat -d | grep -iE 'rollsscanner|chromium|lowmemory|cr_|JOBACK|WindowManager|input  ' | tail -60"))};
 await js('$("wh_demo").onclick();window.__e=[];window.addEventListener("error",function(e){__e.push(String(e.message))});var nb=window.__nativeBack;window.__nativeBack=function(){try{var r=nb();__e.push(whPage+":"+r);console.log("JOBACK "+whPage+" "+r);return r}catch(e){__e.push("threw "+e);console.log("JOBACK threw "+e);throw e}};1');
 let left=0;for(let k=0;k<24&&!left;k++){const pg=['bal','in','set'][k%3];if(pg==='set')await js('$("gear").click();1');else await js('whGo("'+pg+'");1');await sleep([300,900,2500][(k/3|0)%3]);if(k%4===0)shot('b'+k);sh('input keyevent 4');await sleep(1200);if(!top()){left=1;console.log('LEFT at',k,pg);shot('left');why();sh('am start -n '+A);await sleep(3000);await link();console.log(await js('__e.join(" | ")'));break}const st=await js('$("setb").hidden&&whPage==="out"');if(!st)console.log('not closed at',k,pg)}
 ok(!left,'back never leaves while something is open');console.log((await js('__e.join(" | ")')).slice(0,900));
 for(let k=0;k<5;k++){await js('camStart();1');await sleep(5000);shot((60+k)+'-cam');console.log('cam',k,await js('[innerHeight,scrollY,document.visibilityState,$("cam").getBoundingClientRect().top|0,whPage,$("p_scan").hidden].join(" ")'));sh('input keyevent 4');await sleep(1500);if(!top()){console.log('left from camera');why();break}}
 ok(!crash(),'no crash',crash());console.log(bad?'FAILED '+bad:'ALL OK');process.exit(bad?1:0);
})().catch(e=>{console.log('STOPPED',e.message);shot('stopped');console.log(crash()||adb('logcat','-d','-t','80','AndroidRuntime:E','*:S'));process.exit(1)});
