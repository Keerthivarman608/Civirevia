const $ = selector => document.querySelector(selector);
const escapeText = text => String(text ?? "").replace(/[&<>"']/g, c =>
  ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"}[c]));
const date = value => value ? value.replace("T"," ").slice(0,16) : "";
const percent = n => n>.9995 ? ">99.9%" : n<.0005 ? "<0.1%" : (n*100).toFixed(1)+"%";
const badge = s => `<span class="badge ${escapeText(s)}">${escapeText(s)}</span>`;
const options = names => names.map(name => `<option>${escapeText(name)}</option>`).join("");
const samples = [
  ["School gate pakkathula pipe leak aagudhu.", "W07", "Lotus School Gate A", "PIPE-W07-014"],
  ["குப்பை தொட்டி நிரம்பியுள்ளது. குப்பை அகற்றப்படவில்லை.", "W03", "Jade Park", "BIN-W03-006"],
  ["The pipe is leaking again. A live wire is exposed.", "W07", "Lotus School Gate A", "PIPE-W07-014"],
  ["The road has a crack next to the school gate.", "W07", "Lotus School Gate A", ""],
  ["School gate pakkathula pipe leak aagudhu.", "", "", ""]
];
const advice = {
  "Check location":"Confirm the ward and landmark or a unique asset ID before linking. Defer if matches are tied.",
  "Check restoration":"Check with the reporter before deciding whether the old repair worked.",
  "Suspected unresolved":"Request a review of the earlier closure. Keep the original record intact.",
  "Possible recurrence":"Create a new case linked to the earlier repair.",
  "Uncertain":"Ask for more information and send this report for review.",
  "Open repeat":"Approval attaches this report to the earlier open case.",
  "Cross-department":"Keep separate cases and flag the shared site for review. A connection is possible, but the cause is unknown.",
  "New case":"There is no reliable earlier match. Save an independent case or request review."
};
let items, departments, page, draft, revision = 0;

async function api(path, body={}) {
  const response = await fetch("/"+path, {
    method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}
function notice(message="", error=false) {
  $("#notice").hidden = !message;
  $("#notice").className = error ? "error" : "";
  $("#notice").textContent = message;
  if (message) $("#notice").scrollIntoView({block:"nearest"});
}
function fail(error) { notice(error.message, true); }

function intro() {
  const latest = items.filter(x=>x.case_id).slice(0,4);
  $("#result").innerHTML = `<div class="card lead"><div class="eyebrow">Sample case · W-041</div>
    <h2>Did the leak ever stop?</h2>
    <p>A leak was reported near Lotus School Gate A. A second report arrived three days after closure. Check whether the issue continued or returned.</p>
    <button class="primary" id="try">Try the school gate case</button></div>
    <div class="card"><div class="between"><h2>Recent reports</h2><a class="link" href="#register">View register</a></div>
    ${latest.map(r=>`<div class="item"><div class="between"><b>${r.case_id} · ${r.department}</b>
    ${badge(r.closed?"Closed":"Open")}</div><small>${escapeText(r.ward)} · ${escapeText(r.landmark)} · ${date(r.reported)}</small></div>`).join("")}</div>`;
}
function loadExample(i) {
  $("#entry").reset();
  if (i==="") return;
  $("#sample").value = i;
  ["text","ward","landmark","asset"].forEach((key,n)=>$("#"+key).value=samples[i][n]);
}
function resetDraft() {
  revision++;
  draft = null;
  notice();
  if (!$("#try")) intro();
}
$("#entry").onreset = resetDraft;
$("#entry").oninput = resetDraft;
$("#sample").onchange = e=>loadExample(e.target.value);
$("#entry").onsubmit = e=>{
  e.preventDefault();
  startReview(Object.fromEntries(new FormData(e.target))).catch(fail);
};

function evidence(m) {
  const place = m.location===1 ? "Same asset" : "Same ward and landmark";
  return `<details open><summary>${m.case} · ${m.department} · ${m.closed?"Closed":"Open"} · ${m.cross?"Shared site":percent(m.score)+" match"}</summary>
    <p>${escapeText(m.text)}</p><small>Reported ${date(m.reported)} ${m.closed?" · Closed "+date(m.closed):""}<br>
    ${place} · ${m.days.toFixed(1)} days earlier<br>
    ${m.cross?"Related issue within seven days":"Text "+m.cosine.toFixed(2)+" · Location "+m.location+" · Recency "+m.recency.toFixed(2)}</small></details>`;
}
async function startReview(report, id=null, answer="", department="") {
  draft = {report,id,answer,department,token:crypto.randomUUID(),note:""};
  await analyse();
}
async function analyse() {
  const seq = ++revision;
  const r = await api("analyse",{report:draft.report,answer:draft.answer});
  if (seq!==revision) return;
  notice();
  draft.candidate = r.matches[0]?.case || null;
  draft.outcome = r.outcome;
  const [top,alt] = r.routes;
  const needsCheck = !r.topic || top[1]<.60;
  const target = draft.id ? $("#pending") : $("#result");
  target.innerHTML = `<div class="card">
    <div class="between"><h2>${top[0]}</h2>${badge(r.priority)}</div>
    <small>Model score ${percent(top[1])} · Alternative ${alt[0]} ${percent(alt[1])}</small>
    ${needsCheck?'<p class="hint"><b>Check department.</b> Unfamiliar wording or a low score needs human review.</p>':""}
    <p><b>Summary</b> · ${escapeText(r.summary)}</p>
    <p><b>Priority evidence</b> · ${escapeText(r.reason)}</p>
    ${r.matches.map(evidence).join("")}
    ${r.question?`<h3>Did the problem stop after the earlier repair?</h3>
    <div class="actions">${["Never stopped","Stopped, then returned","Unsure"].map(a=>
      `<button data-answer="${a}" class="${draft.answer===a?"selected":""}">${a}</button>`).join("")}</div>`:""}
    <div class="hint"><h3>${r.outcome}</h3><p>${advice[r.outcome]}</p></div>
    <label for="department">Route to</label><select id="department">${options(departments)}</select>
    <label for="note">Review note</label><input id="note" maxlength="300" placeholder="Required for a rejection or department change">
    <div class="actions">
    ${r.can_link?'<button class="primary" data-action="Approved">Approve link</button>':""}
    <button class="${r.can_link?"":"primary"}" data-action="Pending">Save for review</button>
    <button data-action="Separate">Save separately</button>
    ${draft.candidate?'<button data-action="Rejected">Reject link</button>':""}</div>
    <p class="muted">Rejection opens an independent case. Every decision keeps the original report.</p></div>`;
  $("#department").value = draft.department || top[0];
  $("#note").value = draft.note;
  if (innerWidth<=960 && !draft.answer) target.scrollIntoView();
}
async function save(action) {
  const buttons = document.querySelectorAll("[data-action]");
  buttons.forEach(btn=>btn.disabled=true);
  try {
    const saved = await api("review",{...draft,action});
    $("#entry").reset();
    const next = action==="Pending"?"queue":"register";
    history.replaceState(null,"","#"+next);
    await render();
    notice("P-"+saved.id+" saved · "+action);
  } finally {
    buttons.forEach(btn=>btn.disabled=false);
  }
}

function table(rows) {
  if (!rows.length) return '<p class="muted">No reports match this selection.</p>';
  return `<div class="scroll"><table><thead><tr><th>Report</th><th>Complaint</th><th>Department</th><th>Priority</th><th>Decision</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><td><button class="link" data-id="${r.id}">P-${r.id}</button><small>${r.case_id||"Pending"}</small></td>
    <td>${escapeText(r.text.slice(0,115))}${r.text.length>115?"…":""}<small>${escapeText(r.ward)} · ${date(r.reported)}</small></td>
    <td>${r.department}</td><td>${badge(r.priority)}</td><td>${badge(r.status==="History"?(r.closed?"Closed":"Open"):r.status)}
    <small>${r.outcome||"Initial report"}</small></td></tr>`).join("")}</tbody></table></div>`;
}
function register() {
  $("#other").innerHTML = `<div class="card">
    <div class="filters actions"><input id="search" aria-label="Search" placeholder="Search by text, case or ward">
    <select id="filter" aria-label="Filter reports">${options(["All reports","Pending","High or critical","Possible recurrence","Suspected unresolved","Cross-department","Approved","Rejected","Separate"])}</select>
    <select id="service" aria-label="Filter department">${options(["All departments",...departments])}</select></div>
    <small>Open a report ID for the case history and review notes.</small><div id="rows"></div></div>`;
  if (page==="queue") $("#filter").value="Pending";
  function filter() {
    const query = $("#search").value.toLowerCase(), f = $("#filter").value, dept = $("#service").value;
    const rows = items.filter(r=>
      (dept==="All departments" || r.department===dept) &&
      (f==="All reports" || r.status===f || r.outcome===f || (f==="High or critical" && r.priority!=="Normal")) &&
      ("p-"+r.id+" "+Object.values(r).join(" ")).toLowerCase().includes(query));
    $("#rows").innerHTML = table(rows);
  }
  $("#search").oninput = $("#filter").onchange = $("#service").onchange = filter;
  filter();
}
async function detail(id) {
  const row = await api("detail",{id});
  const linked = items.filter(x=>x.id!==id && row.case_id && (x.case_id===row.case_id || x.candidate===row.case_id));
  const info = items.find(x=>x.id===id);
  $("#title").textContent = "Petition P-"+id;
  $("#other").innerHTML = `<button id="back">← Back to list</button><div class="columns">
    <div class="card"><div class="between"><h2>${row.department}</h2>${badge(row.priority)}</div>
    <p>${escapeText(row.text)}</p><small>${escapeText([row.ward,row.landmark,row.asset].filter(Boolean).join(" · "))}</small>
    <p>${row.case_id||"Pending review"} · ${date(row.reported)} IST</p>
    ${info.closed?`<p>Closed · ${date(info.closed)}</p>`:""}
    ${row.analysis?`<p>Suggested department · ${row.analysis.routes[0][0]}</p>
        <p>${escapeText(row.analysis.reason)}</p>${row.analysis.matches.map(evidence).join("")}`:""}
    <h3>Decision history</h3>
    ${row.reviews.map(x=>`<div class="item"><b>${x.action} · ${x.outcome}</b>
        <small>${date(x.time)} · ${x.department}</small>${escapeText(x.answer)}<p>${escapeText(x.note)}</p></div>`).join("")||"<p>Initial fictional case</p>"}</div>
    <div id="pending"><div class="card"><h2>Other reports and proposals</h2>
    ${linked.map(x=>`<div class="item">P-${x.id} · ${x.status}<p>${escapeText(x.text)}</p></div>`).join("")||"<p>No other reports.</p>"}</div></div></div>`;
  window.scrollTo(0,0);
  if (row.status==="Pending") {
    const {text,ward,asset,landmark,reported} = row;
    await startReview({text,ward,asset,landmark,reported},id,row.answer,row.department);
  }
}
function stats(values) {
  return `<div class="stats">${Object.entries(values).map(([key,value])=>
    `<div class="card"><small>${key}</small><strong>${value}</strong></div>`).join("")}</div>`;
}
function distribution(name,field,labels) {
  return `<div class="card"><h2>${name}</h2>${labels.map(label=>{
    const n = items.filter(r=>r[field]===label).length;
    return `<div class="between item">${label}<meter aria-label="${label}" value="${n}" max="${items.length||1}"></meter>${n}</div>`;
  }).join("")}</div>`;
}
function overview() {
  $("#other").innerHTML = stats({"Reports":items.length, "Cases":new Set(items.map(x=>x.case_id).filter(Boolean)).size,
    "Awaiting review":items.filter(x=>x.status==="Pending").length,
    "Approved recurrences":items.filter(x=>x.status==="Approved"&&x.outcome==="Possible recurrence").length})+
    `<div class="columns"><div>${distribution("Departments","department",departments)}</div>
    <div>${distribution("Priority","priority",["Critical","High","Normal"])}</div></div>
    <p class="muted">Includes the eight starting reports and all saved submissions.</p>
    <div class="card"><h2>Recent petitions</h2>${table(items.slice(0,5))}</div>`;
}
async function results() {
  const s = await api("scores");
  const right = list => list.filter(x=>x.expected===x.predicted).length;
  const correct = right(s.probes);
  const errors = s.probes.filter(x=>x.expected!==x.predicted);
  const langs = ["English","Tamil","Mixed"];
  const byLang = langs.map(lang=>{
    const list = s.probes.filter(x=>x.language===lang);
    return `<div class="item between"><b>${lang==="Mixed"?"Mixed language":lang}</b>
      <meter aria-label="${lang}" max="${list.length}" value="${right(list)}"></meter>
      <b>${right(list)} / ${list.length}</b></div>`;
  }).join("");
  $("#other").innerHTML = stats({"Fresh wording":correct+"/"+s.probes.length,
    "Template routing":s.routing+"/"+s.reports,"Template priority":s.priority+"/"+s.reports,
    "Case and relationship":s.after+"/"+s.followups})+
    `<div class="columns"><div><section class="card"><h2>Routing by language</h2>
    <p>These ${s.probes.length} fictional complaints use different wording from the training templates. They never enter training.</p>
    ${byLang}<small>The sample is too small to estimate accuracy on real petitions.</small></section></div>
    <div><section class="card"><h2>Finding the earlier case</h2>
    <p>Both approaches searched the same earlier cases for ${s.followups} synthetic follow-ups.</p>
    <div class="item between">Text similarity alone <b>${s.text_only} / ${s.followups}</b></div>
    <div class="item between">With issue, place and time <b>${s.retrieved} / ${s.followups}</b></div>
    <p class="muted">The correct case and relationship rose from ${s.before} to ${s.after} after scripted answers. False proposals on first reports came to ${s.false_links} of ${s.first}.</p>
    </section></div></div>
    <div class="card"><h2>Where routing failed</h2>
    <p class="muted">Unfamiliar words can leave the model without a useful signal. The officer can change the department and record a reason.</p>
    <div class="scroll"><table><thead><tr><th>Language</th><th>Petition</th><th>Expected</th><th>Prediction</th></tr></thead>
    <tbody>${errors.map(x=>`<tr><td>${escapeText(x.language)}</td><td>${escapeText(x.text)}</td>
    <td>${escapeText(x.expected)}</td><td>${badge("Mismatch")} ${escapeText(x.predicted)}</td></tr>`).join("")}</tbody></table></div>
    <details><summary>Review missed follow-ups and test design</summary>
    ${s.errors.map(x=>`<p><b>${escapeText(x.case)}</b> · ${escapeText(x.text)}<br>
    <small>Expected ${escapeText(x.expected)}. The app returned ${escapeText(x.actual)}.</small></p>`).join("")}
    <p>The 240 template reports cover 120 distinct incidents. Training uses 144 reports, validation reserves 48, and testing replays the remaining 48. Pairs stay together. Templates repeat, so the separate wording check is more informative for routing.</p>
    </details></div>`;
}

async function render() {
  revision++;
  draft=null;
  notice();
  const data = await api("register");
  items=data.items;
  departments=data.departments;
  page=location.hash.slice(1);
  if (!["intake","queue","register","overview","results"].includes(page)) page="intake";
  document.querySelectorAll("nav a").forEach(a=>a.classList.toggle("active",a.hash==="#"+page));
  $("#title").textContent=$("nav .active").textContent;
  $("#intake").hidden=page!=="intake";
  $("#other").hidden=page==="intake";
  $("#other").innerHTML="";
  $("#result").innerHTML="";
  window.scrollTo(0,0);
  if(page==="intake") intro();
  else if(page==="overview") overview();
  else if(page==="results") await results();
  else register();
}
document.addEventListener("click",async event=>{
  const button = event.target.closest("button");
  if(!button) return;
  try {
    if(button.id==="try") {
      loadExample("0");
      $("#entry").requestSubmit();
    } else if(button.id==="back") await render();
    else if(button.dataset.id) await detail(Number(button.dataset.id));
    else if(button.dataset.answer || button.dataset.action) {
      draft.department=$("#department").value;
      draft.note=$("#note").value;
      if(button.dataset.answer) {
        draft.answer=button.dataset.answer;
        await analyse();
      } else await save(button.dataset.action);
    }
  } catch(error) { fail(error); }
});
window.addEventListener("hashchange",()=>render().catch(fail));
render().catch(fail);

