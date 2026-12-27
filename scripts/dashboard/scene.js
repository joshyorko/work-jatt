// Paint the landscape once per size and solar position. Only the ripples,
// birds and launch trail need new frames.
function landscape(canvas) {
  const ctx = canvas.getContext("2d", {alpha:false});
  const back = document.createElement("canvas");
  const g = back.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let width, height, ratio, sunX, sunY, lake, light, night, seed, glints, last = 0, frame;
  let residents = [], arrival = 0;
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  const clamp = t => Math.min(1, Math.max(0, t));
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
    sunX = w * (w < 600 ? .64 : .61);
    sunY = h * (.5 - .31*clamp(Math.abs(light)*1.65));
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
      const line = ridges[layer].map(y => .73 - (.73-y)*(layer < 2 ? 1.28 : 1.17));
      const zoom = layer < 2 ? 1.54 : 1.32;
      const project = index => sunX + (index*w/20-sunX)*zoom;
      const shade = mix(color([59,67,106],[154,86,122],[113,126,166]),[12,20,41],layer/4);
      const points = [];
      // Fractal subdivision keeps the silhouette detailed even on ultrawide screens.
      function segment(x,y,x2,y2,amount) {
        if (x2-x < 1.3) { points.push([x,y]); return; }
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
    // Grain is generated once and never read back from the visible canvas.
    const grain=g.getImageData(0,0,back.width,back.height);
    for(let i=0;i<grain.data.length;i+=4) {
      const n=(random()-.5)*8;
      for(let j=0;j<3;j++) grain.data[i+j]+=n;
    }
    g.putImageData(grain,0,0);
    draw(0);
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
    ctx.rotate(connected ? -2.65+.45*Math.sin(t*.009) : -.4);
    rect("#d4d5ff",-2,0,4,8);rect("#9892c8",-2,5,5,4);
    ctx.restore();
    ctx.translate(0,.65*Math.sin(t*.003));
    rect("#bdb6ee",0,-25,1,6);rect(connected?"#53ffdc":gold,-1,-26,3,3);
    rect("#dbdafa",-8,-21,17,11);rect("#242141",-6,-19,13,7);
    for (const eye of [-3,3]) rect("#8cfde4",eye,-17,2,t%4000>3830?1:3);
    ctx.restore();
  }
  function draw(t) {
    ctx.drawImage(back,0,0,width,height);
    ctx.fillStyle=night ? "#d4e6ff" : "#fff1c7";
    for (const [x,y,len,phase] of glints) {
      ctx.globalAlpha=.24+.22*Math.cos(phase+t*.002);
      ctx.fillRect(x+Math.sin(phase+t*.001)*5,y,len,.85);
    }
    ctx.globalAlpha=1;
    if (!night) {
      const span = Math.max(7, Math.min(16, height*.06));
      const lead = (t*.026 + width*.54) % (width+span*14) - span*3;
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
    const count = Math.min(residents.length, Math.max(1, Math.floor(width/360)));
    const size = Math.min(height/126, width/365);
    for (let i=0;i<count;i++) {
      const x=width*(width<600 ? .47 : .39) + (i-(count-1)/2)*size*102;
      const lift=reduced.matches ? 0 : 1-clamp((t-arrival-i*80)/600);
      cabin(x,height*(.865+.38*lift*lift),size,t,!!residents[i].port);
    }
    if (document.body.classList.contains("launching") && !reduced.matches) {
      const p=t%9200/9200;
      if (p<.8) {
        const x=width*(.31+.18*p*p),y=height*(.65-p*p*1.6);
        ctx.fillStyle=gradient(ctx.createLinearGradient(x,y,x-18,y+60),[0,"#fffada"],[1,"#ffffff00"]);
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-22,y+60);ctx.lineTo(x-11,y+60);ctx.fill();
      }
    }
  }
  function tick(t) {
    if(t-last>50) {draw(t);last=t;}
    frame=requestAnimationFrame(tick);
  }
  function playback() {
    cancelAnimationFrame(frame);
    if (!reduced.matches && !document.hidden && light !== undefined) frame=requestAnimationFrame(tick);
  }
  new ResizeObserver(([entry])=>{
    width=entry.contentRect.width; height=entry.contentRect.height;
    ratio=Math.min(2,window.devicePixelRatio);
    canvas.width=back.width=Math.ceil(width*ratio);
    canvas.height=back.height=Math.ceil(height*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    g.setTransform(ratio,0,0,ratio,0,0);
    paint();
  }).observe(canvas);
  document.addEventListener("visibilitychange",playback);
  reduced.addEventListener("change",playback);
  return (value,machines)=>{
    if (machines.length>residents.length) arrival=performance.now();
    residents=machines;
    if (reduced.matches && width && light===value) draw(0);
    if(value===light)return;
    light=value;
    paint();
    playback();
  };
}
