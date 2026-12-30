// ---- papers: the reader's field first, then near it, then the rest of science.
// The lists come from journals.py once a day. Sorting by field and words happens here, and nothing is sent.
const PAPERS=window.DESK?.papers, PICKS=window.DESK?.picks;
const NEAR={'condensed matter':['quantum and atoms','materials and applied physics','statistical and nonlinear physics'],'quantum and atoms':['condensed matter','optics and photonics'],'optics and photonics':['quantum and atoms','materials and applied physics'],'materials and applied physics':['condensed matter','chemistry','electrical engineering'],'astronomy and space':['gravity and cosmology','fluids and plasma'],'particles and nuclei':['gravity and cosmology','astronomy and space'],'gravity and cosmology':['astronomy and space','particles and nuclei'],'statistical and nonlinear physics':['condensed matter','fluids and plasma','biophysics and biology'],'fluids and plasma':['statistical and nonlinear physics','earth and climate'],'biophysics and biology':['chemistry','statistical and nonlinear physics'],'chemistry':['materials and applied physics','biophysics and biology'],'electrical engineering':['materials and applied physics','computer science and AI'],'computer science and AI':['mathematics','electrical engineering'],'mathematics':['statistical and nonlinear physics','computer science and AI'],'earth and climate':['fluids and plasma','astronomy and space']};
const SUBS_OF={'condensed matter':{'cond-mat.mes-hall':'Mesoscale and nanoscale','cond-mat.str-el':'Strongly correlated electrons','cond-mat.supr-con':'Superconductivity','cond-mat.mtrl-sci':'Materials science','cond-mat.soft':'Soft matter','cond-mat.stat-mech':'Statistical mechanics','cond-mat.quant-gas':'Quantum gases','cond-mat.dis-nn':'Disordered systems'},
 'quantum and atoms':{'quant-ph':'Quantum physics','physics.atom-ph':'Atomic physics','cond-mat.quant-gas':'Quantum gases'},
 'astronomy and space':{'astro-ph.GA':'Galaxies','astro-ph.CO':'Cosmology','astro-ph.EP':'Planets','astro-ph.SR':'Sun and stars','astro-ph.HE':'High-energy phenomena','astro-ph.IM':'Instruments and methods'},
 'particles and nuclei':{'hep-ex':'Particle experiments','hep-ph':'Particle phenomenology','hep-th':'High-energy theory','hep-lat':'Lattice','nucl-ex':'Nuclear experiments','nucl-th':'Nuclear theory'},
 'computer science and AI':{'cs.AI':'Artificial intelligence','cs.LG':'Machine learning','cs.CL':'Language','cs.CV':'Vision','cs.RO':'Robotics'},
 'fluids and plasma':{'physics.flu-dyn':'Fluids','physics.plasm-ph':'Plasma'},'earth and climate':{'physics.ao-ph':'Atmosphere and ocean','physics.geo-ph':'Geophysics'}};
