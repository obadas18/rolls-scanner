const fs=require('fs');let s=fs.readFileSync(__dirname+'/run.js','utf8');const a=s.indexOf('(async()=>{\n console.log');s=s.slice(0,a)+`
(async()=>{console.log('android',sh('getprop ro.build.version.release').trim());sh('settings put global window_animation_scale 0');
 say('config '+sh('am get-config').split('\\n').filter(x=>/config/.test(x)).join(' ')+' hard '+sh('settings get secure show_ime_with_hard_keyboard').trim());
 adb('reverse','tcp:8099','tcp:8099');sh('am set-debug-app --persistent com.android.chrome');sh('pm grant com.android.chrome android.permission.POST_NOTIFICATIONS');sh('echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line');
 for(const hard of ['0','1']){sh('settings put secure show_ime_with_hard_keyboard '+hard);sh('am force-stop com.android.chrome');await sleep(1500);sh('am start -W -a android.intent.action.VIEW -d http://localhost:8099/probe.html com.android.chrome');await sleep(8000);tapText(/^(No thanks|Got it|Not now)$/i);await sleep(1000);await link(chSock,/probe/);await place();const H=await js('visualViewport.height');
  const t=async(i)=>{await tap('#'+i,1600);const k=await js('visualViewport.height')<H-120;return i+':'+(k?'KEYBOARD':'no')+(ime()?'/ime':'')};
  for(const seq of ['f','d','b','c','e','g','a','d','a','b','a','c','a','e','d']){say('hard '+hard+' tap '+await t(seq));if(seq!=='a'){sh('input keyevent 0');if(await js('visualViewport.height')<H-120&&!0){sh('input keyevent 111');await sleep(700)}}}
  console.log(sh('dumpsys input_method').split('\\n').filter(x=>/reason=SHOW|reason=HIDE|TYPE_SHOW|TYPE_HIDE/.test(x)).slice(-14).map(x=>'ok   H '+x.trim()).join('\\n'));
 }
 process.exit(0)})().catch(e=>{console.log('STOPPED',e.message);process.exit(1)})`;fs.writeFileSync(__dirname+'/run2.js',s);require('./run2.js');
