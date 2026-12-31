// Keep the expensive landscape separate from the animated foreground.
function landscape(canvas,directory) {
  const ctx = canvas.getContext("2d", {alpha:false});
  if (!ctx) return () => {};
  const back = document.createElement("canvas");
  const g = back.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let width, height, ratio, sunX, sunY, lake, light, night, seed, painted=false;
  let frame, last, time = 0, visible = true, residents = new Map(), launch = null, liftoff;
  let berths=[], crew, shine, tale=null, launchId;
  const armors = warders(ctx,()=>{
    for(const resident of residents.values())resident.armor=assignment(resident.id);
    if (width && height) paint();
  });
  const assignment=id=>armors.roster===crewRoster?crewFor(id):wardenFor(id);
  const lead=()=> (armors.roster || ascentRoster)[0][0];
  const skyline = document.createElement("img");
  skyline.onload=()=>paint();
  skyline.src="/bund.webp";
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  const clamp = t => Math.min(1, Math.max(0, t));
  const ease = t => clamp(t)**2 * (3-2*clamp(t));
  // Two discoveries: send out one machine's warden, or call all of them.
  const towerButton = document.getElementById("tower-secret"), docks = document.getElementById("docks");
  const sunButton=document.getElementById("sun-secret");
  const telling = document.getElementById("tale");
  const lengths = {sortie:8.6, party:12.2}, stills = {sortie:4.1, party:8.7};
  function tell(next, text="") {
    tale = next && {...next, start:time};
    telling.textContent = text;
  }
  function discover(next, text) {
    if (!tale) tell(next,text);
    else if (reduced.matches) tell(null);
    draw(time);
  }
  const moment = () => reduced.matches ? stills[tale.kind] : (time-tale.start)/1000;
  towerButton.onclick = () => discover({kind:"party"},"The hangar is open. The flight crew is airborne.");
  const gallery=document.getElementById("armory");
  sunButton.onclick=()=>openArmory(gallery,armors,reduced,playback,lead(),directory?.());
  const observation=document.getElementById("observation");
  if(directory)observation.onclick=()=>{
    const bay=directory();
    if(!bay || !armors.ready)return;
    openArmory(gallery,armors,reduced,playback,bay.restore()?.name,bay);
    document.getElementById("flight-mode").click();
  };
  function placeDocks() {
    // Reuse buttons so status events never take away keyboard focus.
    for (const [key,resident] of residents) {
      if (!resident.button) {
        const button=resident.button=document.createElement("button");
        button.type="button";
        button.className="secret";
        button.setAttribute("aria-label","Launch armor for "+resident.id+" · press again to open armory");
        button.onclick=()=>{
          if (tale?.key===key && !reduced.matches && armors.ready) {
            tell(null);
            openArmory(gallery,armors,reduced,playback,resident.armor.name,directory?.());
          } else discover({kind:"sortie",key},resident.id+" is airborne.");
        };
        docks.append(button);
      }
      const x=berths[resident.slot];
      resident.button.hidden=x===undefined;
      if (x===undefined) continue;
      const w=Math.max(44,crew*.6), h=Math.max(44,crew*1.05);
      Object.assign(resident.button.style,{left:x-w/2+"px",top:ground()-h+"px",width:w+"px",height:h+"px"});
    }
  }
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
    shine = night ? [199,225,255] : [255,207,136];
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
    const {x:tx,base,h:th}=spire(), target=Math.max(44,th*.42);
    sunButton.hidden=!armors.ready;
    if(directory){
      observation.hidden=!armors.ready;
      directory()?.setWorld?.(armors.ready?armors:null);
    }
    const hit=Math.max(44,radius*2);
    Object.assign(sunButton.style,{left:sunX-hit/2+"px",top:sunY-hit/2+"px",width:hit+"px",height:hit+"px"});
    towerButton.hidden = false;
    Object.assign(towerButton.style,{left:tx-target/2+"px",top:base-th*.63-target/2+"px",width:target+"px",height:target+"px"});
    // Metal picks up the same sun, sky and horizon as the painting.
    armors.light({sun:night ? [.5,.62,.3] : [.6,.42,.3], sunC:(night ? [178,204,255] : [255,214,170]).map(v=>v/(night ? 150 : 118)),
      sky:mix(top,middle,.35).map(v=>(v/255)**1.7), low:low.map(v=>(v/255)**1.7*(night ? 1.5 : .9))});
    g.fillStyle = night ? "#e0ebff" : "#fffce6";
    g.beginPath();
    g.arc(sunX,sunY,radius,0,Math.PI*2);
    g.fill();
    glow(sunX,sunY,radius*1.65,[255,253,224],.7);
    painted=true;
    if (skyline.naturalWidth) {
      // Keep the skyline above the roofline, cropping the pedestrian foreground.
      const sw=Math.min(2100,Math.max(670,380*w/h)), sh=sw*h/w;
      g.drawImage(skyline,skyline.naturalWidth*.552-sw*.5,skyline.naturalHeight*.495-sh,
        sw,sh,0,0,w,h*.83);
      g.fillStyle=gradient(g.createLinearGradient(0,0,0,h),[0,"#09102055"],[.65,"#080f2344"],[.83,"#060b17ab"]);
      g.fillRect(0,0,w,h*.83);
      glow(sunX,sunY,radius*2,shine,.58);
      g.fillStyle=night?"#def2ff":"#fff0c0";
      g.beginPath();g.arc(sunX,sunY,radius*.64,0,Math.PI*2);g.fill();
    }
    g.fillStyle=gradient(g.createLinearGradient(0,h*.8,0,h),[0,"#41516a"],[.2,"#171f30"],[1,"#0c0d15"]);
    g.fillRect(0,h*.8,w,h*.2);
    for(let i=0;i<40;i++) {
      g.fillStyle=i%2?"#77ecffb0":"#ff915999";
      g.fillRect(i*w/40,h*.8,Math.max(2,w*.006),1.4);
    }
    g.fillStyle=gradient(g.createLinearGradient(0,0,w,0),[0,"#060916ea"],[.28,"#07132428"],[.67,"#07132420"],[1,"#070b19e8"]);
    g.fillRect(0,0,w,h);
    draw(time);
  }
  function oval(color,x,y,rx,ry=rx,angle=0) {
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.ellipse(x,y,rx,ry,angle,0,Math.PI*2);
    ctx.fill();
  }
  const ramp = (s,from,to) => ease((s-from)/(to-from));
  const bump = (s,center,reach) => Math.max(0,1-((s-center)/reach)**2);
  const ground = () => height*.945;
  const home = resident => [berths[resident.slot], ground()-crew*.49];
  function beam(x,y,x2,y2,wide,strength,color=[150,235,255]) {
    if (strength<=0) return;
    ctx.save();
    ctx.globalCompositeOperation="lighter";
    ctx.lineCap="round";
    for (const [w,a] of [[3.6,.14],[1.9,.3],[.8,.95]]) {
      ctx.strokeStyle=rgb(w<1 ? [255,255,255] : color,a*strength);
      ctx.lineWidth=wide*w;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke();
    }
    ctx.restore();
  }
  function ring(x,y,size,age,flat=.2,color=shine) {
    if (age<=0 || age>=1) return;
    ctx.strokeStyle=rgb(color,.8*(1-age)**1.3);
    ctx.lineWidth=2.4*(1-age)+.3;
    ctx.beginPath();ctx.ellipse(x,y,size*Math.sqrt(age),size*flat*Math.sqrt(age),0,0,Math.PI*2);ctx.stroke();
  }
  function splash(x,y,size,age,color=shine) {
    if (age<=0 || age>=1) return;
    for (let i=0;i<17;i++) {
      const way=(i-8)/8, lift=(1-.6*Math.abs(way))*(.7+.3*Math.sin(i*5));
      oval(rgb(color,.9*(1-age)),x+way*size*age,y-size*lift*4*age*(1-age),size*.03*(1.5-age),size*.05*(1.5-age));
    }
  }
  function star(x,y,size,color="#fff") {
    if (size<=0) return;
    oval(color,x,y,size*.09,size);oval(color,x,y,size,size*.09);oval(color,x,y,size*.2);
  }
  // Each move owns the warden from 0 to 1 and returns changes to its hovering pose.
  // x,y is the middle of the stage, v is one percent of the warden's height.
  const moves = {
    pillar(q,x,y,v,light,after) {
      // Light falls onto the raised blade, then into the lake.
      const lift=ramp(q,0,.2)*(1-ramp(q,.84,1)), fire=ramp(q,.3,.36)*(1-ramp(q,.74,.84)), px=x+29*v, hit=height*.92;
      after(()=>{
        beam(px,-20,px,hit,9*v*(1+.12*Math.sin(q*190)),fire,light);
        armors.halo(light,px,hit,62*v,.9*fire);armors.halo(light,px,y-60*v,50*v,.6*fire);
        for (let i=0;i<4;i++) ring(px,hit,150*v,fire && (q*4+i/4)%1,.16,light);
        for (let i=0;i<16;i++) {
          const age=(q*3+i*.23)%1;
          oval(rgb(light,.7*(1-age)*fire),px+Math.sin(i*4)*(14+30*age)*v,hit-age*95*v,.9*v,1.8*v);
        }
      });
      return {stance:blend("hover","raise",lift), staff:lift, surge:fire, y:-8*v*lift};
    },
    sweep(q,x,y,v,light,after) {
      const draw=ramp(q,0,.16)*(1-ramp(q,.88,1)), a=ramp(q,.22,.34), b=ramp(q,.5,.62);
      after(()=>{
        // Two cuts, each leaving a crescent that keeps going.
        for (const [when,side] of [[.27,-1],[.55,1]]) {
          const age=(q-when)/.4;
          if (age<=0 || age>=1) continue;
          ctx.save();ctx.globalCompositeOperation="lighter";
          ctx.translate(x+side*width*.55*age,y-8*v);ctx.scale(side,1);
          for (const [w,o] of [[10,.2],[5,.45],[1.8,1]]) {
            const r=(38+34*age)*v;
            ctx.fillStyle=rgb(w<2 ? [255,255,255] : light,o*(1-age)**.8);
            ctx.beginPath();ctx.arc(0,0,r,-1.25,1.25);ctx.quadraticCurveTo(r*.86-w*v,0,r*Math.cos(1.25),-r*Math.sin(1.25));ctx.fill();
          }
          ctx.restore();
          ring(x+side*width*.55*age,height*.92,70*v,.15+age*.8,.12,light);
        }
      });
      return {stance:blend(b>a*.5 && q>.44 ? "spread" : "raise",q>.44 ? "raise" : "spread",(q>.44 ? 1-b : a)*1), staff:draw, surge:bump(q,.28,.1)+bump(q,.56,.1),
        yaw:.35-1.3*a*(1-b)+.9*b*(1-ramp(q,.8,1)), angle:.16*(a-2*b*(1-ramp(q,.76,.95))-a*ramp(q,.76,.95))};
    },
    forge(q,x,y,v,light,after,before) {
      // MK85 grows a halo of blades from loose light, locks it, then fires through it.
      const grow=ramp(q,.04,.3), lock=ramp(q,.34,.46), fire=ramp(q,.56,.6)*(1-ramp(q,.84,.92)), fade=1-ramp(q,.88,.98);
      const cx=x-46*v*lock, cy=y-12*v, flat=1-.62*lock;
      const petals=front=>{
        for (let i=0;i<10;i++) {
          const a=i*Math.PI/5+q*(5+9*lock), r=(74-30*lock)*v, near=Math.cos(a)<0;
          if (near!==front && lock<.5) continue;
          const born=clamp(grow*2.2-i*.12)*fade;
          if (!born) continue;
          ctx.save();
          ctx.translate(cx+Math.cos(a)*r*flat,cy+Math.sin(a)*r*(.5+.5*lock));ctx.scale(flat,1);ctx.rotate(a);
          ctx.globalAlpha=born;
          const g=ctx.createLinearGradient(-8*v,0,9*v,0);
          g.addColorStop(0,"#10161f");g.addColorStop(.6,"#a9b8c8");g.addColorStop(1,rgb(light));
          ctx.fillStyle=g;
          ctx.beginPath();ctx.moveTo(0,-19*v*born);ctx.quadraticCurveTo(15*v,0,0,19*v*born);ctx.quadraticCurveTo(5*v,0,0,-19*v*born);ctx.fill();
          ctx.restore();
          if (born<1) for (let j=0;j<7;j++) {
            const k=1-born, b=a+j*.9;
            oval(rgb(light,.9*born*k*3),x+(cx+Math.cos(a)*r*flat-x)*born+Math.cos(b)*k*26*v,cy+Math.sin(a)*r*born*.7+Math.sin(b*2)*k*26*v,.9*v);
          }
        }
      };
      before(()=>petals(false));
      after(()=>{
        petals(true);
        const charge=ramp(q,.42,.56)*(1-fire)*fade;
        armors.halo(light,cx,cy,(30+50*fire)*v,charge+fire);
        if (fire) {
          ctx.fillStyle=rgb(light,.1*fire);ctx.fillRect(0,0,width,height);
          beam(cx,cy,-40,cy+height*.12,15*v*(1+.1*Math.sin(q*230)),fire,light);
          for (let i=0;i<5;i++) {
            const age=(q*6+i/5)%1;
            ring(cx-age*width*.6,cy+age*height*.1,34*v,.12+age*.8,2.2,light);
          }
          for (let i=0;i<26;i++) {
            const age=(q*5+i*.17)%1;
            oval(rgb([255,255,255],.8*(1-age)*fire),cx-age*width*.6,cy+Math.sin(i*7)*(10+40*age)*v,2.4*v,.5*v);
          }
        }
        ring(cx,cy,120*v,(q-.57)*4,1,light);
      });
      return {stance:blend("hover",lock ? "brace" : "spread",lock || grow), surge:grow*.5+fire, yaw:.35-1.2*lock*fade, x:9*v*fire};
    },
    slam(q,x,y,v,light,after) {
      const wind=ramp(q,0,.24), fall=clamp((q-.26)/.12)**2, back=ramp(q,.68,.96), hit=(q-.38)/.6;
      after(()=>{
        for (let i=0;i<3;i++) ring(x,height*.9,width*(.2+.09*i),(hit-i*.1)*1.25,.13);
        splash(x,height*.9,96*v,hit*1.3);splash(x,height*.9,58*v,hit*1.7,[255,255,255]);
        armors.halo([220,245,255],x,height*.9,110*v,bump(hit,.03,.14));
      });
      const down=fall*(1-back);
      return {stance:down>.02 ? blend("raise","strike",down) : blend("hover","raise",wind*(1-back)),
        y:-24*v*wind*(1-fall)+(height*.9-28*v-y)*down, thrust:1-down, staff:wind*(1-back), surge:bump(hit,.05,.2)};
    },
    gild(q,x,y,v,light,after,before) {
      const spread=ramp(q,.12,.6), fade=1-ramp(q,.76,1);
      before(()=>{
        // Everything the light passes turns to gold.
        ctx.save();
        ctx.beginPath();ctx.arc(x,y,Math.max(.1,width*.95*spread),0,Math.PI*2);ctx.clip();
        ctx.globalCompositeOperation="color";
        ctx.fillStyle=rgb([232,170,46],.9*fade);ctx.fillRect(0,0,width,height);
        ctx.globalCompositeOperation="soft-light";
        ctx.fillStyle=rgb([255,214,110],.85*fade);ctx.fillRect(0,0,width,height);
        ctx.restore();
        ring(x,y,width*.95,spread**2,1,[255,232,150]);
      });
      after(()=>{
        for (let i=0;i<34;i++) {
          const age=(q*2.2+i*.137)%1;
          star(x+Math.sin(i*12.9)*width*.36*spread,height*(-.05+age*.95),(1.5+i%3)*2*v*fade*spread*Math.sin(age*Math.PI),"#ffe9a4");
        }
      });
      return {stance:blend("hover","spread",ramp(q,.02,.18)*fade), surge:bump(q,.2,.2)*2, staff:ramp(q,.02,.18)*fade};
    },
    scan(q,x,y,v,light,after) {
      const on=ramp(q,0,.12)*(1-ramp(q,.88,1));
      after(()=>{
        const marks=[[sunX,sunY,height*.14],[(berths[0] ?? width*.3),height*.8,height*.17],[width*.56,height*.42,height*.09],[width*.8,height*.3,height*.1]];
        ctx.save();
        ctx.globalAlpha=on;ctx.lineWidth=1;
        marks.forEach(([mx,my,r],i)=>{
          const lock=ramp(q,.1+i*.14,.24+i*.14);
          if (!lock) return;
          const size=r*(2.4-1.4*lock);
          ctx.strokeStyle=rgb(lock>.98 ? [110,255,214] : [255,186,104],lock);
          for (const side of [0,1,2,3]) {
            ctx.beginPath();ctx.arc(mx,my,size,side*Math.PI/2+q*3+.25,side*Math.PI/2+q*3+1.3);ctx.stroke();
          }
          for (const sx of [-1,1]) for (const sy of [-1,1]) {
            ctx.beginPath();ctx.moveTo(mx+sx*size*1.2,my+sy*size*.9);ctx.lineTo(mx+sx*size*1.2,my+sy*size*1.2);ctx.lineTo(mx+sx*size*.9,my+sy*size*1.2);ctx.stroke();
          }
          ctx.strokeStyle=rgb([255,186,104],.35*lock);
          ctx.beginPath();ctx.moveTo(x+3*v,y-40*v);ctx.lineTo(mx,my);ctx.stroke();
        });
        ctx.fillStyle=rgb([255,190,110],.16);
        const line=width*((q*1.7)%1);ctx.fillRect(line-24,0,24,height);
        ctx.fillStyle=rgb([255,214,160],.8);ctx.fillRect(line,0,1,height);
        ctx.restore();
      });
      return {stance:blend("hover","reach",on), angle:.05*Math.sin(q*9)};
    },
    dissolve(q,x,y,v,light,after) {
      const gone=ramp(q,.06,.3)*(1-ramp(q,.72,.95)), grow=ramp(q,.14,.36)*(1-ramp(q,.7,.86));
      after(()=>{
        // The hologram becomes the core it runs on.
        ctx.save();ctx.globalCompositeOperation="lighter";
        for (let i=0;i<190;i++) {
          const lat=Math.acos(1-2*(i+.5)/190), lon=i*2.39996+q*7, r=(46+4*Math.sin(q*24+i))*v*(1.6-.6*grow);
          const depth=Math.sin(lat)*Math.sin(lon);
          oval(rgb([120,226,255],grow*(.4+.45*depth)),x+Math.sin(lat)*Math.cos(lon)*r,y+Math.cos(lat)*r,(.8+.5*depth)*v+.2);
        }
        ctx.lineWidth=v;
        for (let i=0;i<3;i++) {
          ctx.strokeStyle=rgb([150,236,255],.5*grow);
          ctx.beginPath();ctx.ellipse(x,y,64*v,64*v*(.16+.14*i),q*4*(i%2 ? -1 : 1)+i,0,Math.PI*1.5);ctx.stroke();
        }
        armors.halo([150,235,255],x,y,34*v,.8*grow);
        ctx.restore();
      });
      return {apart:gone, thrust:1-gone};
    },
    boom(q,x,y,v,light,after) {
      // Off one edge, back in from the other.
      const wind=ramp(q,0,.16), run=clamp((q-.2)/.22), back=clamp((q-.56)/.3);
      const away=q<.5 ? run**2*(width-x+90*v) : -(1-(1-(1-back)**3))*(x+90*v), moving=(run>0 && run<1) || (back>0 && back<.7);
      after(()=>{
        for (let i=0;i<4;i++) ring(x+(30+i*62)*v,y,(58-i*7)*v,(q-.23-i*.02)*3.2,2.6,[235,244,255]);
        if (moving) for (let i=0;i<9;i++) {
          ctx.fillStyle=rgb([225,240,255],.34);
          ctx.fillRect(x+away-(150+i%3*40)*v,y+(i-4)*6*v,(110+i%4*24)*v,v*.8);
        }
      });
      return {stance:STANCES.fly, x:-14*v*wind*(1-run)+away, yaw:1.35*ramp(q,.06,.2)*(1-ramp(q,.84,.98)), angle:1.2*ramp(q,.06,.2)*(1-ramp(q,.84,.98)), thrust:1+moving, opacity:q>.43 && q<.55 ? 0 : 1};
    },
    orbit(q,x,y,v,light,after) {
      const up=clamp((q-.12)/.26)**2, back=1-(1-clamp((q-.6)/.3))**2, reentry=q>.6 && back<.8;
      const away=q<.55 ? up : 1-back;
      after(()=>{
        const sx=x+18*v, sy=height*.13;
        star(sx,sy,34*v*bump(q,.45,.09));ring(sx,sy,60*v,(q-.44)*5,1);
        if (up && q<.75) {
          ctx.fillStyle=gradient(ctx.createLinearGradient(0,0,0,y),[0,rgb([255,255,255],.45*(1-ramp(q,.4,.75)))],[1,rgb([190,220,255],0)]);
          ctx.fillRect(x-4*v,0,8*v,y+40*v);
        }
        if (reentry) {
          const fy=y-away*height*1.1;
          armors.halo([255,150,70],x,fy+34*v,70*v,.95*(1-back));
          for (let i=0;i<8;i++) oval(rgb([255,190-i*12,90],.42*(1-back)),x+Math.sin(q*90+i)*5*v,fy-i*13*v,(15-i*1.4)*v,17*v);
        }
      });
      return {stance:STANCES.fly, y:-away*height*1.1, thrust:reentry ? .2 : 1+up, opacity:q>.42 && q<.59 ? 0 : 1};
    },
    fish(q,x,y,v,light,after) {
      const down=ramp(q,.04,.24)*(1-ramp(q,.42,.6)), reach=ramp(q,.16,.3)*(1-ramp(q,.84,1)), caught=q>.4;
      const dy=(height*.9-62*v-y)*down;
      after(()=>{
        for (let i=0;i<2;i++) ring(x,height*.92,75*v,(q-.27-i*.12)*2.2);
        splash(x,height*.92,38*v,(q-.4)*3.6);
        if (!caught) return;
        // Red snapper, naturally. It gets away in the end.
        const free=clamp((q-.8)/.2), fx=x-free*64*v, fy=y+dy+(28-190*free*(.62-free))*v;
        ctx.save();ctx.translate(fx,free ? fy : y+dy+28*v);ctx.scale(v,v);
        ctx.rotate(Math.sin(q*75)*.32-free*3);
        ctx.fillStyle="#f0705c";
        ctx.beginPath();ctx.moveTo(-15,0);ctx.quadraticCurveTo(-3,-11,11,-1);ctx.lineTo(19,-7);ctx.lineTo(17,1);ctx.lineTo(19,8);ctx.lineTo(11,1);ctx.quadraticCurveTo(-3,10,-15,0);ctx.fill();
        ctx.beginPath();ctx.moveTo(-6,-6);ctx.lineTo(1,-11);ctx.lineTo(6,-4);ctx.fill();
        oval("#ffd3bd",-3,2.6,8,2.4);oval("#fff",-9.5,-1.4,1.9);oval("#17172b",-9.8,-1.4,1);
        ctx.restore();
        splash(x-64*v,height*.92,26*v,(q-.94)*9);
      });
      return {stance:blend("hover","reach",reach), y:dy};
    },
    scatter(q,x,y,v,light,after) {
      // Bones falls apart into sparks and is back before they land.
      const out=ramp(q,.06,.3)*(1-ramp(q,.52,.78));
      after(()=>{
        for (let i=0;i<80;i++) {
          const a=i*2.4, r=(18+i%9*9)*v*Math.sin(out*Math.PI/2), rise=Math.sin(q*9+i)*8*v;
          oval(rgb(light,.9*out),x+Math.cos(a+q*4)*r,y+Math.sin(a*1.7)*46*v+rise,(.6+i%3*.4)*v);
        }
        ring(x,y,80*v,(q-.08)*4,1,light);ring(x,y,80*v,(q-.76)*5,1,light);
        armors.halo(light,x,y-20*v,70*v,bump(q,.79,.07));
      });
      return {apart:out, thrust:1-out};
    },
    heave(q,x,y,v,light,after) {
      // Igor finds the heaviest thing in the lake.
      const down=ramp(q,.02,.16)*(1-ramp(q,.3,.54)), up=ramp(q,.3,.54), drop=clamp((q-.8)/.13)**2, water=height*.9;
      const hold=y-78*v+(water+40*v-y+78*v)*(1-up), ry=hold+(water+60*v-hold)*drop, spin=drop*.8;
      after(()=>{
        if (q>.2 && q<.95) {
          ctx.save();ctx.beginPath();ctx.rect(0,-height,width,height+water);ctx.clip();
          ctx.translate(x+drop*70*v,ry);ctx.rotate(spin);
          const stone=[[-58,6],[-49,-15],[-25,-29],[8,-33],[38,-23],[56,-3],[43,16],[13,25],[-28,22]];
          const rock=gradient(ctx.createLinearGradient(30*v,-34*v,-20*v,28*v),[0,rgb(mix([74,82,98],shine,.35))],[.45,"#3b4356"],[1,"#141a28"]);
          ctx.fillStyle=rock;ctx.beginPath();for (const [a,b] of stone) ctx.lineTo(a*v,b*v);ctx.fill();
          for (const [f,a] of [[[2,3,4,8],.1],[[4,5,6,8],.05],[[0,1,2,8],-.18],[[6,7,8],-.28]]) {
            ctx.fillStyle=a>0 ? rgb([255,255,255],a) : rgb([0,0,8],-a);
            ctx.beginPath();for (const i of f) ctx.lineTo(stone[i][0]*v,stone[i][1]*v);ctx.lineTo(4*v,-4*v);ctx.fill();
          }
          ctx.restore();
          for (let i=0;i<18;i++) {
            const age=(q*5+i*.37)%1, wet=up*(1-ramp(q,.5,.8));
            oval(rgb(shine,.7*wet*(1-age)),x+(i-9)*6*v,ry+18*v+age*age*70*v,.7*v,2.4*v);
          }
        }
        for (const when of [.32,.92]) {
          splash(x+(when>.9 ? 70*v : 0),water,70*v,(q-when)*(when>.9 ? 9 : 3));
          for (const lag of [0,.05]) ring(x+(when>.9 ? 70*v : 0),water,170*v,(q-when-lag)*(when>.9 ? 8 : 2.5),.14);
        }
      });
      return {stance:blend("hover",q<.2 ? "reach" : "lift",q<.2 ? down : ramp(q,.2,.34)*(1-ramp(q,.8,.9))), y:(water-34*v-y)*down+7*v*up*(1-drop), surge:.7*up*(1-drop), thrust:.7+up};
    }
  };
  function label({name,number},s,left) {
    const small=width<640, px=small ? 9 : Math.max(11,height*.06);
    const show=ramp(s,1.5,2)*(1-ramp(s,6.1,6.6));
    if (!show) return;
    const x=small ? width*.62 : left, y=small ? height*.12 : height*.25;
    const typed=text=>reduced.matches ? text : text.slice(0,Math.floor((s-1.5)*26));
    ctx.save();
    ctx.globalAlpha=show;
    ctx.textAlign=small ? "center" : "left";
    ctx.shadowColor="#060a1c";ctx.shadowBlur=5;
    ctx.fillStyle=rgb(WARDENS[name].light.map(v=>v*255));
    ctx.font="600 "+px*.8+"px ui-monospace,monospace";
    ctx.fillText(typed("UNIT "+number),x,y);
    ctx.fillStyle="#fff";
    ctx.font="italic 800 "+px*1.35+"px system-ui,sans-serif";
    ctx.fillText(typed(name.toUpperCase()),x,y+px*1.4);
    ctx.restore();
  }
  // Leave the deck, make an entrance, show off, return and land.
  function sortie(s,resident) {
    const {name}=resident.armor, [hx,hy]=home(resident), light=WARDENS[name].light.map(v=>v*255);
    const hero=Math.min(height*(WARDENS[name].heavy ? .65 : .79),width*.34), v=hero/100, x=width*(width<640 ? .54 : .59), y=height*.5;
    const back=s>=6.1;
    const pass=armors.sample?.(back?"return":"sortie",name,back?s-6.1:s-.38);
    const travel=pass?.now, progress=pass?.progress??(back?ramp(s,6.3,7.7):ramp(s,.45,1.7));
    const away=back?1-progress:progress, air=travel?.air??(s>.4 && s<7.7);
    const speed=travel?clamp(travel.forward/51):0;
    const lift=clamp((travel?.height||0)/6)*(1-away);
    const pose={x:hx+(x-hx)*away, y:hy+(y-hy)*away-height*.21*lift, size:crew+(hero-crew)*away,
      track:"sortie", travel,air,t:s*1000,thrust:air?.38+speed*.75:0,angle:0,
      yaw:.35+((back?-1:1)*Math.sign(x-hx)*1.39-.35)*speed,
      stance:air?blend("hover","fly",speed):back?blend("strike","stand",ramp(s,8,8.5)):blend("stand","brace",ramp(s,0,.3))};
    const late=[], q=(s-2.2)/3.9;
    if (q>0 && q<1) {
      const change=moves[WARDENS[name].move](q,x,y,v,light,fn=>late.push(fn),fn=>fn());
      for (const key of ["x","y","angle"]) pose[key]+=change[key] || 0;
      for (const key of ["stance","thrust","apart","surge","staff","opacity","yaw"]) if (change[key]!==undefined) pose[key]=change[key];
    }
    if (away>.9) pose.y+=Math.sin(s*2.6)*1.6*v;
    if (WARDENS[name].assemble && q>0 && q<1) {
      pose.weapon={code:2,open:ramp(q,0,.32)*(1-ramp(q,.82,1))};
      pose.aim=ramp(q,.14,.38)*(1-ramp(q,.8,.97));
    }
    const anchors=armors.warden(name,pose);
    if (WARDENS[name].assemble && anchors && q>.41 && q<.9) {
      const k=ramp(q,.41,.58)*(1-ramp(q,.78,.9));
      beam(anchors.core.x,anchors.core.y,x-46*v,y-12*v,5*v,k,light);
    }
    for (const paint of late) paint();
    for (const when of [.38,8.13]) for (const lag of [0,.12]) ring(hx,ground(),crew*1.1,(s-when-lag)*1.5,.16,light);
    label(resident.armor,s,x+hero*.6);
  }
  // The spire: two leaning glass blades holding a ring-shaped hangar.
  const spire = () => ({x:width*(width<640 ? .43 : .315), base:lake+height*.012, h:height*.62});
  function camera(s) {
    const {x,base,h}=spire(), z=1+4.4*ramp(s,.1,1.8)*(1-ramp(s,3.1,4.3)), k=(z-1)/4.4;
    return {z, x:x+(width*.5-x)*k, y:base-h*.63+(height*.5-base+h*.63)*k, fx:x, fy:base-h*.63};
  }
  function tower(t,open,lit) {
    const {x,base,h}=spire(), u=h/100, day=clamp(light*2.1);
    ctx.save();
    ctx.translate(x,base);ctx.scale(u,u);
    const haze=night ? [38,54,96] : mix([126,82,112],[120,142,176],day), sun=night ? [178,206,255] : [255,206,150];
    const facet=(points,from,to,x0,x1)=>{
      ctx.fillStyle=gradient(ctx.createLinearGradient(x0,-100,x1,0),[0,from],[1,to]);
      ctx.beginPath();for (const p of points) ctx.lineTo(...p);ctx.fill();
    };
    // Rock shelf and podium.
    facet([[-46,3],[-37,-5],[-24,-8],[-15,-13],[17,-13],[27,-7],[41,-4],[52,3]],"#1c2438","#0a0f1d",20,-10);
    facet([[-22,-9],[-18,-15],[20,-15],[25,-9]],rgb(mix(haze,sun,.35)),"#1a2136",0,0);
    // Each blade has a bright face, a dark face and a sharp lit edge.
    const blades=[[[-17,-14],[-11,-14],[-7.5,-47],[-9,-79],[-4,-104],[-13,-83],[-15.5,-48]],[[6,-14],[18,-14],[17,-50],[12.5,-84],[1,-121],[8,-82],[9.5,-48]]];
    for (const [i,b] of blades.entries()) {
      facet(b,rgb(mix(haze,sun,i ? .55 : .3)),rgb(mix(haze,[10,15,32],.72)),18,-14);
      ctx.save();ctx.beginPath();for (const p of b) ctx.lineTo(...p);ctx.clip();
      facet(i ? [[5,-14],[10,-14],[10.5,-50],[8,-84],[0,-122]] : [[-19,-14],[-15,-14],[-12.5,-48],[-11,-83],[-4,-104],[-18,-84]],"#0c1430","#080c1c",0,0);
      for (let y=-17;y>-116;y-=2.7) {
        ctx.fillStyle="#060a1a8c";ctx.fillRect(-20,y,42,.55);
        for (let wx=-19;wx<20;wx+=1.9) {
          const n=Math.sin(wx*127.1+y*311.7)*43758.5, r=n-Math.floor(n);
          if (r>.7-.12*lit) {ctx.fillStyle=rgb(r>.93 ? [190,240,255] : [255,214,146],(.4+.5*(r*7%1))*(1-.55*day));ctx.fillRect(wx,y+.75,1.25,1.3);}
        }
      }
      ctx.restore();
      ctx.strokeStyle=rgb(mix(sun,[255,255,255],.5),.85);ctx.lineWidth=.45;
      ctx.beginPath();for (const p of i ? b.slice(1,5) : b.slice(1,5)) ctx.lineTo(...p);ctx.stroke();
    }
    ctx.fillStyle=rgb([214,248,255],.95);ctx.textAlign="center";ctx.font="700 5px system-ui,sans-serif";
    ctx.shadowColor="#7fe6ff";ctx.shadowBlur=6;
    ctx.fillText("YORKO TOWER",0,-17.5);ctx.shadowBlur=0;
    // Hangar ring.
    ctx.translate(0,-63);
    armors.halo([150,236,255],0,0,40,(night ? .5 : .32)+.4*open);
    ctx.fillStyle="#070c1c";ctx.beginPath();ctx.arc(0,0,11.6,0,Math.PI*2);ctx.fill();
    if (open) {
      ctx.save();ctx.beginPath();ctx.arc(0,0,11,0,Math.PI*2);ctx.clip();
      oval(gradient(ctx.createRadialGradient(0,1,0,0,0,12),[0,rgb([255,255,255],open)],[.45,rgb([150,232,255],open)],[1,rgb([30,84,130],open)]),0,0,12);
      ctx.strokeStyle=rgb([10,24,48],.5);ctx.lineWidth=.35;
      for (let i=0;i<16;i++) {const a=i*Math.PI/8;ctx.beginPath();ctx.moveTo(Math.cos(a)*5,Math.sin(a)*5);ctx.lineTo(Math.cos(a)*12,Math.sin(a)*12);ctx.stroke();}
      ctx.fillStyle="#0c1730";ctx.fillRect(-12,8,24,5);
      ctx.restore();
    }
    // Iris leaves slide out from the middle.
    if (open<1) {
      ctx.save();ctx.beginPath();ctx.arc(0,0,11.2,0,Math.PI*2);ctx.clip();
      for (let i=0;i<8;i++) {
        ctx.save();ctx.rotate(i*Math.PI/4+open*.9);ctx.translate(open*13,0);
        facet([[0,0],[13,-5.6],[13,5.6]],i%2 ? "#3a4a6d" : "#2c3a5b","#121a30",0,0);
        ctx.strokeStyle="#8fdcf0aa";ctx.lineWidth=.22;ctx.beginPath();ctx.moveTo(13,-5.6);ctx.lineTo(0,0);ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.lineWidth=2.6;ctx.strokeStyle=rgb(mix(haze,sun,.5));ctx.beginPath();ctx.arc(0,0,12.4,0,Math.PI*2);ctx.stroke();
    ctx.lineWidth=1;ctx.strokeStyle="#0b1123";ctx.beginPath();ctx.arc(0,0,13.4,0,Math.PI*2);ctx.stroke();
    ctx.lineWidth=.8;ctx.strokeStyle=rgb([186,246,255],.75+.25*Math.sin(t*.0016));ctx.beginPath();ctx.arc(0,0,11.4,0,Math.PI*2);ctx.stroke();
    for (let i=0;i<12;i++) {const a=i*Math.PI/6+t*.0002;oval("#eaffff",Math.cos(a)*12.5,Math.sin(a)*12.5,.35);}
    // Landing tongue and aircraft beacon.
    facet([[-9,10.5],[9,10.5],[15,14],[-15,14]],"#5b6c93","#1b2440",0,0);
    ctx.fillStyle=rgb([150,240,255],.9);for (let i=-3;i<4;i++) ctx.fillRect(i*4-.4,13.1,.8,.5);
    ctx.translate(1,63-122);
    ctx.fillStyle="#8d9cc0";ctx.fillRect(-.2,-7,.4,8);
    const blink=Math.max(0,Math.sin(t*.0022))**8;
    oval("#ff6a58",0,-7,.7);armors.halo([255,90,70],0,-7,9,.8*blink);
    ctx.restore();
  }
  // Every warden on the roster, out of the spire and into formation.
  const reveal = 3;
  function party(now) {
    const s=now-reveal+.2, size=Math.min(height*.385,width*.098), left=width*(width<640 ? .285 : .24), right=width*(width<640 ? .725 : .8), {x:tx,base,h}=spire(), ty=base-h*.63;
    ctx.fillStyle=rgb([4,7,24],.4*ramp(s,0,1)*(1-ramp(s,8.4,9.2)));
    ctx.fillRect(0,0,width,height);
    const order=armors.roster===crewRoster?[0,1,2]:[0,9,3,7,1,11,12,5,8,10,2,6,4];
    const names=armors.roster===crewRoster?[crewRoster[1][0],lead(),crewRoster[1][0]]:[...WARDEN_NAMES,lead()];
    order.forEach((index,i)=>{
      const name=names[index], w=WARDENS[name], row=i%2, f=(i+.5)/order.length, spin=(f-.5)*2;
      if (name===lead()) return;
      const x=left+(right-left)*f+Math.sign(spin)*width*.036, y=height*(row ? .67 : .28)+height*.05*spin*spin;
      const start=.1+(i*5%13)*.11, arrive=ramp(s,start,start+1.5), leave=clamp((s-7.6-(12-i)*.05)/.8)**2;
      if (!arrive || leave>=1) return;
      const px=tx+(x-tx)*arrive+spin*width*.35*leave, py=ty+(y-ty)*arrive-height*.2*Math.sin(arrive*Math.PI)-height*1.2*leave;
      const raise=ramp(s,3.7+i*.06,4.2+i*.06)*(1-ramp(s,7,7.4)), moving=bump(arrive,.5,.5)+leave, bob=Math.sin(s*2.4+i)*height*.012;
      const power=.35+.65*ramp(s,2.6+i*.07,2.8+i*.07), light=w.light.map(v=>v*255);
      armors.warden(name,{track:"wing-"+i,x:px,y:py+bob,size:size*(.12+.88*arrive),t:s*1000+i*70,thrust:.7+leave,power,detail:1,staff:raise,yaw:-spin*.6,
        angle:spin*.45*moving,stance:moving>.4 ? STANCES.fly : blend("hover","raise",raise),surge:.8*bump(s,2.8+i*.07,.3)+raise*.4});
      const fire=ramp(s,5+i*.05,5.15+i*.05)*(1-ramp(s,6.5,6.9));
      if (fire && !leave) beam(px+size*.27*(w.bulk||1)**.5,py+bob-size*.52,width*.52+spin*width*.05,-height*.12,size*.02,fire*.8,light);
    });
    const enter=ramp(s,.1,1.5), leave=ramp(s,7.8,9.1);
    if (enter && leave<1) {
      const h=Math.min(height,width*.32)*(.15+.68*enter), x=tx+(width*.5-tx)*enter, y=ty+(height*.51-ty)*enter-height*leave*leave;
      const charge=bump(s,5.8,1.2);
      armors.warden(lead(),{track:"lead",x,y,size:h,t:s*1000,thrust:.65+leave,
        stance:blend("hover","spread",charge),surge:charge,yaw:.35*Math.sin(s*1.3),angle:.2*(1-enter)});
      if (s>5.6) ring(x,y-h*.18,width*.65,(s-5.6)/1.4,.32,[190,242,255]);
    }
  }
  function flyby(t) {
    const p=((t-liftoff)%7200)/3600;
    if (p>=1) return;
    const {name}=assignment(launchId), tower=spire();
    const pass=armors.sample?.("launch",name,p*3.6);
    // Tie the arc, acceleration and exhaust trail to the same flight pass.
    const project=sample=>({
      x:tower.x+width*(.75*sample.distance/153+.0008*sample.x),
      y:tower.base-tower.h*.63-height*(sample.height*.01+.09*sample.distance/153)
    });
    const travel=pass?.now;
    const {x,y}=travel?project(travel):{x:tower.x+p*width*.6,y:height*(.34-.28*p)};
    const fast=travel?clamp(travel.forward/56):p;
    const size=height*(.11+.33*ease(p*1.6));
    if (pass) {
      for(const [i,at] of pass.history.entries()) {
        const point=project(at),alpha=i/pass.history.length;
        oval(rgb([151,229,255],.08*alpha),point.x,point.y+size*.07,size*.023+2*(1-alpha));
      }
    }
    armors.warden(name,{track:"launch",x,y,size,t,travel,air:true,
      thrust:.43+fast*.75,stance:blend("hover","fly",fast),
      yaw:1.38,opacity:ease(p*8)*ease((1-p)*6)});
  }
  function pad(x,tint,on) {
    const y=ground(), w=crew*.36;
    oval("#060a16b0",x,y+crew*.045,w*1.12,crew*.055);
    oval("#2a3450",x,y+crew*.02,w,crew*.05);oval("#121a30",x,y+crew*.008,w*.93,crew*.042);
    ctx.lineWidth=1.2;ctx.strokeStyle=rgb(tint,.25+.7*on);
    ctx.beginPath();ctx.ellipse(x,y+crew*.01,w*.8,crew*.033,0,0,Math.PI*2);ctx.stroke();
    armors.halo(tint,x,y,w*1.3,.22*on);
  }
  function arrangeCrew() {
    if (!width || !height) return;
    // Keep the first pad fixed beside the tower. Fill outward as space permits.
    crew=Math.min(height*.46,width*.22);
    const step=crew*.8, first=width*(width<640 ? .57 : .42);
    berths=[first];
    for (let x=first+step;x<=width*(width<640 ? .7 : .6);x+=step) berths.push(x);
    for (let x=first-step*2.1;x>=width*.23;x-=step) berths.push(x);
    const free=new Set(berths.keys());
    for (const resident of residents.values()) free.delete(resident.slot);
    for (const resident of residents.values()) {
      if (berths[resident.slot]===undefined) {
        resident.slot=free.values().next().value;
        free.delete(resident.slot);
      }
    }
    placeDocks();
  }
  function draw(t) {
    if (!width || !height || !painted || gallery.open) return;
    const s=tale ? moment() : 0, cam=tale?.kind==="party" && !reduced.matches ? camera(s) : {z:1,x:0,y:0,fx:0,fy:0};
    ctx.save();
    ctx.translate(cam.x,cam.y);ctx.scale(cam.z,cam.z);ctx.translate(-cam.fx,-cam.fy);
    ctx.drawImage(back,0,0,width,height);
    const lit=Math.min(1,[...residents.values()].filter(r=>r.connected).length/3);
    const open=tale?.kind==="party" ? ramp(s,1.5,2.3)*(1-ramp(s,10.4,11.4)) : launch!==null ? .85 : 0;
    tower(t,open,lit);
    if (tale?.kind==="party" && s>1.6 && s<reveal+.6 && !reduced.matches) {
      // MK85 assembles in the hangar while the doors open.
      const {x,base,h}=spire();
      armors.warden(lead(),{track:"bay",x,y:base-h*.625-height*.5*clamp((s-reveal)/.6)**2,size:h*.155,t,yaw:.3,apart:1-ramp(s,1.7,2.6),
        thrust:ramp(s,2.7,3),stance:blend("stand","brace",ramp(s,2.6,3)),surge:bump(s,2.7,.4),detail:1.5*cam.z});
    }
    ctx.restore();
    if (launch !== null && launchId && !reduced.matches) flyby(t);
    if (tale?.kind==="party") party(s);
    const out=tale?.kind==="sortie" ? residents.get(tale.key) : null, hide=tale?.kind==="party" ? 1-ramp(s,0,.6)+ramp(s,11.3,12) : 1;
    if (hide>0) for (const resident of residents.values()) {
      const x=berths[resident.slot];
      if (x===undefined) continue;
      const age=reduced.matches ? 9 : (t-resident.arrival)/1000, tint=WARDENS[resident.armor.name].light.map(v=>v*255);
      const on=resident.connected ? ramp(age,1.9,2.2) : 0;
      ctx.globalAlpha=hide*ramp(age,0,.5);
      pad(x,tint,on);
      ctx.globalAlpha=1;
      if (resident!==out) {
        // Armor builds from the boots up. It powers on once Webtop is connected.
        const [sx,sy]=home(resident);
        armors.warden(resident.armor.name,{track:"pad-"+resident.slot,x:sx,y:sy,size:crew,t,deploy:ramp(age,.7,2.1),apart:1-ramp(age,.3,1.9),opacity:hide,power:Math.max(.12,on*(.92+.08*Math.sin(t*.002))),surge:bump(age,2.1,.35),
          yaw:.35+.16*Math.sin(t*.0004+resident.slot*2),stance:blend("stand","brace",.1+.1*Math.sin(t*.0011+resident.slot))});
      }
      ring(x,ground(),crew*.9,(age-1.85)*1.3,.16,tint);
    }
    if (out) sortie(s,out);
  }
  function tick(t) {
    if (gallery.open) return;
    // A small ambient loop doesn't need to repaint at the display's full refresh rate.
    // One warden can use every frame. The full roster keeps to the ambient rate.
    if (last===undefined || t-last>=(tale?.kind==="sortie" ? 0 : 32)) {
      const delta=last===undefined ? 0 : Math.min(64,t-last);
      time+=delta;
      last=t;
      if (tale && moment()>=lengths[tale.kind]) tell(null);
      draw(time);
    }
    frame=requestAnimationFrame(tick);
  }
  function playback() {
    cancelAnimationFrame(frame);
    last=undefined;
    if (!width || !height || light===undefined || document.hidden || !visible || gallery.open) return;
    if (reduced.matches) draw(time);
    else frame=requestAnimationFrame(tick);
  }
  new ResizeObserver(([entry])=>{
    const rect=entry.contentRect, dpr=Math.min(2,window.devicePixelRatio);
    if (width===rect.width && height===rect.height && ratio===dpr) return;
    width=rect.width; height=rect.height; ratio=dpr;
    arrangeCrew();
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
  // A graphics reset clears both canvases. Paint the landscape again.
  for (const surface of [canvas,back]) surface.addEventListener("contextrestored",()=>{
    if (!width || !height) return;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    g.setTransform(ratio,0,0,ratio,0,0);
    paint();
  });
  document.addEventListener("visibilitychange",playback);
  reduced.addEventListener("change",playback);
  return (value,machines,launchStart=null,online=true,workspace=null)=>{
    launchId=workspace;
    if (launch!==launchStart) {
      launch=launchStart;
      liftoff=time;
    }
    const before=residents;
    residents=new Map(machines.map(machine=>{
      const key=machine.profile+"/"+machine.id;
      const resident=residents.get(key) || {arrival:time, id:machine.id, armor:assignment(machine.id)};
      if (reduced.matches || !visible || document.hidden) resident.arrival=time-9000;
      resident.connected=online && !!machine.port;
      return [key,resident];
    }));
    for (const [key,resident] of before) if (!residents.has(key)) resident.button?.remove();
    if (tale?.key && !residents.has(tale.key)) tell(null);
    arrangeCrew();
    if (value===light) {
      if (visible && !document.hidden) draw(time);
      return;
    }
    light=value;
    paint();
    playback();
  };
}
