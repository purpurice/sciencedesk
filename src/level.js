/* ---------- easy, medium, hard; your level; feedback ---------- */
const TIERS=['Easy','Medium','Hard'],tierOf=x=>x.level<3?0:x.level>3?2:1;
const LEVELS=['Starting','Building','Solid','Strong','Expert'];
const levelOf=t=>t<-1.5?0:t<-0.5?1:t<0.5?2:t<1.5?3:4;
const measured=topic=>Number.isFinite(doc('ability',keyFor(topic))?.theta);
const levelLine=()=>{const k=Object.keys(A.topics).filter(measured);return k.length?LEVELS[levelOf(k.reduce((n,t)=>n+theta(t),0)/k.length)]+' overall':bank.length+' questions'};
const levelNote=()=>{const k=Object.keys(A.topics).filter(measured);
 return (k.length?'\nCurrent level by topic (Starting, Building, Solid, Strong, Expert): '+k.map(t=>A.topics[t]+': '+LEVELS[levelOf(theta(t))]).join('; '):'')+'\nPitch the wording at this level: everyday words and one concrete picture for Starting and Building, more formal and quantitative for Strong and Expert. Judge the physics the same way for everyone.'};
const bars=()=>`<div class="lv">${Object.entries(A.topics).map(([k,n])=>{const t=theta(k),m=measured(k),pos=A.clamp(t+2.5,0.15,5);
 return `<b>${esc(n)}</b><span>${m?LEVELS[levelOf(t)]:'not measured yet'}</span><div class="lvb" aria-hidden="true">${[0,1,2,3,4].map(i=>`<i style="--f:${m?A.clamp(pos-i,0,1)*100:0}%"></i>`).join('')}</div>`}).join('')}</div>`;
const hard=x=>x.level-3+shiftOf(x);
const near=(list,target)=>{
 // Prefer a new question when it is near the target, without forcing a big jump.
 const distance=x=>Math.abs(hard(x)-(typeof target==='function'?target(x):target));
 const d=Math.min(...list.map(distance)),unseen=list.filter(x=>!doc('bank',x.id)&&distance(x)<=d+0.65);
 const best=unseen.length?unseen:list.filter(x=>distance(x)<=d+0.3);
 return best[Math.floor(Math.random()*best.length)];
};
const saveAbility=(topic,t,score,lastHard)=>{const old=doc('ability',keyFor(topic)),sign=score===2?1:score===0?-1:0,p=old?.streak||0;
 deskSave('ability',keyFor(topic),{topic,theta:A.clamp(t,-3.5,3.5),lastHard,streak:sign&&Math.sign(p)===sign?p+sign:sign})};