const bare=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const cap=s=>s[0].toUpperCase()+s.slice(1);
const safeUrl=u=>/^https:\/\//.test(u||'')?u:'';
const paperDay=d=>new Date(d+'T12:00:00').toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
const paperWords=()=>String(profile().paperWords||'').split(',').map(w=>bare(w.trim())).filter(Boolean).slice(0,20);
const paperField=()=>PAPERS?.fields?.[profile().field]?profile().field:'';
const pickOf=p=>Object.values(PICKS?.fields||{}).flat().find(x=>x.url===p.u);
function rankToday(field){
 const words=paperWords(), subs=profile().paperSubs||[];
 return (PAPERS.fields[field]?.today||[]).map(([i,score])=>{
  const p=PAPERS.papers[i],t=bare(p.t),s=bare(p.s),hit=words.filter(w=>t.includes(w)||s.includes(w)),sub=(p.c||[]).find(c=>subs.includes(c));
  return {p,hit,sub,score:score+hit.reduce((n,w)=>n+(t.includes(w)?4:2.5),0)+(sub?1.5:0)};
 }).sort((a,b)=>b.score-a.score);
}
function paperCard({p,hit=[],sub,why},field){
 const pick=pickOf(p),u=safeUrl(p.u),x=safeUrl(p.x);
 const old=p.p&&(Number(p.d.slice(0,4))*12+Number(p.d.slice(5,7))-Number(p.p.slice(0,4))*12-Number(p.p.slice(5)))>3;
 const reason=[why,sub&&SUBS_OF[field]?.[sub],hit.length&&'matches: '+hit.join(', '),old&&'preprint already out since '+p.p].filter(Boolean).join(' · ');
 return `<article class="item pcard"><h3><a href="${esc(u)}" target="_blank" rel="noopener">${esc(p.t)}</a></h3><div class="src">${esc(p.j)}, ${esc(paperDay(p.d))}${p.a?' · '+esc(p.a):''}${x&&x!==u?` · <a href="${esc(x)}" target="_blank" rel="noopener">free arXiv version</a>`:''}</div>${pick?`<p class="pnew"><b>What's new:</b> ${esc(pick.new)}</p>`:''}${reason?`<div class="src">${esc(cap(reason))}</div>`:''}${p.s?`<details class="whyd"><summary>Abstract</summary><p class="abs">${esc(p.s)}</p></details>`:`<div class="src">Abstract: open the link.</div>`}</article>`;
}
function paperList(items,field,first){
 let n=first;const box=document.createElement('div'),grid=document.createElement('div'),more=document.createElement('button');
 grid.className='grid';more.type='button';box.append(grid,more);
 const paint=from=>{grid.insertAdjacentHTML('beforeend',items.slice(from,n).map(x=>paperCard(x,field)).join(''));more.hidden=n>=items.length;more.textContent=`Show more (${items.length-n})`};
 more.onclick=()=>{const from=n;n+=12;paint(from);const h=grid.children[from]?.querySelector('a');h?.focus()};
 paint(0);return box;
}
function openPapers(){
 const host=$('desk-papers');host.replaceChildren();
 const h=document.createElement('h2');h.textContent='New papers';h.tabIndex=-1;host.append(h);
 const names=Object.keys(PAPERS.fields),field=paperField(),p=profile();
 const add=(html,parent=host)=>{const d=document.createElement('div');d.innerHTML=html;parent.append(d);return d};
 const form=document.createElement('form');form.className='desk-panel pform';
 form.innerHTML=`<label>Your field <select name="field"><option value="">A bit of everything</option>${names.map(n=>`<option value="${esc(n)}" ${n===field?'selected':''}>${esc(cap(n))}</option>`).join('')}</select></label>${SUBS_OF[field]?`<details ${p.paperSubs?.length?'open':''}><summary>Narrow it down</summary><div class="cks">${Object.entries(SUBS_OF[field]).map(([k,n])=>`<label class="ck"><input type="checkbox" name="sub" value="${k}" ${(p.paperSubs||[]).includes(k)?'checked':''}>${n}</label>`).join('')}</div></details>`:''}<label>Words you care about <input name="words" maxlength="300" placeholder="spin waves, neutron stars" value="${esc(p.paperWords||'')}"></label><div class="btns"><button class="solid">Sort for me</button></div><p class="src">Papers that match move up. This stays in your browser.</p>`;
 const save=()=>{const d=new FormData(form),f=String(d.get('field')||'');deskSave('profile','about',{...profile(),field:f,paperSubs:f===field?d.getAll('sub'):[],paperWords:String(d.get('words')||'').trim()},true);openPapers()};
 form.onsubmit=e=>{e.preventDefault();save();$('desk-papers').querySelector('.pform button')?.focus()};
 form.elements.field.onchange=()=>{save();$('desk-papers').querySelector('select')?.focus()};
 host.append(form);
 const picks=f=>(PICKS?.fields?.[f]||[]).map(x=>({p:PAPERS.papers.find(p=>p.u===x.url)||{t:x.title,u:x.url,j:x.journal,d:x.date}}));
 const section=(title,note,items,f,first)=>{if(!items.length)return;const s=document.createElement('section');s.className='sec';s.innerHTML=`<h3 class="ph">${esc(title)}</h3>${note?`<p class="src">${note}</p>`:''}`;s.append(paperList(items,f,first));host.append(s)};
 const pickNote=PICKS?`${esc(paperDay(PICKS.date))}. Chosen for what is new in them, and "What's new" written, by ${esc(PICKS.by||'an AI')} from the abstracts. That is a judgement, so read the paper before you rely on it.`:'';
 const best=f=>(PAPERS.fields[f]?.best||[]).map(([i,why])=>({p:PAPERS.papers[i],why}));
 // A paper can belong to several fields: show it once in a list.
 const once=(f,shown=new Set())=>names.flatMap(n=>{const x=f(n).find(x=>!shown.has(x.p.u));if(!x)return[];shown.add(x.p.u);return[{...x,why:n}]});
 if(field){
  const F=PAPERS.fields[field],all=rankToday(field),near=(NEAR[field]||[]).filter(n=>PAPERS.fields[n]);
  section(`Picked for you to read: ${field}`,pickNote,picks(field),field,3);
  section(`New today: ${field}`,`${F.n} new papers, looked up on ${esc(paperDay(PAPERS.date))}. Sorted by your words and by journal. A computer cannot see which ones are truly new ideas.`,all,field,6);
  section('Interesting, from the last two months','In order of journal and citations.',best(field),field,3);
  section('Near your field','',near.flatMap(n=>(picks(n).length?picks(n):rankToday(n)).slice(0,2)),field,4);
  const far=names.filter(n=>n!==field&&!near.includes(n)),k=new Date(PAPERS.date).getDate(),turn=far.map((_,i)=>far[(i+k)%far.length]);
  section('From other fields','A different mix every day.',turn.flatMap(n=>(picks(n).length?picks(n):best(n)).slice(0,1).map(x=>({...x,why:n}))),field,4);
  const S=F.sources,got=S.filter(x=>x.new),none=S.filter(x=>!x.new&&!x.failed),bad=S.filter(x=>x.failed);
  add(`<details class="whyd"><summary>${S.length} sources checked${bad.length?`, ${bad.length} could not be read`:''}</summary><p class="src">New: ${got.map(x=>`${esc(x.name)} ${Number(x.new)} (${esc(x.newest)})`).join(', ')||'nothing'}.${none.length?`<br>Nothing new: ${esc(none.map(x=>x.name).join(', '))}.`:''}${bad.length?`<br>Could not be read: ${esc(bad.map(x=>x.name).join(', '))}.`:''}<br>Journal papers come from the open index OpenAlex and can arrive a day or more late.</p></details>`);
 }else{
  section('Picked to read',pickNote,once(picks),'',6);
  section('New today, one from each field',`Looked up on ${esc(paperDay(PAPERS.date))}. Choose your field above to see all of its new papers.`,once(rankToday,new Set(names.flatMap(n=>picks(n).slice(0,1).map(x=>x.p.u)))),'',6);
  section('Interesting, from the last two months','In order of journal and citations.',once(best),'',4);
 }
}
