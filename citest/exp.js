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
 console.log('android',sh('getprop ro.build.version.release').trim());sh('settings put secure show_ime_with_hard_keyboard '+(process.env.HARD||1));console.log(adb('install','-r','new.apk').trim());sh('am start -W -n '+A);await sleep(4000);await link();
 const x0=ui(),m=/class="android.webkit.WebView"[^>]*bounds="\[(\d+),(\d+)\]/.exec(x0),ox=+m[1],oy=+m[2],dpr=await js('devicePixelRatio');
 const tap=async(sel,w=350)=>{const r=JSON.parse(await js('(function(){var r=document.querySelector('+JSON.stringify(sel)+').getBoundingClientRect();return JSON.stringify([r.left+r.width/2,r.top+r.height/2])})()'));sh('input tap '+Math.round(ox+r[0]*dpr)+' '+Math.round(oy+r[1]*dpr));await sleep(w)};
 const keys=async s=>{for(const c of s)await tap('#pc_k [data-p="'+c+'"]',120)},ime=()=>/mInputShown=true/.test(sh('dumpsys input_method')),box=(i,k)=>'[data-r="'+i+'"][data-k="'+k+'"]',val=(i,k)=>js('pf.rows['+i+'].'+k);
 const st=async t=>console.log(t,'| ime',ime(),'|',await js('[document.activeElement.id,innerHeight,Math.round(scrollY),"mw",Math.round($("mw").getBoundingClientRect().top),"head",Math.round(document.querySelector(".top").getBoundingClientRect().bottom),"pc",!$("pc").hidden,"hit",(function(){var r=$("mw").getBoundingClientRect(),e=document.elementFromPoint(r.left+9,r.top+9);return e&&(e.id||e.className)})()].join(" ")'));
 await js('$("wh_demo").onclick();$("manp").open=true;$("manp").scrollIntoView({block:"end"});1');await sleep(900);await st('start');
 await tap('#mc',1500);await st('tap mc');sh('input text 3650');await sleep(900);await st('typed');
 await js('$("mw").focus({preventScroll:true});1');await sleep(1200);await st('A js focus mw');shot('a');await js('pcShut();document.activeElement.blur();1');await sleep(1000);await st('blurred');
 await tap('#mc',1500);await st('tap mc');await tap('#mw',1500);await st('B tap mw');shot('b');await js('pcShut();document.activeElement.blur();1');await sleep(900);
 await tap('#mc',1500);await js('document.activeElement.blur();setTimeout(function(){$("mw").focus({preventScroll:true})},60);1');await sleep(1200);await st('C blur then focus 60ms');await js('pcShut();document.activeElement.blur();1');await sleep(900);
 await tap('#mc',1500);await js('document.activeElement.blur();$("mw").focus({preventScroll:true});1');await sleep(1200);await st('D blur+focus same tick');await js('pcShut();document.activeElement.blur();1');await sleep(900);
 await tap('#mc',1500);await js('sc.focus({preventScroll:true});1');await sleep(1200);await st('E js focus scan box');await js('document.activeElement.blur();1');await sleep(900);
 await tap('#mc',1500);await js('$("mw").inputMode="decimal";$("mw").readOnly=true;$("mw").focus({preventScroll:true});1');await sleep(1200);await st('F readonly only');await js('pcShut();document.activeElement.blur();1');await sleep(900);
 await tap('#mc',1500);await js('$("mw").inputMode="none";$("mw").readOnly=false;$("mw").focus({preventScroll:true});1');await sleep(1200);await st('G inputmode none only');
 process.exit(0)})().catch(e=>{console.log('STOPPED',e.message);process.exit(1)});
