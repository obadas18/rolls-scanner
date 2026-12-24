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
 sh('cmd uimode night yes');sh('am start -W -n '+A);await sleep(4000);await link();
 const x0=ui(),m=/class="android.webkit.WebView"[^>]*bounds="\[(\d+),(\d+)\]/.exec(x0),ox=+m[1],oy=+m[2],dpr=await js('devicePixelRatio');console.log('offset',ox,oy,dpr);
 const tap=async(sel,w=350)=>{const r=JSON.parse(await js('(function(){var r=document.querySelector('+JSON.stringify(sel)+').getBoundingClientRect();return JSON.stringify([r.left+r.width/2,r.top+r.height/2])})()'));sh('input tap '+Math.round(ox+r[0]*dpr)+' '+Math.round(oy+r[1]*dpr));await sleep(w)};
 const keys=async s=>{for(const c of s)await tap('#pc_k [data-p="'+c+'"]',120)},ime=()=>/mInputShown=true/.test(sh('dumpsys input_method')),box=(i,k)=>'[data-r="'+i+'"][data-k="'+k+'"]',val=(i,k)=>js('pf.rows['+i+'].'+k);
 await js('$("wh_demo").onclick();wp.open=true;whShow(true);whGo("in");wsGo("new");var f=document.querySelector(\'[data-f="pn"]\');f.value="3024";f.dispatchEvent(new Event("input",{bubbles:true}));pf.rows=[{c:"10",raw:"",n:"",g:"",pap:""},{c:"75",raw:"",n:"",g:"",pap:""}];pfKeep();pfDraw();1');await sleep(800);
 await js('pfBox(0,"raw").scrollIntoView({block:"center"});1');await sleep(500);await tap(box(0,'raw'),1500);ok(await js('!$("pc").hidden'),'a tap on خام opens the calculator');ok(!ime(),'the phone keyboard stays away');shot('1-empty');
 await keys('250+248.5+');ok(await val(0,'raw')==='250+248.5+','keys type',await val(0,'raw'));ok(await js('document.activeElement===pfBox(0,"raw")'),'the box keeps its place');await sleep(600);shot('2-sum');
 await keys('2517');await keys('b');ok(await val(0,'raw')==='250+248.5+251','one figure erased');await sleep(500);shot('3-dark');
 const vis=JSON.parse(await js('JSON.stringify([pfBox(0,"raw").getBoundingClientRect().bottom,$("pc").getBoundingClientRect().top,innerHeight,$("pc").offsetHeight])'));ok(vis[0]<=vis[1],'the box shows above it',vis.join(' '));
 await tap('#pc_go');ok(await js('document.activeElement===pfBox(0,"n")&&pfBox(0,"raw").value==="749.5"'),'next: أتواب, and خام shows its total');await keys('11+10+11');await tap('#pc_go');await keys('240.5+236+241.5');await tap('#pc_go');await keys('719');await sleep(600);shot('4-row');
 await tap('#pc_go',900);ok(await js('document.activeElement===pfBox(1,"raw")'),'then خام of the next colour');await keys('500');await sleep(500);shot('5-second');
 // hold ⌫
 const b=JSON.parse(await js('(function(){var r=document.querySelector(\'#pc_k [data-p="b"]\').getBoundingClientRect();return JSON.stringify([r.left+r.width/2,r.top+r.height/2])})()')),bx=Math.round(ox+b[0]*dpr),by=Math.round(oy+b[1]*dpr);sh(`input swipe ${bx} ${by} ${bx} ${by} 1200`);await sleep(400);ok(await val(1,'raw')==='','holding ⌫ empties the box');
 sh('input keyevent 4');await sleep(900);ok(await js('$("pc").hidden&&whPage==="in"')&&top(),'back closes the calculator only');shot('6-closed');
 await js('pfBox(0,"c").scrollIntoView({block:"center"});1');await sleep(400);await tap(box(0,'c'),1800);ok(ime(),'the colour box still opens the keyboard');ok(await js('$("pc").hidden'),'and no calculator with it');sh('input keyevent 4');await sleep(700);
 await js('document.documentElement.setAttribute("data-theme","light");pfBox(0,"raw").scrollIntoView({block:"center"});1');await sleep(400);await tap(box(0,'raw'),1200);shot('7-light');
 // a small phone
 sh('wm size 720x1280');sh('wm density 320');await sleep(2500);await js('pcShut();pfBox(0,"g").scrollIntoView({block:"center"});pfBox(0,"g").focus();1');await sleep(1500);const s2=JSON.parse(await js('JSON.stringify([pfBox(0,"g").getBoundingClientRect().bottom,$("pc").getBoundingClientRect().top,innerHeight,document.documentElement.scrollWidth-innerWidth])'));ok(s2[0]<=s2[1]&&s2[3]<=0,'fits a small phone',s2.join(' '));shot('8-small');
 ok(!crash(),'no crash',crash());console.log(bad?'FAILED '+bad:'ALL OK');process.exit(bad?1:0);
})().catch(e=>{console.log('STOPPED',e.message);shot('stopped');console.log(crash());process.exit(1)});
