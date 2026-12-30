/* Reads a photographed dyehouse permit on the phone itself: the red printed number, whose paper it is, and the scale's stickers.
   It knows nothing of the page around it, so another reader can take its place. P = {data,width,height} (RGBA); ocr(gray,mode) -> Promise of lines [{t,x,y,X,Y}].
   Every figure comes with sure:true only when separate readings agree and the sticker's own sums fit it. */
var PermitRead=(function(){
  function med(a){a=a.slice().sort(function(x,y){return x-y});return a.length?a[a.length>>1]:0}
  function blobs(m,W,H){var seen=new Uint8Array(W*H),out=[];for(var s=0;s<W*H;s++){if(!m[s]||seen[s])continue;var q=[s],b={x:W,y:H,X:0,Y:0,n:0,c:[]};seen[s]=1;while(q.length){var c=q.pop(),x=c%W,y=(c/W)|0;b.n++;b.c.push(c);if(x<b.x)b.x=x;if(x>b.X)b.X=x;if(y<b.y)b.y=y;if(y>b.Y)b.Y=y;[1,-1,W,-W].forEach(function(d){var k=c+d;if(k<0||k>=W*H||(d===1&&x===W-1)||(d===-1&&x===0)||!m[k]||seen[k])return;seen[k]=1;q.push(k)})}out.push(b)}return out}
  /* a turned rectangle of the picture in grey, h high: b = {cx,cy,W,H,a} */
  function piece(P,b,h,f){
    var s=h/b.H,W=Math.max(8,Math.round(b.W*s)),H=Math.max(8,Math.round(h)),o=new Uint8ClampedArray(W*H),d=P.data,ca=Math.cos(b.a||0),sa=Math.sin(b.a||0),pw=P.width,ph=P.height;
    for(var y=0;y<H;y++)for(var x=0;x<W;x++){
      var u=(x+.5)/s-b.W/2,v=(y+.5)/s-b.H/2,sx=b.cx+u*ca-v*sa-.5,sy=b.cy+u*sa+v*ca-.5,x0=Math.max(0,Math.min(pw-2,Math.floor(sx))),y0=Math.max(0,Math.min(ph-2,Math.floor(sy))),fx=Math.max(0,Math.min(1,sx-x0)),fy=Math.max(0,Math.min(1,sy-y0)),i=(y0*pw+x0)*4,j=i+pw*4,r=[0,0,0];
      for(var c=0;c<3;c++)r[c]=(d[i+c]*(1-fx)+d[i+4+c]*fx)*(1-fy)+(d[j+c]*(1-fx)+d[j+4+c]*fx)*fy;
      o[y*W+x]=f(r[0],r[1],r[2]);
    }
    return {data:o,width:W,height:H,s:s};
  }
  function red(r,g,b){return r-Math.max(g,b)}
  /* the number: red ink near the top. دلتا prints No before it, so a wide gap parts the two */
  function numberBox(P){
    var C=Math.max(2,Math.round(P.width/440)),W=(P.width/C)|0,H=(P.height*.2/C)|0,d=P.data,v=[],S=[];
    for(var y=0;y<H;y++)for(var x=0;x<W;x++){var t=0;for(var a=0;a<C;a++)for(var e=0;e<C;e++){var i=((y*C+a)*P.width+x*C+e)*4;t+=red(d[i],d[i+1],d[i+2])}v.push(t/C/C);if((x+y)%5===0)S.push(t/C/C)}
    var base=med(S),top=v.slice().sort(function(a,b){return b-a})[Math.round(W*H*.002)],th=base+Math.max(18,(top-base)*.4),m=new Uint8Array(W*H);
    for(y=0;y<H;y++)for(x=0;x<W;x++)if(v[y*W+x]>th)for(a=-4;a<=4;a++)for(e=-1;e<=1;e++)if(x+a>=0&&x+a<W&&y+e>=0&&y+e<H)m[(y+e)*W+x+a]=1;
    var l=blobs(m,W,H).filter(function(b){var w=b.X-b.x+1,h=b.Y-b.y+1;return h>W*.013&&h<W*.06&&w>h*1.2&&w<h*10&&(b.x+b.X)/2>W*.12&&(b.x+b.X)/2<W*.6});
    l.sort(function(a,b){return b.n-a.n});var b=l[0];if(!b)return null;
    /* its right end and its height; a stamp whose red is faint in places: the edges come from the rows and columns that hold ink */
    var ro=[],co=[];for(y=b.y;y<=b.Y;y++){for(t=0,x=b.x;x<=b.X;x++)if(v[y*W+x]>th)t++;ro.push(t)}for(x=b.x;x<=b.X;x++){for(t=0,y=b.y;y<=b.Y;y++)if(v[y*W+x]>th)t++;co.push(t)}
    var y0=0,y1=ro.length-1,x1=co.length-1;while(y0<y1&&ro[y0]<2)y0++;while(y1>y0&&ro[y1]<2)y1--;while(x1>0&&!co[x1])x1--;
    var h=(y1-y0+1)*C,cy=(b.y+(y0+y1+1)/2)*C;if(h<P.width*.019)h=P.width*.026;
    return {x1:(b.x+x1+1)*C,y0:cy-h/2,h:h};
  }
  /* a strip of the number, k heights wide from its right end, in grey */
  function strip(P,b,k,h,z){
    var w=b.h*(k+.35),H=b.h*(z===2?1.25:1.5),q=piece(P,{cx:b.x1+b.h*.3-w/2,cy:b.y0+b.h/2,W:w,H:H,a:0},h,function(r,g,l){return .15*r+.6*g+.25*l}),s=Array.from(q.data).sort(function(x,y){return x-y}),lo=s[Math.round(s.length*(z?.001:.02))],hi=s[Math.round(s.length*(z?.4:.6))];
    for(var i=0;i<q.data.length;i++)q.data[i]=Math.max(0,Math.min(255,(q.data[i]-lo)/(hi-lo||1)*255));return q;
  }
  /* a second opinion on الاقتصادية's stamped number, against the stamp's own figures: 8 and 9 look alike to a general reader */
  function stamp(P,nb,M){
    var q=strip(P,nb,4.3,90,0),b=null,Q={bg:255,dk:0},w=q.width;
    function go(r0,r1,rs,t0,t1,ts,ps){ps.forEach(function(p){[1.5,1.6,1.7].forEach(function(z){for(var top=t0;top<=t1;top+=ts)for(var r=r0;r<=r1;r+=rs){var sc=0,t="",lo=1;for(var k=3;k>=0;k--){var d=digit(frame(q,Q,r-(3.5-k)*p,top,p,p*z),M,"s");t=d[0]+t;sc+=d[1];if(d[1]<lo)lo=d[1];if((sc+k)/4<(b?b.sc:.5))break}if(k<0&&(!b||sc/4>b.sc))b={sc:sc/4,t:t,lo:lo,r:r,top:top,p:p}}})})}
    go(w-40,w,4,4,28,4,[32,35,38,41,44]);if(b){var c=b;go(c.r-3,c.r+3,1.5,c.top-3,c.top+3,1.5,[c.p-1.5,c.p,c.p+1.5])}
    return b&&b.sc>.88&&b.lo>.82?b.t:null;
  }
  /* the stickers: another tint, or brighter, than the paper right around them */
  function stickers(P){
    var C=Math.max(6,Math.round(P.width/150)),W=(P.width/C)|0,H=(P.height/C)|0,d=P.data,M=[],x,y,i;
    for(y=0;y<H;y++)for(x=0;x<W;x++){var R=[],G=[],B=[];for(var a=0;a<C;a+=2)for(var e=0;e<C;e+=2){i=((y*C+a)*P.width+x*C+e)*4;R.push(d[i]);G.push(d[i+1]);B.push(d[i+2])}M.push([med(R),med(G),med(B)])}
    var K=6,win=Math.round(W*.34),m=new Uint8Array(W*H);
    for(y=0;y<H;y+=K)for(x=0;x<W;x+=K){var s=[[],[],[]];for(a=Math.max(0,y-win);a<Math.min(H,y+win);a+=3)for(e=Math.max(0,x-win);e<Math.min(W,x+win);e+=3)for(i=0;i<3;i++)s[i].push(M[a*W+e][i]);
      var p=s.map(med),pt=p[0]+p[1]+p[2];
      for(a=y;a<Math.min(H,y+K);a++)for(e=x;e<Math.min(W,x+K);e++){var c=M[a*W+e],t=c[0]+c[1]+c[2]||1,ch=Math.abs(c[0]/t-p[0]/pt)+Math.abs(c[1]/t-p[1]/pt)+Math.abs(c[2]/t-p[2]/pt),l=t/pt;if(l>.96&&ch*16+(l-1)*4>.36)m[a*W+e]=1}}
    for(var k=0;k<2;k++){var n=m.slice();for(y=1;y<H-1;y++)for(x=1;x<W-1;x++)if(!m[y*W+x]&&((m[y*W+x-1]&&m[y*W+x+1])||(k===0&&m[(y-1)*W+x]&&m[(y+1)*W+x])))n[y*W+x]=1;m=n}
    /* two stickers that touch: opened up by one cell first */
    n=m.slice();for(y=1;y<H-1;y++)for(x=1;x<W-1;x++)if(m[y*W+x]&&!(m[y*W+x-1]&&m[y*W+x+1]&&m[(y-1)*W+x]&&m[(y+1)*W+x]))n[y*W+x]=0;
    var out=[];
    var BL=[];blobs(n,W,H).forEach(function(b){var w=b.X-b.x+1,k=w>W*.42?Math.round(w/(W*.285)):1;if(k<2||w>W*.95||b.Y-b.y+1<W*.09||b.n/(w*(b.Y-b.y+1))<.45){BL.push(b);return}
      for(var j=0;j<k;j++){var c=b.c.filter(function(z){var x=z%W;return x>=b.x+w*j/k&&x<b.x+w*(j+1)/k});if(!c.length)continue;var z={x:W,y:H,X:0,Y:0,n:c.length,c:c};c.forEach(function(q){var x=q%W,y=(q/W)|0;if(x<z.x)z.x=x;if(x>z.X)z.X=x;if(y<z.y)z.y=y;if(y>z.Y)z.Y=y});BL.push(z)}});
    BL.forEach(function(b){
      var w=b.X-b.x+1,h=b.Y-b.y+1;if(w<W*.17||w>W*.5||h<W*.09||b.n/(w*h)<.45)return;
      /* the turn of the sticker, from its left and right edges */
      var set={};b.c.forEach(function(c){set[c]=1});
      var T=[];for(x=b.x+Math.round(w*.15);x<=b.X-Math.round(w*.15);x++){for(y=b.y;y<=b.Y&&!set[y*W+x];)y++;T.push([x,y])}
      var B=[];for(x=b.x+Math.round(w*.15);x<=b.X-Math.round(w*.15);x++){for(y=b.Y;y>=b.y&&!set[y*W+x];)y--;B.push([x,y])}
      function slope(L){var q=[];for(var i=0;i<L.length;i++)for(var j=i+Math.round(L.length*.4);j<L.length;j+=2)q.push((L[j][1]-L[i][1])/(L[j][0]-L[i][0]));return med(q)}
      var s1=slope(T),s2=slope(B),a=Math.atan(Math.abs(s1-s2)<.03?(s1+s2)/2:Math.abs(s1)<Math.abs(s2)?s1:s2),ca=Math.cos(a),sa=Math.sin(a),cx=(b.x+b.X+1)/2,cy=(b.y+b.Y+1)/2,U=[],V=[];
      b.c.forEach(function(c){var x=c%W+.5-cx,y=((c/W)|0)+.5-cy;U.push(x*ca+y*sa);V.push(-x*sa+y*ca)});U.sort(function(x,y){return x-y});V.sort(function(x,y){return x-y});
      var q=function(L,p){return L[Math.max(0,Math.min(L.length-1,Math.round(L.length*p)))]},u0=q(U,.004)-1.5,u1=q(U,.996)+1.5,v0=q(V,.004)-1.5,v1=q(V,.996)+1.5,um=(u0+u1)/2,vm=(v0+v1)/2;
      out.push({cx:(cx+um*ca-vm*sa)*C,cy:(cy+um*sa+vm*ca)*C,W:(u1-u0)*C,H:(v1-v0)*C,a:a});
    });
    return out.sort(function(a,b){return a.cy-b.cy});
  }

  function num(t){return +t.replace(",",".")}
  function clean(t){return t.replace(/^[^A-Za-z]*(?:[a-zA-Z\d]{1,2} )?[^A-Za-z]*(?=Cou|Amo|Tim|Nam|P[nua]t|ACC|PLU)/,"").replace(/[“”"'‘’`~|]/g,"").replace(/(\d)\s*[.,]\s+(?=\d)/g,"$1.").replace(/([\d.])B(?=[\dOo.k])/g,"$18").replace(/(\d)[oO](?=[\d.]|kg)/g,"$10").replace(/\s+/g," ").trim()}
  /* the lines of a sticker, top to bottom, into reports and single rolls */
  function parse(L){
    var R=[],cur=null,rolls=[],prev=null,hs=med(L.map(function(l){return l.Y-l.y}));
    L.forEach(function(l){
      var t=clean(l.t),m,h=l.Y-l.y,pv=prev;prev=l;
      if(/Re[pg]o|P\.? ?S\.|PL[UW]/i.test(t)){cur={d:null,items:[],n:null,a:null,line:l,up:null};R.push(cur);if(m=t.match(/(\d\d).?(\d\d).?(\d\d)\)?\s*$/))cur.d=m[1]+m[2]+m[3];return}
      if(cur&&!cur.done&&/^\W*T[il]me/i.test(t)){cur.time=l;cur.up=l}
      if(cur&&!cur.done&&/^\W*Nam|Q.?WT|S.Tot?/i.test(t))cur.up=l;
      if(m=t.match(/(\d{1,4})[.,](\d{3})\s*(?:k|K|h|g)/)||t.match(/(\d{1,4})[^\d\s:\/]{1,2}(\d{3})\s*[kK]/)){
        var g=+(m[1]+"."+m[2]);
        if(!cur&&h<hs*1.6&&L.some(function(q){return /Cou|Amo/.test(q.t)})){cur={d:null,items:[],n:null,a:null,line:l,up:null};R.push(cur)}
        if(!cur||cur.done||h>hs*1.75){rolls.push({g:g,line:l});return}
        var r=t.slice(m.index+m[0].length).match(/(\d{1,6})[.,](\d{2})\s*$/)||t.slice(m.index+m[0].length).match(/\s(\d{1,3})[.,](\d)\s*$/);
        cur.items.push({g:g,k:m[1].length,acc:/ACC|Wei/i.test(t),s:r&&r[2].length===2?+(r[1]+"."+r[2]):null,line:l,up:cur.up});cur.up=l;return}
      if(cur&&!cur.done&&h<hs*1.6&&/\d.*\d.{0,2}\s?[kK][gq8e]/.test(t)&&!/LE/.test(t)){cur.items.push({g:null,k:3,acc:/ACC|Wei/i.test(t),s:null,line:l});return}
      if(cur&&(m=t.match(/^\W*C[ou]\w*\W+(\d{1,3})(?!\d|[.,]\d)/i))){cur.n=+m[1];cur.nl=l;return}
      if(cur&&!cur.nl&&/^\W*C[ou]\w*\W/i.test(t)){cur.nl=l;return}
      if(cur&&(m=t.match(/^\W*A[mn]\w*\W+(\d{1,6})[.,](\d{2})/i))){cur.a=+(m[1]+"."+m[2]);return}
      if(cur&&/P[na]t|Pnt|Time\s?\d\d.\d\d.\d\d/.test(t)&&(cur.n!==null||cur.items.length))cur.done=true;
    });
    return {R:R,rolls:rolls};
  }
  /* the letters of a name line, from its left end: dark ink in columns. T = piece in grey, the line lies between y0 and y1, starting near x0 */
  function glyphs(T,x0,y0,y1,x1){
    var W=T.width,H=T.height,d=T.data,x,y,s=[];x0=Math.max(0,x0|0);x1=Math.min(W-1,x1|0);y0=Math.max(0,y0|0);y1=Math.min(H-1,y1|0);
    if(y1-y0<8||x1-x0<20)return null;
    for(y=y0;y<=y1;y+=2)for(x=x0;x<=x1;x+=2)s.push(d[y*W+x]);s.sort(function(a,b){return a-b});
    var bg=s[Math.round(s.length*.7)],dk=s[Math.round(s.length*.02)],th=bg-(bg-dk)*.42;if(bg-dk<40)return null;
    /* rows: the band with the most ink around its middle */
    var row=[];for(y=y0;y<=y1;y++){var n=0;for(x=x0;x<=x1;x++)if(d[y*W+x]<th)n++;row.push(n)}
    var mid=(y0+y1)/2,best=null,on=-1;for(y=0;y<=row.length;y++){if(y<row.length&&row[y]>0){if(on<0)on=y}else if(on>=0){var sc=0;for(var k=on;k<y;k++)sc+=row[k];sc*=1-Math.abs((on+y)/2+y0-mid)/(y1-y0);if(!best||sc>best.sc)best={a:on+y0,b:y-1+y0,sc:sc};on=-1}}
    if(!best)return null;
    var g=[],cur=null;for(x=x0;x<=x1;x++){var a=1e9,b=-1;n=0;for(y=best.a;y<=best.b;y++)if(d[y*W+x]<th){n++;if(y<a)a=y;b=y}if(n){if(!cur)cur={x:x,X:x,y:a,Y:b,n:0};cur.X=x;cur.n+=n;if(a<cur.y)cur.y=a;if(b>cur.Y)cur.Y=b}else if(cur){g.push(cur);cur=null}}if(cur)g.push(cur);
    g=g.filter(function(q){return q.n>=6});
    return {g:g,th:th,bg:bg,dk:dk,a:best.a,b:best.b};
  }
  /* the scale prints every figure on a fixed pitch, so a figure is compared, place by place, with the scale's own figures. FW x FH frame, k = 1.6 x a sticker 760 wide */
  var FW=14,FH=20,PIT={a:29.3,l:32.9},HH={a:46,l:52.6},K=1.6,SW=760;
  function tone(T,x0,x1,y0,y1){var s=[];for(var y=Math.max(0,y0|0);y<Math.min(T.height,y1);y+=2)for(var x=Math.max(0,x0|0);x<Math.min(T.width,x1);x+=2)s.push(T.data[y*T.width+x]);if(s.length<20)return null;s.sort(function(a,b){return a-b});return {bg:s[Math.round(s.length*.7)],dk:s[Math.round(s.length*.02)]}}
  function frame(T,q,cx,top,p,hh){var r=new Float32Array(FW*FH),W=T.width,H=T.height,d=T.data,z=1/((q.bg-q.dk)||1);
    for(var y=0;y<FH;y++)for(var x=0;x<FW;x++){var sx=cx+(x+.5-FW/2)*p/FW-.5,sy=top+(y+.5)*hh/FH-.5,X=Math.floor(sx),Y=Math.floor(sy),fx=sx-X,fy=sy-Y;if(X<0||Y<0||X>=W-1||Y>=H-1)continue;var i=Y*W+X,v=(q.bg-((d[i]*(1-fx)+d[i+1]*fx)*(1-fy)+(d[i+W]*(1-fx)+d[i+W+1]*fx)*fy))*z;r[y*FW+x]=v<0?0:v>1.1?1.1:v}
    return r}
  function corr(a,b){var n=a.length,sa=0,sb=0,i;for(i=0;i<n;i++){sa+=a[i];sb+=b[i]}sa/=n;sb/=n;var c=0,x=0,y=0;for(i=0;i<n;i++){var u=a[i]-sa,v=b[i]-sb;c+=u*v;x+=u*u;y+=v*v}return c/Math.sqrt(x*y+7)}
  function ink(f){var s=0;for(var i=0;i<f.length;i++)s+=f[i];return s/f.length}
  function digit(f,M,s){var b=["?",-1,-1];for(var d=0;d<10;d++){var t=M[s+d];if(!t)continue;var c=corr(f,t);if(c>b[1])b=[String(d),c,b[1]];else if(c>b[2])b[2]=c}return b}
  /* the code at the left end of a name line. xl = where the line begins, a = the top of its ink */
  function code(T,M,g){
    var x0=g.g[0].x,q=g,best=null;
    ["a","l"].forEach(function(s){for(var dx=-PIT[s]*1.1;dx<=9;dx+=1.5)for(var dy=-9;dy<=6;dy+=1.5){
      var cx=x0+PIT[s]/2+dx,top=g.a+dy,f=frame(T,q,cx,top,PIT[s],HH[s]);if(ink(f)<(s==="a"?.018:.035))continue;var a=digit(f,M,s);if(a[1]<.5)continue;
      var b=digit(frame(T,q,cx+PIT[s],top,PIT[s],HH[s]),M,s),e=ink(frame(T,q,cx+PIT[s],top,PIT[s],HH[s]))<.035,sc=e?a[1]-.02:(a[1]+b[1])/2;if(!best||sc>best.sc)best={sc:sc,s:s,cx:cx,top:top}}});
    if(!best)return null;var t="",lo=1;
    for(var k=0;k<5;k++){var f=frame(T,q,best.cx+k*PIT[best.s],best.top,PIT[best.s],HH[best.s]);if(ink(f)<(best.s==="a"?.015:.035))break;var d=digit(f,M,best.s);if(d[1]<.62)break;t+=d[1]<.76?"?":d[0];if(d[1]<lo)lo=d[1];if(d[1]-d[2]<.06)lo=Math.min(lo,.7)}
    return t?{t:t,sure:lo>=.8&&t.indexOf("?")<0,lo:lo}:null;
  }
  /* figures between x0 and x1 on one line; tail = what the print ends with there: "kg" after a weight. Gives the text on the grid that fits best */
  function figures(T,M,x0,x1,ya,yb,want,bg,more,skip){
    var q=bg||tone(T,x0,x1,ya-30,yb+30);if(!q||q.bg-q.dk<35)return null;var best=null;
    function go(p,r0,r1,rs,t0,t1,ts){for(var right=r0;right<=r1;right+=rs)for(var top=t0;top<=t1;top+=ts){
      var sc=0,t="",lo=1;
      for(var k=want.length-1;k>=0;k--){var f=frame(T,q,right-(want.length-k-.5)*p,top,p,HH.l),w=want.charAt(k),c;
        if(w==="0"){var d=digit(f,M,"l");c=d[1];t=d[0]+t;if(d[1]<lo)lo=d[1];if(d[1]-d[2]<.04)lo=Math.min(lo,.7)}else{c=corr(f,M["l"+w]);t=w+t}
        sc+=c;if((sc+k)/want.length<(best?best.sc:.4)||(want.length>4&&k===want.length-2&&sc<.9))break}
      if(k<0&&(!best||sc/want.length>best.sc))best={sc:sc/want.length,t:t,lo:lo,x:right-want.length*p,X:right,top:top,p:p};
    }}
    go(PIT.l,x0+PIT.l*want.length,x1,5,ya-HH.l/2,yb-HH.l/2,5);
    if(!best)return null;if(!(skip&&best.sc<skip)){var B0=best;[PIT.l,PIT.l*.98].forEach(function(p){go(p,B0.X-4,B0.X+4,2,B0.top-4,B0.top+4,2)})}
    /* the figures before it, one by one, while there are any */
    function near(cx){var b=null;[0,-3,3,-6].forEach(function(e){var f=frame(T,q,cx+e,best.top,best.p,HH.l);if(ink(f)<.045)return;var d=digit(f,M,"l");if(!b||d[1]>b.d[1])b={d:d,e:e}});return b&&b.d[1]>=.56?b:null}
    for(var j=0;best&&j<(more||0);j++){var z=near(best.x-best.p/2);if(!z)break;var d=z.d;best.t=d[0]+best.t;best.x+=z.e-best.p;if(d[1]<best.lo)best.lo=d[1];if(d[1]-d[2]<.04)best.lo=Math.min(best.lo,.7)}
    for(j=0;best&&want==="0"&&j<(more||0);j++){z=near(best.X+best.p/2);if(!z)break;d=z.d;best.t+=d[0];best.X+=best.p;if(d[1]<best.lo)best.lo=d[1];if(d[1]-d[2]<.04)best.lo=Math.min(best.lo,.7)}
    return best;
  }
  /* a line drawn through a figure fills the gaps the print leaves between its places */
  function struck(U,f){
    var q=tone(U,f.x,f.X,f.top,f.top+HH.l);if(!q)return 0;var th=q.bg-(q.bg-q.dk)*.3;
    function full(a,b){var n=0,k=0;for(var x=Math.max(0,Math.round(a));x<=b&&x<U.width;x++){k++;for(var y=Math.round(f.top+HH.l*.2);y<f.top+HH.l*.72;y++)if(U.data[y*U.width+x]<th){n++;break}}return k?n/k:0}
    var i=f.t.indexOf(".");if(i>0)return full(f.x+(i+.12)*f.p,f.x+(i+.88)*f.p);
    return Math.max(full(f.x-f.p*.6,f.x-f.p*.05),full(f.X+f.p*.05,f.X+f.p*.6))}
  /* pen: the print is black, so ink with a colour is a hand's */
  function tint(r,g,b){return Math.max(r,g,b)-Math.min(r,g,b)}
  function gray(r,g,b){return .3*r+.59*g+.11*b}
  function most(l){var c={},b=null;l.forEach(function(x){if(x===null||x===undefined)return;c[x]=(c[x]||0)+1;if(b===null||c[x]>c[b])b=x});return b===null?null:{v:b,n:c[b],all:Object.keys(c).length===1}}
  /* the list's own number for what the scale printed: the scale says 1028 for 10028, and a figure that wasn't clear may be a 9 */
  function listed(c,codes){
    if(!c)return null;var t=c.t,k;if(codes.indexOf(t)>=0)return {c:t,sure:c.sure};
    if(/^10\d\d$/.test(t)&&codes.indexOf("100"+t.slice(2))>=0)return {c:"100"+t.slice(2),sure:false};
    if(t.indexOf("?")>=0){var re=new RegExp("^"+t.replace(/\?/g,"\\d")+"$"),l=codes.filter(function(x){return re.test(x)}),n=l.filter(function(x){return x.charAt(t.indexOf("?"))==="9"});k=n.length===1?n[0]:l.length===1?l[0]:"";return {c:k,sure:false}}
    return {c:t,sure:false};
  }
  function readSticker(P,b,ocr,M,codes,part){
    var out={n:null,items:[],rolls:[],d:null,w:0},L=[],B=b;
    function pass(w){return ocr(piece(P,B,w*B.H/B.W,gray),"block").then(function(l){var k=SW/w;return l.map(function(q){/* a speck read as a letter must not move the line's beginning */
      var wd=(q.w||[]).filter(function(w){return /[A-Za-z]{3}|\d{2}/.test(w.t)})[0],z={t:q.t,x:(wd?wd.x:q.x)*k,y:q.y*k,X:q.X*k,Y:q.Y*k};if(q.b)z.sl=(q.b.y1-q.b.y0)/((q.b.x1-q.b.x0)||1);return z})})}
    return pass(SW).then(function(l){var sl=l.filter(function(q){return q.sl!==undefined&&q.X-q.x>200}).map(function(q){return q.sl});var t=sl.length?med(sl):0,z=1;
      /* «Time: 21:15~24:00» is 17 places long on every sticker: it says how large the print really is here */
      l.forEach(function(q){if(/^\W*T[il]me.{8,14}\W*$/i.test(q.t.replace(/\s/g,""))&&/[iI][mn]e/.test(q.t)){var w=(q.X-q.x)/(17*PIT.l/K-3);if(w>.88&&w<1.14)z=w}});
      B={cx:b.cx,cy:b.cy,W:b.W*z,H:b.H,a:(b.a||0)+(Math.abs(t)<.12?Math.atan(t):0)};out.z=z;return pass(SW)}).then(function(l){
      /* stickers that touch: each is read again by itself */
      var H=SW*B.H/B.W,ps=parse(l).R,cut=[];ps.forEach(function(r,i){if(i)cut.push(r.line.y-85)});
      var last=ps[ps.length-1],e=last&&(last.nl||last.items.length&&last.items[last.items.length-1].line);if(e&&H-(e.Y+75)>230)cut.push(e.Y+(last.items.length&&last.items[0].acc?215:120));
      if(!part&&cut.length){var a=0,out2=[],p=Promise.resolve();cut.concat([H]).forEach(function(c){var y=(a+c)/2-H/2,h=c-a,f=B.W/SW;a=c;if(h<110)return;var sb={cx:B.cx-y*f*Math.sin(B.a),cy:B.cy+y*f*Math.cos(B.a),W:B.W,H:h*f,a:B.a};p=p.then(function(){return readSticker(P,sb,ocr,M,codes,true)}).then(function(r){out2.push(r)})});return p.then(function(){return {parts:out2}})}
      L.push(l);return pass(620)}).then(function(l){if(l.parts)return l;L.push(l);
      var A=L.map(parse),T=out.T=piece(P,B,SW*K*B.H/B.W,function(r,g,l){var t=tint(r,g,l);return gray(r,g,l)+(t>30?(t-30)*7:0)}),C=piece(P,B,SW*B.H/B.W,tint),U=piece(P,B,SW*K*B.H/B.W,gray);
      var base=med(Array.from(C.data).filter(function(x,i){return i%97===0}));
      function pen(x0,x1,y0,y1){var n=0,a=0;for(var y=Math.max(0,y0|0);y<Math.min(C.height,y1);y++)for(var x=Math.max(0,x0|0);x<Math.min(C.width,x1);x++){a++;if(C.data[y*C.width+x]>base+26)n++}return a?n/a:0}
      out.lines=L[0].map(function(q){return q.t});out.txt=L.map(function(l){return l.map(function(q){return q.t}).join(" | ")});
      var all=L[0].concat(L[1]);if(all.some(function(q){return /shan|elec|lectr|instr|ument/i.test(q.t)}))out.w=1;else if(A[0].R.length||A[1].R.length)out.w=2;
      var nR=Math.max(A[0].R.length,A[1].R.length),R0=A[0].R.length>=A[1].R.length?A[0].R:A[1].R,end=0;
      R0.forEach(function(r0){
        var rs=[];A.forEach(function(a){a.R.forEach(function(r){if(Math.abs(r.line.y-r0.line.y)<30)rs.push(r)})});
        var d=most(rs.map(function(r){return r.d}));if(d&&!out.d)out.d=d.v;
        var xs=[];rs.forEach(function(r){[r.time,r.nl,r.line].forEach(function(l){if(l)xs.push(l.x)})});var xl=med(xs),it=[];
        rs.forEach(function(r){r.items.forEach(function(i){var y=(i.line.y+i.line.Y)/2,h=it.filter(function(q){return Math.abs(q.y-y)<22})[0];if(!h){h={y:y,g:[],s:[],k:i.k,acc:i.acc};it.push(h)}if(i.g!==null)h.g.push(i.g.toFixed(3));if(i.s!==null)h.s.push(i.s)})});
        it.sort(function(a,b){return a.y-b.y});
        /* how many rolls: on the line of Count */
        var nl=rs.map(function(r){return r.nl}).filter(Boolean),n=null,ny=nl.length?med(nl.map(function(l){return (l.y+l.Y)/2})):null;
        if(ny!==null){var v=most(rs.map(function(r){return r.n})),z=null;z=figures(T,M,(xl+190)*K,(xl+(it.length&&it[0].acc?410:400))*K,(ny-5)*K,(ny+5)*K,"0",null,2);
          var np=pen(z?z.x/K:xl+280,z?z.X/K:xl+380,ny-16,ny+16)>.02||!!z&&struck(U,z)>.7;n={v:v&&z&&+z.t!==v.v&&z.lo>.74?+z.t:v?+v.v:z?+z.t:null,pen:np,sure:!!(v&&v.all&&z&&+z.t===+v.v&&!np),f:z&&z.t,fl:z&&+z.lo.toFixed(2)}}
        var am=most(rs.map(function(r){return r.a})),sum=0,rows=it.filter(function(q){return q.g.length||q.k}).map(function(q){
          var g=most(q.g),w="0.000kg",f=figures(T,M,(xl+100)*K,(xl+500)*K,(q.y-7)*K,(q.y+7)*K,w,null,3),fv=f?f.t.replace("kg",""):null,s=most(q.s),av=n&&n.v,fit=function(x){var u=s||(it.length===1&&am&&am.v<100?am:null);if(av&&it.length===1&&(x/av<8||x/av>45))return false;return u?Math.abs(u.v*100-x)<Math.max(3.1,x*.006):null};
          var p0=f?pen(f.x/K,f.X/K,q.y-15,q.y+15):0;if(!g)g={v:fv,all:false};var v=g.v,sure=g.all&&fv===g.v&&f.lo>.7;if(fv&&fv!==g.v&&(f.lo>.85&&f.sc>.85||fit(+fv)!==false)&&(f.lo>.74||p0>.02||(!g.all&&f.lo>.66)||(fit(+fv)===true&&fit(+g.v)===false)))v=fv;
          if(!/0$/.test(v))sure=false;
          var st=f?struck(U,f):0,p=p0;if(st>.45)p=1;if(p>.02)sure=false;
          var ys=(q.acc&&ny!==null?ny:q.y)-45,G=glyphs(T,(xl-16)*K,(ys-25)*K,(ys+25)*K,(xl+270)*K),c=G?code(T,M,G):null;
          if(v===null||v===undefined||!(+v>0))return null;sum+=+v;return {y:q.y,g:+v,sure:sure,pen:p>.02,fit:s?fit(+v):null,raw:c,code:listed(c,codes),cpen:pen(xl,xl+90,ys-14,ys+14)>.03,dbg:[q.g.join("/"),fv,f&&+f.lo.toFixed(2),q.s.join("/"),+p0.toFixed(3),"st"+(+st).toFixed(2)]}}).filter(Boolean);
        if(am&&rows.length&&am.v<1000&&Math.abs(am.v*100-sum)<1+rows.length*2.5)rows.forEach(function(r){r.sum=true});
        var R={n:n,items:rows,a:am&&+am.v};out.items.push(R);end=Math.max(end,(ny||0)+90,r0.line.Y);
      });
      /* a single roll's own sticker: its print is twice the size */
      if(!R0.length&&C.height>200){
        var bw=null;[-.105,-.07,-.035,0,.035,.07].forEach(function(da){
          var T2=piece(P,{cx:B.cx,cy:B.cy,W:B.W,H:B.H,a:B.a+da},SW*K/2*B.H/B.W,function(r,g,l){var t=tint(r,g,l);return gray(r,g,l)+(t>30?(t-30)*7:0)}),q2=tone(T2,40,T2.width-20,20,T2.height-20);if(!q2)return;
          for(var y=T2.height*.14;y<T2.height*.6;y+=14){var f=figures(T2,M,T2.width*.28,T2.width-2,y-7,y+7,"0.000kg",q2,1,bw?bw.f.sc-.05:.5);if(f&&(!bw||f.sc>bw.f.sc))bw={f:f,T:T2}}});
        if(bw&&bw.f.sc>.62){var f=bw.f,T2=bw.T,cc=null,yy=f.top+HH.l/2-88;
          [-26,-13,0,13,26].forEach(function(e){var G=glyphs(T2,4,yy+e-34,yy+e+34,T2.width*.75);if(!G)return;for(var j=0;j<Math.min(5,G.g.length);j++){var c=code(T2,M,{g:G.g.slice(j),a:G.a,b:G.b,bg:G.bg,dk:G.dk});if(c&&c.t.length>1&&c.t.indexOf("?")<0&&(!cc||c.lo+(codes.indexOf(c.t)>=0?.2:0)>cc.lo+(codes.indexOf(cc.t)>=0?.2:0)))cc=c}});
          out.rolls.push({g:+f.t.replace("kg",""),lo:f.lo,sc:f.sc,code:listed(cc,codes),raw:cc})}
      }
      return out;
    });
  }
  function read(P,o){
    var out={dye:null,pn:null,pnSure:false,rows:[],n:null,d:null,w:0,notes:[]},nb=numberBox(P),N=[],q=Promise.resolve();
    if(nb)[[36,0],[44,0],[56,0],[72,0],[36,1],[44,1],[56,1],[72,1]].forEach(function(c){q=q.then(function(){return o.ocr(strip(P,nb,4.3,c[0],c[1]),"digits")}).then(function(l){N.push(l.map(function(x){return x.t}).join("").replace(/\s/g,""))})});
    return q.then(function(){
      var D=N.map(function(t){var m=t.match(/0{1,2}([1-9]\d{3})$/);return m?m[1]:null}).filter(Boolean),B=N.map(function(t){return /^[1-9]\d{3}$/.test(t)?t:null}).filter(Boolean),l=D.length>=B.length?D:B,m=most(l);
      if(m&&l.length>=3){out.pn=m.v;out.dye=l===D?"دلتا":"الاقتصادية";out.pnSure=m.n>=6&&m.all;if(!m.all&&l===B&&o.M.s1){var st=stamp(P,nb,o.M);if(st)out.pn=st}}out.N=N;
      if(o.step)o.step(out);
      var S=stickers(P),R=[],p=Promise.resolve();out.boxes=S;S.forEach(function(b){p=p.then(function(){return readSticker(P,b,o.ocr,o.M,o.codes)}).then(function(r){R=R.concat(r.parts||[r])})});return p.then(function(){return R});
    }).then(function(R){
      var rolls=[],tot=0,one=true;
      R.forEach(function(r){if(r.d&&!out.d)out.d=r.d;if(r.w===1||!out.w)out.w=r.w||out.w;rolls=rolls.concat(r.rolls);
        r.items.forEach(function(t){if(t.n&&t.n.v)tot+=t.n.v;t.items.forEach(function(i){out.rows.push({c:i.code?i.code.c:"",cs:!!(i.code&&i.code.sure&&!i.cpen),g:i.g,gs:i.sure&&i.fit!==false,pen:i.pen,n:t.items.length===1&&t.n?t.n.v:null,ns:!!(t.items.length===1&&t.n&&t.n.sure),npen:!!(t.n&&t.n.pen),raw:i.raw&&i.raw.t,fit:i.fit,sum:!!i.sum})})})});
      out.rows=out.rows.filter(function(r,i){return !out.rows.some(function(q,j){return j<i&&q.g===r.g&&(q.c===r.c||!r.c||!q.c)})});
      out.n=tot||null;out.R=R;
      /* a single roll stuck on the paper beside the total: an extra one that isn't his, so it comes off */
      rolls.forEach(function(k){var l=out.rows.filter(function(r){return k.code&&r.c===k.code.c}),r=l.length===1?l[0]:out.rows.length===1?out.rows[0]:null;if(!r||!(k.g>3&&k.g<60)||k.g>=r.g)return;r.roll=k.g;r.rs=k.lo>.72});
      out.rolls=rolls;return out;
    });
  }
  return {read:read,figures:figures,stickers:stickers,numberBox:numberBox,strip:strip,piece:piece,parse:parse,med:med,glyphs:glyphs,tone:tone,frame:frame,corr:corr,PIT:PIT,HH:HH,FW:FW,FH:FH};
})();
if(typeof module!=="undefined")module.exports=PermitRead;