/* One question card. done(score) runs once; opts.next is what the Next button does. */
function askCard(host,x,opts){
 const card=document.createElement('article');card.className='pq';
 const meta=host.closest?.('section')?.id+'-meta';
 card.innerHTML=`<div class="meta" id="${esc(meta)}"><span>${esc(topicName(x.topic))}</span><span>${TIERS[tierOf(x)]}</span>${opts.reason?`<span>${esc(opts.reason)}</span>`:''}${opts.count?`<span>${esc(opts.count)}</span>`:''}</div><div class="q" tabindex="-1" aria-describedby="${esc(meta)}">${lk(x.q)}</div>
 ${x.type==='mc'?`<div class="opts">${x.options.map((o,i)=>`<button type="button" data-o="${i}"><span>${lk(o.t)}</span></button>`).join('')}</div>`:
  x.type==='number'?`<form><label>Your answer${x.unit?' in '+esc(x.unit):''}<br><input type="text" inputmode="text" autocomplete="off"></label><div class="row"><button class="solid">Check</button></div></form>`:
  `<form><label>Explain it in your own words<textarea></textarea></label><div class="row"><button class="solid">${sample?'Check with '+aiName():'Show the answer'}</button></div></form>`}
 <div class="row"><button type="button" data-hint>Hint</button><button type="button" data-idk>I don't know</button></div><p class="pnote" role="status"></p><div class="out" tabindex="-1" hidden></div>`;
 host.replaceChildren(card);
 const note=card.querySelector('[role=status]'),out=card.querySelector('.out');let hints=0,over=false;
 const finish=(score,html,pick=null)=>{if(over)return;over=true;
  card.querySelectorAll('.opts button,form button,form input,form textarea,[data-hint],[data-idk]').forEach(b=>b.disabled=true);card.querySelectorAll('[data-hint],[data-idk]').forEach(b=>b.hidden=true);
  note.textContent='';out.hidden=false;
  out.innerHTML=`${html?.startsWith('<div')?html:`<p><b>${['Not yet.','Partly right.','Right.'][score]}</b> ${html||''}</p>`}<p>${lk(x.why)}</p>${everyLine(x.id,x.options?.map(o=>o.t),x.a)}${sample?`<div class="row"><button type="button" data-more="simple">Explain it more simply</button><button type="button" data-more="deep">Go deeper</button></div><form class="more"><label>Ask about this<br><input type="text" maxlength="400"></label></form><div class="more" data-answer role="status"></div>`:''}<div class="row"><button type="button" class="solid" data-next>${esc(opts.nextLabel||'Next question')}</button><button type="button" data-feedback="${esc(x.id)}">Something wrong?</button></div>`;
  const typed=card.querySelector('form input,form textarea')?.value;
  opts.done(score,hints,pick,typed);
  out.focus({preventScroll:true});
  out.querySelector('[data-next]').onclick=opts.next;
  const tell=async(ask)=>{const a=out.querySelector('[data-answer]');a.textContent='Thinking…';
   try{const r=await sample.json(`You are a patient science tutor.\nSTUDENT: ${A.describe(profile())}${levelNote()}\nQUESTION: ${x.q}\nANSWER AND EXPLANATION: ${x.type==='mc'?x.options[x.a].t+'. ':''}${x.why}\nREQUEST: ${ask}\nAnswer in at most 130 words. If you are not sure of something, say so. Return only JSON: {"answer":"..."}. Write math as LaTeX in $...$.`);
    if(typeof r?.answer!=='string')throw {code:'invalid_json'};a.innerHTML=`<p>${lk(r.answer)}</p>`}catch(e){a.textContent=sampleError(e,e.message||'Could not get an answer. Try again.')}};
  out.querySelectorAll('[data-more]').forEach(b=>b.onclick=()=>tell(b.dataset.more==='simple'?'Explain it more simply, with everyday words and one concrete picture or number.':'Go one step deeper: give the derivation or the limit where this answer stops being true.'));
  const f=out.querySelector('form');if(f)f.onsubmit=e=>{e.preventDefault();const q=f.querySelector('input').value.trim();if(q)tell(q)};
 };
 card.querySelector('[data-hint]').onclick=e=>{hints=1;note.innerHTML='<b>Hint.</b> '+lk(x.hint);e.currentTarget.hidden=true};
 card.querySelector('[data-idk]').onclick=()=>{if(x.type==='mc')card.querySelector(`[data-o="${x.a}"]`).classList.add('yes');finish(0,x.type==='mc'?`The answer is: ${lk(x.options[x.a].t)}.`:x.type==='number'?`The answer is ${x.value.toLocaleString(undefined,{maximumSignificantDigits:4})}${x.unit?' '+esc(x.unit):''}.`:'')};
 card.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>{const i=+b.dataset.o,ok=i===x.a;card.querySelector(`[data-o="${x.a}"]`).classList.add('yes');if(!ok)b.classList.add('no');finish(ok?2:0,ok?'':lk(x.options[i].no),i)});
 if(opts.help){
  card.querySelector('[data-hint]').click();
  // At the bottom of a set, give a hint and narrow a choice to two. Keep the original option indices.
  if(x.type==='mc'&&x.options.length>2){
   const other=(x.a+1+hash(x.id)%(x.options.length-1))%x.options.length;
   card.querySelectorAll('[data-o]').forEach(b=>b.hidden=![x.a,other].includes(+b.dataset.o));
  }
 }
 const form=card.querySelector('form');
 if(form)form.onsubmit=async e=>{e.preventDefault();if(over)return;const v=form.querySelector('input,textarea').value.trim();
  if(x.type==='number'){
   const r=A.grade({type:'number',value:x.value,unit:x.unit,factor:x.factor,units:Object.entries(x.units||{}).map(([unit,factor])=>({unit,factor}))},v.replace(/,(?=\d{3}\b)/g,'').replace(/μ/g,'µ').replace(/Ω/g,'Ω'));
   if(!r){note.textContent=`Type a number${x.unit?`, in ${x.unit}`:''}. This did not count as a try.`;return}
   finish(r.ok?2:0,`The answer is ${x.value.toLocaleString(undefined,{maximumSignificantDigits:4})}${x.unit?' '+esc(x.unit):''}.`);return}
  if(v.length<3){note.textContent='Write something first. A guess is fine.';return}
  if(!sample){const g=document.createElement('div');g.innerHTML=`<p>${lk(x.why)}</p><p>How did you do?</p><div class="row"><button type="button" data-s="0">Missed it</button><button type="button" data-s="1">Partly</button><button type="button" data-s="2">Got it</button></div>`;form.querySelector('button').disabled=true;out.hidden=false;out.replaceChildren(g);g.onclick=e=>{const s=e.target.dataset.s;if(s!==undefined)finish(+s,'')};return}
  const b=form.querySelector('button');b.disabled=true;note.textContent=realAI?'Claude is reading your answer…':'';
  try{const r=await sample.json(`Be a fair, specific science tutor. Grade the science, not the wording.\nSTUDENT PROFILE (context only): ${A.describe(profile())}${levelNote()}\nQUESTION: ${x.q}\nREFERENCE ANSWER: ${x.why}\nSTUDENT ANSWER: ${v.slice(0,2000)}\nReturn only JSON: {"score":0|1|2 (0 missed the key idea, 1 partly right, 2 essentially right), "verdict":"one short sentence", "right":[], "missing":[], "wrong":[], "next":"one short follow-up question"}. Max 3 items per list. Write math as LaTeX in $...$.`);
   const s=feedbackScore(r);if(![0,1,2].includes(s))throw {code:'invalid_json'};finish(s,feedbackHTML(r))}
  catch(e){note.textContent=sampleError(e,e.message||'Could not grade. Try again.');b.disabled=false}
 };
 return card;
}

