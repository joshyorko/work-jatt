const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const {test} = require("node:test");
const vm = require("node:vm");

const extension=path.join(__dirname,"../.vscode/work-jatt-extension");
const source=readFileSync(path.join(extension,"extension.js"),"utf8");
function fixture({remoteName,available=true,enter,folder,choose=[],statuses=[]}={}){
  const commands={},events=[],messages=[];
  const report=text=>messages.push(text);
  const vscode={env:{remoteName},workspace:{isTrusted:true},commands:{
    registerCommand(name,run){commands[name]=run;},
    getCommands:async()=>available?["joshRoom.enter"]:[],
    executeCommand:async(...args)=>{events.push(args);return enter();},
  },window:{
    showInformationMessage:async(text,...choices)=>{
      report(text);
      const result=choose.shift();
      if(result)assert.ok(choices.includes(result));
      if(!available)assert.ok(!choices.includes("Enter Room…"));
      return result;
    },
    showOpenDialog:async()=>folder && [folder],showWarningMessage:report,showErrorMessage:report,
  }};
  const execFile=(cmd,args,opts,done)=>{
    events.push([cmd,...args]);
    done(null,{stdout:JSON.stringify({status:statuses.shift() || "missing"})});
  };
  const module={};
  vm.runInNewContext(source,{module,__dirname:extension,require:id=>id==="vscode"?vscode:
    id==="node:child_process"?{execFile}:require(id)});
  module.exports.activate({subscriptions:[]});
  assert.deepEqual(events,[]);
  return {events,messages,run:commands["workJatt.connectAscent"]};
}

test("Connect Ascent runs the local verifier without T3 and remembers only a chosen folder",async()=>{
  const folder={scheme:"file",fsPath:"/fixture/game"};
  const f=fixture({folder,choose:["Pick Ascent folder"],statuses:["missing","ready","ready"]});
  assert.match(await f.run(),/saved locally/);
  assert.match(await f.run(),/verified/);
  assert.deepEqual(f.events.map(e=>[e[0],e[4]]),[["python3",undefined],["python3",folder.fsPath],["python3",undefined]]);
});

test("Room entry requires confirmation and never uses a return status as a path",async()=>{
  for(const result of ["cancelled","opened","current",undefined,"/untrusted",new Error("private detail")]){
    const f=fixture({choose:["Enter Room…","Enter Room…"],enter(){if(result instanceof Error)throw result;return result;}});
    await f.run();
    assert.equal(f.events.length,2);
    assert.deepEqual(f.events[1],["joshRoom.enter"]);
    assert.doesNotMatch(f.messages.join(" "),/private detail/);
    assert.match(f.messages.join(" "),/return to Work-JATT/);
  }
});

test("remote windows, unavailable commands, incompatible files and cancellation leave the setting alone",async()=>{
  for(const options of [{remoteName:"ssh-remote"},{available:false},{choose:["Enter Room…"]},
    {choose:["Pick Ascent folder"]},{choose:["Pick Ascent folder"],folder:{scheme:"vscode-remote"}},
    {statuses:["incompatible"]}]){
    const f=fixture(options);
    await f.run();
    assert.equal(f.events.length,options.remoteName?0:1);
  }
});
