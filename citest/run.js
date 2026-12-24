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

 // the scan screen: run weight, manual entry
 await js('pcShut();document.documentElement.setAttribute("data-theme","dark");whGo("out");1');await sleep(500);
 const bc=(c,g)=>{let v='9'+String(c).padStart(6,'0')+String(g).padStart(5,'0'),t=0;for(let i=0;i<12;i++)t+=+v[i]*(i%2?3:1);return v+(10-t%10)%10};
 await js(`$("cust").value="أحمد";$("cust").dispatchEvent(new Event("input"));["${bc(75,21500)}","${bc(3650,23050)}","${bc(3650,22400)}","${bc(3650,23700)}"].forEach(function(v){process(v,false,"cam")});toasts.slice().forEach(toastEnd);window.scrollTo(0,0);1`);await sleep(900);shot('9-run');
 ok(await js('$("last").querySelector(".rw").textContent==="69.15 كغ"'),'the run weighs 69.15');
 const man=async n=>{await js('$("manp").open=true;$("manp").scrollIntoView({block:"end"});1');await sleep(500);const r=JSON.parse(await js('(function(){var b=$("ma").getBoundingClientRect(),q=["mc","mq","mw"].map(function(i){return Math.round($(i).getBoundingClientRect().width)});return JSON.stringify({w:innerWidth,l:b.left,r:b.right,bw:b.width,sw:$("ma").scrollWidth-$("ma").clientWidth,q:q,over:document.documentElement.scrollWidth-innerWidth})})()'));ok(r.l>=0&&r.r<=r.w&&r.bw>r.w*.8&&r.sw<=0&&r.over<=0,'إضافة shows whole '+n,JSON.stringify(r));shot(n)};
 await man('10-manual');
 await tap('#mc',900);sh('input text 3650');await tap('#mq',500);sh('input text 5');await tap('#mw',500);sh('input text 115.5');sh('input keyevent 4');await sleep(900);shot('11-typed');await js('$("ma").click();1');ok(await js('scans[scans.length-1].q===5&&$("tc").textContent==="9"&&$("last").querySelector(".rw").textContent==="184.65 كغ"'),'five rolls added',await js('$("tc").textContent+" "+$("last").textContent'));
 await js('var x=document.activeElement;x&&x.blur();toasts.slice().forEach(toastEnd);window.scrollTo(0,0);1');await sleep(900);shot('12-added');
 for(const [n,sz] of [['13-w360','720x1280'],['14-w320','640x1136']]){sh('wm size '+sz);sh('wm density 320');sh('settings put system font_scale 1.0');await sleep(3500);await link();await man(n)}
 sh('settings put system font_scale 1.3');await sleep(4000);if(!top()){sh('am start -n '+A);await sleep(3000)}await link();await man('15-w320-big');
 sh('wm size 720x1280');await sleep(3000);await link();await js('window.scrollTo(0,0);1');shot('16-w360-big-top');
 // the calculator there
 await js('wp.open=true;whShow(true);whGo("in");wsGo("new");pfBox(0,"g").focus();1');await sleep(1800);const s2=JSON.parse(await js('JSON.stringify([pfBox(0,"g").getBoundingClientRect().bottom,$("pc").getBoundingClientRect().top,innerHeight,document.documentElement.scrollWidth-innerWidth,$("pc").hidden])'));ok(!s2[4]&&s2[0]<=s2[1]&&s2[3]<=0,'calculator fits a small phone with large text',s2.join(' '));shot('17-calc-small');
 ok(!crash(),'no crash',crash());console.log(bad?'FAILED '+bad:'ALL OK');process.exit(bad?1:0);
})().catch(e=>{console.log('STOPPED',e.message);shot('stopped');console.log(crash());process.exit(1)});
