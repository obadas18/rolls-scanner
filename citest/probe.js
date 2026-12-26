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
 const bc=(c,g)=>{let v='9'+String(c).padStart(6,'0')+String(g).padStart(5,'0'),t=0;for(let i=0;i<12;i++)t+=+v[i]*(i%2?3:1);return v+(10-t%10)%10};
 const st=async m=>console.log('ok   '+name+' '+m,ime(),await js('JSON.stringify([visualViewport.height,$("manp").open,document.activeElement.id,sc.readOnly,scans.length,document.hidden])'),(sh('dumpsys input_method').match(/mInputShown=\S+|mShowRequested=\S+|mWindowVisible=\S+|mIsInputViewShown=\S+|mDecorViewVisible=\S+/g)||[]).join(' '));
 await js('$("wh_demo").onclick();whGo("out");window.scrollTo(0,0);1');await sleep(900);
 for(const hard of ['1','0']){sh('settings put secure show_ime_with_hard_keyboard '+hard);await st('== hard '+hard);
  for(const how of ['typed in the scan box','not typed']){
   if(!await js('$("manp").open')){await js('$("manp").scrollIntoView({block:"center"});1');await sleep(400);await tap('#manp summary');}
   await js('window.scrollTo(0,0);1');await sleep(300);await tap('#last',900);await st(how+': tapped the page');
   if(how[0]==='t'){sh('input text '+bc(3650,22900));await sleep(1200);await st(how+': after a scan');shot(pic+hard+'-scan')}
   for(let b=1;b<=2&&await js('$("manp").open');b++){sh('input keyevent 4');await sleep(1200);await st(how+': back '+b)}
  }}
}
(async()=>{
 console.log('android',sh('getprop ro.build.version.release').trim());sh('settings put global window_animation_scale 0');sh('settings put secure show_ime_with_hard_keyboard 1');
 for(const [f,n,isNew,pic] of [...(process.env.OLD?[['old.apk','app 71',false,'1']]:[]),['new.apk','app new',true,'2']]){console.log(adb('install','-r',f).trim());sh('am force-stop '+P);sh('pm grant '+P+' android.permission.CAMERA');sh('am start -W -n '+P+'/.MainActivity');await sleep(5000);try{await link(appSock,/./);await round(n,isNew,pic)}catch(e){if(!round.again&&!sh('pidof '+P).trim()&&/ndk_translation/.test(sh('logcat -d -b crash'))){round.again=1;say('the emulator\'s own ARM translator stopped the app, once more');sh('logcat -c -b crash');sh('am start -W -n '+P+'/.MainActivity');await sleep(5000);await link(appSock,/./);await round(n,isNew,pic);continue}ok(false,n+' stopped '+e.message);shot(pic+'-stopped')}}
 sh('am force-stop '+P);const ch=sh('pm list packages com.android.chrome').includes('chrome');say('chrome on this phone: '+ch+' '+(/versionName=\S+/.exec(sh('dumpsys package com.android.chrome'))||[''])[0]);
 if(ch){cdpTap=true;adb('reverse','tcp:8099','tcp:8099');sh('am set-debug-app --persistent com.android.chrome');sh('pm grant com.android.chrome android.permission.POST_NOTIFICATIONS');sh('echo "chrome --disable-fre --no-default-browser-check --no-first-run --disable-notifications --disable-translate --disable-features=Translate,TranslateUI" > /data/local/tmp/chrome-command-line');
  for(const [u,n,isNew,pic] of [...(process.env.OLD?[['old.html','link 71',false,'3']]:[]),['index.html','link new',true,'4']]){sh('am force-stop com.android.chrome');sh('am start -W -a android.intent.action.VIEW -d http://localhost:8099/'+u+' com.android.chrome');await sleep(9000);tapText(/^(No thanks|Not now|Skip|Accept & continue|Use without an account|Got it|No, thanks)$/i);await sleep(1500);tapText(/^(No thanks|Not now|Skip|Got it|No, thanks)$/i);await sleep(1500);shot(pic+'-start');try{await link(chSock,new RegExp(u));await round(n,isNew,pic)}catch(e){ok(false,n+' stopped '+e.message);shot(pic+'-stopped')}}}
 console.log(bad?'FAILED '+bad:'ALL OK');process.exit(bad?1:0);
})().catch(e=>{console.log('STOPPED',e.message);process.exit(1)});
