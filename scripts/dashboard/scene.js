// Keep the expensive landscape separate from the animated foreground.
function landscape(canvas) {
  const ctx = canvas.getContext("2d", {alpha:false});
  if (!ctx) return () => {};
  const back = document.createElement("canvas");
  const g = back.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let width, height, ratio, sunX, sunY, lake, light, night, seed, glints;
  let frame, last, time = 0, flight = .54, visible = true, residents = new Map(), launch = null, liftoff;
  let berths=[], cabinScale, span;
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  const clamp = t => Math.min(1, Math.max(0, t));
  const ease = t => clamp(t)**2 * (3-2*clamp(t));
  function secret(id) {
    const button = document.getElementById(id);
    let start = null;
    function toggle(active) {
      start = active ? time : null;
      button.setAttribute("aria-pressed", String(active));
    }
    button.onclick = () => {
      toggle(start === null);
      draw(time);
    };
    return {
      place(x,y,size) {
        button.hidden = false;
        Object.assign(button.style, {left:x-size/2+"px", top:y-size/2+"px", width:size+"px", height:size+"px"});
      },
      phase() {
        if (start === null) return 0;
        if (reduced.matches) return .5;
        const p = (time-start)/5400;
        if (p >= 1) { toggle(false); return 0; }
        return p;
      }
    };
  }
  const stars = secret("sky-secret"), duck = secret("lake-secret");
  const mix = (a,b,t) => a.map((x,i) => x + (b[i]-x)*clamp(t));
  const rgb = (v,a=1) => "rgba(" + v.map(Math.round).join(",") + "," + a + ")";
  function gradient(paint, ...stops) {
    for (const [offset,color] of stops) paint.addColorStop(offset,color);
    return paint;
  }
  function glow(x, y, size, color, opacity) {
    g.fillStyle = gradient(g.createRadialGradient(x,y,0,x,y,size),
      [0,rgb(color,opacity)],[.35,rgb(color,opacity*.42)],[1,rgb(color,0)]);
    g.fillRect(x-size,y-size,size*2,size*2);
  }
  function pine(x,y,h) {
    const lean = (random()-.5)*h*.09;
    g.beginPath();
    g.moveTo(x+lean,y-h);
    for (const side of [-1,1]) {
      for (let i=1;i<=12;i++) {
        const level = side === -1 ? i : 13-i;
        const t = level/13;
        const axis = x + lean*(1-t);
        const reach = side*h*t*(.075+random()*.15);
        const base = y-h*(1-t);
        g.lineTo(axis+reach, base+random()*h*.06);
        g.lineTo(axis+reach*.3, base+side*h*.045);
      }
      if (side === -1) g.lineTo(x,y+1);
    }
    g.closePath();
    g.fill();
  }
  function paint() {
    if (!width || !height || light === undefined) return;
    seed = 67149;
    const w = width, h = height, day = clamp(light*2.1);
    night = light < -.09;
    const dusk = clamp((light+.18)*4.5);
    const color = (a,b,c) => mix(mix(a,b,dusk),c,day);
    sunX = w * (.53+.08*ease((w-360)/400));
    sunY = h * (.34 - .14*clamp(Math.abs(light)*1.65));
    lake = Math.floor(h*.73);
    const top = color([7,12,31],[48,34,82],[19,49,93]);
    const middle = color([29,45,81],[215,94,105],[102,156,194]);
    const low = color([65,79,130],[255,182,101],[253,195,153]);
    const shine = night ? [199,225,255] : [255,207,136];
    g.fillStyle = gradient(g.createLinearGradient(0,0,0,lake),
      [0,rgb(top)],[.54,rgb(middle)],[1,rgb(low)]);
    g.fillRect(0,0,w,h);
    for (let i=0;i<w*.45;i++) {
      const x = random()*w, y = random()*lake;
      g.fillStyle = rgb([240,249,255],random()*(night ? .78 : .03));
      g.fillRect(x,y,random()*1.6,1);
    }
    glow(sunX,sunY,h*1.9,shine,night ? .24 : .76);
    glow(sunX,sunY,h*.49,shine,.8);
    const radius = h*(night ? .103 : .16);
    stars.place(sunX,sunY,Math.max(44,radius*2));
    duck.place(w*.65,h*.81,Math.max(44,h*.21));
    g.fillStyle = night ? "#e0ebff" : "#fffce6";
    g.beginPath();
    g.arc(sunX,sunY,radius,0,Math.PI*2);
    g.fill();
    glow(sunX,sunY,radius*1.65,[255,253,224],.7);
    // Wind-sheared bands of translucent clouds.
    for (let i=0;i<w/23;i++) {
      const x=random()*w, y=random()*h*.47, span=h*(.1+random()*.55);
      for (let j=0;j<18;j++) {
        const dx=(random()-.5)*span*2;
        g.fillStyle=rgb(night ? [113,132,188] : [255,222,202],.018+random()*.069);
        g.beginPath();
        g.ellipse(x+dx,y+Math.sin(dx*.055)*2+random()*h*.034,span*(.08+random()*.62),random()*h*.011+.2,-.04,0,Math.PI*2);
        g.fill();
      }
    }
    const ridges = [
      [ .23,.08,.19,.29,.22,.12,.34,.20,.36,.41,.39,.53,.42,.48,.33,.19,.29,.22,.28,.21,.15 ],
      [ .38,.36,.27,.33,.39,.28,.21,.4,.32,.5,.55,.49,.54,.56,.46,.4,.48,.34,.29,.39,.28 ],
      [ .49,.36,.42,.49,.44,.5,.57,.44,.52,.56,.47,.56,.65,.61,.62,.54,.48,.38,.44,.41,.38 ],
      [ .44,.45,.52,.54,.59,.57,.61,.6,.57,.62,.67,.69,.74,.7,.63,.59,.53,.59,.52,.44,.41 ],
      [ .56,.54,.55,.58,.6,.6,.58,.65,.67,.7,.73,.76,.78,.77,.72,.69,.61,.59,.55,.57,.55 ]
    ];
    for (let layer=0;layer<ridges.length;layer++) {
      seed = 67149 + layer;
      const line = ridges[layer].map(y => .73 - (.73-y)*(layer < 2 ? 1.28 : 1.17));
      const zoom = layer < 2 ? 1.54 : 1.32;
      const project = index => sunX + (index*w/20-sunX)*zoom;
      const shade = mix(color([59,67,106],[154,86,122],[113,126,166]),[12,20,41],layer/4);
      const points = [];
      // Fractal subdivision keeps the silhouette detailed even on ultrawide screens.
      function segment(x,y,x2,y2,amount) {
        if (x2-x < w/1024) { points.push([x,y]); return; }
        const mid = (x+x2)/2, altitude = (y+y2)/2+(random()-.5)*amount;
        segment(x,y,mid,altitude,amount*.61);
        segment(mid,altitude,x2,y2,amount*.61);
      }
      for (let j=1;j<line.length;j++) segment(project(j-1),h*line[j-1],project(j),h*line[j],h*(.16-layer*.021));
      g.fillStyle=gradient(g.createLinearGradient(0,0,0,lake),
        [0,rgb(shade)],[.65,rgb(shade)],[1,rgb(mix(shade,low,.36-layer*.07))]);
      g.beginPath();
      g.moveTo(0,lake+2);
      for (const [x,y] of points) g.lineTo(x,y);
      g.lineTo(w,lake+2);
      g.fill();
      if (layer<2 && !night) {
        for (let j=1;j<points.length;j++) {
          const [x,y]=points[j];
          if (y>h*.38 || (points[j-1][1]-y)*(x-sunX)>0) continue;
          g.strokeStyle=rgb([255,228,211],random()*.29);
          g.beginPath(); g.moveTo(x,y);
          g.lineTo(x+Math.sign(sunX-x)*random()*h*.055,y+random()*h*.097); g.stroke();
        }
      }
      if (layer>=3) {
        g.fillStyle=rgb(shade,.87);
        for (const [x,y] of points) pine(x,y+1,random()*h*.092);
      }
      glow(sunX,sunY,h*1.25,shine,night ? .04 : .13);
    }
    seed = 35719;
    g.fillStyle=gradient(g.createLinearGradient(0,lake,0,h),[0,rgb(mix(middle,low,.65))],[1,"#182840"]);
    g.fillRect(0,lake,w,h-lake);
    g.save();
    g.beginPath();
    g.rect(0,lake,w,h-lake);
    g.clip();
    g.translate(0,lake*2); g.scale(1,-1);
    g.globalAlpha=.54;
    g.drawImage(back,0,0,w,height); g.restore();
    glints = [];
    for(let i=0;i<1800;i++) {
      const y = random()*(h-lake);
      const dx = (random()-.5)*(radius*1.7+y*2.7);
      const x = i<200 ? sunX+dx : random()*w;
      const len = random()*(1+y*.18);
      if (i<200) glints.push([x,y+lake,len,random()*7]);
      g.fillStyle = rgb(shine,.03+random()*.14);
      g.fillRect(x,lake+y,len,.6);
    }
    for(let i=0;i<3;i++) {
      g.fillStyle=rgb([[16,25,44],[11,19,36],[8,13,26]][i]);
      const edge=.36-i*.1;
      for(let x=0;x<w;x+=2) {
        const distance=Math.min(x,w-x)/w;
        const coast=h*(.72+i*.05+.35*(distance/edge)**1.65+.025*Math.sin(x*.027+i));
        if(distance>edge) continue;
        const tree=h*(edge-distance)/edge*(.32+i*.22)*(.3+random()**3);
        pine(x,coast+3,tree);
        g.fillRect(x,coast,2,h-coast);
      }
    }
    g.fillStyle=gradient(g.createLinearGradient(0,0,w,0),[0,"#070c20ed"],[.35,"#13142f44"],[.6,"#0c112400"],[.79,"#0b122430"],[1,"#070c20ea"]);
    g.fillRect(0,0,w,h);
    g.fillStyle=gradient(g.createLinearGradient(0,h*.68,0,h),[0,"#0c0d1500"],[1,"#0c0d15"]);
    g.fillRect(0,0,w,h);
    draw(time);
  }
  function cabin(x,y,scale,t,connected) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(scale,scale);
    function rect(c,x,y,w,h) {ctx.fillStyle=c;ctx.fillRect(x,y,w,h);}
    function shape(c,points) {
      ctx.fillStyle=c;
      ctx.beginPath();
      for (const p of points) ctx.lineTo(...p);
      ctx.fill();
    }
    const ink="#161426", trim="#9e6256", gold="#ffd881";
    shape("#101425",[[-90,16],[-58,4],[-38,4],[-24,-3],[22,-3],[45,1],[68,4],[84,11],[65,14]]);
    // Smoke rises from the chimney as long as the workspace is running.
    for (let i=0;i<8;i++) {
      const age=(t/3200+i/8)%1;
      ctx.fillStyle=rgb([234,220,235],.53*(1-age));
      ctx.beginPath();
      ctx.arc(8+age*13+Math.sin(age*9+t*.002)*2,-38-age*26,2+age*4,0,Math.PI*2);
      ctx.fill();
    }
    rect(ink,5,-39,6,16);
    rect(trim,4,-40,8,2);
    rect("#472b37",-27,-18,50,19);
    shape("#744138",[[-27,-18],[-14,-34],[0,-18]]);
    for(let i=0;i<5;i++)rect("#291f2d",-27,-16+i*4,50,1);
    shape("#292033",[[-33,-16],[-15,-37],[11,-37],[28,-16],[0,-16],[-14,-30],[-27,-16]]);
    shape("#bc9585",[[-34,-16],[-15,-38],[12,-38],[28,-16],[10,-35],[-14,-35]]);
    rect(ink,-19,-14,9,15);
    rect(gold,-17,-12,5,7);
    for(const v of [2,13]) {
      rect(gold,v,-13,7,8);
      rect(trim,v+3,-13,1,8);
      rect(trim,v,-10,7,1);
    }
    const beam=ctx.createRadialGradient(4,-8,0,4,-8,35);
    beam.addColorStop(0,"#ff9f3580");beam.addColorStop(1,"#ffb33f00");
    rect(beam,-32,-44,72,72);
    for(let i=0;i<8;i++)rect("#f7ae5340",Math.sin(t*.002+i)*4,13+i*2,14-i,1);
    // Tiny resident with a blinking visor and an articulated arm.
    ctx.translate(37,-1);
    rect("#7976ac",-5,-4,4,4);rect("#7976ac",2,-4,4,4);
    rect("#b9baf1",-5,-11,11,8);
    rect("#333353",-2,-9,6,4);
    rect(connected?"#6ff7df":gold,0,-8,2,2);
    rect("#c3bde9",-8,-10,3,6);
    ctx.save();
    ctx.translate(6,-10);
    const wave=connected ? (reduced.matches ? 1 : clamp(1.5-Math.cos(t*.0009)*2)) : 0;
    ctx.rotate(-.4+wave*(-2.25+.45*Math.sin(t*.009)));
    rect("#d4d5ff",-2,0,4,8);rect("#9892c8",-2,5,5,4);
    ctx.restore();
    ctx.translate(0,.65*Math.sin(t*.003));
    rect("#bdb6ee",0,-25,1,6);rect(connected?"#53ffdc":gold,-2,-27,5,4);
    rect("#dbdafa",-8,-21,17,11);rect("#242141",-6,-19,13,7);
    for (const eye of [-3,3]) rect(connected?"#8cfde4":gold,eye,-17,2,t%4000>3830?1:3);
    ctx.restore();
  }
  function oval(color,x,y,rx,ry=rx,angle=0) {
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.ellipse(x,y,rx,ry,angle,0,Math.PI*2);
    ctx.fill();
  }
  function constellation(p) {
    ctx.save();
    ctx.translate(sunX,height*.29);
    const scale=Math.min(height/185,width/435);
    ctx.scale(scale,scale);
    ctx.globalAlpha=ease(p*7)*ease((1-p)*6);
    const halo=gradient(ctx.createRadialGradient(0,0,22,0,0,82),
      [0,"#111333"],[.58,"#242459d9"],[1,"#16163800"]);
    oval(halo,0,0,82);
    // Trace the resident's antenna, visor and ears, one star at a time.
    const line=[[0,-36],[0,-21],[-22,-21],[-29,-14],[-29,-6],[-36,-6],[-36,7],[-29,7],
      [-29,14],[-22,21],[22,21],[29,14],[29,7],[36,7],[36,-6],[29,-6],[29,-14],[22,-21],[0,-21]];
    ctx.strokeStyle="#9feaff";
    ctx.lineWidth=1.5;
    const end=clamp(p*3)* (line.length-1);
    for (let i=0;i<=end;i++) {
      const [x,y]=line[i], [nx,ny]=line[i+1] || line[i], f=clamp(end-i);
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(nx-x)*f,y+(ny-y)*f);ctx.stroke();
      oval("#fffbe3",x,y,i ? 2 : 4);
      if (f<1) oval("#fffbe3",x+(nx-x)*f,y+(ny-y)*f,3);
    }
    ctx.globalAlpha*=ease((p-.28)*14);
    for(const side of [-1,1]) {
      const wink=side===1 && p>.46 && p<.54;
      oval("#70ffe0",side*11,0, wink ? 6 : 3, wink ? 1.5 : 6);
      for(let i=0;i<3;i++) {
        const x=side*(45+i%2*11), y=-25+i*25, r=3+2*Math.cos(p*19+i);
        oval("#ffe6a9",x,y,1,r*1.5);oval("#ffe6a9",x,y,r,1);
      }
    }
    ctx.restore();
  }
  function lakeFriends(t,p) {
    ctx.save();
    ctx.translate(width*.65,height*.86);
    const scale=Math.min(height/168,width/(345+190*ease((width-450)/390)));
    ctx.scale(scale,scale);
    const rise=ease(p*5)*ease((1-p)*5);
    const bob=Math.sin(t*.003)*1.4;
    const ink="#181a38";
    if (rise) {
      ctx.save();
      ctx.translate(-47,0);
      oval("#92e5eb88",0,0,rise*26,3);
      ctx.beginPath();ctx.rect(-30,-80,65,80);ctx.clip();
      ctx.translate(0,27-rise*38-bob);
      // A little axolotl peeks over the water and blows a heart.
      for (const side of [-1,1]) {
        for (const i of [-1,0,1]) oval("#ff8496",side*16,i*6,7,2.5,side*i*.6);
      }
      oval(ink,0,0,16,13);
      oval("#62e0cd",0,0,14,11.5);
      oval("#bbfff2",1,6,10,5);
      for(const side of [-1,1]) {
        oval(ink,side*6+2,-2,2,3);
        oval("#ffad99",side*9+2,2,2.4,1.4);
      }
      ctx.strokeStyle=ink;ctx.lineWidth=1.4;
      ctx.beginPath();ctx.arc(2,2,3,.2,Math.PI-.2);ctx.stroke();
      ctx.globalAlpha=ease((p-.23)*8)*ease((.8-p)*6);
      ctx.translate(14+12*p,-13-29*p);
      ctx.fillStyle="#ff758c";ctx.strokeStyle="#ffe2d7";
      ctx.beginPath();ctx.moveTo(0,6);
      ctx.bezierCurveTo(-16,-3,-5,-12,0,-5);
      ctx.bezierCurveTo(5,-12,16,-3,0,6);ctx.fill();ctx.stroke();
      ctx.restore();
    }
    const wake=(t%3800)/3800;
    ctx.strokeStyle=rgb([255,243,181],.55*(1-wake));
    ctx.beginPath();ctx.ellipse(0,1,12+14*wake,2+3*wake,0,0,Math.PI*2);ctx.stroke();
    oval("#fff3b180",0,1,18,2);
    oval("#fff3b14a",-4,5,10,1);
    ctx.translate(0,bob-6*rise);
    ctx.rotate(.06*Math.sin(t*.004)-.14*rise);
    oval(ink,0,-6,13,7);
    oval("#ffcf52",0,-6,12,6);
    oval("#fff1a4",3,-7,7,4,-.3);
    oval(ink,-6,-14,7.5);
    oval("#ffda62",-6,-14,6.4);
    oval("#ff823b",-14,-12,4,2);
    oval(ink,-8,-15,1.6);
    oval(ink,-5,-21,8,2);
    oval("#fff6ea",-5,-23,6,3);
    oval("#fe9641",-5,-22,1.6);
    ctx.restore();
  }
  function rocket(t) {
    const p=((t-liftoff)%7200)/4400;
    if (p>=1) return;
    ctx.save();
    ctx.translate(width*(.37+.09*p*p),height*(.65-.8*p*p));
    ctx.scale(height/210,height/210);
    ctx.rotate(.25);
    ctx.globalAlpha=ease(p*7);
    oval(gradient(ctx.createLinearGradient(0,6,0,54),[0,"#ffefa8"],[1,"#ff825000"]),0,30,4,24);
    for (const side of [-1,1]) oval("#ff8266",side*5,5,3,6,-.3*side);
    oval("#fff6eb",0,0,5.5,12);
    oval("#313450",0,-3,3.4);
    oval("#77e8de",0,-3,2);
    ctx.restore();
  }
  function arrangeCabins() {
    if (!width || !height) return;
    // Keep the first berth fixed. Fill outward as space permits.
    cabinScale=Math.min(height/135,width/400);
    const step=Math.min(cabinScale*110,width*.115);
    const center=width*(.31+.04*ease((width-340)/360));
    berths=[center];
    if (width>=830) berths.push(center+step);
    if (width>=1220) berths.push(center-step);
    for (let offset=step*2;offset<=width*.12;offset+=step) berths.push(center+offset,center-offset);
    const free=new Set(berths.keys());
    for (const resident of residents.values()) free.delete(resident.slot);
    for (const resident of residents.values()) {
      if (berths[resident.slot]===undefined) {
        resident.slot=free.values().next().value;
        free.delete(resident.slot);
      }
    }
  }
  function draw(t) {
    if (!width || !height || !glints) return;
    ctx.drawImage(back,0,0,width,height);
    ctx.fillStyle=night ? "#d4e6ff" : "#fff1c7";
    for (const [x,y,len,phase] of glints) {
      ctx.globalAlpha=.24+.22*Math.cos(phase+t*.002);
      ctx.fillRect(x+Math.sin(phase+t*.001)*5,y,len,.85);
    }
    ctx.globalAlpha=1;
    const skyPhase=stars.phase();
    if (!skyPhase) {
      const twinkle=Math.max(0,Math.cos(t*.0013))**18;
      const x=sunX+height*(night ? .08 : .12), y=sunY+height*.09;
      ctx.globalAlpha=.42+.58*twinkle;
      oval("#fff",x,y,1,3+5*twinkle);
      oval("#fff",x,y,3+3*twinkle,1);
      ctx.globalAlpha=1;
    }
    if (!night) {
      const lead = flight*(width+span*14) - span*3;
      for(let i=0;i<7;i++){
        const rank=Math.ceil(i/2), side=i%2 ? -1 : 1;
        const x=lead-rank*span*2.6+Math.sin(t*.00045+i)*span*.36;
        const y=height*.21+side*rank*span*.94+Math.cos(t*.00063+i*.75)*span*.72;
        const wing=Math.sin(t*.005+i*2.7)*.46-.2;
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(.13*Math.sin(t*.0009+i));
        const size=span*(1-rank*.14);
        ctx.scale(size,size);
        ctx.fillStyle="#11182be6";
        ctx.beginPath();
        ctx.moveTo(-1,wing);ctx.quadraticCurveTo(-.5,-.23,0,.05);
        ctx.quadraticCurveTo(.5,-.23,1,wing-.06);
        ctx.quadraticCurveTo(.51,-.06,0,.24);
        ctx.quadraticCurveTo(-.5,-.06,-1,wing);
        ctx.fill();
        ctx.restore();
      }
    }
    if (launch !== null && !reduced.matches) rocket(t);
    if (skyPhase) constellation(skyPhase);
    for (const resident of residents.values()) {
      const x=berths[resident.slot];
      if (x===undefined) continue;
      const show=reduced.matches ? 1 : ease((t-resident.arrival)/600);
      ctx.globalAlpha=show;
      cabin(x,height*(.865+.14*(1-show)),cabinScale,t,resident.connected);
      ctx.globalAlpha=1;
    }
    lakeFriends(t,duck.phase());
  }
  function tick(t) {
    // A small ambient loop doesn't need to repaint at the display's full refresh rate.
    if (last===undefined || t-last>=32) {
      const delta=last===undefined ? 0 : Math.min(64,t-last);
      time+=delta;
      flight=(flight+delta*.026/(width+14*span))%1;
      last=t;
      draw(time);
    }
    frame=requestAnimationFrame(tick);
  }
  function playback() {
    cancelAnimationFrame(frame);
    last=undefined;
    if (!width || !height || light===undefined || document.hidden || !visible) return;
    if (reduced.matches) draw(time);
    else frame=requestAnimationFrame(tick);
  }
  new ResizeObserver(([entry])=>{
    const rect=entry.contentRect, dpr=Math.min(2,window.devicePixelRatio);
    if (width===rect.width && height===rect.height && ratio===dpr) return;
    width=rect.width; height=rect.height; ratio=dpr;
    span=Math.max(7,Math.min(16,height*.06));
    arrangeCabins();
    canvas.width=back.width=Math.ceil(width*ratio);
    canvas.height=back.height=Math.ceil(height*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    g.setTransform(ratio,0,0,ratio,0,0);
    paint();
    playback();
  }).observe(canvas);
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    playback();
  }).observe(canvas);
  document.addEventListener("visibilitychange",playback);
  reduced.addEventListener("change",playback);
  return (value,machines,launchStart=null,online=true)=>{
    if (launch!==launchStart) {
      launch=launchStart;
      liftoff=time;
    }
    residents=new Map(machines.map(machine=>{
      const key=machine.profile+"/"+machine.id;
      const resident=residents.get(key) || {arrival:time};
      if (reduced.matches || !visible || document.hidden) resident.arrival=time-600;
      resident.connected=online && !!machine.port;
      return [key,resident];
    }));
    arrangeCabins();
    if (value===light) {
      if (visible && !document.hidden) draw(time);
      return;
    }
    light=value;
    paint();
    playback();
  };
}
