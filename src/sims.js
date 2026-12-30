/* Live, touchable physics animations for the science desk.
   Use one anywhere a figure goes in a day JSON:  "fig": "sim:stokes?r=2"
   Every curve is computed from the model named in the sim's `model` line; nothing is measured data.
   To add one: add an entry to SIM with title, model, h, controls, draw (and init/step/read if needed),
   then use its sim:name in the day. A control with sweep:seconds moves by itself while playing. */
const DeskSim=(()=>{
const TAU=Math.PI*2,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),lerp=(a,b,t)=>a+(b-a)*t;
const rng=seed=>()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const gauss=r=>Math.sqrt(-2*Math.log(1-r()))*Math.cos(TAU*r());
const f=(x,n=2)=>Number(x).toFixed(n).replace('-','−');
const sup=n=>String(n).replace(/[-0-9]/g,c=>'⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(c)]);
const sci=(x,n=1)=>{if(!x)return'0';const e=Math.floor(Math.log10(Math.abs(x)));return e>-3&&e<4?String(+x.toPrecision(n+1)):f(x/10**e,n)+'×10'+sup(e)};
const LIGHT={ink:'#10131a',mute:'#5a6070',line:'#d5d9e2',bg:'#ffffff',soft:'#eef1f7',blue:'#2a62e8',red:'#d63a3a',orange:'#e07a1d',green:'#12876a',purple:'#7a4bd0',gold:'#c79a1c'};
const DARK={ink:'#e8eaf0',mute:'#9aa1b2',line:'#343b49',bg:'#0e1117',soft:'#1b202b',blue:'#7da2ff',red:'#ff7b7b',orange:'#ffa552',green:'#4fd1a5',purple:'#b99aff',gold:'#e6c35a'};
const alpha=(hex,a)=>hex+Math.round(clamp(a,0,1)*255).toString(16).padStart(2,'0');
const mix=(a,b,t)=>'#'+[1,3,5].map(i=>Math.round(lerp(parseInt(a.substr(i,2),16),parseInt(b.substr(i,2),16),clamp(t,0,1))).toString(16).padStart(2,'0')).join('');

/* ---- drawing helpers ---- */
function text(g,s,x,y,color,align='left',size=12,weight=500){g.font=`${weight} ${size}px Inter,system-ui,sans-serif`;g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;g.fillText(s,x,y)}
function dot(g,x,y,r,color){g.beginPath();g.arc(x,y,r,0,TAU);g.fillStyle=color;g.fill()}
function ring(g,x,y,r,color,w=1.5){g.beginPath();g.arc(x,y,r,0,TAU);g.strokeStyle=color;g.lineWidth=w;g.stroke()}
function seg(g,x1,y1,x2,y2,color,w=1.5,dash){g.beginPath();g.setLineDash(dash||[]);g.moveTo(x1,y1);g.lineTo(x2,y2);g.strokeStyle=color;g.lineWidth=w;g.stroke();g.setLineDash([])}
function arrow(g,x1,y1,x2,y2,color,w=2){const L=Math.hypot(x2-x1,y2-y1);if(L<2)return;const a=Math.atan2(y2-y1,x2-x1),h=Math.min(9,L*.6);
 seg(g,x1,y1,x2-Math.cos(a)*h*.8,y2-Math.sin(a)*h*.8,color,w);g.beginPath();g.moveTo(x2,y2);for(const s of[-.45,.45])g.lineTo(x2-Math.cos(a+s)*h,y2-Math.sin(a+s)*h);g.closePath();g.fillStyle=color;g.fill()}
function box(g,x,y,w,h,fill,stroke,r=6){g.beginPath();g.roundRect(x,y,w,h,r);if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.strokeStyle=stroke;g.lineWidth=1.2;g.stroke()}}
/* axes in a rectangle; returns data->pixel maps. log:true makes y logarithmic */
function axes(g,c,r,xr,yr,{xl='',yl='',log=false,xt,yt,grid=true}={}){
 const {x,y,w,h}=r,X=v=>x+(v-xr[0])/(xr[1]-xr[0])*w,ly=log?Math.log10:v=>v,Y=v=>y+h-(ly(v)-ly(yr[0]))/(ly(yr[1])-ly(yr[0]))*h;
 for(const v of xt||[]){if(grid)seg(g,X(v),y,X(v),y+h,c.line,.6);text(g,String(v).replace('-','−'),X(v),y+h+10,c.mute,'center',10.5,400)}
 for(const v of yt||[]){const val=Array.isArray(v)?v[0]:v,lab=Array.isArray(v)?v[1]:String(v).replace('-','−');if(grid)seg(g,x,Y(val),x+w,Y(val),c.line,.6);text(g,lab,x-5,Y(val),c.mute,'right',10.5,400)}
 seg(g,x,y,x,y+h,c.mute,1);seg(g,x,y+h,x+w,y+h,c.mute,1);
 if(xl)text(g,xl,x+w/2,y+h+25,c.mute,'center',11.5);if(yl)text(g,yl,x-2,y-11,c.mute,'left',11.5);
 return{X,Y,line(fn,color,lw=2,dash,n=140){g.save();g.beginPath();g.rect(x,y-2,w,h+4);g.clip();g.beginPath();g.setLineDash(dash||[]);let on=false;for(let i=0;i<=n;i++){const u=lerp(xr[0],xr[1],i/n),v=fn(u);if(!isFinite(v)||(log&&v<=0)){on=false;continue}on?g.lineTo(X(u),Y(v)):g.moveTo(X(u),Y(v));on=true}g.strokeStyle=color;g.lineWidth=lw;g.stroke();g.setLineDash([]);g.restore()}}}
/* horizontal signed bars, for energy bookkeeping */
function bars(g,c,x,y,w,rows,max){const mid=x+w/2;rows.forEach(([lab,v,col],i)=>{const yy=y+i*30;text(g,lab,x,yy,c.ink,'left',11.5);text(g,(v>0.004?'+':'')+f(v),x+w,yy,c.ink,'right',11.5,600);const L=clamp(v/max,-1,1)*w/2;g.fillStyle=c.soft;g.fillRect(x,yy+8,w,8);g.fillStyle=col;g.fillRect(L<0?mid+L:mid,yy+8,Math.abs(L),8);seg(g,mid,yy+6,mid,yy+18,c.mute,1)})}

const SIM={};

/* ---------- moire ---------- */
SIM.moire={title:'Twist two lattices',model:'Two rigid triangular lattices, equal spacing a, rotated by ±θ/2',h:w=>w<520?430:330,
 controls:[{k:'theta',label:'Twist θ',min:1.5,max:10,step:.05,v:4,unit:'°',sweep:26}],defaults:{a:1},
 L(p){return p.a/(2*Math.sin(p.theta*Math.PI/360))},
 draw(g,s,W,H,c){const p=s.p,nar=W<520,a=p.a,Lm=this.L(p),r=p.cover?{x:0,y:0,w:W,h:H}:{x:0,y:0,w:nar?W:W*.58,h:nar?H-160:H},view=(p.cover?clamp(W/9,44,110):44)*a,k=r.w/view,th=p.theta*Math.PI/180;
  g.save();g.beginPath();g.roundRect(r.x,r.y,r.w,r.h,8);g.clip();g.fillStyle=c.soft;g.fillRect(r.x,r.y,r.w,r.h);
  const cx=r.w*(p.cover?.5:.32),cy=r.h*(p.cover?.5:.86),N=Math.ceil(Math.hypot(r.w,r.h)/k/a/.86)+2,rad=Math.max(1.1,k*a*.3);
  for(const[sg,col]of[[1,c.blue],[-1,c.orange]]){const co=Math.cos(sg*th/2)*a*k,si=Math.sin(sg*th/2)*a*k;g.beginPath();
   for(let j=-N;j<=N;j++)for(let i=-N-(j>>1);i<=N-(j>>1);i++){const u=i+j/2,v=j*.8660254,x=cx+co*u-si*v,y=cy+si*u+co*v;if(x<-4||y<-4||x>r.w+4||y>r.h+4)continue;g.moveTo(x+rad,y);g.arc(x,y,rad,0,TAU)}
   g.fillStyle=alpha(col,.62);g.fill()}
  if(!p.cover){const l=Lm*k,A=[0,-l],B=[l*.8660254,-l/2];g.beginPath();g.moveTo(cx,cy);g.lineTo(cx+A[0],cy+A[1]);g.lineTo(cx+A[0]+B[0],cy+A[1]+B[1]);g.lineTo(cx+B[0],cy+B[1]);g.closePath();g.fillStyle=alpha(c.bg,.35);g.fill();g.strokeStyle=c.ink;g.lineWidth=2.5;g.stroke()}
  g.restore();if(p.cover)return;
  const q=nar?{x:44,y:H-132,w:W-60,h:88}:{x:r.w+58,y:40,w:W-r.w-74,h:H-95},nm=a!==1,mx=nm?Math.ceil(a/(2*Math.sin(.75*Math.PI/180))/5)*5:40;
  const P=axes(g,c,q,[1,10],[0,mx],{xl:'twist angle θ (°)',yl:nm?'moiré length (nm)':'moiré length (units of a)',xt:[2,4,6,8,10],yt:nm?[0,mx/2,mx]:[0,20,40]});
  P.line(t=>a/(2*Math.sin(t*Math.PI/360)),c.blue,2.5);dot(g,P.X(p.theta),P.Y(Lm),6,c.orange)},
 read(s){const p=s.p,L=this.L(p),g=2*Math.sin(p.theta*Math.PI/360);return p.a!==1?[['Moiré length',f(L)+' nm'],['One carrier per cell',sci(1e14/(L*L*.8660254),2)+' cm⁻²'],['Shortest moiré vector g/G',f(g,3)]]:[['Moiré length',f(L,1)+' a'],['Shortest moiré vector g/G',f(g,3)]]}};

/* ---------- brownian exit ---------- */
SIM.brownian={title:'Which end, and how long?',model:'300 independent walkers, no drift, absorbing ends. Exit averages come from complete batches',h:w=>w<520?390:360,
 controls:[{k:'x',label:'Start x/L',min:.05,max:.95,step:.05,v:.25,unit:''}],reset:true,
 init(s){s.r=rng(7);s.done={n:0,right:0,time:0};this.release(s)},release(s){s.w=Array.from({length:300},()=>({x:s.p.x,y:s.r()}));s.tau=0;s.b={n:0,right:0,time:0};s.hold=0},
 change(s){this.init(s)},
 step(s,dt){if(!s.w.length){s.hold+=dt;if(s.hold>1.2)this.release(s);return}
  const total=dt*.075,n=Math.max(1,Math.ceil(total/.0004)),h=total/n;
  for(let i=0;i<n;i++){s.tau+=h;s.w=s.w.filter(w=>{const o=w.x,x=o+Math.sqrt(2*h)*gauss(s.r);let e=x<=0?-1:x>=1?1:0;
   if(!e){if(s.r()<Math.exp(-o*x/h))e=-1;else if(s.r()<Math.exp(-(1-o)*(1-x)/h))e=1}
   if(e){s.b.n++;s.b.time+=s.tau-h/2;if(e>0)s.b.right++;return false}w.x=x;return true})}
  if(!s.w.length)for(const k in s.b)s.done[k]+=s.b[k]},
 draw(g,s,W,H,c){const m=24,w=W-2*m,X=x=>m+x*w,top=18,ch=78;box(g,m,top,w,ch,alpha(c.blue,.1),null,0);g.fillStyle=c.red;g.fillRect(m-6,top-4,6,ch+8);g.fillRect(m+w,top-4,6,ch+8);
  for(const q of s.w)dot(g,X(q.x),top+6+q.y*(ch-12),2.4,alpha(c.blue,.75));seg(g,X(s.p.x),top-6,X(s.p.x),top+ch+6,c.orange,2,[4,3]);text(g,'start',X(s.p.x),top+ch+15,c.orange,'center',11.5,600);
  const nb=25,hist=Array(nb).fill(0);s.w.forEach(q=>hist[clamp(Math.floor(q.x*nb),0,nb-1)]++);const hy=top+ch+88,hm=70;hist.forEach((v,i)=>{const h=Math.min(56,v/hm*56);g.fillStyle=alpha(c.blue,.55);g.fillRect(X(i/nb)+1,hy-h,w/nb-2,h)});seg(g,m,hy,m+w,hy,c.mute,1);text(g,`Still inside: ${s.w.length} of 300`,m+w,hy+12,c.mute,'right',11.5);
  const y0=hy+46,ph=H-y0-38,pw=(W-3*44)/2,a=axes(g,c,{x:40,y:y0,w:pw,h:ph},[0,1],[0,1],{xl:'start x/L',yl:'chance to exit right',xt:[0,.5,1],yt:[0,.5,1]}),b=axes(g,c,{x:40+pw+56,y:y0,w:pw,h:ph},[0,1],[0,.15],{xl:'start x/L',yl:'mean time × D/L²',xt:[0,.5,1],yt:[0,.05,.1,.15]});
  a.line(x=>x,c.green,2.5);b.line(x=>x*(1-x)/2,c.green,2.5);const d=s.done;if(d.n){dot(g,a.X(s.p.x),a.Y(d.right/d.n),5.5,c.orange);dot(g,b.X(s.p.x),b.Y(d.time/d.n),5.5,c.orange)}},
 read(s){const d=s.done,x=s.p.x;return[['Exit right',d.n?`${f(d.right/d.n)} (theory ${f(x)})`:`theory ${f(x)}`],['Mean time × D/L²',d.n?`${f(d.time/d.n,3)} (theory ${f(x*(1-x)/2,3)})`:`theory ${f(x*(1-x)/2,3)}`],['Walkers counted',d.n]]}};

/* ---------- tunnelling ---------- */
const K2=26.25;/* 2 m_e / hbar^2 in 1/(eV nm^2) */
SIM.tunnel={title:'A wave meets a barrier',model:'Exact 1D scattering state, 1 eV barrier, free electron outside, mass m inside (ψ′/m continuous)',h:w=>w<520?400:300,
 controls:[{k:'L',label:'Width',min:.05,max:1.2,step:.01,v:.3,unit:' nm'},{k:'E',label:'Energy',min:.1,max:.9,step:.02,v:.5,unit:' eV'},{k:'m',label:'Mass in barrier',min:.2,max:2,step:.05,v:1,unit:' mₑ'}],
 T(p,L=p.L){const k=Math.sqrt(K2*p.E),q=Math.sqrt(K2*p.m*(1-p.E)),e=q/p.m/k;return 1/(1+((e+1/e)/2)**2*Math.sinh(q*L)**2)},
 psi(p,x){const k=Math.sqrt(K2*p.E),q=Math.sqrt(K2*p.m*(1-p.E)),r=k*p.m/q,A=[.5,r/2],B=[.5,-r/2],inn=z=>{const a=Math.exp(q*(z-p.L)),b=Math.exp(-q*(z-p.L));return[A[0]*a+B[0]*b,A[1]*a+B[1]*b]};
  const p0=inn(0),a=Math.exp(-q*p.L),b=Math.exp(q*p.L),d=[(A[0]*a-B[0]*b)*q/p.m/k,(A[1]*a-B[1]*b)*q/p.m/k],/* d/(i)= [d1,-d0] */I=[(p0[0]+d[1])/2,(p0[1]-d[0])/2],R=[(p0[0]-d[1])/2,(p0[1]+d[0])/2],n=I[0]**2+I[1]**2,div=z=>[(z[0]*I[0]+z[1]*I[1])/n,(z[1]*I[0]-z[0]*I[1])/n];
  if(x<0){const u=div(R),C=Math.cos(k*x),S=Math.sin(k*x);return[C+u[0]*C+u[1]*S,S+u[1]*C-u[0]*S]}if(x<=p.L)return div(inn(x));const C=Math.cos(k*(x-p.L)),S=Math.sin(k*(x-p.L));return div([C,S])},
 draw(g,s,W,H,c){const p=s.p,nar=W<520,w=nar?W:W*.6,h=nar?H-165:H,x0=-1.8,x1=2.4,X=x=>8+(x-x0)/(x1-x0)*(w-16),mid=h*.5,am=h*.2;
  box(g,X(0),h*.12,X(p.L)-X(0),h*.76,alpha(c.orange,.22),c.orange,2);text(g,'barrier',X(p.L/2),h*.06,c.orange,'center',11.5,600);
  for(const[env,col]of[[1,c.mute],[0,c.blue]]){for(const sg of env?[1,-1]:[1]){g.beginPath();for(let i=0;i<=320;i++){const x=lerp(x0,x1,i/320),z=this.psi(p,x),v=env?sg*Math.hypot(...z):z[0]*Math.cos(s.t*3)+z[1]*Math.sin(s.t*3);i?g.lineTo(X(x),mid-v*am):g.moveTo(X(x),mid-v*am)}g.strokeStyle=env?alpha(col,.6):col;g.lineWidth=env?1.2:2.5;g.setLineDash(env?[4,4]:[]);g.stroke();g.setLineDash([])}}
  arrow(g,X(-1.6),h*.93,X(-1),h*.93,c.blue);text(g,'incoming + reflected',X(-.95)+4,h*.93,c.mute,'left',11);text(g,'transmitted',X(1.75),h*.93,c.mute,'center',11);
  const q=nar?{x:44,y:H-136,w:W-60,h:92}:{x:w+58,y:36,w:W-w-74,h:H-88},P=axes(g,c,q,[0,1.2],[1e-8,1],{log:true,xl:'barrier width (nm)',yl:'transmission',xt:[0,.4,.8,1.2],yt:[[1,'1'],[1e-2,'10⁻²'],[1e-4,'10⁻⁴'],[1e-6,'10⁻⁶'],[1e-8,'10⁻⁸']]});P.line(L=>this.T(p,L),c.blue,2.5);dot(g,P.X(p.L),P.Y(this.T(p)),6,c.orange)},
 read(s){const p=s.p,q=Math.sqrt(K2*p.m*(1-p.E));return[['Transmission',sci(this.T(p),2)],['Decay length 1/κ',f(1/q,3)+' nm'],['Twice the width',sci(this.T(p,2*p.L),2)]]}};

/* ---------- gas compression ---------- */
SIM.piston={title:'Squeeze a gas',model:'Monatomic ideal gas, slow (reversible) piston. Energies in units of the starting N·kT',h:w=>w<520?370:270,
 controls:[{k:'V',label:'Volume',min:.4,max:1,step:.01,v:1,unit:' V₀',sweep:9}],toggle:{k:'bath',on:'Touching heat bath',off:'Insulated',v:1},
 init(s){const r=rng(3);s.g=Array.from({length:70},()=>({x:r(),y:r(),a:r()*TAU,v:Math.sqrt(gauss(r)**2+gauss(r)**2)*.22+.05}))},
 temp(p){return p.bath?1:Math.pow(1/p.V,2/3)},
 step(s,dt){const v=Math.sqrt(this.temp(s.p));s.g.forEach(q=>{q.x+=Math.cos(q.a)*q.v*v*dt/s.p.V;q.y+=Math.sin(q.a)*q.v*v*dt*2;if(q.x<0||q.x>1){q.a=Math.PI-q.a;q.x=clamp(q.x,0,1)}if(q.y<0||q.y>1){q.a=-q.a;q.y=clamp(q.y,0,1)}})},
 draw(g,s,W,H,c){const p=s.p,nar=W<520,w=nar?W:W*.56,h=nar?H-160:H,x=16,y=34,bw=w-32,bh=h-104,V=p.V,T=this.temp(p),px=x+bw*V,col=mix(c.blue,c.red,(T-1)/.85),dir=s.last===undefined?0:Math.sign(s.last-V);s.last=V;if(dir)s.dir=dir;const mv=s.dir||0;
  box(g,x,y,bw,bh,null,c.mute,2);g.fillStyle=alpha(col,.13);g.fillRect(x,y,bw*V,bh);s.g.forEach(q=>dot(g,x+5+q.x*(bw*V-10),y+5+q.y*(bh-10),3,col));g.fillStyle=c.mute;g.fillRect(px,y,9,bh);g.fillRect(px+9,y+bh/2-3,Math.max(0,bw-bw*V+6),6);
  text(g,'T = '+f(T)+' T₀',x,y-16,col,'left',13,600);const by=y+bh;box(g,x,by+34,bw,28,p.bath?alpha(c.orange,.25):c.soft,p.bath?c.orange:c.line,4);text(g,p.bath?'heat bath at T₀':'insulation',x+bw/2,by+48,c.ink,'center',12);
  if(p.bath&&mv&&V<.995)for(let i=0;i<3;i++){const ax=x+bw*V*(i+1)/4;mv>0?arrow(g,ax,by+4,ax,by+31,c.orange,2.5):arrow(g,ax,by+31,ax,by+4,c.orange,2.5)}if(mv)arrow(g,px+(mv>0?44:16),y-14,px+(mv>0?16:44),y-14,c.green);
  const on=p.bath?-Math.log(V):1.5*(T-1),Q=p.bath?Math.log(V):0,dS=p.bath?Math.log(V):0,R=[['Work done on gas',on,c.green],['Heat into gas',Q,c.orange],['Change in internal energy',on+Q,c.blue],['Entropy change / Nk',dS,c.purple]];nar?bars(g,c,16,H-140,W-32,R,1.3):bars(g,c,w+24,60,W-w-40,R,1.3)},
 read(s){const p=s.p,T=this.temp(p);return[['Pressure',f(T/p.V)+' P₀'],['Temperature',f(T)+' T₀']]}};

/* ---------- dielectric in a capacitor ---------- */
SIM.dielectric={title:'Slide a slab into a capacitor',model:'Ideal plates, κ = 4, fringing ignored. Energies in units of ½C₀V₀²',h:w=>w<520?370:270,
 controls:[{k:'x',label:'Inserted',min:0,max:1,step:.01,v:.3,unit:'',sweep:9}],toggle:{k:'batt',on:'Battery connected',off:'Disconnected',v:1},
 draw(g,s,W,H,c){const p=s.p,K=4,C=1+(K-1)*p.x,V=p.batt?1:1/C,Q=C*V,nar=W<520,w=nar?W:W*.56,h=nar?H-145:H,x=52,bw=w*.52,y1=58,y2=h-68;
  g.fillStyle=alpha(c.purple,.28);const sx=x+bw*(p.x-1)+bw;box(g,x+bw-bw*p.x,y1+13,bw,y2-y1-14,alpha(c.purple,.28),c.purple,3);text(g,'κ = 4',x+bw-bw*p.x+bw/2,(y1+y2)/2+8,c.purple,'center',13,600);
  g.fillStyle=c.mute;g.fillRect(x,y1,bw,10);g.fillRect(x,y2,bw,10);
  const n0=8;/* uniform V: charge density is κ times larger over the filled part */const put=(a,b,dens)=>{const n=Math.round(dens*(b-a)*n0);for(let i=0;i<n;i++){const xx=x+bw*lerp(a,b,(i+.5)/n);dot(g,xx,y1+5,4,c.red);dot(g,xx,y2+5,4,c.blue)}};put(0,1-p.x,V);put(1-p.x,1,K*V);
  const bx=20;if(p.batt){g.strokeStyle=c.mute;g.lineWidth=2;g.beginPath();g.moveTo(x,y1+5);g.lineTo(bx,y1+5);g.lineTo(bx,(y1+y2)/2-5);g.moveTo(bx,(y1+y2)/2+6);g.lineTo(bx,y2+5);g.lineTo(x,y2+5);g.stroke();seg(g,bx-13,(y1+y2)/2-5,bx+13,(y1+y2)/2-5,c.ink,2.5);seg(g,bx-7,(y1+y2)/2+6,bx+7,(y1+y2)/2+6,c.ink,4)}
  const F=(K-1)*(p.batt?1:1/(C*C)),fy=y2+34;arrow(g,x+bw+12,fy,x+bw+12-24-F*18,fy,c.green,3);text(g,nar?'pulled inward':'force on slab: always inward',x+bw+22,fy,c.green,'left',11.5,600);text(g,`C = ${f(C)} C₀    V = ${f(V)} V₀    Q = ${f(Q)} Q₀`,16,20,c.ink,'left',12.5,600);
  const src=p.batt?2*(C-1):0,dU=p.batt?C-1:1/C-1,R=[['Work by battery',src,c.gold],['Change in field energy',dU,c.blue],['Mechanical work on slab',src-dU,c.green]];nar?bars(g,c,16,H-112,W-32,R,6):bars(g,c,w+24,76,W-w-40,R,6)},
 read(s){return s.p.batt?[['Battery pays','half to the field, half to pulling']]:[['No battery','field energy itself pays for the pull']]}};

/* ---------- two level ---------- */
SIM.levels={title:'Many states against a gap',model:'Boltzmann weights: 1 ground state, g excited states at energy Δ',h:w=>w<520?390:270,
 controls:[{k:'T',label:'kT/Δ',min:.05,max:1.5,step:.01,v:.2,unit:'',sweep:12},{k:'g',label:'Excited states g',min:1,max:100,step:1,v:100,unit:''}],
 p(g,T){return g*Math.exp(-1/T)/(1+g*Math.exp(-1/T))},init(s){const r=rng(5);s.d=Array.from({length:80},(_,i)=>({u:(i+.5)/80,x:r(),j:r()}));s.d.sort((a,b)=>a.j-b.j)},
 draw(g,s,W,H,c){const p=s.p,nar=W<520,w=nar?W:W*.46,h=nar?200:H,pe=this.p(p.g,p.T),y0=h-34,y1=66,x=16,bw=w-32;const n=Math.min(p.g,25);
  seg(g,x,y0,x+bw,y0,c.ink,3);for(let i=0;i<n;i++)seg(g,x+bw*i/n+1,y1,x+bw*(i+1)/n-1,y1,c.orange,3);text(g,`${p.g} state${p.g>1?'s':''} at Δ`,x,y1+13,c.orange,'left',12,600);text(g,'1 state at 0',x,y0+15,c.ink,'left',12,600);
  s.d.forEach((q,i)=>{const up=q.u<pe,tx=x+8+(i%40)/40*(bw-16),ty=(up?y1:y0)-9-Math.floor(i/40)*11;q.y=q.y===undefined?ty:lerp(q.y,ty,.18);dot(g,tx,q.y,4,mix(c.blue,c.orange,(y0-q.y)/(y0-y1)))});
  const q=nar?{x:40,y:236,w:W-56,h:H-280}:{x:w+48,y:36,w:W-w-64,h:H-84},P=axes(g,c,q,[0,1.5],[0,1],{xl:'kT/Δ',yl:'fraction excited',xt:[0,.5,1,1.5],yt:[0,.5,1]});P.line(T=>T>0?this.p(p.g,T):0,c.orange,2.5);if(p.g>1){const Te=1/Math.log(p.g);if(Te<1.5){seg(g,P.X(Te),q.y,P.X(Te),q.y+q.h,c.green,1.5,[4,3]);text(g,'equal at 1/ln g',P.X(Te)+5,q.y+q.h-12,c.green,'left',11.5,600)}}dot(g,P.X(p.T),P.Y(pe),6,c.blue)},
 read(s){const p=s.p;return[['Fraction excited',f(this.p(p.g,p.T))],['Equal populations at kT/Δ',p.g>1?f(1/Math.log(p.g),3):'never (g = 1)']]}};

/* ---------- Chern number of the QWZ model ---------- */
SIM.chern={title:'Berry curvature adds up to an integer',model:'Qi–Wu–Zhang model, d = (sin kx, sin ky, m + cos kx + cos ky), lower band. Overall sign is a convention',h:w=>w<520?430:320,
 controls:[{k:'m',label:'Mass m',min:-3,max:3,step:.02,v:-1.2,unit:'',sweep:24}],
 calc(s){const m=s.p.m,N=40;if(s.cm===m)return;s.cm=m;const d=(i,j)=>{const x=TAU*i/N-Math.PI,y=TAU*j/N-Math.PI,v=[Math.sin(x),Math.sin(y),m+Math.cos(x)+Math.cos(y)],n=Math.hypot(...v)||1e-9;return v.map(q=>q/n)};const D=[];for(let i=0;i<=N;i++){D.push([]);for(let j=0;j<=N;j++)D[i].push(d(i,j))}
  const tri=(a,b,c)=>{const num=a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]),dt=(u,v)=>u[0]*v[0]+u[1]*v[1]+u[2]*v[2];return 2*Math.atan2(num,1+dt(a,b)+dt(b,c)+dt(c,a))};
  s.F=[];let tot=0;for(let i=0;i<N;i++)for(let j=0;j<N;j++){const o=(tri(D[i][j],D[i+1][j],D[i+1][j+1])+tri(D[i][j],D[i+1][j+1],D[i][j+1]))/2;s.F.push(o);tot+=o}s.C=tot/TAU;s.gap=2*Math.min(...[[1,1],[1,-1],[-1,-1]].map(([a,b])=>Math.abs(m+a+b)))},
 draw(g,s,W,H,c){this.calc(s);const N=40,na=W<520,S=na?Math.min(W-90,230):H-58,x=na?(W-S)/2:34,y=26,cl=S/N,mx=Math.max(...s.F.map(Math.abs));
  for(let i=0;i<N;i++)for(let j=0;j<N;j++){const v=s.F[i*N+j]/mx;g.fillStyle=mix(c.soft,v>0?c.red:c.blue,Math.pow(Math.abs(v),.6));g.fillRect(x+i*cl,y+S-(j+1)*cl,cl+.6,cl+.6)}g.strokeStyle=c.mute;g.lineWidth=1;g.strokeRect(x,y,S,S);text(g,'Berry curvature over the Brillouin zone',x,y-13,c.mute,'left',11.5);text(g,'kx',x+S/2,y+S+13,c.mute,'center',12);text(g,'ky',x-13,y+S/2,c.mute,'center',12);
  const q=na?{x:40,y:H-108,w:W-56,h:66}:{x:x+S+62,y:H*.5,w:W-x-S-80,h:H*.5-48};const nx=na?0:q.x,m=s.p.m;
  if(!na){const gapless=s.gap<.08;text(g,gapless?'gap closed':'C = '+f(Math.round(s.C),0),nx,62,gapless?c.orange:c.ink,'left',34,700);text(g,gapless?'C is not defined here':'red and blue areas add to 2πC',nx,94,c.mute,'left',12)}
  const P=axes(g,c,q,[-3,3],[0,4],{xl:'mass m',yl:'band gap (units of hopping)',xt:[-2,0,2],yt:[0,2,4]});P.line(z=>2*Math.min(Math.abs(z+2),Math.abs(z),Math.abs(z-2)),c.green,2.5,null,300);dot(g,P.X(m),P.Y(s.gap),6,c.orange)},
 read(s){this.calc(s);const o=s.gap<.08;return[['Chern number C',o?'gap closed':f(Math.round(s.C),0)],['Gap',f(s.gap)],['C changes only when','the gap closes (m = −2, 0, 2)']]}};

