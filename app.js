let problems=[],filtered=[],idx=0,voices=[],autoMode=false,speechToken=0;
const $=id=>document.getElementById(id);
const state={ratings:JSON.parse(localStorage.getItem("ratings_v11")||"{}"),excluded:JSON.parse(localStorage.getItem("excluded_v11")||"{}"),settings:JSON.parse(localStorage.getItem("settings_v11")||"{}")};

const labels={type:"文タイプ",question:"疑問ユニット",connector:"接続詞",conditional:"仮定ユニット",clause_marker:"節マーカー",subject:"主語",subject_desc:"主語の説明",unit:"意味ユニット",pre:"述語前副詞",predicate:"述語ユニット",object:"目的語",complement:"補語",post:"述語後副詞",place:"場所",time:"時間",reason:"理由",means:"手段",verbal_unit:"不定詞・動名詞",comparison_unit:"比較ユニット"};
const slotOrder=["subject","subject_desc","unit","pre","predicate","object","complement","post","place","time","reason","means","verbal_unit","comparison_unit"];
const listFields=["type","question","connector","conditional","clause_marker","unit","pre","predicate","object","complement","post","place","time","reason","means"];

async function load(){
  const res=await fetch("problems.json",{cache:"no-store"});
  problems=await res.json();
  setupCategories();applyFilters();setupVoices();restoreSettings();render();renderList();
  if($("autoSpeakCheck").checked)setTimeout(()=>speakCurrent("jp"),400);
}
function setupCategories(){
  const cats=["すべて",...Array.from(new Set(problems.map(p=>p.category).filter(Boolean)))];
  $("categorySelect").innerHTML=cats.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join("");
}
function applyFilters(){
  const cat=$("categorySelect").value||"すべて", q=$("searchInput").value.trim().toLowerCase(), order=$("orderSelect").value;
  filtered=problems.filter(p=>{
    if(cat!="すべて"&&p.category!=cat)return false;
    if(order=="excluded"&&!state.excluded[p.id])return false;
    if(order!="excluded"&&state.excluded[p.id])return false;
    if(q&&!hay(p).includes(q))return false;
    return true;
  });
  if(order=="random")filtered.sort(()=>Math.random()-.5);
  if(order=="weak")filtered.sort((a,b)=>(state.ratings[a.id]||99)-(state.ratings[b.id]||99));
  idx=Math.min(idx,Math.max(0,filtered.length-1));
}
function hay(p){
  return [p.jp,p.en,p.category,p.type,p.connector,p.question,p.conditional,p.explanation, ...(p.clauses||[]).flatMap(c=>[c.name,c.marker,...Object.values(c.slots||{})])].join(" ").toLowerCase();
}
function current(){return filtered[idx]}
function render(){
  const p=current();
  $("fullInput").value="";
  if(!p){$("counter").textContent="0 / 0";$("tagBadge").textContent="問題なし";$("jpText").textContent="条件に合う問題がありません。";$("slotArea").innerHTML="";return}
  $("counter").textContent=`${idx+1} / ${filtered.length}`;
  $("tagBadge").textContent=p.category;
  $("jpText").textContent=p.jp;
  $("structureTitle").textContent=structureLabel(p);
  renderSlots(p);
  $("enText").textContent=p.en;
  $("structureText").textContent=explainStructure(p);
  $("exText").textContent=p.explanation||"";
}
function structureLabel(p){
  if(p.type=="接続文")return "第1文 → 接続詞 → 第2文";
  if(p.type=="仮定法")return "If節 → 主節";
  if(p.type=="that節"||p.type=="wh節")return "主節 → 従属節";
  if(p.type=="疑問文")return "疑問ユニット → 文";
  return "単文";
}
function renderSlots(p){
  const hint=$("hintLevel").value;
  let html="";
  if(p.question) html+=unitBox("question","疑問ユニット",p.question,"main",hint,0);
  if(p.conditional) html+=unitBox("conditional","仮定ユニット",p.conditional,"main",hint,0);

  (p.clauses||[]).forEach((clause,i)=>{
    const cls=i==0?(p.type=="仮定法"?"if":"main"):(p.type=="接続文"?"second":"sub");
    html+=`<div class="clauseBox ${cls}"><div class="clauseHeader"><span class="badge">${esc(clause.name||("文"+(i+1)))}</span>${esc(clause.title||"")}</div><div class="slotGrid">`;
    if(clause.marker) html+=unitBox(`clause_${i}_marker`,"節マーカー",clause.marker,cls,hint,0);
    for(const key of slotOrder){
      const val=(clause.slots&&clause.slots[key])||"";
      if(val) html+=unitBox(`clause_${i}_${key}`,labels[key]||key,val,cls,hint,keyHintLevel(key));
    }
    html+=`</div></div>`;
    if(i==0 && p.connector) html+=`<div class="connectorBox"><div class="slotGrid">${unitBox("connector","接続詞",p.connector,"connector",hint,0)}</div></div>`;
  });
  $("slotArea").innerHTML=html;
  document.querySelectorAll(".slotBox").forEach(box=>{
    box.addEventListener("click",e=>{if(e.target.tagName==="INPUT")return;revealSlot(box)});
  });
}
function keyHintLevel(key){
  if(["subject","subject_desc"].includes(key))return 2;
  if(["unit","pre"].includes(key))return 3;
  if(["predicate"].includes(key))return 4;
  return 9;
}
function unitBox(id,label,value,cls,hint,level){
  let show=hint=="all"||(Number(hint)>=level&&level<9);
  return `<div class="slotBox ${show?'revealed':''}" data-value="${attr(value)}">
    <div class="slotLabel"><span>${esc(label)}</span><span class="tapHint">${show?'表示中':'タップで表示'}</span></div>
    <input placeholder="${esc(label)}を入力" value="${show?attr(value):''}" ${show?'readonly':''}>
    <div class="slotAnswer" style="${show?'display:block':''}">${esc(value)}</div>
  </div>`;
}
function revealSlot(box){
  const ans=box.querySelector(".slotAnswer"), inp=box.querySelector("input"), hint=box.querySelector(".tapHint");
  ans.style.display="block";box.classList.add("revealed");if(hint)hint.textContent="表示中";if(inp&&!inp.value){inp.value=ans.textContent;inp.readOnly=true;}
}
function checkAnswer(){
  document.querySelectorAll(".slotBox").forEach(box=>{
    revealSlot(box);
    const input=box.querySelector("input").value, ans=box.dataset.value||"";
    if(norm(input)==norm(ans)||!ans){box.classList.add("correct");box.classList.remove("wrong")}else{box.classList.add("wrong");box.classList.remove("correct")}
  });
  if(norm($("fullInput").value)&&norm($("fullInput").value)==norm(current().en))$("fullInput").classList.add("correctish");
  showTab("explain");
}
function explainStructure(p){
  let lines=[`文タイプ: ${p.type}`];
  if(p.question)lines.push(`疑問ユニット: ${p.question}`);
  if(p.conditional)lines.push(`仮定ユニット: ${p.conditional}`);
  (p.clauses||[]).forEach((c,i)=>{
    lines.push("");
    lines.push(`【${c.name||"節"}】`);
    if(c.marker)lines.push(`節マーカー: ${c.marker}`);
    for(const key of slotOrder){
      const val=c.slots&&c.slots[key];
      if(val)lines.push(`${labels[key]}: ${val}`);
    }
    if(i==0&&p.connector)lines.push(`接続詞: ${p.connector}`);
  });
  return lines.join("\n");
}
function renderList(){
  const field=$("listFieldSelect").value, q=$("listSearch").value.trim().toLowerCase();
  const groups=new Map();
  problems.forEach(p=>{
    let vals=[];
    if(field=="type")vals=[p.type];
    else if(field=="question")vals=[p.question];
    else if(field=="connector")vals=[p.connector];
    else if(field=="conditional")vals=[p.conditional];
    else if(field=="clause_marker")vals=(p.clauses||[]).map(c=>c.marker);
    else vals=(p.clauses||[]).map(c=>c.slots&&c.slots[field]).filter(Boolean);
    vals.filter(Boolean).forEach(v=>{
      if(q&&!String(v).toLowerCase().includes(q)&&!hay(p).includes(q))return;
      if(!groups.has(v))groups.set(v,[]);
      groups.get(v).push(p);
    });
  });
  const entries=[...groups.entries()].sort((a,b)=>b[1].length-a[1].length||String(a[0]).localeCompare(String(b[0])));
  $("listStats").textContent=`${entries.length} 種類 / ${entries.reduce((s,e)=>s+e[1].length,0)} 例`;
  $("unitList").innerHTML=entries.map(([v,items])=>`<div class="unitItem"><div class="unitTitle"><span>${esc(v)}</span><span class="unitCount">${items.length}例</span></div><div class="exampleList">${items.slice(0,4).map(p=>`<div class="exampleItem"><div class="exampleJp">${esc(p.jp)}</div><div class="exampleEn">${esc(p.en)}</div><button class="jumpBtn" data-id="${p.id}">この問題へ</button></div>`).join("")}</div></div>`).join("")||"<div class='unitItem'>該当なし</div>";
  document.querySelectorAll(".jumpBtn").forEach(b=>b.addEventListener("click",()=>{const id=b.dataset.id;let pos=filtered.findIndex(p=>p.id==id);if(pos<0){$("categorySelect").value="すべて";$("searchInput").value="";applyFilters();pos=filtered.findIndex(p=>p.id==id)}idx=pos>=0?pos:0;render();showTab("practice")}));
}
function next(){if(!filtered.length)return;idx=(idx+1)%filtered.length;render();if($("autoSpeakCheck").checked&&!autoMode)setTimeout(()=>speakCurrent("jp"),250)}
function prev(){if(!filtered.length)return;idx=(idx-1+filtered.length)%filtered.length;render()}
function clearInputs(){document.querySelectorAll(".slotBox input").forEach(i=>{if(!i.readOnly)i.value=""});$("fullInput").value=""}
function showTab(id){document.querySelectorAll(".tabPage").forEach(p=>p.classList.remove("activePage"));document.querySelectorAll(".tab").forEach(t=>t.classList.remove("active"));$(id).classList.add("activePage");document.querySelector(`.tab[data-tab="${id}"]`).classList.add("active")}
function esc(s){return String(s||"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]))}
function attr(s){return esc(s).replace(/"/g,"&quot;")}
function norm(s){return String(s||"").toLowerCase().replace(/[.,!?;:]/g,"").replace(/\s+/g," ").trim()}
function setupVoices(){function fill(){voices=speechSynthesis.getVoices();const ja=voices.filter(v=>v.lang.startsWith("ja")),en=voices.filter(v=>v.lang.startsWith("en"));$("jaVoice").innerHTML=ja.map(v=>`<option value="${esc(v.name)}">${esc(v.name)} (${v.lang})</option>`).join("");$("enVoice").innerHTML=en.map(v=>`<option value="${esc(v.name)}">${esc(v.name)} (${v.lang})</option>`).join("");if(state.settings.jaVoice)$("jaVoice").value=state.settings.jaVoice;if(state.settings.enVoice)$("enVoice").value=state.settings.enVoice}fill();speechSynthesis.onvoiceschanged=fill}
function chunkText(text,maxLen=80){const parts=[];let buf="";String(text).split(/([。．！？!?、，,])/).forEach(t=>{if((buf+t).length>maxLen&&buf){parts.push(buf);buf=t}else buf+=t});if(buf.trim())parts.push(buf);return parts}
function speakSequence(text,lang,voiceName,token){return new Promise(resolve=>{const chunks=chunkText(text,lang.startsWith("ja")?55:90);let i=0;const run=()=>{if(token!==speechToken){resolve(false);return}if(i>=chunks.length){resolve(true);return}const u=new SpeechSynthesisUtterance(chunks[i++]);u.lang=lang;u.rate=Number($("rateRange").value||.85);const v=voices.find(x=>x.name==voiceName)||voices.find(x=>x.lang.startsWith(lang.slice(0,2)));if(v)u.voice=v;u.onend=()=>setTimeout(run,80);u.onerror=()=>setTimeout(run,80);speechSynthesis.speak(u)};run()})}
function stopSpeech(){speechToken++;speechSynthesis.cancel()}
function speakCurrent(kind){const p=current();if(!p)return;stopSpeech();const token=speechToken;if(kind=="jp")speakSequence(p.jp,"ja-JP",$("jaVoice").value,token);else speakSequence(p.en,"en-US",$("enVoice").value,token)}
function wait(ms){return new Promise(r=>setTimeout(r,ms))}
async function autoLoop(){while(autoMode){const p=current();if(!p)break;showTab("explain");const token=++speechToken;speechSynthesis.cancel();let ok=await speakSequence(p.jp,"ja-JP",$("jaVoice").value,token);if(!autoMode||!ok)break;await wait(Number($("gapRange").value||900));ok=await speakSequence(p.en,"en-US",$("enVoice").value,token);if(!autoMode||!ok)break;await wait(900);idx=(idx+1)%filtered.length;render()}}
function startAuto(){autoMode=!autoMode;$("autoBtn").textContent=autoMode?"停止":"連続再生";if(autoMode)autoLoop();else stopSpeech()}
function restoreSettings(){if(state.settings.hint)$("hintLevel").value=state.settings.hint;if(state.settings.rate)$("rateRange").value=state.settings.rate;if(state.settings.gap)$("gapRange").value=state.settings.gap;if(state.settings.font)$("fontRange").value=state.settings.font;document.body.style.fontSize=$("fontRange").value+"px";$("autoSpeakCheck").checked=state.settings.autoSpeak!==false}
function persist(){state.settings={hint:$("hintLevel").value,jaVoice:$("jaVoice").value,enVoice:$("enVoice").value,rate:$("rateRange").value,gap:$("gapRange").value,font:$("fontRange").value,autoSpeak:$("autoSpeakCheck").checked};document.body.style.fontSize=$("fontRange").value+"px";localStorage.setItem("settings_v11",JSON.stringify(state.settings))}
document.querySelectorAll(".tab").forEach(t=>t.addEventListener("click",()=>showTab(t.dataset.tab)));
["categorySelect","orderSelect"].forEach(id=>$(id).addEventListener("change",()=>{applyFilters();render()}));
$("searchInput").addEventListener("input",()=>{applyFilters();render()});
$("hintLevel").addEventListener("change",()=>{persist();render()});
$("listFieldSelect").addEventListener("change",renderList);$("listSearch").addEventListener("input",renderList);
$("checkBtn").addEventListener("click",checkAnswer);$("clearBtn").addEventListener("click",clearInputs);$("nextBtn").addEventListener("click",next);$("prevBtn").addEventListener("click",prev);$("autoBtn").addEventListener("click",startAuto);$("speakJpBtn").addEventListener("click",()=>speakCurrent("jp"));$("speakEnBtn").addEventListener("click",()=>speakCurrent("en"));
$("excludeBtn").addEventListener("click",()=>{const p=current();state.excluded[p.id]=!state.excluded[p.id];saveState();applyFilters();render()});
document.querySelectorAll(".ratingRow button[data-rate]").forEach(b=>b.addEventListener("click",()=>{const p=current();state.ratings[p.id]=Number(b.dataset.rate);saveState();next()}));
$("resetBtn").addEventListener("click",()=>{if(confirm("履歴と除外をリセットしますか？")){state.ratings={};state.excluded={};saveState();applyFilters();render()}});
["jaVoice","enVoice","rateRange","gapRange","fontRange","autoSpeakCheck"].forEach(id=>$(id).addEventListener("change",persist));
let sx=null,sy=null;const card=$("practiceCard");card.addEventListener("touchstart",e=>{sx=e.changedTouches[0].clientX;sy=e.changedTouches[0].clientY},{passive:true});card.addEventListener("touchend",e=>{if(sx==null)return;const dx=e.changedTouches[0].clientX-sx,dy=e.changedTouches[0].clientY-sy;if(Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)*1.4){dx<0?next():prev()}sx=null;sy=null},{passive:true});
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("service-worker.js").catch(()=>{}));
load();
