/* ---------- everyone's totals: how others did, without names ---------- */
let TOTALS=null;
const shifts=new Map(),usable=t=>t&&typeof t==='object'&&t.q&&typeof t.q==='object'?t:null;
const totalOf=id=>TOTALS&&Object.hasOwn(TOTALS.q,id)&&TOTALS.q[id].n>=5?TOTALS.q[id]:null;
function useTotals(t){TOTALS=usable(t)||TOTALS;shifts.clear()}
async function loadTotals(){
 useTotals(DESK.totals);if(!DESK.answers)return;useTotals(A.read(A.prefix+'totals',null));
 try{const r=await fetch(DESK.answers),t=await r.json();if(r.ok&&usable(t)){useTotals(t);A.write(A.prefix+'totals',t);if(activeView==='stats')openStats()}}catch(_){}
}
/* How much harder or easier a question is than its label: the difficulty at which people of these levels would do as well as they did. */
function shiftOf(x){
 if(shifts.has(x.id))return shifts.get(x.id);
 const t=totalOf(x.id),n=(t?.ln||[]).reduce((a,b)=>a+b,0);let v=0;
 if(n>=5){const mean=t.ls.reduce((a,b)=>a+b,0)/2/n;let lo=-6,hi=6;
  for(let i=0;i<40;i++){const mid=(lo+hi)/2,e=t.ln.reduce((a,k,i)=>a+k*A.probability(i-2,mid),0)/n;e>mean?lo=mid:hi=mid}
  v=A.clamp((lo-(x.level-3))*n/(n+10),-1.5,1.5)}
 shifts.set(x.id,v);return v;
}
const pct=(a,b)=>Math.round(100*a/b)+'%',example=()=>DESK.example?' <b>Example numbers, not real people.</b>':'';
function everyLine(id,labels,right){
 const t=totalOf(id);if(!t)return '';
 let wrong=-1;(t.p||[]).forEach((k,i)=>{if(i!==right&&k>(t.p[wrong]||0))wrong=i});
 const many=wrong>=0&&labels?.[wrong]&&t.p[wrong]/t.n>=0.15;
 return `<div class="every"><div class="evb" aria-hidden="true"><i style="--f:${100*t.r/t.n}%"></i></div><p>Everyone: <b>${pct(t.r,t.n)}</b> right on the first try, from ${t.n} answers.${many?` ${pct(t.p[wrong],t.n)} chose “${lk(labels[wrong])}”.`:''}${example()}</p></div>`;
}
/* Every question the page can grade, by the id that is used in the totals. */
const slotId=(date,slot)=>date+':'+slot;
function known(){
 const m=new Map();for(const x of bank)m.set(x.id,{topic:x.topic,q:x.q});
 for(const d of D){if(/m$/.test(d.date))continue;for(const x of d.levels||[])m.set(x.id,{topic:x.topic,q:x.q});
  const add=(x,slot)=>m.set(slotId(d.date,slot),{topic:metadata(x,slot).topic,q:x.q});
  (d.quick||[]).forEach((x,i)=>x.instant&&add(x,'q'+i));(d.lesson?.quiz||[]).forEach(x=>x.instant&&add(x,'lesson-'+x.id));(d.estimates||[]).forEach(x=>add(x,'estimate-'+x.id))}
 return m;
}
/* My first try at each question. */
function mine(){
 const m=new Map();
 for(const [id,v] of Object.entries(records)){if(v.kind==='bank'){const f=v.first??v.score;m.set(id.slice(5),f===2)}else if(v.kind==='res'&&v.type==='instant'&&v.date)m.set(slotId(v.date,v.slot),v.score===2)}
 return m;
}
function openStats(){
 const host=$('desk-stats'),all=known(),me=mine(),rows={};let n=0,r=0,again=0,againRight=0,base=0,baseRight=0;const list=[];
 for(const [id,k] of all){const t=totalOf(id);if(!t)continue;n+=t.n;r+=t.r;list.push({id,...k,t});
  if(t.a>=5){again+=t.a;againRight+=t.ar;base+=t.n;baseRight+=t.r}
  if(me.has(id)&&Object.hasOwn(A.topics,k.topic)){const o=rows[k.topic]??={n:0,me:0,all:0};o.n++;o.me+=me.get(id)?1:0;o.all+=t.r/t.n}}
 const total=TOTALS?.answers||0,done=Object.values(rows),sum=done.reduce((a,o)=>({n:a.n+o.n,me:a.me+o.me,all:a.all+o.all}),{n:0,me:0,all:0});
 const pair=(name,o)=>`<div class="cmp"><b>${esc(name)} <span class="src">${o.n} question${o.n>1?'s':''}</span></b><span>You</span><div class="evb"><i style="--f:${100*o.me/o.n}%"></i></div><span>${pct(o.me,o.n)}</span><span>Everyone</span><div class="evb all"><i style="--f:${100*o.all/o.n}%"></i></div><span>${pct(o.all,o.n)}</span></div>`;
 const hardest=list.filter(x=>x.t.n>=10).sort((a,b)=>a.t.r/a.t.n-b.t.r/b.t.n).slice(0,3);
 host.innerHTML=`<h2 tabindex="-1">Statistics</h2>${DESK.example?'<p class="exmp">Example numbers, not real people. They show how this page will look.</p>':''}
 ${n?`<p class="lgoal">${total.toLocaleString()} answers shared so far. ${pct(r,n)} of first tries were right.</p>`:`<p class="lgoal">No totals yet.</p><p class="pnote">A question's numbers show up once 5 people have answered it.</p>`}
 ${sum.n?`<h3>You and everyone</h3><p class="pnote">First tries, on the questions that you have answered too.</p>${pair('All topics',sum)}${Object.entries(rows).sort((a,b)=>b[1].n-a[1].n).map(([k,o])=>pair(A.topics[k],o)).join('')}`:n?'<h3>You and everyone</h3><p class="pnote">Answer a few questions to see how you compare.</p>':''}
 ${again?`<h3>Does trying again help?</h3><p>First try: <b>${pct(baseRight,base)}</b> right. Later tries at the same questions: <b>${pct(againRight,again)}</b> right.</p><p class="pnote">People who come back may differ from people who don't, so this is a hint, not proof.</p>`:''}
 ${hardest.length?`<h3>Hardest right now</h3><ul>${hardest.map(x=>`<li>${lk(x.q)} <span class="src">${pct(x.t.r,x.t.n)} right from ${x.t.n} answers</span></li>`).join('')}</ul>`:''}
 <h3>What is shared</h3><p>${profile().share===true?'You share your results.':'You don\'t share your results.'} Sharing sends which question, right or wrong, the option picked, whether you used a hint, your level and whether it was a later try. No name, no account, nothing you wrote, and nothing that links your answers together.${testing()}</p><div class="btns"><button type="button" data-share="${profile().share===true?0:1}">${profile().share===true?'Stop sharing':'Share my results'}</button></div>`;
 host.querySelector('[data-share]').onclick=e=>{setShare(e.currentTarget.dataset.share==='1');openStats()};
}

/* ---------- any AI: ChatGPT, Gemini, Claude, Copilot or another, by copy and paste ---------- */
const AIS={chatgpt:['ChatGPT','https://chatgpt.com/'],gemini:['Gemini','https://gemini.google.com/app'],claude:['Claude','https://claude.ai/new'],copilot:['Copilot','https://copilot.microsoft.com/'],other:['your AI','']};
let realAI=null;
const aiName=()=>realAI?'Claude':AIS[profile().ai]?.[0]||'your AI';
const setAI=()=>{sample=realAI||(Object.hasOwn(AIS,profile().ai||'')?{json:(p,o)=>askAI(p,o)}:null)};
/* The JSON object in a chat reply: also inside a code block or after an explanation. */
function findJSON(text){
 const s=String(text).replace(/[“”]/g,'"');let best=null;
 for(const src of [String(text),s])for(let i=src.indexOf('{');i>=0;i=src.indexOf('{',i+1)){
  let depth=0,str=false,j=i;
  for(;j<src.length;j++){const c=src[j];if(str){if(c==='\\')j++;else if(c==='"')str=false}else if(c==='"')str=true;else if(c==='{')depth++;else if(c==='}'&&!--depth)break}
  if(depth)continue;
  const raw=src.slice(i,j+1);
  for(const t of [raw,raw.replace(/\\(?!["\\/bfnrtu])/g,'\\\\')])try{const v=JSON.parse(t);if(v&&typeof v==='object'){if(!best||raw.length>best.n)best={v,n:raw.length};break}}catch(_){}
  if(best&&best.n===raw.length)i=j;
 }
 return best?.v??null;
}
function askAI(prompt,{title='Ask '+aiName(),check=()=>'',whole=false}={}){
 const [name,url]=AIS[profile().ai]||AIS.other;
 const full=whole?prompt:prompt.replace(/Return only JSON:/,'First tell me in plain words. Then end with this JSON alone in a code block:');
 return new Promise((ok,no)=>{
  let done=false;const d=dialog(`<form><h2>${esc(title)}</h2><ol class="steps"><li><button type="button" data-copy>Copy the request</button> <span class="src" data-said role="status"></span></li><li>${url?`<a href="${url}" target="_blank" rel="noopener">Open ${esc(name)}</a>, paste and send.`:'Paste it into your AI and send.'}</li><li><label>Copy its whole reply and paste it here <textarea name="reply" required></textarea></label></li></ol><p class="pnote" data-note role="alert"></p><div class="row"><button>Use this reply</button><button type="button" class="alt">Cancel</button></div><details><summary>See the request</summary><textarea readonly data-full aria-label="The request"></textarea></details></form>`);
  const f=d.querySelector('form'),box=d.querySelector('[data-full]'),said=d.querySelector('[data-said]');box.value=full;
  d.querySelector('[data-copy]').onclick=async()=>{let good=false;try{await navigator.clipboard.writeText(full);good=true}catch(_){d.querySelector('details').open=true;box.select();try{good=document.execCommand('copy')}catch(_){}}said.textContent=good?'Copied.':'Copy the marked text below.'};
  d.querySelector('.alt').onclick=()=>d.close();
  d.addEventListener('close',()=>{if(!done)no({code:'cancelled',message:'Closed without an answer.'})});
  f.onsubmit=e=>{e.preventDefault();const v=findJSON(f.elements.reply.value),bad=v?check(v):'I can\'t find the answer in that text. Copy the whole reply, down to the last }.';
   if(bad){d.querySelector('[data-note]').textContent=bad;return}done=true;d.close();ok(v)};
 });
}

/* ---------- a desk that the reader's own AI writes ---------- */
/* Plain arithmetic only: numbers, + - * / **, brackets, constants and a few functions. */
function calc(text){
 const K={pi:Math.PI,h:6.62607015e-34,hbar:1.054571817e-34,e:1.602176634e-19,kB:1.380649e-23,me:9.1093837e-31,eps0:8.8541878128e-12,mu0:1.25663706e-6,c:299792458,NA:6.02214076e23,g:9.81},F={sqrt:Math.sqrt,exp:Math.exp,log:Math.log,log10:Math.log10,sin:Math.sin,cos:Math.cos,tan:Math.tan,sinh:Math.sinh,cosh:Math.cosh,tanh:Math.tanh};
 const t=String(text).match(/\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?|[A-Za-z]\w*|\*\*|\S/g)||[];let i=0;
 const eat=x=>t[i]===x&&(i++,true),need=x=>{if(!eat(x))throw 0};
 const sum=()=>{let v=mul();for(;;)if(eat('+'))v+=mul();else if(eat('-'))v-=mul();else return v};
 const mul=()=>{let v=neg();for(;;)if(eat('*'))v*=neg();else if(eat('/'))v/=neg();else return v};
 const neg=()=>eat('-')?-neg():pow();
 const pow=()=>{const v=atom();return eat('**')?v**neg():v};
 const atom=()=>{if(eat('(')){const v=sum();need(')');return v}const x=t[i++];if(/^[\d.]/.test(x||''))return Number(x);if(Object.hasOwn(F,x)){need('(');const v=sum();need(')');return F[x](v)}if(Object.hasOwn(K,x))return K[x];throw 0};
 try{const v=sum();return i===t.length&&Number.isFinite(v)?v:null}catch(_){return null}
}
/* Keeps only what the page knows how to show. Returns {day} or {bad:'what is missing'}. */
function readDesk(v,date,restore=false){
 const S=(x,n=1500)=>typeof x==='string'?x.trim().slice(0,n):'',L=(x,n)=>Array.isArray(x)?x.slice(0,n):[],web=u=>/^https:\/\/[^\s"'<>]+$/.test(u||'')?u:'';
 const fig=f=>{const m=/^sim:(\w+)(\?[\w=&.,-]*)?$/.exec(f||'');return m&&DeskSim.names.includes(m[1])?f:''};
 const block=(b,inside=false)=>{if(!b||typeof b!=='object')return null;
  if(Object.hasOwn(b,'for')){
   if(inside||!['basic','deep'].includes(b.for)||!S(b.title))return null;
   const blocks=L(b.blocks,10).map(x=>block(x,true)).filter(Boolean);
   return blocks.length?{for:b.for,title:S(b.title,160),blocks}:null}
  if(S(b.p))return{p:S(b.p)};if(S(b.eq))return{eq:S(b.eq,400).replace(/\$/g,'')};if(fig(b.fig))return{fig:b.fig,cap:S(b.cap,300)};if(Array.isArray(b.ul))return{ul:L(b.ul,8).map(x=>S(x,400)).filter(Boolean)};
  const o=L(b.options,5).map(x=>S(x,200)).filter(Boolean);return S(b.ask)&&o.length>1&&o.includes(S(b.a,200))?{ask:S(b.ask),options:o,a:S(b.a,200),why:S(b.why)}:null};
 const l=v.lesson||{},steps=L(l.steps,8).map(s=>({h:S(s?.h,160),blocks:L(s?.blocks,14).map(b=>block(b)).filter(Boolean)})).filter(s=>s.h&&s.blocks.length);
 if(!S(l.title)||steps.length<3)return{bad:'The lesson is missing or has fewer than 3 parts. Ask your AI to send the whole JSON again.'};
 let dropped=0;const levels=L(v.levels,15).map((x,i)=>{
  const topic=Object.hasOwn(A.topics,x?.topic)?x.topic:null,q={id:'my'+date.replace(/\D/g,'')+'-'+i,topic:topic||Object.keys(A.topics)[0],level:A.clamp(Math.round(Number(x?.level))||3,1,5),q:S(x?.q),why:S(x?.why),hint:S(x?.hint)||'Look at the lesson again.'};
  if(q.q&&q.why&&x.type==='number'){const value=restore&&Number.isFinite(x.value)?x.value:calc(x.calc);if(value!==null&&(x.value==null||Math.abs(value-x.value)<=0.03*Math.abs(value)+1e-12))return{...q,type:'number',value:Number(value.toPrecision(4)),unit:S(x.unit,20),units:{},factor:1.08}}
  if(q.q&&q.why&&x.type==='mc'){const o=L(x.options,5).map(o=>({t:S(o?.t,300),no:S(o?.no,400)}));const a=o.findIndex(o=>o.t&&!o.no);if(o.length>1&&a>=0&&o.every((o,i)=>o.t&&(i===a||o.no)))return{...q,type:'mc',a,options:o.map((o,i)=>i===a?{t:o.t}:o)}}
  dropped++;return null}).filter(Boolean);
 if(levels.length<3)return{bad:'Fewer than 3 questions could be checked. Ask your AI to follow the format for "levels" and send the whole JSON again.'};
 return{dropped,day:{date,takeaway:S(v.takeaway,400),byAI:aiName(),levels,
  lesson:{id:'my-'+date,topic:S(l.topic,80),title:S(l.title,160),goal:S(l.goal,400),mins:A.clamp(Math.round(Number(l.mins))||15,3,60),steps,quiz:[],recap:L(l.recap,6).map(x=>S(x,400)).filter(Boolean),sources:L(l.sources,6).map(s=>({title:S(s?.title,200),url:web(s?.url)})).filter(s=>s.title&&s.url)},
  words:L(v.words,8).map(w=>({term:S(w?.term,80),intuition:S(w?.intuition,500),def:S(w?.def,500),...(S(w?.eq)?{eq:S(w.eq,300)}:{})})).filter(w=>w.term&&w.def),summary:L(v.summary,6).map(x=>S(x,400)).filter(Boolean)}};
}
function aboutMe(){
 const t=known(),missed=Object.entries(records).filter(([,v])=>['bank','res'].includes(v.kind)&&v.score===0).sort((a,b)=>b[1].at-a[1].at).map(([k,v])=>v.kind==='bank'?t.get(k.slice(5))?.q||D.flatMap(d=>d.levels||[]).find(x=>x.id===k.slice(5))?.q:t.get(slotId(v.date,v.slot))?.q).filter(Boolean).slice(0,6);
 return A.describe(profile())+levelNote()+(missed.length?'\nMissed lately:\n- '+missed.join('\n- '):'');
}
const deskRequest=topic=>`Write a physics lesson with questions for me. My web page will load it, so it has to be JSON in exactly this format.

ABOUT ME: ${aboutMe()}
TOPIC: ${topic||'your choice: something I missed lately, or the topic where I am weakest'}

RULES
- Teach from the ground up at my level, in short plain sentences. Explain each term where it first appears. The questions must be answerable from the lesson.
- The physics must be right. Work out every number. If you are not sure of something, leave it out. Only cite sources you really know, with a working https link. Never invent one.
- Math goes in $...$ as LaTeX. In JSON every backslash is doubled: "$\\\\hbar\\\\omega$".
- 4 to 6 parts. 9 questions: 3 easy (level 1 or 2), 3 medium (level 3), 3 hard (level 4 or 5).
- Add two basic explanations and two deeper derivations inside the relevant parts. Use {"for":"basic","title":"...","blocks":[{"p":"..."}]} or "for":"deep". Never nest these. Teach the whole lesson in the main text.
- "topic" of a question is one of: ${Object.keys(A.topics).join(', ')}.
- A number question gives "calc", a formula my page recomputes. Allowed: numbers, + - * / **, brackets, sqrt exp log log10 sin cos tan sinh cosh tanh, and the SI constants pi h hbar e kB me eps0 mu0 c NA g. Its result must be in "unit".
- In a choice question every wrong option has "no", which says why it is wrong. The right one has no "no". Vary its place.
- Use an animation only where it shows the point: ${DeskSim.names.map(n=>`sim:${n} (${DeskSim.SIM[n].title})`).join(', ')}.

FORMAT. Return only this JSON, in one code block:
{"takeaway":"one useful sentence","lesson":{"topic":"...","title":"...","goal":"By the end you can ...","mins":15,"steps":[{"h":"title of the part","blocks":[{"p":"text"},{"eq":"LaTeX without dollar signs"},{"ul":["point"]},{"fig":"sim:name","cap":"what to notice"},{"ask":"a quick check","options":["...","..."],"a":"the right option, word for word","why":"..."}]}],"recap":["..."],"sources":[{"title":"...","url":"https://..."}]},"levels":[{"topic":"thermo","level":1,"type":"mc","q":"...","options":[{"t":"right"},{"t":"wrong","no":"why it is wrong"}],"why":"...","hint":"..."},{"topic":"thermo","level":3,"type":"number","q":"...","calc":"kB*300/e*1000","unit":"meV","why":"...","hint":"..."}],"words":[{"term":"...","intuition":"...","def":"...","eq":"LaTeX or empty"}],"summary":["..."]}`;
const todayId=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}m`};
function addDay(d){
 if(!d||!/^\d{4}-\d\d-\d\dm$/.test(d.date))return false;
 const i=D.findIndex(x=>x.date===d.date);if(i>=0)D.splice(i,1,d);else D.push(d);
 D.sort((a,b)=>b.date<a.date?-1:1);$('day').innerHTML=$('desk-archive').innerHTML=D.map(d=>`<option value="${esc(d.date)}">${esc(fmt(d.date))}</option>`).join('');if(cur)$('day').value=cur.date;return true;
}
function openMake(){
 const host=$('desk-make');
 host.innerHTML=`<h2 tabindex="-1">A lesson just for me</h2><p class="lgoal">Your own AI writes it, on your topic and at your level.</p><form class="pq"><label>Which AI do you use?<br><select name="ai">${realAI?'<option value="claude">Claude, right here</option>':Object.entries(AIS).map(([k,[n]])=>`<option value="${k}" ${profile().ai===k?'selected':''}>${k==='other'?'Another AI':n}</option>`).join('')}</select></label><label>What do you want to learn?<br><input type="text" name="topic" maxlength="200" placeholder="Empty: something you missed lately"></label><div class="row"><button class="solid">Write my lesson</button><button type="button" data-level>Copy my level</button></div><p class="pnote" role="status"></p></form><p class="pnote">The request holds your topic, your level and questions you missed. ${realAI?'':'You copy it over yourself, so nothing is sent from this page. '}An AI can be wrong. The page recalculates number questions and leaves out those that don't add up, but nobody has checked the rest.</p>`;
 const f=host.querySelector('form'),s=host.querySelector('[role=status]'),go=host.querySelector('.solid');
 host.querySelector('[data-level]').onclick=async()=>{const t=aboutMe();try{await navigator.clipboard.writeText(t);s.textContent='Copied: your level and what you missed lately, for an AI agent that writes your desk.'}catch(_){s.textContent=t}};
 f.onsubmit=async e=>{e.preventDefault();if(!realAI&&profile().ai!==f.elements.ai.value){deskSave('profile','about',{...profile(),ai:f.elements.ai.value});setAI();showStuck()}
  const date=todayId();let got;const check=v=>{got=readDesk(v,date);return got.bad||''};go.disabled=true;s.textContent=realAI?'Claude is writing. This takes a minute or two.':'';
  try{const v=await sample.json(deskRequest(f.elements.topic.value.trim()),{title:'A lesson from '+aiName(),check,whole:true});const bad=check(v);if(bad)throw {message:bad};
   deskSave('day',date.slice(0,10),{day:got.day});addDay(got.day);openDate='';navigate('lesson',date)}
  catch(err){s.textContent=err?.message||'That did not work. Try again.'}go.disabled=false};
}