/* ---------- anomalous velocity ---------- */
SIM.berry={title:'Sideways drift from Berry curvature',model:'Toy band with Ω(k) ∝ cos kx + cos ky (integral zero), electrons fill a disc around k = 0',h:w=>w<520?400:300,
 controls:[{k:'fill',label:'Band filling',min:.05,max:1,step:.01,v:.25,unit:'',sweep:14}],
 init(s){s.k=[];for(let i=0;i<17;i++)for(let j=0;j<17;j++){const a=(i+.5)/17*TAU-Math.PI,b=(j+.5)/17*TAU-Math.PI;s.k.push([a,b,Math.cos(a)+Math.cos(b),Math.hypot(a,b)])}s.k.sort((a,b)=>a[3]-b[3]);s.cum=[0];s.k.forEach(q=>s.cum.push(s.cum[s.cum.length-1]+q[2]));s.max=Math.max(...s.cum)},
 draw(g,s,W,H,c){const na=W<520,n=Math.round(s.p.fill*s.k.length),S=na?170:H-60,x=na?18:30,y=28,cl=S/17;text(g,'k-space: filled states',x,y-13,c.mute,'left',11.5);
  s.k.forEach(([a,b,o],i)=>{const px=x+(a+Math.PI)/TAU*S-cl/2,py=y+S-(b+Math.PI)/TAU*S-cl/2,col=o>0?c.red:c.blue;g.fillStyle=mix(c.soft,col,Math.abs(o)/2*(i<n?1:.22));g.fillRect(px,py,cl-1,cl-1)});g.strokeStyle=c.mute;g.strokeRect(x,y,S,S);text(g,'red: Ω > 0   blue: Ω < 0',x,y+S+14,c.mute,'left',11);
  const rx=x+S+22,rw=W-rx-14,ry=y,rh=na?S:H*.52;box(g,rx,ry,rw,rh,c.soft,null,6);text(g,'real space',rx,y-13,c.mute,'left',11.5);const step=Math.max(1,Math.floor(n/28));for(let i=0,j=0;i<n;i+=step,j++){const o=s.k[i][2],ph=(s.t*.25+j*.618)%1,sx=rx+10+(rw-20)*((j*.7549)%1),yy=ry+rh/2-(ph-.5)*o*rh*.45;dot(g,sx,yy,4.5,alpha(o>0?c.red:c.blue,.95*Math.sin(Math.PI*ph)))}
  arrow(g,rx+10,ry+rh-12,rx+44,ry+rh-12,c.orange,2.5);text(g,'force ħk̇',rx+50,ry+rh-12,c.orange,'left',11.5,600);
  const q=na?{x:40,y:H-128,w:W-56,h:84}:{x:rx+30,y:H*.52+62,w:rw-34,h:H-(H*.52+62)-38},P=axes(g,c,q,[0,1],[0,1.1],{xl:'band filling',yl:'net Hall response (norm.)',xt:[0,.5,1],yt:[0,1]});P.line(u=>s.cum[Math.round(u*s.k.length)]/s.max,c.green,2.5);dot(g,P.X(s.p.fill),P.Y(s.cum[n]/s.max),6,c.orange)},
 read(s){const n=Math.round(s.p.fill*s.k.length);return[['Net Hall response',f(s.cum[n]/s.max)],['Full band','red and blue cancel, C = 0']]}};

