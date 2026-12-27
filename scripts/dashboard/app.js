"use strict";
const el = id => document.getElementById(id);
let state, pending = false, selected, signature = "", started;
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
function duration(start, end = Date.now()/1000) {
  const seconds = Math.max(0, Math.floor(end - start));
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
document.addEventListener("click", event => {
  const button = event.target.closest("button, a");
  if (!button || reduce.matches) return;
  button.animate([{transform:"scale(.96)", filter:"brightness(1.4)"}, {transform:"scale(1.015)"}, {transform:"scale(1)"}],
    {duration:260, easing:"cubic-bezier(.16,.84,.35,1)"});
}, true);
function node(tag, text, cls = "") {
  const result = document.createElement(tag);
  result.textContent = text;
  result.className = cls;
  return result;
}
function machineCard(machine, busy) {
  const {id, profile, runtime, port} = machine;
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
  if (port) {
    const link = node("a", "Open Webtop");
    link.href = "http://127.0.0.1:" + port + "/";
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    buttons.append(link);
  }
  button(port ? "Reconnect" : "Start Webtop", () => send({action:"webtop", profile, id}));
  const tasks = node("div", "", "tasks");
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
  task("install-t3", "T3 nightly", "Install & start", "Installing");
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
  if (Object.values(machine.tasks || {}).some(t => t.busy)) buttons.lastChild.disabled = true;
  card.append(row, node("small", (profile === "work" ? "Work" : "Personal") +
    (runtime === "docker" ? " · Ubuntu · Docker" : " · Rocky 10.2 · Podman")), buttons, tasks);
  return card;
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
  if (state.sky?.account) sky(state.sky, machines);
  el("live").textContent = loading ? "Checking…" : errors?.length ? "Check " + errors.join(", ") : "● Connected";
  el("ide").textContent = profile === "work" ? "VS Code" : "VS Code Insiders";
  el("go").disabled = el("build").disabled = pending;
  el("build").classList.add("primary");
  const building = job?.action === "build" && job.busy;
  if (!el("hint").classList.contains("notice")) el("hint").textContent = loading ? "Checking images…" : errors?.includes(profile) ? "Check this Devsy context." :
    building ? "Launch will be available when both images are ready." :
    !images[profile]?.[runtime] ? "Prebuild the VM images to launch." : "";
  el("images").replaceChildren(...[["docker","Ubuntu · Docker"],["podman","Rocky 10 · Podman"]].map(([key,title]) => {
    const item = node("div", "", "row"), image = images[profile]?.[key];
    let status = loading ? "Checking" : image ? "Ready" : errors?.includes(profile) ? "Unavailable" : "Missing";
    if (building) {
      const ubuntu = job.message.startsWith("Ubuntu");
      status = key === "docker" ? (ubuntu ? "Building" : "Queued") : (ubuntu ? "Built" : "Building");
    }
    item.append(node("span", title), node("small", status, ["Built","Ready"].includes(status) ? "ready" : ""));
    if (image) item.title = image;
    return item;
  }));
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
  const launching = job?.busy && job.message.match(/^(mark-[a-z]+-\d+) · (?:Creating VM|Booting guest|Cloning checkout|Preparing workspace|Installing workspace tools)/)?.[1];
  document.body.classList.toggle("launching", Boolean(launching));
  const next = JSON.stringify([profile, machines, busy, loading, launching, errors]);
  if (next !== signature) {
    signature = next;
    el("machines").replaceChildren(...machines.map(m => machineCard(m, busy)));
    if (launching && !machines.some(m => m.id === launching)) {
      const waiting = node("div", "", "machine row");
      waiting.append(node("strong", launching), node("small", "Starting…"));
      el("machines").append(waiting);
    } else if (!machines.length) {
      el("machines").append(node("p", loading ? "Checking…" :
        errors?.includes(profile) ? "Couldn’t check machines. Verify the Devsy connection." : "No " + profile + " machines."));
    }
  }
}
async function refresh() {
  try {
    const res = await fetch("/status", {cache:"no-store"});
    if (!res.ok) throw Error();
    state = await res.json();
    draw();
  } catch {
    el("live").textContent = "Reconnecting…";
    el("go").disabled = el("build").disabled = true;
  }
}
async function send(data) {
  if (pending || !state) return;
  const feedback = el(data.action === "build" ? "build-note" : "hint");
  function explain(text) {
    feedback.textContent = text;
    feedback.classList.add("notice");
    clearTimeout(feedback.timer);
    feedback.timer = setTimeout(() => {
      feedback.classList.remove("notice");
      feedback.textContent = feedback.id === "build-note" ? "Builds Rocky and Ubuntu in sequence." : "";
      draw();
    }, 6000);
  }
  if (["launch", "build"].includes(data.action)) {
    if (state.loading) return explain("Checking Harvester. Try again in a moment.");
    if (state.job?.busy) {
      const current = {launch:"Launching a workspace",build:"Building images",delete:"Deleting a machine",webtop:"Starting Webtop"};
      return explain((current[state.job.action] || "Operation in progress") + ". Try again when it finishes.");
    }
    if (data.action === "launch" && !state.images[data.profile]?.[data.runtime]) {
      return explain("That VM image isn’t ready. Select Prebuild both first.");
    }
  }
  pending = true;
  draw();
  try {
    const res = await fetch("/action", {method:"POST", headers:{"Content-Type":"application/json","X-JATT-Token":state.token}, body:JSON.stringify(data)});
    if (!res.ok) throw Error();
  } catch {
    explain("Request declined. Check the current task and try again.");
  } finally {
    pending = false;
    await refresh();
  }
}
for (const field of ["profile", "runtime"]) {
  const choice = sessionStorage.getItem(field);
  if (choice) el("launch").elements[field].value = choice;
}
document.onchange = () => {
  if (el("confirm").open) el("confirm").close();
  for (const field of ["profile", "runtime"]) sessionStorage.setItem(field, el("launch").elements[field].value);
  draw();
};
const updateSky = landscape(document.querySelector(".landscape"));
function prefsKey() { return "jatt.display." + state.sky.account; }
function sky(info, machines = state.machines.filter(m => m.profile === el("launch").elements.profile.value)) {
  const prefs = JSON.parse(localStorage.getItem(prefsKey()) || "{}");
  el("who").textContent = prefs.name || info.name;
  el("clock").textContent = [prefs.city || info.city, info.time].filter(Boolean).join(" · ");
  updateSky(info.height, machines.filter(m => m.state === "Running"));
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
  send({action:"launch", ...Object.fromEntries(new FormData(e.target)), headless:!el("editor").checked});
};
el("build").onclick = () => send({action:"build"});
el("typed").oninput = () => { el("destroy").disabled = el("typed").value !== selected.id; };
el("cancel").onclick = () => el("confirm").close();
el("delete").onsubmit = e => {
  e.preventDefault();
  if (el("typed").value !== selected.id) return;
  el("confirm").close();
  send({action:"delete", ...selected, confirm:el("typed").value});
};
const stream = new EventSource("/events");
stream.onmessage = event => {
  state = JSON.parse(event.data);
  draw();
};
stream.onerror = () => {
  el("live").textContent = "Reconnecting…";
  el("go").disabled = el("build").disabled = true;
};
setInterval(() => {
  if (started) el("elapsed").textContent = duration(started);
}, 1000);
