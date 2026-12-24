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
 console.log('android',sh('getprop ro.build.version.release').trim());sh('settings put global window_animation_scale 0');sh('settings put secure show_ime_with_hard_keyboard 1');console.log(adb('install','-r','new.apk').trim());
 sh('cmd uimode night yes');for(let i=0;i<3;i++){sh('am start -W -n '+A);await sleep(5000);try{await link();break}catch(e){console.log('again',e.message)}}
 let x0=ui();for(let i=0;i<8&&!/WebView/.test(x0);i++){await sleep(2000);x0=ui()}const m=/class="android.webkit.WebView"[^>]*bounds="\[(\d+),(\d+)\]/.exec(x0);let ox=+m[1],oy=+m[2],dpr=await js('devicePixelRatio');console.log('offset',ox,oy,dpr);
 const tap=async(sel,w=350)=>{const r=JSON.parse(await js('(function(){var r=document.querySelector('+JSON.stringify(sel)+').getBoundingClientRect();return JSON.stringify([r.left+r.width/2,r.top+r.height/2])})()'));sh('input tap '+Math.round(ox+r[0]*dpr)+' '+Math.round(oy+r[1]*dpr));await sleep(w)};
 const keys=async s=>{for(const c of s)await tap('#pc_k [data-p="'+c+'"]',120)},ime=()=>/mInputShown=true/.test(sh('dumpsys input_method')),box=(i,k)=>'[data-r="'+i+'"][data-k="'+k+'"]',val=(i,k)=>js('pf.rows['+i+'].'+k);

 await js('$("wh_demo").onclick();wp.open=true;whShow(true);whGo("in");wsGo("col");window.L=[];var T0=performance.now();["pointerdown","pointercancel","focusin","focusout","touchstart"].forEach(function(n){document.addEventListener(n,function(e){L.push(Math.round(performance.now()-T0)+" "+n+" "+(e.target.id||(e.target.closest&&e.target.closest("button")||{getAttribute:function(){}}).getAttribute("data-p")||e.target.tagName)+(e.clientY?" y"+Math.round(e.clientY):""))},true)});window.addEventListener("resize",function(){L.push(Math.round(performance.now()-T0)+" resize "+innerHeight)});1');await sleep(800);

 await js('var K0=pcKb,KN=0;window.V=0;pcKb=function(){KN++;if(V===0)K0();else if(V===1){if(KN<3)K0()}else if(V===2)NativeScan.kbOff(true)};document.addEventListener("pointerdown",function(e){var t=e.target;if(V===2&&t.tagName==="INPUT"&&!pcOf(t))NativeScan.kbOff(false)},true);1');
 for(const V of [0,1,2]){let lost=0,pop=0,code=0;await js('NativeScan.kbOff(false);V='+V+';1');
 for(let i=0;i<6;i++){
  await js('pcShut();["wi_n","wi_g"].forEach(function(x){$(x).value=""});pc.x={};$("wi_c").value="75";wiCode();$("wi_s").innerHTML="";$("wi_c").scrollIntoView({block:"center"});L.length=0;KN=0;1');await sleep(600);
  await tap('#wi_c',1500);if(!ime()){code++;console.log('ok   code without keyboard '+V)}await js('$("wi_n").scrollIntoView({block:"center"});1');await sleep(700);await tap('#wi_n',1500);await keys('12');await js('L.length=0;1');await tap('#pc_go',[350,150,600][i%3]);await keys('140.5+118');await sleep(700);
  const v=await js('$("wi_n").value+" "+$("wi_g").value'),l=await js('L.filter(function(x){return /resize/.test(x)}).join(", ")');if(v!=='12 258.5')lost++;if(l)pop++;console.log('ok   V'+V+' run '+i+' '+v+' | '+l);
  if(i===0)console.log(sh('dumpsys input_method').split('\n').filter(x=>/SHOW|HIDE|reason=/.test(x)).slice(-14).map(x=>'ok   H '+x.trim()).join('\n'));
 }
 console.log('ok   VARIANT '+V+' lost '+lost+' popped '+pop+' code-without-keyboard '+code)}
 ok(true,'done');
 ok(!crash(),'no crash',crash());console.log(bad?'FAILED '+bad:'ALL OK');process.exit(bad?1:0);
})().catch(e=>{console.log('STOPPED',e.message);shot('stopped');console.log(crash());process.exit(1)});