/* Practice: keeps picking questions you should get right about 7 times in 10. */
const chips=(on,list,label='Difficulty')=>`<div class="tiers" role="group" aria-label="${esc(label)}">${list.map(([v,n])=>`<button type="button" data-tier="${v}" aria-pressed="${v===on}">${n}</button>`).join('')}</div>`;
const tiers=[[-1,'Match me'],...TIERS.map((n,i)=>[i,n])];
let practiceReview,practiceTopic='',practiceTier=-1,practiceOn=false,practiceSeen=[];
// Bank questions and past quiz cards use the same calendar and two-day stopping rule.
const pool=()=>[...new Set([...bank,...D.flatMap(d=>d.levels||[])])];
const reviewState=x=>doc('review',x.reviewId||'bank-'+x.id);
function waiting(x){
 const state=reviewState(x);
 return state?state.streak<2:A.isWeak(doc('bank',x.id)||{});
}
// Closed reviews stay out of automatic selection. A fixed set can still contain them.
const availableForPractice=x=>!reviewState(x)&&!A.isWeak(doc('bank',x.id)||{});
function reviewCard(id){
 const r=records[id]||res[id],day=D.find(d=>d.date===r?.date);
 if(!day)return;
 const slot=r.slot||(id.startsWith('deep-')?'deep':id.slice(('res-'+r.date+'-').length));
 const source=A.reviewSource(day,slot);if(!source)return;
 const {x,grading:g,blocks}=source;
 const card={id:'review-'+id,reviewId:id,topic:topicKey(r.topic||x.topic||'Review'),q:x.q,level:3,why:txt(blocks),hint:'Think back to '+fmt(day.date)+'.',type:'written'};
 if(g.type==='mc')return {...card,type:'mc',options:g.options.map(o=>({t:o.label,no:o.misconception||''})),a:g.options.findIndex(o=>o.id===g.answer)};
 if(g.type==='number'&&g.factor)return {...card,type:'number',value:g.value,unit:g.unit,factor:g.factor,units:Object.fromEntries((g.units||[]).map(u=>[u.unit,u.factor]))};
 if(g.options)card.q+=' '+g.options.map(o=>A.optionLabel(o)).join(' / ');
 return card;
}
function dueQuestions(){
 const list=pool().filter(x=>waiting(x)&&A.reviewDue(reviewState(x),doc('bank',x.id)?.at)<=today());
 return list.concat(reviewItems().map(({id})=>reviewCard(id)).filter(Boolean)).sort((a,b)=>
  (reviewState(a)?.due||0)-(reviewState(b)?.due||0));
}
// A topic is the weakest only next to another one: both need three answered questions.
const weakTopic=()=>{
 const n={};for(const v of Object.values(records))if(v.kind==='bank')n[v.topic]=(n[v.topic]||0)+1;
 const known=Object.keys(A.topics).filter(k=>measured(k)&&n[k]>2);
 return known.length>1?known.sort((a,b)=>theta(a)-theta(b))[0]:undefined;
};
const focusTopics=()=>Object.keys(A.topics).filter(k=>profile().focus?.includes(k));
function adaptivePick(list,reason,offset=-0.85){
 const t=list[0].topic,state=doc('ability',keyFor(t)),back=state?.streak<=-2;
 let choices=list,help=false;
 if(back){
  const limit=state.lastHard??theta(t);
  const easier=list.filter(x=>hard(x)<=limit-0.5);
  if(easier.length)choices=easier;
  else {const floor=Math.min(...list.map(hard));choices=list.filter(x=>hard(x)===floor);help=true}
  reason='One step back';
 }
 const x=near(choices,theta(t)+offset);
 return {x,reason,help};
}
function pickPractice(){
 const fits=x=>(!practiceTopic||x.topic===practiceTopic)&&(practiceTier<0||tierOf(x)===practiceTier);
 const due=practiceReview||dueQuestions().find(fits);practiceReview=null;
 if(due)return adaptivePick([due],'Again, after a miss');
 const available=bank.filter(x=>fits(x)&&availableForPractice(x));
 let list=available.filter(x=>!practiceSeen.includes(x.id)&&!doc('bank',x.id));
 if(!list.length)list=available.filter(x=>!practiceSeen.slice(-2).includes(x.id));
 if(!list.length)list=available;
 if(!list.length)return {};
 const n=t=>practiceSeen.filter(id=>bank.find(x=>x.id===id)?.topic===t).length;
 const topics=[...new Set(list.map(x=>x.topic))].sort((a,b)=>n(a)-n(b)||theta(a)-theta(b));
 const t=topics[0];
 list=list.filter(x=>x.topic===t);
 const reason=practiceTopic?'Your choice':t===weakTopic()?'Weakest topic':'A mix of topics';
 if(practiceTier>=0)return {x:list[Math.floor(Math.random()*list.length)],reason};
 const choices=available.filter(x=>x.topic===t&&!practiceSeen.slice(-2).includes(x.id));
 return adaptivePick(choices.length?choices:list,reason);
}
function openPractice(){if(!practiceOn){practiceOn=true;practiceNext(false)}}
function practiceNext(focus=true){
 const host=$('desk-practice');
 host.innerHTML=`<h2 tabindex="-1">Practice</h2><p class="pnote">${practiceTier<0?'Questions get harder as you get them right, and easier when you miss.':'Pick another difficulty any time.'} Wrong ones come back another day.</p><div class="ptop">${chips(practiceTier,tiers)}<label>Topic <select><option value="">All topics</option>${Object.entries(A.topics).map(([k,n])=>`<option value="${k}" ${k===practiceTopic?'selected':''}>${esc(n)}</option>`).join('')}</select></label></div><div data-card></div><h3 style="font-size:20px">Your level</h3><div data-bars>${bars()}</div>`;
 host.querySelector('.tiers').onclick=e=>{const b=e.target.closest('[data-tier]');if(b){practiceTier=+b.dataset.tier;practiceNext()}};
 host.querySelector('select').onchange=e=>{practiceTopic=e.target.value;practiceNext()};
 const {x,reason,help}=pickPractice();
 if(!x){host.querySelector('[data-card]').textContent='Reviews are scheduled. Try another topic or difficulty.';return}
 practiceSeen.push(x.id);
 const card=askCard(host.querySelector('[data-card]'),x,{reason,help,next:()=>practiceNext(),done(score,hints,pick){
  const before=levelOf(theta(x.topic)),was=measured(x.topic);
  answerQuestion(x,score,hints,pick,'practice');
  deskSave('practised','all',{},true);deskSave('practised',keyFor(x.topic),{},true);
  host.querySelector('[data-bars]').innerHTML=bars();
  const after=levelOf(theta(x.topic));if(was&&after>before)host.querySelector('.out').insertAdjacentHTML('afterbegin',`<p><b>You moved up to ${LEVELS[after]} in ${esc(topicName(x.topic))}.</b></p>`);
 }});
 if(focus){card.querySelector('.q').focus({preventScroll:true});window.scrollTo(0,0)}
}

