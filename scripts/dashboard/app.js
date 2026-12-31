"use strict";
const el = id => document.getElementById(id);
let state, pending = false, reconnecting = false, selected, signature = "", started, bay;
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
function duration(start, end = Date.now()/1000) {
  const seconds = Math.max(0, Math.floor(end - start));
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
document.addEventListener("click", event => {
  const button = event.target.closest("button, a");
  if (!button || button.classList.contains("secret") || reduce.matches) return;
  button.animate([{transform:"scale(.96)", filter:"brightness(1.4)"}, {transform:"scale(1.015)"}, {transform:"scale(1)"}],
    {duration:260, easing:"cubic-bezier(.16,.84,.35,1)"});
}, true);
function node(tag, text, cls = "") {
  const result = document.createElement(tag);
  result.textContent = text;
  result.className = cls;
  return result;
}
function syncIDE(profile) {
  const picker = el("ide");
  if (!picker.options.length) {
    for (const [id, label] of Object.entries(state.ides)) picker.add(new Option(label, id));
  }
  const saved = sessionStorage.getItem("jatt.ide." + profile);
  const choice = Object.hasOwn(state.ides, saved) ? saved : state.ideDefaults[profile];
  for (const select of document.querySelectorAll(".editor-picker select")) {
    if (select.value !== choice) select.value = choice;
  }
}
function current(machine) {
  const profile=el("launch").elements.profile.value;
  if(reconnecting || state.loading || state.errors?.includes(profile) || profile!==machine.profile)return;
  return state.machines.find(m=>m.profile===profile && m.id===machine.id && m.identity===machine.identity &&
    m.identity && m.state==="Running");
}
function machineCard(machine, busy, inspecting=false) {
  const {id, profile, runtime, port, identity} = machine;
  const card = node("div", "", "machine");
  const row = node("div", "", "row");
  row.append(node("strong", id), node("small", machine.state, machine.state === "Running" ? "ready" : ""));
  const buttons = node("div", "", "actions");
  function button(title, click, cls) {
    const b = node("button", title, cls);
    b.disabled = busy;
    b.onclick = click;
    buttons.append(b);
  }
  function serviceLink(label, field) {
    const localPort=machine[field];
    const link = node("a", label);
    const service=field==="port"?"webtop":"t3";
    link.href = `/connect/${identity}/${service}/${localPort}`;
    link.onclick = event=>{
      if(!link.isConnected || current(machine)?.[field]!==localPort)event.preventDefault();
    };
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    buttons.append(link);
  }
  const running=machine.state==="Running" && current(machine);
  if (running && port) serviceLink("Open Webtop", "port");
  else if(running) button(inspecting?"Connect Webtop":"Open Webtop", () => {
    const live=current(machine);
    if(card.isConnected && live && !live.port)send({action:"webtop", profile, id, identity}, inspecting);
  });
  const tasks = node("div", "", "tasks");
  const taskBusy = Object.values(machine.tasks || {}).some(t => t.busy);
  if (running) {
    const line = node("div", "", "task");
    const label = node("label", "IDE", "editor-picker");
    const picker = el("ide").cloneNode(true);
    picker.removeAttribute("id");
    picker.removeAttribute("name");
    picker.value = el("ide").value;
    picker.setAttribute("aria-label", "IDE for " + id);
    label.append(picker);
    const open = node("button", "Open");
    open.setAttribute("aria-label", "Open selected IDE for " + id);
    open.disabled = busy || taskBusy;
    open.onclick = () => {
      const live=current(machine);
      if(card.isConnected && live && !Object.values(live.tasks || {}).some(t=>t.busy))
        send({action:"open-ide", profile, id, identity, ide:picker.value}, inspecting);
    };
    line.append(label, open);
    tasks.append(line);
  }
  function task(action, label, verb, running) {
    const info = machine.tasks?.[action];
    const line = node("div", "", "task");
    const b = node("button", info?.busy ? running + "…" : verb);
    b.disabled = !!(pending || info?.busy || (busy && state.job?.action !== "webtop"));
    b.setAttribute("aria-label", verb + " · " + label);
    b.onclick = () => send({action, profile, id});
    line.append(node("span", label), b);
    const report = node("div", info?.message || "", info?.error ? "error" : "result");
    report.setAttribute("role", "status");
    if (info?.busy) {
      const progress = node("progress", "");
      progress.setAttribute("aria-label", running);
      report.append(progress);
    }
    if (info?.environment) {
      for (const key of ["present", "missing"]) {
        if (info.environment[key].length) report.append(node("small", key + " · " + info.environment[key].join(", ")));
      }
    }
    line.append(report);
    tasks.append(line);
  }
  if (running && machine.t3) serviceLink("Open T3", "t3");
  card.append(row, node("small", (profile === "work" ? "Work" : "Personal") +
    (runtime === "docker" ? " · Ubuntu · Docker" : " · Rocky 10.2 · Podman")), buttons, tasks);
  if(inspecting){
    if(!running?.t3)tasks.append(node("small","T3 disconnected"));
    return card;
  }
  if (machine.t3) {
    button(pairingId===id ? "Creating token…" : "Create pairing token", () => send({action:"pair", profile, id}));
    if (pairingError?.id===id) {
      const report=node("span",pairingError.message,"error");
      report.setAttribute("role","alert");
      buttons.append(report);
    }
  } else task("install-t3", "T3 nightly", "Install & start", "Installing");
  task("environment", "Devsy environment", "Check", "Checking");
  task("diagnose", "Diagnostics", "Run", "Running");
  button("Delete", () => {
    selected = {profile, id};
    el("exact").textContent = id;
    el("typed").value = "";
    el("destroy").disabled = true;
    el("confirm").showModal();
    el("typed").focus();
  }, "danger");
  if (taskBusy) buttons.lastChild.disabled = true;
  return card;
}
function selectedBuilds() {
  return [...el("images").querySelectorAll("input:checked:enabled")].map(input => input.value);
}
function updateBuildButton() {
  const targets = selectedBuilds();
  const options = state.recipes || [];
  const title = options.find(r => r.id === targets[0])?.title.split(" · ")[0];
  const label = targets.length === 1 ? title : targets.length === 2 && options.length === 2 ?
    "both" : targets.length ? targets.length + " images" : "";
  el("build").textContent = label ? "Prebuild " + label : "Prebuild";
  el("build").disabled = pending || !targets.length;
  const note = el("build-note");
  if (!note.classList.contains("notice")) {
    note.textContent = state.loading ? "Checking build options…" :
      state.job?.action === "build" && state.job.busy ? "Prebuild in progress." :
      !options.some(r => !r.reason) ? "No verified bases available. Check Harvester." :
      !targets.length ? "Select one or more images above." :
      targets.length > 1 ? "Selected images build in sequence." : "Only this image will be updated.";
  }
}
function drawBuilds(profile, job) {
  const container = el("images");
  const options = state.recipes || [];
  const building = job?.action === "build" && job.busy;
  const active = building ? job.targets : [];
  // Keep native checkbox focus and selections across server status events.
  if (container.dataset.options !== JSON.stringify(options)) {
    const selected = selectedBuilds();
    container.dataset.options = JSON.stringify(options);
    container.replaceChildren(...options.map(recipe => {
      const row = node("label", "", "image-option");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.value = recipe.id;
      input.checked = selected.includes(recipe.id) && !recipe.reason;
      row.append(input, node("span", recipe.title), node("small", ""));
      return row;
    }));
  }
  for (const [i, recipe] of options.entries()) {
    const row = container.children[i];
    const input = row.querySelector("input");
    const image = state.images[profile]?.[recipe.id];
    const position = active.indexOf(recipe.id);
    const current = active.indexOf(job?.current);
    let status = image ? "Ready" : state.errors?.includes(profile) ? "Unavailable" : "Missing";
    if (position >= 0) {
      status = position < current ? "Built" : position === current ? "Building" : "Queued";
    }
    input.disabled = !!recipe.reason || building;
    if (building) input.checked = position >= 0;
    const text = row.querySelector("small");
    text.textContent = recipe.reason ? status + " · " + recipe.reason : status;
    text.className = recipe.reason ? "error" : ["Built","Ready"].includes(status) ? "ready" : "";
    row.title = image || "";
  }
  updateBuildButton();
}
function draw() {
  if (!state) return;
  const {profile, runtime} = Object.fromEntries(new FormData(el("launch")));
  const {images, errors, loading} = state;
  const machines = state.machines.filter(m => m.profile === profile);
  const elsewhere = state.job?.profile && state.job.profile !== profile;
  const job = elsewhere ? null : state.job;
  const busy = !!(pending || loading || state.job?.busy);
  el("context").textContent = "devsy / " + (profile === "personal" ? "default" : "work");
  if (state.sky?.account) sky(state.sky, machines, job);
  el("load-machines").hidden=!state.localOnly;
  el("load-machines").disabled=pending||reconnecting;
  el("live").textContent = reconnecting ? "Reconnecting…" : state.localOnly ? "Skyport · Local" : loading ? "Checking…" :
    errors?.length ? "Check " + errors.join(", ") : "● Connected";
  el("live").classList.toggle("offline", reconnecting || !!errors?.length);
  syncIDE(profile);
  bay??=workspaceDirectory();
  bay.update(profile,machines,job,busy,reconnecting || loading || errors?.includes(profile),state.localOnly);
  el("go").disabled = pending;
  el("build").classList.add("primary");
  const building = job?.action === "build" && job.busy;
  if (!el("hint").classList.contains("notice")) el("hint").textContent = loading ? "Checking images…" : errors?.includes(profile) ? "Check this Devsy context." :
    building ? "Launch will be available when the build finishes." :
    !images[profile]?.[state.launchTargets?.[runtime]] ? "Prebuild the selected system to launch." : "";
  drawBuilds(profile, job);
  if (reconnecting || state.localOnly) el("go").disabled = el("build").disabled = true;
  if(state.localOnly)el("hint").textContent=el("build-note").textContent="Load machines to use workspace tools.";
  el("job").hidden = !job;
  started = job?.busy ? job.start : undefined;
  if (job) {
    el("stage").textContent = job.message;
    el("elapsed").textContent = duration(job.start, job.end);
    const percent = job.message.match(/Export (\d+)%/);
    if (!job.busy || percent) el("meter").value = job.busy ? Number(percent[1]) : job.error ? 0 : 100;
    else el("meter").removeAttribute("value");
    el("job").className = job.error ? "error" : job.busy ? "" : "done";
  }
  for (const [id, kind] of [["go","launch"],["build","build"]]) {
    el(id).setAttribute("aria-busy", String(!!job?.busy && job.action === kind));
  }
  const launching = job?.busy && job.action === "launch" && job.workspace;
  const next = JSON.stringify([profile, machines, busy, loading, launching, errors, reconnecting,state.localOnly]);
  if (next !== signature) {
    signature = next;
    el("machines").replaceChildren(...machines.map(m => machineCard(m, busy)));
    if (launching && !machines.some(m => m.id === launching)) {
      const waiting = node("div", "", "machine row");
      waiting.append(node("strong", launching), node("small", "Starting…"));
      el("machines").append(waiting);
    } else if (!machines.length) {
      el("machines").append(node("p", state.localOnly ? "Machine checks are paused. Skyport is available offline." : loading ? "Checking…" :
        errors?.includes(profile) ? "Couldn’t check machines. Verify the Devsy connection." : "No " + profile + " machines."));
    }
  }
  // Only the tab that requested the desktop should navigate. Back returns to JATT.
  if (openAfter && state.job && state.job.start !== openAfter.previous && !state.job.busy) {
    const request = openAfter;
    openAfter = null;
    if (job?.action === request.action && profile === request.profile &&
        (!request.id || (job.workspace===request.id && job.identity===request.identity && current(request)?.port===job.port)) &&
        !job.error && Number.isInteger(job.port) && job.port > 0 && job.port < 65536) {
      location.assign("http://127.0.0.1:" + job.port + "/");
    }
  }
}
function disconnected() {
  reconnecting = true;
  if(state)return draw();
  el("live").textContent = "Reconnecting…";
  el("live").classList.add("offline");
  el("go").disabled = el("build").disabled = true;
}
async function refresh() {
  try {
    const res = await fetch("/status", {cache:"no-store"});
    if (!res.ok) throw Error();
    const next=await res.json();
    if(next.instance!==state.instance)return location.reload();
    if(next.revision<state.revision)return draw();
    state = next;
    reconnecting = false;
    draw();
  } catch {
    disconnected();
  }
}
async function send(data, inspecting=false) {
  if (pending || !state) return;
  const feedback = el(inspecting ? "bay-feedback" : data.action === "build" ? "build-note" : "hint");
  function explain(text) {
    feedback.textContent = text;
    feedback.classList.add("notice");
    clearTimeout(feedback.timer);
    feedback.timer = setTimeout(() => {
      feedback.classList.remove("notice");
      feedback.textContent = "";
      draw();
    }, 6000);
  }
  if (["launch", "build"].includes(data.action)) {
    if (state.loading) return explain("Checking Harvester. Try again in a moment.");
    if (state.job?.busy) {
      const current = {launch:"Launching a workspace",build:"Building images",delete:"Deleting a machine",webtop:"Starting Webtop","open-ide":"Opening the editor"};
      return explain((current[state.job.action] || "Operation in progress") + ". Try again when it finishes.");
    }
    if (data.action === "launch" && !state.images[data.profile]?.[state.launchTargets[data.runtime]]) {
      return explain("That VM image isn’t ready. Select it above and click Prebuild.");
    }
  }
  const open = !inspecting && (data.action === "webtop" || data.webtop);
  const previous = state.job?.start;
  if (data.action==="pair") {
    pairingId=data.id;
    pairingError=null;
    signature="";
  }
  pending = true;
  draw();
  try {
    const res = await fetch("/action", {method:"POST", headers:{"Content-Type":"application/json","X-JATT-Token":state.token}, body:JSON.stringify(data)});
    if (!res.ok && data.action==="pair") {
      pairingError={id:data.id,message:res.status===409?"T3 is busy or disconnected. Check the machine and retry.":
        res.status===403?"Dashboard refreshed. Try again.":"T3 could not issue a pairing token. Check the T3 service."};
      return;
    }
    if (!res.ok) throw Error();
    if (open) openAfter = {previous, profile:data.profile, action:data.action, id:data.id, identity:data.identity};
    if (data.action === "pair") {
      el("pair-token").value = (await res.json()).token;
      el("pair-token").type = "password";
      el("copy-token").textContent = "Copy token";
      el("pairing").showModal();
      clearTimeout(tokenTimer);
      tokenTimer=setTimeout(() => el("pairing").close(), 300000);
    }
  } catch {
    explain("Request declined. Check the current task and try again.");
  } finally {
    if (data.action==="pair") {pairingId=null;signature="";}
    pending = false;
    await refresh();
  }
}
for (const field of ["profile", "runtime"]) {
  const choice = sessionStorage.getItem(field);
  if (choice) el("launch").elements[field].value = choice;
}
document.querySelector("main").onchange = el("directory").onchange = event => {
  if (event.target.name === "profile") {
    if(el("confirm").open)el("confirm").close();
    openAfter=null;
  }
  if (event.target.matches(".editor-picker select")) {
    sessionStorage.setItem("jatt.ide." + el("launch").elements.profile.value, event.target.value);
  }
  for (const field of ["profile", "runtime"]) sessionStorage.setItem(field, el("launch").elements[field].value);
  draw();
};
const updateSky = landscape(document.querySelector(".landscape"),()=>bay);
function prefsKey() { return "jatt.display." + state.sky.account; }
function sky(info, machines, job) {
  const prefs = JSON.parse(localStorage.getItem(prefsKey()) || "{}");
  el("who").textContent = prefs.name || info.name;
  el("city").textContent = prefs.city || info.city;
  el("time").textContent = info.time;
  const online = !reconnecting && !state.loading && !state.errors?.includes(el("launch").elements.profile.value);
  updateSky(info.height, machines.filter(m => m.state === "Running"),
    online && job?.busy && job.action === "launch" && job.workspace ? job.start : null, online, job?.workspace);
}
el("who").onclick = () => {
  const prefs = JSON.parse(localStorage.getItem(prefsKey()) || "{}");
  for (const k of ["name","city"]) el("prefs").elements[k].value = prefs[k] || state.sky[k];
  el("source").textContent = "Signed in as " + state.sky.account + ". The sky follows local time and the system weather station.";
  el("person").showModal();
};
el("prefs").onsubmit = e => {
  e.preventDefault();
  localStorage.setItem(prefsKey(), JSON.stringify(Object.fromEntries(new FormData(e.target))));
  el("person").close();
  draw();
};
el("reset").onclick = () => {
  localStorage.removeItem(prefsKey());
  el("person").close();
  draw();
};
el("launch").onsubmit = e => {
  e.preventDefault();
  send({action:"launch", ...Object.fromEntries(new FormData(e.target)), headless:!el("editor").checked,
        webtop:el("desktop").checked});
};
let openAfter, tokenTimer, pairingId, pairingError;
el("close-token").onclick = () => el("pairing").close();
el("pairing").onclose = () => { clearTimeout(tokenTimer); el("pair-token").value = ""; };
el("copy-token").onclick = async () => {
  try {
    await navigator.clipboard.writeText(el("pair-token").value);
    el("copy-token").textContent = "Copied";
  } catch {
    el("pair-token").type = "text";
    el("pair-token").select();
  }
};
el("build").onclick = () => send({action:"build", targets:selectedBuilds()});
el("load-machines").onclick = () => send({action:"load-machines"});
el("typed").oninput = () => { el("destroy").disabled = el("typed").value !== selected.id; };
el("cancel").onclick = () => el("confirm").close();
el("delete").onsubmit = e => {
  e.preventDefault();
  if (el("typed").value !== selected.id) return;
  el("confirm").close();
  send({action:"delete", ...selected, confirm:el("typed").value});
};
const stream = new EventSource("/events");
let instance;
stream.onmessage = event => {
  const next = JSON.parse(event.data);
  if (instance && next.instance !== instance) {
    stream.close();
    location.reload();
    return;
  }
  if(next.revision<state?.revision)return;
  state=next;
  if(!instance && state.skyportFirst && location.hash!=="#machines"){
    const enter=el("observation");
    const start=()=>{if(!enter.hidden && bay && !document.querySelector("dialog[open]")){cancel();enter.click();}};
    const observer=new MutationObserver(start);
    function cancel(){observer.disconnect();document.removeEventListener('pointerdown',cancel);document.removeEventListener('keydown',cancel);}
    document.addEventListener('pointerdown',cancel);document.addEventListener('keydown',cancel);
    observer.observe(enter,{attributes:true,attributeFilter:['hidden']});
    queueMicrotask(start);
  }
  instance = state.instance;
  reconnecting = false;
  draw();
};
stream.onerror = disconnected;
setInterval(() => {
  if (started) el("elapsed").textContent = duration(started);
}, 1000);