/* ---------- Landau levels ---------- */
SIM.landau={title:'Landau levels sweep through the Fermi level',model:'Clean 2DEG, GaAs mass 0.067, n = 3×10¹¹ cm⁻², spin splitting ignored. Plateau widths are drawn by hand',h:w=>w<520?440:320,
 controls:[{k:'B',label:'Field B',min:.8,max:8,step:.02,v:2,unit:' T',sweep:22}],
 nu(B){return 3e15*6.62607e-34/(1.602177e-19*B)},hw(B){return 1.7279*B},ef(B){return this.hw(B)*(Math.ceil(this.nu(B)/2-1e-9)-.5)},
 rxy(B){const x=this.nu(B)/2,n=Math.floor(x),u=clamp((x-n-.5)/.22+.5,0,1),k=n+u*u*(3-2*u);return k>0?12.906/k:NaN},
 draw(g,s,W,H,c){const na=W<520,B=s.p.B,a={x:44,y:32,w:na?W-60:W*.44-44,h:na?150:H-84},q=na?{x:44,y:260,w:W-60,h:H-306}:{x:W*.44+62,y:32,w:W*.56-78,h:H-84};
  const P=axes(g,c,a,[0,8],[0,30],{xl:'magnetic field (T)',yl:'energy (meV)',xt:[0,2,4,6,8],yt:[0,10,20,30]});for(let n=0;n<14;n++)P.line(b=>this.hw(b)*(n+.5),alpha(c.blue,n<this.nu(B)/2?.95:.35),1.5,null,2);P.line(b=>b<.4?NaN:this.ef(b),c.orange,2.5,null,600);seg(g,P.X(B),a.y,P.X(B),a.y+a.h,c.mute,1,[4,3]);dot(g,P.X(B),P.Y(this.ef(B)),6,c.orange);text(g,'Fermi level',a.x+a.w-4,a.y+10,c.orange,'right',11.5,600);
  const R=axes(g,c,q,[0,8],[0,16],{xl:'magnetic field (T)',yl:'Hall resistance (kΩ)',xt:[0,2,4,6,8],yt:[0,[3.227,'h/8e²'],[6.453,'h/4e²'],[12.906,'h/2e²']]});R.line(b=>12.906*2/this.nu(b),alpha(c.mute,.8),1.3,[4,4]);R.line(b=>this.rxy(b),c.green,2.5,null,500);dot(g,R.X(B),R.Y(this.rxy(B)),6,c.orange);text(g,'dashed: classical B/ne',q.x+8,q.y+8,c.mute,'left',11)},
 read(s){const B=s.p.B;return[['Filling ν',f(this.nu(B))],['Level spacing ħω',f(this.hw(B),1)+' meV'],['Magnetic length',f(25.656/Math.sqrt(B),1)+' nm']]}};

