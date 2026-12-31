// One provider is selected per page. The dashboard never imports a private
// module until its host verifies the complete set of local files.
const crewRoster=[["courier","Courier","Skyport / Civil flight"],["survey","Survey","Skyport / Field crew"]];
const crewFor=id=>{
  const sum=[...id].reduce((n,c)=>n+c.charCodeAt(0),0);
  return {name:crewRoster[sum%crewRoster.length][0],number:String(sum%99+1).padStart(2,"0")};
};
const ascentRoster=[
  ["mk85","Mark 85","Ascent / Nanotech"],
  ["mk42","Mark 42","Ascent / Magnetic"],
  ["hulkbuster","Hulkbuster","Heavy / Impact"],
  ["silver","Silver","Interceptor / Blade array"],
  ["midas","Midas","Gold / Solar"],
  ["striker","Striker","Siege / Impact drivers"],
  ["gemini","Gemini","Orbital / Twin boosters"],
  ["heartbreaker","Heartbreaker","Artillery / Amplifier"],
  ["redsnapper","Red Snapper","Recovery / Pincers"],
  ["shotgun","Shotgun","Pursuit / Supersonic"],
  ["igor","Igor","Heavy / Load lifter"],
  ["bones","Bones","Modular / Scatter"],
  ["friday","Friday","Recon / Wideband"],
  ["jarvis","Jarvis","Projection / Phase shift"]
];

// Linear plate, trim and emission values for the optional compatibility rigs.
const WARDENS = {
  midas:        {plate:[.86,.62,.24], trim:[.13,.12,.13], light:[1,.80,.42], move:"gild"},
  striker:      {plate:[.88,.42,.10], trim:[.20,.22,.25], light:[1,.66,.32], bulk:1.2, move:"slam"},
  silver:       {plate:[.84,.87,.92], trim:[.13,.20,.36], light:[.50,.78,1], move:"sweep"},
  friday:       {plate:[.034,.105,.205], trim:[.81,.83,.87], light:[1,.72,.44], bulk:.9, move:"scan"},
  jarvis:       {plate:[.12,.28,.62], trim:[.72,.80,.88], light:[.42,.88,1], bulk:.94, move:"dissolve"},
  hulkbuster:   {plate:[.58,.025,.012], trim:[.89,.5,.13], light:[.59,.92,1], bulk:1.5, tall:1.14, move:"slam"},
  heartbreaker: {plate:[.57,.025,.018], trim:[.81,.67,.32], light:[1,.46,.74], bulk:1.1, move:"pillar"},
  shotgun:      {plate:[.095,.11,.14], trim:[.32,.35,.38], light:[1,.88,.62], move:"boom"},
  gemini:       {plate:[.90,.89,.86], trim:[.36,.28,.58], light:[.74,.62,1], move:"orbit"},
  redsnapper:   {plate:[.80,.32,.24], trim:[.12,.34,.38], light:[.42,1,.88], move:"fish"},
  igor:         {plate:[.24,.40,.58], trim:[.52,.44,.34], light:[.58,.92,1], bulk:1.42, tall:1.08, move:"heave"},
  bones:        {plate:[.82,.78,.68], trim:[.08,.08,.09], light:[.50,1,.66], bulk:.84, move:"scatter"}
};
const WARDEN_NAMES = Object.keys(WARDENS);
WARDENS.mk85 = {light:[.36,.92,1], move:"forge",assemble:true};
WARDENS.mk42 = {light:[.95,.86,.68], move:"sweep"};
for(const name of ["mk42","midas","striker","gemini","igor","silver"])WARDENS[name].magnetic=true;
for(const name of ["hulkbuster","igor"])WARDENS[name].heavy=true;
WARDENS.courier={plate:[.9,.84,.74],trim:[.04,.21,.26],light:[.3,1,.86],move:"sweep"};
WARDENS.survey={plate:[.12,.25,.42],trim:[.9,.46,.1],light:[1,.65,.28],move:"orbit"};
function wardenFor(id) {
  const [,name,number] = /^mark-([a-z]+)-(\d+)$/.exec(id) || [];
  if (number==="42") return {name:"mk42",number};
  if (number==="85") return {name:"mk85", number};
  if (WARDEN_NAMES.includes(name)) return {name, number};
  const sum = [...id].reduce((total,c) => total+c.charCodeAt(0),0);
  return {name:WARDEN_NAMES[sum%WARDEN_NAMES.length], number:String(sum%99+1).padStart(2,"0")};
}

async function selectAvatar(T,renderer){
  const available=await fetch("/skyport.json").then(r=>r.ok?r.json():null).catch(()=>null);
  if(available?.ascent===true){
    try{
      const {ascentPilot}=await import("./ascent-adapter.js");
      return {...await ascentPilot(T,renderer),roster:ascentRoster,passage:available.passage===true,runtime:available.player?available:null};
    }catch{
      console.warn("Ascent changed while loading. Using the Skyport pilot.");
    }
  }
  const {createPilot}=await import("./civilian.js");
  return {...createPilot(T),roster:crewRoster};
}

// Profile identity and paint are host data. The connected player owns the
// skeleton, animation, equipment, physics and camera for every variant.
function flightProfiles(){
  const hex=rgb=>'#'+rgb.map(x=>Math.round(255*(x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055)).toString(16).padStart(2,'0')).join('');
  return ascentRoster.map(([id])=>{
    const {magnetic,plate,trim,light,heavy}=WARDENS[id];
    return {id,suit:magnetic?42:85,light:hex(light),heavy:!!heavy,
      ...(plate?{color:hex(plate),trim:hex(trim)}:{})};
  });
}