/* Placement: two questions per topic. The second is easier or harder depending on the first. */
let place=null;
function openPlacement(){
 if(place)return;const host=$('desk-placement');
 host.innerHTML=`<h2 tabindex="-1">Find my level</h2><p class="lgoal">${2*Object.keys(A.topics).length} short questions, two on each topic. Each one adjusts to your last answer.</p><p class="pnote">Say "I don't know" when you don't. That helps more than a lucky guess. You can stop any time and nobody else sees your level.</p><div class="pq" style="border:0;padding:0;background:none"><button type="button" class="solid">Start</button></div>${Object.keys(A.topics).some(measured)?'<h3 style="font-size:20px;margin-top:20px">Your level now</h3>'+bars():''}`;
 host.querySelector('button').onclick=()=>{place={i:0,used:[],order:[...Object.keys(A.topics),...Object.keys(A.topics)]};placeNext()};
}
function placeNext(){
 const host=$('desk-placement'),n=place.order.length;
 if(place.i>=n){
  complete('placement');const k=Object.keys(A.topics),low=k.slice().sort((a,b)=>theta(a)-theta(b))[0];place=null;
  host.innerHTML=`<h2 tabindex="-1">Your starting level</h2>${bars()}<p>This is a first estimate from two questions per topic. It keeps moving as you answer more. <b>${esc(topicName(low))}</b> has the most room to grow.</p><div class="pq" style="border:0;padding:0;background:none"><div class="row"><button type="button" class="solid" data-view="${cur.lesson?'lesson':'practice'}">${cur.lesson?"Start today's lesson":'Practice'}</button><button type="button" data-view="">Home</button></div></div>`;
  window.scrollTo(0,0);return}
 const topic=place.order[place.i],second=place.i>=n/2,t=theta(topic);
 const list=bank.filter(x=>x.topic===topic&&x.type!=='written'&&!place.used.includes(x.id));
 if(!list.length){place.i++;return placeNext()}
 const {x,reason,help}=adaptivePick(list,'Find my level',0);place.used.push(x.id);
 host.innerHTML='<h2 tabindex="-1">Find my level</h2><div data-card></div>';
 const card=askCard(host.querySelector('[data-card]'),x,{reason,help,count:`${place.i+1} of ${n}`,nextLabel:place.i+1===n?'See my level':'Next question',next:()=>{place.i++;placeNext()},done(score,hints,pick){
  saveQuestion(x,score,hints,pick,t,'placement');
  const gain=score/2-A.probability(t,hard(x));saveAbility(topic,t+(second?1.4:2)*(gain>0?gain/(1+hints):gain),score,hard(x));
 }});
 card.querySelector('.q').focus({preventScroll:true});window.scrollTo(0,0);
}