/* ---------- mobility edge ---------- */
SIM.mobility={title:'Filling states that do not conduct',model:'Toy density of states at T = 0: extended bands plus a localized impurity peak in the gap',h:w=>w<520?430:320,
 controls:[{k:'E',label:'Fermi level',min:0,max:1,step:.005,v:.45,unit:'',sweep:14}],
 ext(e){return e<.2?Math.sqrt(.2-e)*2.2:e>.8?Math.sqrt(e-.8)*2.2:0},loc(e){return .55*Math.exp(-(((e-.5)/.06)**2))},
 init(s){s.n=[0];for(let i=0;i<400;i++){const e=(i+.5)/400;s.n.push(s.n[i]+(this.ext(e)+this.loc(e))/400)}},n(s,e){return s.n[Math.round(clamp(e,0,1)*400)]},
 draw(g,s,W,H,c){const na=W<520,E=s.p.E,a={x:30,y:32,w:na?W-46:W*.44-30,h:na?150:H-84};const P=axes(g,c,a,[0,1],[0,1.1],{xl:'energy',yl:'density of states'});
  for(const[fn,col]of[[this.ext,c.blue],[this.loc,c.orange]]){g.beginPath();g.moveTo(P.X(0),P.Y(0));for(let i=0;i<=200;i++){const e=E*i/200;g.lineTo(P.X(e),P.Y(fn(e)))}g.lineTo(P.X(E),P.Y(0));g.fillStyle=alpha(col,.45);g.fill();P.line(fn,col,2,null,300)}
  seg(g,P.X(E),a.y,P.X(E),a.y+a.h,c.ink,2);text(g,'valence',P.X(.09),a.y+10,c.blue,'center',11,600);text(g,'localized',P.X(.5),a.y+34,c.orange,'center',11,600);text(g,'conduction',a.x+a.w,a.y-10,c.blue,'right',11,600);
  const bx=na?30:W*.44+34,bw=W-bx-16,by=na?250:32,bh=na?(H-by-42-30)/2:(H-84-34)/2,A=axes(g,c,{x:bx,y:by,w:bw,h:bh},[0,1],[0,s.n[400]*1.08],{yl:'carriers added'}),D=axes(g,c,{x:bx,y:by+bh+34,w:bw,h:bh},[0,1],[0,1.1],{yl:'band conduction σxx',xl:'Fermi level'});
  A.line(e=>this.n(s,e),c.green,2.5,null,400);D.line(e=>this.ext(e),c.purple,2.5,null,300);dot(g,A.X(E),A.Y(this.n(s,E)),6,c.green);dot(g,D.X(E),D.Y(this.ext(E)),6,c.purple)},
 read(s){const E=s.p.E,x=this.ext(E),l=this.loc(E);return[['At the Fermi level',x>.02?'extended states':l>.02?'localized states':'no states'],['Compressible?',x+l>.02?'yes':'no'],['Conducts at T = 0?',x>.02?'yes':'no']]}};

