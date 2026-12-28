const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../scripts/dashboard/app.js"), "utf8");

function fixture() {
  const elements = {}, main = {}, requests = [];
  const el = id => elements[id] ??= {id, matches:()=>false, focus(){}};
  const document = {
    getElementById:el, addEventListener(){},
    querySelector:selector=>selector==="main" ? main : {},
    createElement:()=>({children:[], setAttribute(){}, append(...nodes){this.children.push(...nodes);}})
  };
  el("launch").elements = {profile:{value:"personal"},runtime:{value:"docker"}};
  const dialog = Object.assign(el("confirm"), {
    showModal(){this.open=true;}, close(){this.open=false;}
  });
  const env = vm.createContext({document, matchMedia:()=>({}), landscape(){},
    sessionStorage:{getItem(){},setItem(){}}, EventSource:class {}, setInterval(){},
    capture:data=>requests.push({...data})
  });
  vm.runInContext(source+"\nsend = capture;",env);
  const id = "mark-jarvis-44";
  const card = env.machineCard({id, profile:"personal", state:"Stopped"}, false);
  card.children.flatMap(n=>n.children).find(n=>n.textContent==="Delete").onclick();
  function change(target, parent) {
    parent.onchange?.({target});
    document.onchange?.({target});
  }
  const type = value => {
    el("typed").value=value;
    el("typed").oninput();
    change(el("typed"),el("delete"));
  };
  return {id,dialog,el,requests,type,changeProfile:()=>change({name:"profile",matches:()=>false},main)};
}

test("moving focus from the exact ID to Delete keeps the confirmation open for submission",()=>{
  const {id,dialog,el,requests,type}=fixture();
  type(id.slice(0,-1));
  assert.equal(el("destroy").disabled,true);
  type(id);
  assert.equal(el("destroy").disabled,false);
  assert.equal(dialog.open,true);
  assert.deepEqual(requests,[]);
  el("delete").onsubmit({preventDefault(){}});
  assert.equal(dialog.open,false);
  assert.deepEqual(requests,[{action:"delete",profile:"personal",id,confirm:id}]);
});

test("cancelling or changing profiles dismisses the confirmation without a request",()=>{
  for(const cancel of [true,false]){
    const {id,dialog,el,requests,type,changeProfile}=fixture();
    type(id);
    if(cancel)el("cancel").onclick();
    else changeProfile();
    assert.equal(dialog.open,false);
    assert.deepEqual(requests,[]);
  }
});
