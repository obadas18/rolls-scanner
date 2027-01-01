const {execFileSync,execSync}=require('child_process'),fs=require('fs');
const adb=(...a)=>{try{return execFileSync('adb',a,{encoding:'utf8',maxBuffer:5e7,timeout:120000})}catch(e){return 'ERR '+(e.stdout||'')+(e.stderr||'')}},sh=c=>adb('shell',c),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const P='com.obada.rollsscanner',A=P+'/.MainActivity';let bad=0;const ok=(c,m,x)=>{console.log((c?'ok   ':'FAIL ')+m+(x!==undefined?'  '+x:''));if(!c)bad++};
const shot=n=>{try{fs.writeFileSync('shots/'+n+'.png',execFileSync('adb',['exec-out','screencap','-p'],{maxBuffer:5e7}))}catch(e){}};
const top=()=>/com\.obada\.rollsscanner/.test(sh('dumpsys activity activities | grep -E "ResumedActivity|mFocusedApp" | head -2'));
let ws,id=0,wait={};
async function link(){if(ws)try{ws.close()}catch(e){}for(let i=0;i<60;i++){const pid=sh('pidof '+P).trim();if(/^\d+$/.test(pid)&&sh('cat /proc/net/unix').includes('webview_devtools_remote_'+pid)){adb('forward','tcp:9333','localabstract:webview_devtools_remote_'+pid);try{const l=await (await fetch('http://127.0.0.1:9333/json')).json(),p=l.find(x=>x.type==='page');if(p){ws=new WebSocket(p.webSocketDebuggerUrl.replace(/ws:\/\/[^/]*/,'ws://127.0.0.1:9333'));await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});ws.onmessage=m=>{const d=JSON.parse(m.data);if(wait[d.id]){wait[d.id](d);delete wait[d.id]}};return}}catch(e){}}await sleep(1000)}throw Error('no webview socket')}
const js=async e=>{const n=++id,r=await Promise.race([new Promise(r=>{wait[n]=r;ws.send(JSON.stringify({id:n,method:'Runtime.evaluate',params:{expression:e,awaitPromise:true,returnByValue:true,userGesture:true}}))}),sleep(40000).then(()=>({result:{exceptionDetails:'timeout'}}))]);if(r.result.exceptionDetails)throw Error(JSON.stringify(r.result.exceptionDetails).slice(0,400));return r.result.result.value};
const crash=()=>{const l=adb('logcat','-d','-b','crash');return l.includes(P)?l.slice(0,3000):''};
const ui=()=>{sh('uiautomator dump /sdcard/u.xml');return adb('exec-out','cat','/sdcard/u.xml')};
const tapText=(x,re)=>{for(const m of x.matchAll(/<node [^>]*>/g)){const t=(/ text="([^"]*)"/.exec(m[0])||[])[1]||'',b=/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(m[0]);if(b&&re.test(t)&&/enabled="true"/.test(m[0])){sh('input tap '+((+b[1]+ +b[3])>>1)+' '+((+b[2]+ +b[4])>>1));return t}}return ''};
const bc=(c,g)=>{let v='9'+String(c).padStart(6,'0')+String(g).padStart(5,'0'),s=0;for(let i=0;i<12;i++)s+=+v[i]*(i%2?3:1);return v+(10-s%10)%10};
(async()=>{
 console.log('android',sh('getprop ro.build.version.release').trim());sh('settings put global window_animation_scale 0');sh('cmd connectivity airplane-mode enable');sh('svc wifi disable');sh('svc data disable');await sleep(4000);
 console.log('Success '+adb('install','new.apk').trim());sh('mkdir -p /sdcard/Pictures');adb('push','citest/permit.jpg','/sdcard/Pictures/permit.jpg');sh('content call --uri content://media/ --method scan_file --arg /storage/emulated/0/Pictures/permit.jpg');sh('am start -W -n '+A);await sleep(8000);await link();ok(await js('navigator.onLine===false'),'no network');console.log('WebView',/Chrome\/(\d+)/.exec(await js('navigator.userAgent'))[1]);
 await js('wh.pin="xxxx";wh.who="x";wh.on=true;wh.can=2;wh.see=1;wh.t=Date.now();wh.bio=false;wp.open=true;whSave();whShow(true);setTheme("light");whGo("in");wsGo("new");pf=pfNew();pfKeep();$("ws_new").innerHTML="";wsDraw();1');await sleep(800);
 const x0=ui(),m=/class="android.webkit.WebView"[^>]*bounds="\[(\d+),(\d+)\]/.exec(x0);let ox=+m[1],oy=+m[2],dpr=await js('devicePixelRatio');const at=async s=>JSON.parse(await js('(function(){var r=document.querySelector("'+s+'").getBoundingClientRect();return JSON.stringify([r.left+r.width/2,r.top+r.height/2])})()')).map((v,i)=>Math.round((i?oy:ox)+v*dpr)),kh='document.querySelector("#pc_k [data-p=\'7\']").offsetHeight';
 const wm=/(\d+)x(\d+)/.exec(sh('wm size')),sdk=+sh('getprop ro.build.version.sdk'),f=sdk<33?[.2,.48]:sdk<36?[.16,.67]:[.16,.6];
 const pick=async()=>{const [x,y]=await at('#wf_ph');sh('input tap '+x+' '+y);await sleep(6000);sh('input tap '+Math.round(wm[1]*f[0])+' '+Math.round(wm[2]*f[1]));await sleep(4000)};
 await js('window.NN=phNew;phNew=function(f){window.FF=f};1');await pick();
 console.log('   file '+await js('window.FF?JSON.stringify([FF.name,FF.size,FF.type,FF.lastModified]):"none"'));shot('1-after');
 if(await js('!!window.FF')){
  const t=async(n,e)=>console.log('   '+n+': '+await js('(async function(){try{return String(await ('+e+'))}catch(x){return "ERR "+x.name+" "+x.message}})()'));
  await t('slice 0-10','FF.slice(0,10).arrayBuffer().then(function(b){return b.byteLength})');await t('arrayBuffer','FF.arrayBuffer().then(function(b){return b.byteLength})');await t('reader','new Promise(function(o){var r=new FileReader();r.onload=function(){o(r.result.byteLength)};r.onerror=function(){o("ERR "+r.error)};r.readAsArrayBuffer(FF)})');
  await t('blob img','new Promise(function(o){var i=new Image();i.onload=function(){o(i.naturalWidth)};i.onerror=function(){o("error")};i.src=URL.createObjectURL(FF)})');await t('fetch blob','fetch(URL.createObjectURL(FF)).then(function(r){return r.blob()}).then(function(b){return b.size+" "+b.type})');
  await t('memory blob img','FF.arrayBuffer().then(function(b){return new Promise(function(o){var i=new Image();i.onload=function(){o(i.naturalWidth)};i.onerror=function(){o("error")};i.src=URL.createObjectURL(new Blob([b],{type:FF.type}))})})');await t('bitmap','createImageBitmap(FF).then(function(b){return b.width})');
  console.log('   log: '+adb('logcat','-d').split('\n').filter(l=>/chromium|content|Permission|SecurityEx/i.test(l)&&/rollsscanner|picker|permit|chromium|SecurityEx/i.test(l)).slice(-15).join('\n   log: ').slice(0,3000));
  await js('phNew=NN;phNew(FF);1');await sleep(3000);ok(await js('PH.on()'),'the page opens it');shot('2-open');
 }
 // the whole way, as he would
 await js('phNew=NN;if(!$("whm").hidden)document.querySelector("#whm button").click();phDrop();pf=pfNew();pfKeep();$("ws_new").innerHTML="";wsDraw();1');await sleep(800);await pick();ok(await js('PH.on()'),'picked from the phone, and it opens');shot('3-whole');
 console.log(bad?'FAILED '+bad:'ALL OK');process.exit(0);
})().catch(e=>{console.log('STOPPED',e.message);shot('stopped');process.exit(1)});