/* ---------- Stokes ---------- */
SIM.stokes={title:'Two beads settling',model:'Isolated spheres of equal density in slow flow. Stokes drag = 6πηrv. Terminal speed ∝ radius². Both positions freeze when B reaches the line',h:()=>300,controls:[{k:'r',label:'Radius of B / A',min:1,max:3,step:.05,v:2,unit:''}],
 step(s,dt){s.z=(s.z||0)+dt*.07;if(s.z*s.p.r**2>1.35)s.z=0},
 draw(g,s,W,H,c){const z=Math.min(s.z||0,1/s.p.r**2),cw=Math.min(210,W*.7),x=W/2-cw/2,y=14,h=H-28;box(g,x,y,cw,h,alpha(c.blue,.13),c.mute,6);const y0=y+44,D=h-80,ra=9,rb=ra*s.p.r,ya=y0+z*D,yb=y0+z*s.p.r**2*D;seg(g,x,y0+D,x+cw,y0+D,c.mute,1,[4,4]);for(const[k,yy,r,col,l]of[[.28,ya,ra,c.orange,'A'],[.68,yb,rb,c.green,'B']]){const X=x+cw*k;seg(g,X,y0,X,yy,alpha(col,.5),3,[3,4]);dot(g,X,yy,r,col);text(g,l,X,y+16,col,'center',14,700)}},
 read(s){return[['Speed of B / A',f(s.p.r**2)],['Weight ratio',f(s.p.r**3)],['Drag ratio at equal speed',f(s.p.r)]]}};