/* Today's questions: three on the lesson and three from other topics, at the difficulty the reader picks. */
function saveQuestion(x,score,hints,pick,t,where){
 const old=doc('bank',x.id),state=reviewState(x);
 if(x.reviewId||waiting(x)||score<2){
  const previous=state?.streak>=2?null:state||((x.reviewId||A.isWeak(old||{}))?{box:0}:null);
  deskSave('review',x.reviewId||'bank-'+x.id,A.scheduleReview(previous,score,today()),true);
 }
 if(x.reviewId)return;
 collect({q:x.id,score,hint:!!hints,pick,level:measured(x.topic)?+t.toFixed(1):null,again:!!old});
 deskSave('bank',x.id,{topic:x.topic,level:x.level,score,first:old?old.first??old.score:score,hints,pick,t:+t.toFixed(2),where});
}
function answerQuestion(x,score,hints,pick,where){
 const t=theta(x.topic);
 saveQuestion(x,score,hints,pick,t,where);
 if(Object.hasOwn(A.topics,x.topic))saveAbility(x.topic,A.rate(t,hard(x),score,hints,!measured(x.topic)).theta,score,hard(x));
}
const hash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);h=Math.imul(h^h>>>15,2246822507);return (h^h>>>13)>>>0};
function todaySet(tier){
 const own=(cur.levels||[]).filter(x=>tierOf(x)===tier),topics=Object.keys(A.topics).filter(t=>!own.some(x=>x.topic===t)).sort((a,b)=>hash(cur.date+a)-hash(cur.date+b));
 const rest=topics.slice(0,6-own.length).map(t=>bank.filter(x=>x.topic===t&&x.type!=='written'&&tierOf(x)===tier).sort((a,b)=>hash(cur.date+a.id)-hash(cur.date+b.id))[0]).filter(Boolean);
 return [...own,...rest];
}
const matchKey=()=>cur.date+'-'+todayId().slice(0,10);
const todayKey=(tier,x)=>tier===-1?matchKey()+'-match-'+x.id:cur.date+'-'+tier+'-'+x.id;
const matched=()=>(doc('match',matchKey())?.items||[]).filter(i=>matchQuestion(i.id));
const matchQuestion=id=>pool().find(x=>x.id===id)||(id.startsWith('review-')?reviewCard(id.slice(7)):null);
const todayDone=tier=>(tier===-1?matched():todaySet(tier)).filter(x=>doc('today',todayKey(tier,x)));
const todayLine=()=>todayDone(-1).length===6||TIERS.some((_,t)=>todayDone(t).length===todaySet(t).length)?'Done':'Match me or pick a level';
function nextMatch(items){
 const used=new Set(items.map(x=>x.id)),own=cur.levels||[],lesson=own.filter(x=>!used.has(x.id));
 const last=items[items.length-1],score=last&&doc('today',todayKey(-1,last))?.score;
 const offset=-0.85+(score===2?0.25:score===0?-0.35:0);
 // One missed question comes first. A second one joins when several are waiting.
 const back=items.length===0||items.length===4?dueQuestions().filter(x=>!used.has(x.id)):[];
 const due=back.length>(items.length?2:0)?back[0]:null;
 if(due)return adaptivePick([due],'Again, after a miss',offset);
 const eligible=lesson.filter(availableForPractice);
 if(own.length-lesson.length<3&&eligible.length){
  const t=near(eligible,x=>theta(x.topic)+offset).topic;
  return adaptivePick(eligible.filter(x=>x.topic===t),"On today's lesson",offset);
 }
 const weak=weakTopic(),focus=focusTopics();
 const all=bank.filter(x=>x.type!=='written'&&!used.has(x.id)),ready=all.filter(availableForPractice);
 // An exhausted bank can reuse a completed question before a pending review.
 const closed=all.filter(x=>!waiting(x));
 const list=ready.length?ready:closed.length?closed:all;
 const topics=[...new Set(list.map(x=>x.topic))];
 const priority=t=>focus.includes(t)||t===weak?0:1;
 const count=t=>items.filter(x=>matchQuestion(x.id)?.topic===t).length;
 const t=topics.sort((a,b)=>count(a)-count(b)||priority(a)-priority(b)||theta(a)-theta(b)||hash(cur.date+a)-hash(cur.date+b))[0];
 return adaptivePick(list.filter(x=>x.topic===t),t===weak?'Weakest topic':focus.includes(t)?'Your focus':'A mix of topics',offset);
}
function openToday(tier=profile().tier??-1,at,focus){
 const host=$('desk-today'),auto=tier===-1,items=auto?matched():[];
 const set=auto?items.map(i=>matchQuestion(i.id)):todaySet(tier),n=auto?6:set.length;
 const answer=x=>doc('today',todayKey(tier,x));
 if(at===undefined){at=set.findIndex(x=>!answer(x));if(at<0)at=set.length}
 if(auto&&at===set.length&&at<n){
  const {x,reason,help}=nextMatch(items);
  items.push({id:x.id,reason,help});set.push(x);
  deskSave('match',matchKey(),{items},true);
 }
 host.innerHTML=`<h2 tabindex="-1">Today's questions</h2><p class="pnote">${auto?'Six questions that adjust as you answer.':cur.levels?.length?"Three on today's lesson, three on other topics.":'Six questions on different topics.'} Pick your difficulty.</p>${chips(tier,tiers)}<div data-card></div>`;
 const go=t=>{deskSave('profile','about',{...profile(),tier:t});openToday(t,undefined,true)};
 host.querySelector('.tiers').onclick=e=>{const b=e.target.closest('[data-tier]');if(b)go(+b.dataset.tier)};
 const box=host.querySelector('[data-card]');
 if(at>=n){
  const got=set.filter(x=>answer(x)?.score===2).length,missed=set.filter(x=>answer(x)?.score!==2);complete('today');
  box.innerHTML=`<article class="pq"><div class="q" tabindex="-1">${got} of ${n} right on ${auto?'Match me':TIERS[tier]}</div>${missed.length?`<p>Worth another look.</p><ul>${missed.map(x=>`<li>${lk(x.q)}<br><span class="pnote">${lk(x.why)}</span></li>`).join('')}</ul>`:''}<div class="row">${!auto&&tier<2&&got>=n-1?`<button type="button" class="solid" data-up>Try ${TIERS[tier+1]}</button>`:tier>0&&got<=1?`<button type="button" class="solid" data-down>Try ${TIERS[tier-1]}</button>`:''}<button type="button" data-view="practice">More practice</button><button type="button" data-view="">Home</button></div></article>`;
  box.querySelector('[data-up]')?.addEventListener('click',()=>go(tier+1));box.querySelector('[data-down]')?.addEventListener('click',()=>go(tier-1));
 }else{
  const x=set[at],item=items[at];
  askCard(box,x,{reason:item?.reason||(cur.levels?.includes(x)?"On today's lesson":''),help:item?.help,count:`${at+1} of ${n}`,nextLabel:at+1===n?'See my result':'Next question',next:()=>openToday(tier,at+1,true),done(score,hints,pick,typed){
   deskSave('today',todayKey(tier,x),auto?{score,pick,typed,hints}:{score},auto);
   answerQuestion(x,score,hints,pick,'today');
  }});
 }
 if(auto&&at){
  const rows=set.slice(0,at).map(x=>{
   const a=answer(x);if(!a)return '';
   const text=a.typed||x.options?.[a.pick]?.t||"I don't know";
   return `<li>${lk(x.q)}<br>Your answer · ${lk(text)} · ${['Missed','Partly right','Right'][a.score]}</li>`});
  box.insertAdjacentHTML('beforeend',`<details><summary>Your answers so far</summary><ol>${rows.join('')}</ol></details>`);
 }
 if(focus){box.querySelector('.q').focus({preventScroll:true});window.scrollTo(0,0)}
}

