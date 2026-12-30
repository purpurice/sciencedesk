/* A local file of progress documents. Never copy the sharing queue, credentials or cached totals. */
const rawKey=k=>/^(?:att-\d{4}-\d\d-\d\d[a-z]*|(?:qa|iv|lesson)-\d{4}-\d\d-\d\d[a-z]*-[a-z0-9]+)$/.test(k);
const draftKeyOK=k=>rawKey(k)||/^done-\d{4}-\d\d-\d\d[a-z]*$/.test(k)||
 /^science-desk:v1:(?:(?:draft|prediction|review-draft)-(?:res-|deep-)?\d{4}-\d\d-\d\d[a-z]*-[\w-]+|(?:qa|att|lesson|iv)-\d{4}-\d\d-\d\d[a-z]*[\w-]*-fb)$/.test(k);
const stamps=A.read(A.prefix+'stamps',{});
function rawDraft(k){
 if(A.memory.has(k))return A.memory.get(k);
 try{return localStorage.getItem(k)||''}catch(_){return ''}
}
function saveDraft(k,v,at=Date.now()){
 A.write(k,v,rawKey(k));stamps[k]=at;A.write(A.prefix+'stamps',stamps);storageNotice();
}
function progressFile(){
 const docs=new Map(),add=(id,data)=>docs.set(id,{id,data});
 for(const [id,v] of Object.entries({...res,...records}))add(id,v);
 for(const [k,v] of Object.entries(srs))add('srs-'+k,{...v,kind:'srs',at:v.at||0});
 for(const w of custom)add('word-'+sl(w.term),{...w,kind:'word',at:w.at||0});
 const keys=new Set([...Object.keys(stamps),...A.memory.keys()]);
 try{for(let i=0;i<localStorage.length;i++)keys.add(localStorage.key(i))}catch(_){}
 for(const k of keys)if(draftKeyOK(k)){
  const value=rawKey(k)?rawDraft(k):A.read(k,null);
  if(value!==null)add('local-'+k,{kind:'local',at:stamps[k]||0,value});
 }
 return {format:'science-desk-progress',version:1,documents:[...docs.values()]};
}
function checkedProgress(file){
 const check=ok=>{if(!ok)throw Error('This is not a Science desk progress file.')};
 const list=a=>Array.isArray(a)&&a.every(x=>typeof x==='string');
 check(file?.format==='science-desk-progress'&&file.version===1&&Array.isArray(file.documents));
 const seen=new Set();
 for(const entry of file.documents){
  const {id,data:v}=entry||{};
  check(typeof id==='string'&&v&&typeof v.kind==='string'&&Number.isFinite(v.at)&&v.at>=0&&!seen.has(id));
  seen.add(id);
  check(id.startsWith(v.kind+'-')||v.kind==='res'&&id.startsWith('deep-'));
  const key=id.slice(v.kind.length+1);
  check(key.length&&key!=='__proto__');
  switch(v.kind){
   case 'local':
    check(draftKeyOK(key)&&(!rawKey(key)||typeof v.value==='string')&&(!key.startsWith('done-')||list(v.value)));
    break;
   case 'profile':
    check(id==='profile-about'&&(v.hide==null||list(v.hide))&&(v.focus==null||list(v.focus))&&(v.paperSubs==null||list(v.paperSubs))&&(v.paperWords==null||typeof v.paperWords==='string')&&
     (v.courses==null||Array.isArray(v.courses)&&v.courses.every(c=>typeof c?.topic==='string'))&&
     (v.start==null||Number.isInteger(v.start)&&v.start>=0&&v.start<=4)&&
     (v.minutes==null||typeof v.minutes==='string'||Number.isFinite(v.minutes))&&
     (!v.ai||Object.hasOwn(AIS,v.ai))&&
     (v.tier==null||tiers.some(([i])=>v.tier===i))&&(v.depth==null||depths.some(([k])=>v.depth===k)));
    // A file cannot grant consent on the receiving browser.
    v.share=profile().share;v.shareProject=profile().shareProject===true&&v.project===profile().project;
    break;
   case 'day':{
    check(/^\d{4}-\d\d-\d\d$/.test(key)&&v.day?.date===key+'m');
    const clean=readDesk(v.day,key+'m',true);
    check(clean.day&&!clean.dropped);
    clean.day.byAI=String(v.day.byAI||'your AI');
    clean.day.levels.forEach((x,i)=>{
     const old=v.day.levels[i].id;
     check(/^my\d{8}-\d+$/.test(old));x.id=old;
    });
    v.day=clean.day;break;
   }
   case 'srs':check(/^[\p{L}\p{N}-]+$/u.test(key)&&Number.isInteger(v.box)&&v.box>=0&&v.box<IV.length&&Number.isFinite(v.due));break;
   case 'word':{
    check(typeof v.term==='string');
    entry.data={kind:'word',at:v.at,term:v.term,def:String(v.def||''),intuition:String(v.intuition||''),eq:String(v.eq||'')};break;
   }
   case 'plan':check(Array.isArray(v.steps)&&v.steps.length<=5&&v.steps.every(s=>PARTS.includes(s?.key)&&Number.isFinite(s.mins)));break;
   case 'part':check(Number.isInteger(v.read)&&v.read>=0);break;
   case 'match':check(Array.isArray(v.items)&&v.items.length<=6&&v.items.every(i=>typeof i?.id==='string')&&new Set(v.items.map(i=>i.id)).size===v.items.length);break;
   case 'ability':check(Number.isFinite(v.theta)&&Number.isFinite(v.streak??0));break;
   case 'item':check(Number.isFinite(v.difficulty));break;
   case 'review':check([0,1,2,3].includes(v.box)&&Number.isFinite(v.due)&&Number.isInteger(v.streak));break;
   case 'bank':case 'today':check([0,1,2].includes(v.score));break;
   case 'res':check(typeof v.date==='string'&&(v.slot==null||typeof v.slot==='string')&&
    [v.error,v.ratio].every(x=>x==null||Number.isFinite(x)));break;
   case 'star':case 'practised':case 'feedback':break;
   default:check(false);
  }
 }
 return file.documents;
}
function mergeProgress(file){
 const entries=checkedProgress(file),current=new Map(progressFile().documents.map(e=>[e.id,e.data.at]));
 let count=0;
 for(const {id,data:v} of entries){
  if(current.has(id)&&current.get(id)>=v.at)continue;
  const k=id.slice(v.kind.length+1);
  if(v.kind==='local')saveDraft(k,v.value,v.at);
  else if(v.kind==='srs')srs[k]=v;
  else if(v.kind==='word'){if(!custom.some(w=>sl(w.term)===sl(v.term)&&(w.at||0)>=v.at))custom=custom.filter(w=>sl(w.term)!==sl(v.term)).concat(v)}
  else if(v.kind==='res'&&!['instant','prediction'].includes(v.type))res[id]=v;
  else {records[id]=v;if(v.kind==='day')addDay(v.day)}
  count++;
 }
 A.write('res',res);A.write('srs',srs);A.write('custom',custom);
 A.write(A.prefix+'records',records);A.write(A.prefix+'welcomed',true);
 return count;
}
$('desk-export').onclick=async()=>{
 const name='science-desk-'+todayId().slice(0,10)+'.json',text=JSON.stringify(progressFile());
 if(window.claude){ /* on claude.ai a page may save a file only this way, and not for every reader */
  const d=await A.capability(window.claude,'downloads'),note=$('desk-transfer');
  try{if(!d)throw 0;await d.save({filename:name,data:text})}
  catch(_){try{await navigator.clipboard.writeText(text);note.textContent='This page cannot save files here, so your progress was copied. Paste it into a text file, and name it '+name+'.'}catch(_){note.textContent='This page cannot save files here. Your progress stays in this browser.'}}
  return}
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
 a.href=url;a.download=name;a.click();
 setTimeout(()=>URL.revokeObjectURL(url),10000);
};
$('desk-import').onchange=async e=>{
 const input=e.target,file=input.files[0],note=$('desk-transfer');if(!file)return;
 try{
  const n=mergeProgress(JSON.parse(await file.text()));
  openDate='';practiceOn=false;practiceSeen=[];place=null;setAI();applyRoute();storageNotice();
  note.textContent='Loaded '+n+' entries. '+(A.memory.size?'Save a file before closing this page.':'Your other progress is unchanged.');
 }catch(_){note.textContent='Could not load this file. Choose a JSON file saved by Science desk.'}
 input.value='';
};