/* ---------- Andreev reflection ---------- */
SIM.andreev={title:'Electron in, hole back, pair across',model:'Blonder–Tinkham–Klapwijk at T = 0, energy below the gap. Z is the barrier strength',h:w=>w<520?390:270,
 controls:[{k:'Z',label:'Barrier Z',min:0,max:2,step:.05,v:.3,unit:''},{k:'E',label:'Energy E/Δ',min:0,max:.98,step:.02,v:.2,unit:''}],
 A(e,Z){return 1/(e*e+(1-e*e)*(1+2*Z*Z)**2)},init(s){s.r=rng(12);s.u=0;s.hole=true},step(s,dt){s.u+=dt*.38;if(s.u>=1){s.u-=1;s.hole=s.r()<this.A(s.p.E,s.p.Z)}},
 draw(g,s,W,H,c){const na=W<520,w=na?W:W*.56,h=na?200:H,m=w*.5,y=h*.5;box(g,8,30,m-8,h-46,alpha(c.gold,.14),null,6);box(g,m,30,w-m-8,h-46,alpha(c.purple,.16),null,6);text(g,'normal metal',m/2+4,16,c.gold,'center',12,600);text(g,'superconductor',m+(w-m)/2-4,16,c.purple,'center',12,600);if(s.p.Z>0){g.fillStyle=alpha(c.ink,.75);g.fillRect(m-1-s.p.Z*2,30,2+s.p.Z*4,h-46)}
  const u=s.u;if(u<.45){const x=lerp(26,m-12,u/.45);dot(g,x,y,8,c.blue);text(g,'electron',x,y-20,c.blue,'center',12,600);arrow(g,x+12,y,x+30,y,c.blue)}else{const v=(u-.45)/.55,x=lerp(m-12,26,v);if(s.hole){ring(g,x,y,8,c.red,2.5);text(g,'hole',x,y-20,c.red,'center',12,600);arrow(g,x-12,y,x-30,y,c.red);const X=lerp(m+16,w-34,v);g.beginPath();g.ellipse(X,y,20,12,0,0,TAU);g.fillStyle=alpha(c.purple,.25);g.fill();dot(g,X-8,y,6,c.blue);dot(g,X+8,y,6,c.blue);text(g,'Cooper pair',X,y+26,c.purple,'center',12,600)}else{dot(g,x,y,8,c.blue);text(g,'electron bounces',Math.max(56,x),y-20,c.blue,'center',12,600);arrow(g,x-12,y,x-30,y,c.blue)}}
  const q=na?{x:40,y:240,w:W-56,h:H-284}:{x:w+48,y:36,w:W-w-64,h:H-84},P=axes(g,c,q,[0,1],[0,1.05],{xl:'energy E/Δ',yl:'Andreev probability',xt:[0,.5,1],yt:[0,.5,1]});P.line(e=>this.A(e,s.p.Z),c.red,2.5);dot(g,P.X(s.p.E),P.Y(this.A(s.p.E,s.p.Z)),6,c.orange)},
 read(s){const A=this.A(s.p.E,s.p.Z);return[['Hole comes back',f(100*A,0)+'%'],['Ordinary bounce',f(100*(1-A),0)+'%'],['Average charge moved',f(2*A)+' e']]}};

/* ---------- heat spreading ---------- */
SIM.heat={title:'A warm spot spreads',model:'1D strips with ends held cold, same starting pulse, exact series solution',h:w=>w<520?320:290,
 controls:[{k:'ratio',label:'Diffusivity of B / A',min:1,max:10,step:.5,v:4,unit:''}],
 u(x,t){let v=0;for(let n=1;n<40;n+=2)v+=Math.sin(n*Math.PI/2)*Math.sin(n*Math.PI*x)*Math.exp(-n*n*Math.PI*Math.PI*(t+.0012));return 2*v*.1228},
 step(s,dt){s.q=((s.q||0)+dt*.12)%1},change(s){s.q=0},
 draw(g,s,W,H,c){const t=(s.q||0)**2*.06,x=40,w=W-56;[['A',1,c.blue],['B',s.p.ratio,c.orange]].forEach(([l,r,col],i)=>{const y=14+i*34;for(let j=0;j<90;j++){g.fillStyle=mix(c.soft,c.red,Math.pow(clamp(this.u((j+.5)/90,t*r),0,1),.7));g.fillRect(x+w*j/90,y,w/90+.7,22)}text(g,l,18,y+11,col,'center',15,700)});
  const P=axes(g,c,{x,y:106,w,h:H-150},[0,1],[0,1.05],{xl:'position / length',yl:'temperature rise (start = 1)',xt:[0,.5,1],yt:[0,.5,1]});P.line(z=>this.u(z,t),c.blue,2.5);P.line(z=>this.u(z,t*s.p.ratio),c.orange,2.5)},
 read(s){return[['Width while far from the ends','∝ √(αt)'],['B spreads wider by',f(Math.sqrt(s.p.ratio))+'×'],['B reaches the ends sooner by',f(s.p.ratio,1)+'×']]}};

/* ---------- Seebeck: voltage builds until the current stops ---------- */
SIM.seebeck={title:'Heat one end, watch a voltage build',model:'Toy: |S| = 100 µV/K, open circuit. Voltage charges up as 1 − exp(−t/τ) until the net current is zero; τ is slowed and the pile-up of dots exaggerated for the eye',h:w=>w<520?430:390,
 controls:[{k:'dT',label:'Hot minus cold',min:0,max:1,step:.05,v:.6,unit:' K'}],toggle:{k:'el',on:'Electrons',off:'Holes',v:1},
 init(s){const r=rng(21);s.q=Array.from({length:70},()=>({u:r(),y:r(),d:r()}));s.c=0},change(s){s.c=0},
 V(p){return (p.el?-1:1)*100*p.dT},frac(s){return 1-Math.exp(-s.c/1.6)},
 step(s,dt){s.c+=dt;if(s.c>10)s.c=0},
 draw(g,s,W,H,c){const p=s.p,m=14,hw=Math.min(50,W*.12),x=m+hw,bw=W-2*x,y=34,bh=74,F=this.frac(s),lean=1+1.3*p.dT*F,col=p.el?c.blue:c.red;
  box(g,m,y,hw+3,bh,mix(c.soft,c.red,.15+.8*p.dT),c.red,5);box(g,W-m-hw-3,y,hw+3,bh,mix(c.bg,c.blue,.3),c.blue,5);text(g,'hot',m+hw/2,y+bh/2,p.dT>.4?'#ffffff':c.ink,'center',12,700);text(g,'cold',W-m-hw/2,y+bh/2,c.ink,'center',12,700);
  const gr=g.createLinearGradient(x,0,x+bw,0);gr.addColorStop(0,mix(c.soft,c.red,.4*p.dT));gr.addColorStop(1,c.soft);g.fillStyle=gr;g.fillRect(x,y,bw,bh);g.strokeStyle=c.mute;g.lineWidth=1;g.strokeRect(x,y,bw,bh);
  s.q.forEach(q=>{const z=1-Math.pow(1-q.u,lean),hot=1-z,a=2+3.5*(1-(1-hot)*p.dT),X=x+7+z*(bw-14)+a*Math.sin(s.t*7+q.d*40),Y=y+8+q.y*(bh-16)+a*Math.cos(s.t*6+q.d*70);dot(g,X,Y,3.2,col)});
  text(g,p.el?'dots: electrons (−)':'dots: holes (+)',W/2,y-14,col,'center',12,600);
  const by=y+bh,vs=p.dT*F>.04;if(vs){text(g,p.el?'+':'−',x+12,by+15,c.gold,'center',20,700);text(g,p.el?'−':'+',x+bw-12,by+15,c.gold,'center',20,700)}
  const cur=p.dT*(1-F);if(cur>.03)arrow(g,W/2-20-60*cur,by+17,W/2+20+60*cur,by+17,col,3);text(g,cur>.03?'net flow of carriers':p.dT?'no net flow: heat push = voltage push':'no temperature difference, nothing happens',W/2,by+34,c.mute,'center',11.5);
  const w2=(W-46-60-14)/2,ay=by+78,ah=H-ay-44,A=axes(g,c,{x:42,y:ay,w:w2,h:ah},[0,10],[0,1.1],{xl:'time',yl:'net carrier flow',yt:[0]}),B=axes(g,c,{x:42+w2+60,y:ay,w:w2,h:ah},[0,10],[-110,110],{xl:'time',yl:'V hot − V cold (µV)',yt:[-100,0,100]});
  A.line(t=>t<=s.c?p.dT*Math.exp(-t/1.6):NaN,col,2.5);B.line(t=>t<=s.c?this.V(p)*(1-Math.exp(-t/1.6)):NaN,c.gold,2.5);dot(g,A.X(s.c),A.Y(cur),5,col);dot(g,B.X(s.c),B.Y(this.V(p)*F),5,c.gold)},
 read(s){const p=s.p;return[['Final V hot − V cold',(this.V(p)>0?'+':'')+f(this.V(p),0)+' µV'],['S = −ΔV/ΔT',p.dT?(p.el?'−100':'+100')+' µV/K':'needs a ΔT'],['Sign of S','same as the carrier']]}};