/* ---------- results without names (only after a yes) and feedback ---------- */
const OUT=A.prefix+'out',SENDING=A.prefix+'sending';
/* text/plain keeps this a simple request, which the collector can answer from any site. */
const post=async body=>{const r=await fetch(DESK.answers,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(body),keepalive:true});if(!r.ok||!(await r.json()).ok)throw new Error('not saved')};
/* No collector yet: nothing is asked, kept for sending or shown as shared. */
const SHARING=!!(DESK.answers||DESK.example);
const batchId=()=>[...crypto.getRandomValues(new Uint8Array(12))].map(x=>x.toString(16).padStart(2,'0')).join('');
function collect(row){
 if(!SHARING||profile().share===false||/^my\d/.test(row.q))return;
 const q=A.read(OUT,[]);q.push(row);A.write(OUT,q.slice(-80));if(profile().share===true&&q.length>=6)flush();
}
let sending=false;
async function flush(){
 if(sending||!DESK.answers||profile().share!==true)return;sending=true;
 try{for(;;){let b=A.read(SENDING,null);if(!b){const rows=A.read(OUT,[]);if(!rows.length)break;b={batch:batchId(),results:rows};A.write(SENDING,b);A.write(OUT,[])}
  await post(b);A.write(SENDING,null)}}catch(_){/* kept, and sent next time with the same batch number, so it counts once */}
 sending=false;
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flush()});
const testing=()=>DESK.answers?'':' This is a test version, so nothing is sent yet.';
const setShare=yes=>{deskSave('profile','about',{...profile(),share:yes});if(yes)flush();else{A.write(OUT,[]);A.write(SENDING,null)}};
/* ---------- anonymous visits: only on the website itself, never in a copy, a private desk or a downloaded file ---------- */
const COUNTED=!!(DESK.visits&&DESK.web&&location.href.startsWith(DESK.web));
function countVisit(){
 if(!COUNTED||navigator.webdriver||document.visibilityState==='prerender')return;
 const i=new Image();i.referrerPolicy='no-referrer'; /* no script from outside, no cookie, no page details */
 i.src=`${DESK.visits}/count?p=%2F&t=Science%20desk&r=${encodeURIComponent(document.referrer.split(/[?#]/)[0])}&rnd=${Math.random().toString(36).slice(2,8)}`;
}
function renderMine(){
 const host=$('desk-mine'),asked=profile().share!==undefined,n=Object.values(records).filter(v=>v.kind==='bank').length;
 host.innerHTML=(SHARING&&!asked&&n>=3?`<div class="askshare"><p><b>Help make the questions better?</b> Share which questions you got right or wrong, so everyone can compare. No name, no account, none of your written answers.${testing()}</p><div class="btns"><button class="solid" data-share="1">Yes, share</button><button data-share="0">No thanks</button></div></div>`:'')+
  (DESK.topics?'<p class="pnote">Written for you by your own AI. It can be wrong, so check what matters to you.</p>':`<p><button type="button" class="linkb" data-feedback="">Send feedback</button>${DESK.repo?` · <a href="${esc(DESK.repo)}" target="_blank" rel="noopener">Suggest or edit on GitHub</a>`:''}</p><p class="pnote">Written by AI and checked by AI against the linked sources. If something looks wrong, please say so.${COUNTED?' Visits are counted anonymously, without cookies.':''}</p>`);
 if(DESK.updates&&!$('desk-what').dataset.on){$('desk-what').dataset.on=1;$('desk-what').append(` Updated ${DESK.updates}.`)}
 if(DESK.topics)$('desk-what').textContent='Your own science desk: a short lesson with animations, then quizzes at your level.';
}
function setupMine(){$('desk-mine').addEventListener('click',e=>{const b=e.target.closest('[data-share]');if(b){setShare(b.dataset.share==='1');renderMine()}});renderMine();countVisit()}
const dialog=html=>{const d=document.createElement('dialog');d.className='dlg';d.innerHTML=html;document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();return d};
document.addEventListener('click',e=>{const b=e.target.closest('[data-feedback]');if(!b)return;const about=b.dataset.feedback;
 if(!SHARING){ /* the page can't receive anything yet, so the reader sends it */
  const d=dialog(`<form><h2>${about?'What is wrong with this question?':'What should be better?'}</h2><label>Your feedback <textarea name="text" maxlength="2000" required></textarea></label><p class="pnote" role="status">${DESK.repo?'GitHub asks you to sign in, and everyone can read it there. No account? Copy it and send it to the person who showed you this page.':'Copy it and send it to the person who showed you this page.'}</p><div class="row">${DESK.repo?'<button>Open on GitHub</button>':''}<button type="button" data-copy ${DESK.repo?'class="alt"':''}>Copy</button><button type="button" class="alt" data-close>Cancel</button></div></form>`),f=d.querySelector('form'),box=f.elements.text,said=f.querySelector('[role=status]');
  d.querySelector('[data-close]').onclick=()=>d.close();
  d.querySelector('[data-copy]').onclick=async()=>{if(!box.reportValidity())return;const t=(about?'Science desk, '+about+': ':'Science desk: ')+box.value.trim();try{await navigator.clipboard.writeText(t);said.textContent='Copied.'}catch(_){box.select();said.textContent='Copy the marked text.'}};
  f.onsubmit=e=>{e.preventDefault();if(!DESK.repo)return;const q=new URLSearchParams(about?{template:'problem.yml',where:about,what:box.value.trim()}:{template:'idea.yml',idea:box.value.trim()});window.open(DESK.repo+'/issues/new?'+q,'_blank','noopener');said.textContent='Opened in a new tab. Press Create there to send it.'};
  return}
 const d=dialog(`<form><h2>${about?'What is wrong with this question?':'What should be better?'}</h2><label>Your feedback <textarea name="text" maxlength="2000" required></textarea></label><p class="pnote" role="status">It is sent without your name.${testing()}</p>${DESK.repo?`<p class="pnote">Have a GitHub account? <a href="${esc(DESK.repo)}/issues/new?template=${about?'problem':'idea'}.yml${about?'&amp;where='+encodeURIComponent(about):''}" target="_blank" rel="noopener">Open an issue there</a> to follow what happens with it.</p>`:''}<div class="row"><button>Send</button><button type="button" class="alt">Cancel</button></div></form>`);
 d.querySelector('.alt').onclick=()=>d.close();const f=d.querySelector('form');
 f.onsubmit=async e=>{e.preventDefault();const go=f.querySelector('button'),s=f.querySelector('[role=status]'),text=f.elements.text.value.trim();if(!text)return;go.disabled=true;
  try{if(DESK.answers)await post({batch:batchId(),feedback:{about,text}});else deskSave('feedback',String(Date.now()),{text,about});
   s.textContent=DESK.answers?'Sent. Thank you.':'Saved in this test version. Nothing was sent.';f.querySelector('.row').innerHTML='<button type="button">Close</button>';f.querySelector('.row button').onclick=()=>d.close()}
  catch(_){s.textContent='Could not send. Check your connection and try again.';go.disabled=false}}});