/* ---------- Mott: imbalance around the Fermi level ---------- */
SIM.mott={title:'Which electrons make the voltage?',model:'Independent electrons, conductivity linear in energy: σ(E) = σ₀[1 + a(E − μ)/W]. The integral is done exactly',h:w=>w<520?470:320,
 controls:[{k:'a',label:'Slope a',min:-1,max:1,step:.02,v:.6,unit:'',sweep:16},{k:'T',label:'kT / W',min:.02,max:.1,step:.005,v:.08,unit:''}],
 mf(x,T){const z=Math.cosh(x/(2*T));return 1/(4*T*z*z)},S(p){return -86.1733*Math.PI**2/3*p.a*p.T},
 draw(g,s,W,H,c){const p=s.p,na=W<520,a=na?{x:20,y:34,w:W-36,h:145}:{x:24,y:36,w:W*.46-34,h:H-86},b=na?{x:20,y:246,w:W-36,h:H-292}:{x:W*.46+34,y:36,w:W*.54-54,h:H-86},pk=this.mf(0,p.T);
  const A=axes(g,c,a,[-.7,.7],[0,1.9],{xl:'energy E − μ (units of W)',yl:'conductivity σ(E)',xt:[-.5,0,.5]});
  for(const[lo,hi,col]of[[-.7,0,c.blue],[0,.7,c.red]]){g.beginPath();g.moveTo(A.X(lo),A.Y(0));for(let i=0;i<=80;i++){const x=lerp(lo,hi,i/80);g.lineTo(A.X(x),A.Y(this.mf(x,p.T)/pk*(1+p.a*x)))}g.lineTo(A.X(hi),A.Y(0));g.fillStyle=alpha(col,.35);g.fill()}
  A.line(x=>1+p.a*x,c.green,2.5);seg(g,A.X(0),a.y,A.X(0),a.y+a.h,c.mute,1,[4,3]);text(g,'σ(E)',A.X(.66),A.Y(1+p.a*.66)-13,c.green,'right',12,700);text(g,'below μ',a.x+5,a.y+a.h-10,c.blue,'left',11.5,600);text(g,'above μ',a.x+a.w-4,a.y+a.h-10,c.red,'right',11.5,600);
  const hh=x=>x/p.T*this.mf(x,p.T)*p.T*(1+p.a*x),B=axes(g,c,b,[-.7,.7],[-.45,.45],{xl:'energy E − μ (units of W)',yl:'heat each energy carries',xt:[-.5,0,.5],yt:[0]});
  for(const[lo,hi,col]of[[-.7,0,c.blue],[0,.7,c.red]]){g.beginPath();g.moveTo(B.X(lo),B.Y(0));for(let i=0;i<=90;i++){const x=lerp(lo,hi,i/90);g.lineTo(B.X(x),B.Y(hh(x)))}g.lineTo(B.X(hi),B.Y(0));g.fillStyle=alpha(col,.45);g.fill()}
  B.line(hh,c.ink,1.8,null,260);seg(g,b.x,B.Y(0),b.x+b.w,B.Y(0),c.mute,1);const v=Math.PI**2/3*p.a*p.T,yy=b.y+13;text(g,Math.abs(v)<.004?'red and blue cancel':v>0?'red wins':'blue wins',b.x+8,yy,Math.abs(v)<.004?c.mute:v>0?c.red:c.blue,'left',13,700)},
 read(s){const v=this.S(s.p);return[['Net S (electrons)',(v>0.05?'+':'')+f(v,1)+' µV/K'],['Slope zero','red and blue cancel, S = 0'],['Hotter','wider window, larger |S|']]}};

/* ---------- entropy per carrier ---------- */
SIM.entropy={title:'Add one carrier: how many new arrangements?',model:'Localized sites, at most one carrier each: bandwidth ≪ kT ≪ on-site repulsion (Heikes limit). S is for electrons',h:w=>w<520?470:330,
 controls:[{k:'nu',label:'Filling ν',min:.03,max:.97,step:.01,v:.3,unit:'',sweep:20}],toggle:{k:'g',on:'Spins free (2 states)',off:'Spins locked (1 state)',v:1},
 init(s){s.r=rng(31);s.o=Array.from({length:64},(_,i)=>i);this.mix(s)},mix(s){for(let i=63;i>0;i--){const j=Math.floor(s.r()*(i+1));[s.o[i],s.o[j]]=[s.o[j],s.o[i]]}s.sp=s.o.map(()=>s.r()<.5?1:-1)},
 step(s,dt){s.k=(s.k||0)+dt;if(s.k>.7){s.k=0;this.mix(s)}},
 G(p){return p.g?2:1},ent(v,g){return -(v*Math.log(v)+(1-v)*Math.log(1-v))+v*Math.log(g)},slope(v,g){return Math.log((1-v)/v)+Math.log(g)},
 draw(g,s,W,H,c){const p=s.p,na=W<520,G=this.G(p),S=na?196:Math.min(H-70,W*.38),x0=na?(W-S)/2:16,y0=30,k=S/8,n=Math.round(p.nu*64);text(g,'one arrangement of '+n+' carriers on 64 sites',na?W/2:x0,y0-15,c.mute,na?'center':'left',11.5);
  for(let i=0;i<64;i++)box(g,x0+(i%8)*k+2,y0+Math.floor(i/8)*k+2,k-4,k-4,c.soft,null,4);
  for(let q=0;q<n;q++){const i=s.o[q],X=x0+(i%8+.5)*k,Y=y0+(Math.floor(i/8)+.5)*k,u=G===2?s.sp[q]:1;arrow(g,X,Y+u*k*.3,X,Y-u*k*.3,u>0?c.blue:c.orange,2.2)}
  const b=na?{x:42,y:y0+S+42,w:W-58,h:H-S-118}:{x:x0+S+60,y:36,w:W-S-94,h:H-86},P=axes(g,c,b,[0,1],[0,1.3],{xl:'filling ν (carriers per site)',yl:'entropy per site (units of k)',xt:[0,.5,1],yt:[0,.5,1]});
  P.line(v=>v<=0||v>=1?(v>=1?Math.log(G):0):this.ent(v,G),c.purple,2.8,null,240);const e=this.ent(p.nu,G),m=this.slope(p.nu,G);P.line(v=>Math.abs(v-p.nu)<.2?e+m*(v-p.nu):NaN,c.orange,2.5,null,300);dot(g,P.X(p.nu),P.Y(e),6,c.orange);const z=G/(1+G);seg(g,P.X(z),b.y,P.X(z),b.y+b.h,c.green,1.3,[4,3]);text(g,G===2?'S = 0 at ν = 2/3':'S = 0 at ν = 1/2',P.X(z)-5,b.y+b.h-12,c.green,'right',11.5,600)},
 read(s){const m=this.slope(s.p.nu,this.G(s.p)),v=-86.1733*m;return[['Entropy added per carrier',f(m)+' k'],['S = −(slope)/e',(v>0.5?'+':'')+f(v,0)+' µV/K']]}};

/* ---------- crystal vibrations: which are awake ---------- */
SIM.modes={title:'Which vibrations are awake?',model:'2D Debye crystal, one branch, ω = v|k|, cut off at the Debye circle. Each dot is one allowed vibration, colored by its exact share of k. The curve is the limit of a large crystal',h:w=>w<520?500:330,
 controls:[{k:'t',label:'T/Θ',min:.03,max:1.2,step:.01,v:.2,unit:'',sweep:20}],
 one(x){if(x<1e-6)return 1;if(x>60)return 0;const q=Math.exp(-x);return x*x*q/((1-q)*(1-q))},
 cv(t){let u=0;const n=200;for(let i=0;i<n;i++){const y=(i+.5)/n;u+=2*y*this.one(y/t)/n}return u},
 draw(g,s,W,H,c){const t=s.p.t,na=W<520,S=na?Math.min(W-60,236):Math.min(H-66,W*.42),x=na?(W-S)/2:22,y=30,cx=x+S/2,cy=y+S/2,R=S/2-6,N=9,k=R/(N+.35);
  text(g,'allowed vibrations, by wavevector',na?W/2:x,y-14,c.mute,na?'center':'left',11.5);
  for(let i=-N;i<=N;i++)for(let j=-N;j<=N;j++){const r=Math.hypot(i,j);if(r>N+.35||!r)continue;const h=this.one(r/(N+.35)/t);dot(g,cx+i*k,cy+j*k,k*.36,mix(c.line,c.red,h))}
  ring(g,cx,cy,R+3,c.mute,1.2);if(t<1){ring(g,cx,cy,R*t,c.blue,2.5)}text(g,t<1?'inside blue: ħω < kT':'every ħω is below kT',cx,y+S+13,c.blue,'center',12,600);
  const q=na?{x:42,y:y+S+58,w:W-60,h:H-y-S-104}:{x:x+S+64,y:36,w:W-x-S-84,h:H-88},P=axes(g,c,q,[0,1.2],[0,1.1],{xl:'temperature T/Θ',yl:'heat capacity ÷ (number of vibrations × k)',xt:[0,.5,1],yt:[0,.5,1]});
  P.line(()=>1,c.mute,1.2,[4,4],2);P.line(u=>14.4247*u*u,alpha(c.blue,.8),1.5,[3,3],160);P.line(u=>u<.005?0:this.cv(u),c.red,2.6,null,90);dot(g,P.X(t),P.Y(this.cv(t)),6,c.orange);
  text(g,'classical',q.x+q.w-2,P.Y(1)-9,c.mute,'right',11.5,600);text(g,'∝ T²',P.X(.2),P.Y(.8),c.blue,'right',11.5,600)},
 read(s){const t=s.p.t;return[['Heat capacity',f(100*this.cv(t),0)+'% of classical'],['Vibrations with ħω < kT',f(100*Math.min(1,t*t),0)+'%']]}};

/* ---------- standing wave on a string ---------- */
SIM.string={title:'A string between two fixed ends',model:'Ideal string of length L. Displacement y = A sin(nπx/L) cos(nω₁t)',h:()=>200,
 controls:[{k:'n',label:'Harmonic n',min:1,max:6,step:1,v:2,unit:''}],
 draw(g,s,W,H,c){
  const n=s.p.n,a=H*.34,x=16,w=W-2*x,y=H/2;
  seg(g,x,y,x+w,y,c.line,1.5);
  for(const sign of [-1,1,0]){
   const phase=sign||Math.cos(n*s.t*1.5);
   g.beginPath();
   for(let i=0;i<=300;i++){const u=i/300;g.lineTo(x+w*u,y-a*Math.sin(n*Math.PI*u)*phase)}
   g.strokeStyle=sign?c.line:c.blue;g.lineWidth=sign?1.5:3;g.stroke();
  }
  for(let i=0;i<=n;i++)dot(g,x+w*i/n,y,4,c.orange);
 },
 read(s){return[['Fixed points including ends',s.p.n+1],['Wavelength',f(2/s.p.n)+' L'],['Frequency',s.p.n+' × fundamental']]}};

/* ---- runtime ---- */
function parse(ref){const[n,q]=String(ref).replace(/^sim:/,'').split('?'),p={};new URLSearchParams(q||'').forEach((v,k)=>p[k]=Number(v));return{name:n,params:p}}
function state(name,params){const d=SIM[name],s={t:0,p:{...(d.defaults||{})},dir:{}};for(const c of d.controls||[])s.p[c.k]=c.v;if(d.toggle)s.p[d.toggle.k]=d.toggle.v;Object.assign(s.p,params);d.init?.(s);return s}
function advance(d,s,dt,sweep=true){s.t+=dt;if(sweep)for(const c of d.controls||[])if(c.sweep){const k='_'+c.k;s[k]??=s.dir[c.k]??1;let v=s.p[c.k]+s[k]*(c.max-c.min)/(c.sweep/2)*dt;if(v>=c.max){v=c.max;s[k]=-1}if(v<=c.min){v=c.min;s[k]=1}s.p[c.k]=v}d.step?.(s,dt)}
function theme(el){const m=(getComputedStyle(el).color.match(/[\d.]+/g)||[0,0,0]).map(Number);return m[0]+m[1]+m[2]>380?DARK:LIGHT}
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
function mount(el){if(el.dataset.on)return;el.dataset.on=1;const{name,params}=parse(el.dataset.sim),d=SIM[name];if(!d){el.closest('figure')?.remove();return}
 const cover=!!params.cover,s=state(name,params);let playing=!calm(),seen=false,last=0,raf=0,lastRead='';
 const num=c=>f(s.p[c.k],c.step<.01?3:c.step<.1?2:c.step<1?1:0)+(c.unit||'');
 el.innerHTML=`<canvas role="img" aria-label="${d.title}. ${d.model}"></canvas>`+(cover?'':`<div class="simread" aria-live="off"></div><div class="simctl">${(d.controls||[]).map(c=>`<label><span>${c.label}</span><input type="range" data-k="${c.k}" min="${c.min}" max="${c.max}" step="${c.step}" value="${s.p[c.k]}"><output>${num(c)}</output></label>`).join('')}<div class="simbtn"><button type="button" data-play></button>${d.toggle?`<button type="button" data-tog></button>`:''}</div></div><div class="simmodel">Model: ${d.model}.</div>`);
 const cv=el.querySelector('canvas'),g=cv.getContext('2d'),pb=el.querySelector('[data-play]'),tb=el.querySelector('[data-tog]'),rd=el.querySelector('.simread');
 function paint(){const W=el.clientWidth-(cover?0:parseFloat(getComputedStyle(el).paddingLeft)*2);if(!(W>=60))return;const H=cover?el.clientHeight:d.h(W),r=Math.min(2,devicePixelRatio||1);if(cv.width!==Math.round(W*r)||cv.height!==Math.round(H*r)){cv.width=Math.round(W*r);cv.height=Math.round(H*r);cv.style.height=H+'px'}g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,W,H);d.draw(g,s,W,H,theme(el));
  if(cover)return;const h=d.read(s).map(([a,b])=>`<span>${a} <b>${b}</b></span>`).join('');if(h!==lastRead)rd.innerHTML=lastRead=h;
  for(const i of el.querySelectorAll('input[type=range]')){const c=d.controls.find(c=>c.k===i.dataset.k);if(document.activeElement!==i||playing)i.value=s.p[c.k];i.nextElementSibling.textContent=num(c)}
  pb.textContent=playing?'Pause':'Play';if(tb)tb.textContent='Switch to: '+(s.p[d.toggle.k]?d.toggle.off:d.toggle.on).toLowerCase()}
 function loop(now){raf=0;if(!el.isConnected)return;const dt=Math.min(.05,(now-last)/1000||.016);last=now;if(playing&&seen){advance(d,s,dt);paint();raf=requestAnimationFrame(loop)}}
 const kick=()=>{if(!raf&&playing&&seen){last=performance.now();raf=requestAnimationFrame(loop)}};
 el.addEventListener('input',e=>{const k=e.target.dataset.k;if(!k)return;s.p[k]=Number(e.target.value);if(d.controls.find(c=>c.k===k).sweep)playing=false;d.change?.(s);paint();kick()});
 if(pb)pb.onclick=()=>{playing=!playing;paint();kick()};if(tb)tb.onclick=()=>{s.p[d.toggle.k]=s.p[d.toggle.k]?0:1;d.change?.(s);paint();kick()};
 new IntersectionObserver(es=>{seen=es[es.length-1].isIntersecting;if(seen){paint();kick()}}).observe(el);new ResizeObserver(()=>{if(seen)paint()}).observe(el);
 matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>paint());new MutationObserver(()=>paint()).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})}
function scan(root=document){root.querySelectorAll('.sim[data-sim]:not([data-on])').forEach(mount)}
/* still frames for thumbnails, GIFs and tests */
function frame(cv,name,params,W,sec,dark){const d=SIM[name],s=state(name,params);for(let t=0;t<sec;t+=1/60)advance(d,s,1/60);return{s,paint(){const H=d.h(W),r=1.5,c=dark?DARK:LIGHT;cv.width=W*r;cv.height=H*r;const g=cv.getContext('2d');g.setTransform(r,0,0,r,0,0);g.fillStyle=c.bg;g.fillRect(0,0,W,H);d.draw(g,s,W,H,c)},go(dt){for(let t=0;t<dt-1e-9;t+=1/60)advance(d,s,1/60)}}}
return{SIM,mount,scan,frame,parse,names:Object.keys(SIM)}})();