/* ---------- make it yours ---------- */
const PARTS=['lesson','today','quick','estimates','words','deep','paper','field','papers','briefing','mistakes','practice','placement','stats','make','lab'];
const starts=['New to physics','First university courses','Upper-level courses','Graduate school','Beyond'];
function preferenceFields(p){
 const group=(key,title,choices,selected,multi=false)=>`<fieldset><legend>${title}</legend><div class="prefs">${choices.map(([k,name])=>`<label class="ck"><input type="${multi?'checkbox':'radio'}" name="${key}" value="${esc(k)}" ${(multi?selected.includes(k):selected===k)?'checked':''}>${esc(name)}</label>`).join('')}</div></fieldset>`;
 return group('start',DESK.topics?'Where are you in your studies?':'Where are you in physics?',(DESK.topics?['New to it',...starts.slice(1)]:starts).map((v,i)=>[i,v]),p.start)+
  group('focus','What would you like to get better at?',Object.entries(A.topics),focusTopics(),true)+
  group('minutes','Minutes today',[10,20,45].map(n=>[n,n]),Number(p.minutes)||20);
}
const preferences=data=>({start:data.has('start')?Number(data.get('start')):undefined,focus:data.getAll('focus'),minutes:Number(data.get('minutes')||profile().minutes||20)});
let loaded=false;
function renderWelcome(){
 const form=$('welcome');
 if(!loaded||activeView||profile().at||Object.keys(res).length||Object.values(records).some(v=>['bank','today','res','ability','review','part'].includes(v.kind))||Object.keys(srs).length||completed().size){
  form.hidden=true;return}
 if(form.childElementCount||A.read(A.prefix+'welcomed',false))return;
 A.write(A.prefix+'welcomed',true);storageNotice();
 form.hidden=false;
 form.innerHTML=`<h2>Welcome</h2>${preferenceFields(profile())}<div class="btns"><button class="solid">Save</button><button type="button" data-skip>Skip</button></div>`;
 const close=()=>{form.hidden=true;renderHome();$('desk-suggestion').querySelector('h2')?.focus()};
 form.onsubmit=e=>{e.preventDefault();deskSave('profile','about',{...profile(),...preferences(new FormData(form))},true);applyDepth();close()};
 form.querySelector('[data-skip]').onclick=close;
}
function renderChoices(){
 const p=profile(),h=p.hide||[];$('desk-choices').innerHTML=preferenceFields(p)+`${realAI?'':`<label class="aisel">AI for grading and explaining (optional) <select name="ai"><option value="">None</option>${Object.entries(AIS).map(([k,[n]])=>`<option value="${k}" ${p.ai===k?'selected':''}>${k==='other'?'Another AI':n}</option>`).join('')}</select></label><p class="pnote">You copy a request into your AI and paste its reply back. The page itself sends it nothing.</p>`}<fieldset><legend>Difficulty to start with</legend><div class="cks">${tiers.map(([i,n])=>`<label class="ck"><input type="radio" name="tier" value="${i}" ${(p.tier??-1)===i?'checked':''}> ${n}</label>`).join('')}</div></fieldset><fieldset><legend>Show on my home page</legend><div class="cks">${PARTS.filter(k=>k!=='stats'||SHARING).map(k=>`<label class="ck"><input type="checkbox" name="show" value="${k}" ${h.includes(k)?'':'checked'}> ${activityViews[k][0]}</label>`).join('')}</div></fieldset>${SHARING?`<label class="ck"><input type="checkbox" name="share" ${p.share===true?'checked':''}> Share which questions I got right or wrong, without my name.${testing()}</label>`:''}`;
}
