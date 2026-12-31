// Passenger flight suit. Each moving part is a single batch of coloured sections;
// only the glass and the running lights need a different surface finish.
export function createPilot(T) {
  const {clamp,lerp,smoothstep}=T.MathUtils;
  const root=new T.Group(), body=new T.Group();
  root.name="Skyport pilot";
  root.add(body);
  const ivory=0xfff4d9, mist=0xb5d4d6, navy=0x20344a, rubber=0x122236,
    teal=0x147b85, orange=0xff712c, gold=0xffbd51;
  const cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.62,metalness:.09});
  const glass=new T.MeshStandardMaterial({vertexColors:true,roughness:.17,metalness:.47});
  const beacon=new T.MeshStandardMaterial({color:0x183d47,roughness:.3});
  const batches=new Map(), swatches=[];
  function part(parent,name,x=0,y=0,z=0,material=cloth) {
    const mesh=new T.Mesh(new T.BufferGeometry(),material);
    mesh.name=name;
    mesh.position.set(x,y,z);
    mesh.castShadow=mesh.receiveShadow=material!==beacon;
    parent.add(mesh);
    batches.set(mesh,{points:[],colors:[],indices:[]});
    return mesh;
  }

  // A section runs bottom to top. Each ring specifies height, half-width,
  // half-depth and optionally a fore/aft shift and a colour at that height.
  function shape(mesh,color,rings,{x=0,y=0,z=0,roll=0,pitch=0,round=1,n=12}={}) {
    const {points,colors,indices}=batches.get(mesh);
    const start=points.length/3, p=new T.Vector3(), tint=new T.Color();
    const rotation=new T.Euler(pitch,0,roll);
    const curve=v=>Math.abs(v)<1e-8?0:Math.sign(v)*Math.abs(v)**round;
    for(const [h,w,d,shift=0,shade=color] of rings) {
      tint.setHex(shade);
      if(mesh.material===cloth && (shade===ivory || shade===teal || shade===orange)) {
        const key=shade===ivory?"plate":shade===teal?"trim":"webbing";
        swatches.push({mesh,first:points.length/3,n,key});
      }
      for(let i=0;i<n;i++) {
        const a=i*2*Math.PI/n;
        p.set(w*curve(Math.sin(a)),h,d*curve(Math.cos(a))+shift).applyEuler(rotation);
        points.push(x+p.x,y+p.y,z+p.z);
        colors.push(tint.r,tint.g,tint.b);
      }
    }
    const end=start+n*(rings.length-1);
    for(let j=start;j<end;j+=n)for(let i=0;i<n;i++) {
      const a=j+i,b=j+(i+1)%n;
      indices.push(a,b,a+n,b,b+n,a+n);
    }
    for(let i=1;i<n-1;i++)indices.push(start,start+i+1,start+i,end,end+i,end+i+1);
  }
  function patch(mesh,color,x,y,z,width,height,depth,roll=0,pitch=0) {
    const w=width/2,h=height/2,d=depth/2,r=Math.min(w,h,d)*.38;
    shape(mesh,color,[[-h,w-r,d-r],[-h+r,w,d],[h-r,w,d],[h,w-r,d-r]],
      {x,y,z,roll,pitch,n:8,round:.25});
  }

  const hips=part(body,"Waist"), chest=part(body,"Jacket",0,.087),
    head=part(chest,"Helmet",0,.527,-.017), visor=part(head,"Visor",0,0,0,glass);
  shape(hips,navy,[[-.102,.146,.105],[-.035,.214,.145],[.078,.193,.133],[.13,.163,.12]]);
  shape(hips,rubber,[[.04,.205,.15],[.05,.211,.154],[.111,.198,.145]],{round:.68});
  patch(hips,mist,0,.077,-.152,.115,.065,.025);
  patch(hips,orange,0,.077,-.168,.06,.035,.012);
  shape(chest,teal,[[-.01,.168,.115],[.05,.201,.147],[.16,.189,.14],
    [.3,.232,.162],[.405,.246,.154],[.464,.195,.122],[.5,.115,.106]],{round:.81,n:16});
  shape(chest,ivory,[[.366,.244,.163],[.407,.25,.16],[.47,.195,.128],[.496,.13,.11]],{round:.81,n:16});
  shape(chest,navy,[[.46,.134,.124],[.495,.16,.147],[.544,.15,.142]]);
  shape(chest,orange,[[.484,.159,.148],[.504,.165,.154],[.526,.163,.15]]);
  patch(chest,navy,0,.218,-.15,.022,.25,.018,0,-.12);
  // Woven shoulder straps meet at the illuminated harness latch.
  const latch=part(chest,"Beacon",0,.303,-.181,beacon);
  patch(chest,navy,0,.303,-.166,.152,.083,.038);
  patch(latch,ivory,0,0,-.009,.097,.025,.009);
  patch(chest,navy,0,.269,.183,.345,.435,.18);
  patch(chest,ivory,0,.283,.244,.318,.393,.114);
  patch(chest,teal,0,.298,.29,.261,.316,.06);
  patch(chest,orange,0,.455,.268,.174,.072,.065);
  const pack=part(chest,"Pack lights",0,.244,.321,beacon);
  for(let i=0;i<3;i++)patch(chest,navy,0,.17+i*.031,.321,.136,.014,.014);
  for(const sign of [-1,1]) {
    patch(chest,orange,sign*.107,.39,-.127,.053,.236,.039,-sign*.62,.43);
    patch(chest,orange,sign*.09,.208,-.142,.049,.254,.033,sign*.57,-.28);
    patch(chest,navy,sign*.137,.144,-.138,.073,.047,.04,sign*.57);
    patch(chest,gold,sign*.137,.144,-.16,.046,.022,.01,sign*.57);
    patch(pack,ivory,sign*.048,.087,0,.128,.025,.01,-sign*.55);
    patch(pack,ivory,sign*.048,.149,0,.128,.025,.01,-sign*.55);
  }

  // Wraparound visor with a reflected turquoise horizon.
  shape(head,ivory,[[-.01,.115,.118],[.035,.174,.164],[.139,.198,.195],
    [.224,.184,.183],[.282,.133,.142],[.312,.069,.08],[.318,.027,.032]],{n:24});
  shape(head,navy,[[.016,.134,.11,-.068],[.074,.184,.159,-.057],
    [.169,.199,.172,-.055],[.224,.181,.158,-.054],[.239,.147,.122,-.063]],{round:.84,n:24});
  shape(visor,0x0a192d,[[.04,.122,.12,-.073],[.068,.168,.162,-.065,0x165564],
    [.109,.185,.174,-.061],[.148,.193,.178,-.059,0x123753],
    [.179,.19,.175,-.058,0x2688a6],[.21,.177,.161,-.059,0x6cdfe2],
    [.225,.143,.136,-.066,0x2a708a]],{round:.81,n:32});
  patch(visor,0xb6ffff,.064,.182,-.229,.058,.009,.007,.095,.3);
  patch(visor,ivory,.023,.178,-.234,.014,.009,.006,.095,.3);
  patch(head,teal,0,.094,.175,.202,.086,.038);
  patch(head,orange,0,.094,.196,.087,.026,.014);
  patch(head,orange,0,.306,.051,.071,.025,.141,0,.24);
  patch(head,orange,0,.265,.147,.071,.025,.101,0,.86);
  patch(head,orange,0,.18,.189,.071,.021,.105,0,1.44);

  const sides=[-1,1].map(sign=>{
    const side=sign<0?"Left ":"Right ";
    const arm=part(chest,side+"sleeve",sign*.256,.389), elbow=part(arm,side+"cuff",0,-.325),
      hand=part(elbow,side+"glove",0,-.284), leg=part(hips,side+"trouser",sign*.108),
      shin=part(leg,side+"gaiter",0,-.43), foot=part(shin,side+"boot",0,-.43),
      foil=part(chest,side+"stabilizer",sign*.16,.36,.214);
    const ear={x:sign*.188,y:.123,z:.012,roll:-sign*Math.PI/2,n:16};
    shape(head,rubber,[[-.024,.086,.086],[.014,.087,.087],[.027,.078,.078]],ear);
    shape(head,ivory,[[.025,.071,.071],[.046,.069,.069],[.056,.057,.057]],ear);
    shape(head,orange,[[.055,.039,.039],[.059,.035,.035]],ear);
    shape(foil,ivory,[[-.315,.018,.066,.012,orange],[-.274,.024,.081,0,gold],
      [-.26,.024,.082],[-.09,.035,.095],[.027,.046,.078],[.065,.031,.048]],{round:.55});
    patch(foil,teal,0,-.144,.081,.045,.171,.021);
    shape(arm,teal,[[-.369,.066,.063],[-.318,.083,.086],[-.216,.087,.092],
      [-.074,.107,.11],[.015,.109,.115],[.061,.081,.089],[.083,.041,.045]]);
    shape(arm,ivory,[[-.118,.106,.11],[-.05,.118,.121],[.017,.113,.117],[.067,.085,.092],[.091,.039,.048]]);
    shape(arm,orange,[[-.183,.098,.104],[-.14,.103,.108]]);
    shape(elbow,navy,[[-.298,.058,.061],[-.154,.08,.085],[-.068,.085,.091],[.026,.069,.067]]);
    shape(elbow,ivory,[[-.222,.075,.078],[-.103,.09,.094],[-.066,.084,.089]]);
    shape(elbow,orange,[[-.265,.072,.074],[-.229,.074,.076]]);
    shape(hand,rubber,[[-.169,.032,.045],[-.142,.047,.066],[-.068,.053,.076],[.012,.044,.056]],{round:.7});
    patch(hand,teal,sign*.043,-.073,0,.03,.094,.116);
    patch(hand,navy,-sign*.034,-.071,-.059,.051,.101,.059,sign*.34);
    shape(leg,navy,[[-.491,.07,.071],[-.398,.09,.094],[-.293,.107,.111],[-.134,.119,.124],[-.018,.115,.123],[.05,.082,.087]]);
    patch(leg,teal,sign*.088,-.21,0,.082,.185,.182);
    patch(leg,mist,sign*.094,-.158,0,.086,.031,.186);
    shape(shin,teal,[[-.433,.072,.081],[-.317,.083,.092],[-.138,.096,.11,.014],[-.043,.09,.1],[.048,.074,.079]]);
    patch(shin,navy,0,-.03,-.083,.145,.158,.072);
    shape(shin,ivory,[[-.425,.086,.104],[-.262,.09,.105],[-.193,.099,.113,.009]]);
    shape(shin,orange,[[-.209,.1,.118,.009],[-.17,.102,.12,.012]]);
    shape(foot,rubber,[[-.125,.087,.14,-.053],[-.113,.098,.154,-.053],[-.073,.097,.155,-.053]],{round:.5});
    shape(foot,ivory,[[-.08,.099,.156,-.053],[-.038,.097,.153,-.053],
      [-.014,.092,.142,-.048],[.045,.081,.095],[.083,.08,.085]],{round:.61});
    patch(foot,teal,0,-.031,.098,.124,.077,.02);
    return {sign,arm,elbow,hand,leg,shin,foot,foil};
  });
  for(const [mesh,{points,colors,indices}] of batches) {
    const geometry=mesh.geometry;
    geometry.setAttribute("position",new T.Float32BufferAttribute(points,3));
    geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
  }
  batches.clear();

  // The same meshes can draw both actors in a frame. Keep the visor and
  // grips independent, with contrasting webbing over the jacket fabric.
  const dyes={plate:new T.Color(ivory),trim:new T.Color(teal),webbing:new T.Color(orange)};
  const sample=new T.Color();
  function dye(key,rgb,fallback) {
    if(rgb)sample.setRGB(...rgb);else sample.setHex(fallback);
    if(dyes[key].equals(sample))return;
    dyes[key].copy(sample);
    for(const swatch of swatches) {
      if(swatch.key!==key)continue;
      const {mesh,first,n}=swatch, color=mesh.geometry.attributes.color;
      for(let i=first;i<first+n;i++)color.setXYZ(i,sample.r,sample.g,sample.b);
      color.needsUpdate=true;
    }
  }
  const tracks=new Map(), stand=[.13,.34,.2,.2,.05,.05,.16,.16,-.03,.13,.035,.06,-.2];
  const radiansPerMeter=4.95;
  const point=(mesh,x,y,z)=>new T.Vector3(x,y,z).applyMatrix4(mesh.matrixWorld);
  const alongHand=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2);
  function pose(name,profile,options={}) {
    const {track=name,stance=stand,t=0,yaw=0,pitch=0,thrust=0,power=1,surge=0,
      inspection=0,deploy=1,aim=0,combat}=options;
    const travel=options.travel||{}, harbor=track==="harbor";
    const {forward=0,lateral=0,vertical=0,turn=0,look=0,brake=0,landing=0}=travel;
    const air=options.air??travel.air??(thrust>0), time=t*.001;
    let state=tracks.get(track);
    if(!state || time<state.time || time-state.time>.35) {
      state={time,air,step:0,launch:-1,touch:-1};
      tracks.set(track,state);
    }
    if(air!==state.air) {
      if(air)state.launch=time;
      else state.touch=time;
    }
    const speed=Math.hypot(forward,lateral);
    if(!air)state.step+=(time-state.time)*speed*radiansPerMeter;
    state.time=time;
    state.air=air;

    const breath=Math.sin(time*2.22), lift=air?Math.sin(Math.PI*clamp((time-state.launch)/.52,0,1)):0;
    const flying=air?smoothstep(time-state.launch,0,.23):0;
    const impact=air?0:Math.max(landing*(harbor?1:0),.65*(1-smoothstep(time-state.touch,0,.34)));
    const flare=air?brake:0, bank=air?clamp(travel.bank??0,-1,1):0;
    const glide=combat?0:flying*smoothstep(forward,2,22)*(1-.87*flare);
    const walk=air||combat?0:smoothstep(speed,.02,1.35);
    const cycle=Math.sin(state.step), stride=walk*cycle, transfer=walk*Math.cos(state.step);
    const stepDistance=walk*Math.asin(cycle)/radiansPerMeter;
    const {kick=0,block=false,cross=false,upper=false,hit=false,ko=0}=combat||{};
    const lead=yaw>0?-1:1;
    // Stage calls supply the display angle in canvas space. In the harbor
    // the heading is instead the world heading, looking down -Z at zero.
    root.visible=true;
    dye("plate",profile?.plate,ivory);
    dye("trim",profile?.trim,teal);
    dye("webbing",null,dyes.trim.r>.5?navy:orange);
    root.rotation.set(pitch,harbor?(travel.yaw??Math.PI+yaw):Math.PI+yaw,0);
    const climb=clamp(travel.pitch??Math.atan2(vertical,Math.max(1,forward)),-.85,.85);
    // Apply bank about the travel direction even when the torso is horizontal.
    body.rotation.set(glide*(-1.39+climb)+flying*(.13*flare-.08)-.1*lift,0,bank*.82,"ZXY");
    const bend=Math.min(1,(stance[5]+stance[7])*.53);
    const hipHeight=.014-.115*impact-.086*bend*bend-.072*walk+.032*transfer*transfer;
    body.position.set(-.034*transfer,lerp(hipHeight,.012+.018*breath*(1-glide),flying),0);
    chest.position.y=.087+.006*breath;
    chest.rotation.set(-stance[8]*(1-glide)-.13*walk-.26*impact+.16*glide+.27*kick+(hit?.32:0),
      stance[9]*(1-glide)*(1-aim)+.18*stride+.025*breath-.17*inspection+lead*(aim*(cross?-.5:.15)-.34*kick),
      stance[10]+.04*transfer-.08*bank);
    head.rotation.set(-stance[11]*(1-glide)+1.02*glide+.075*walk+.032*breath-.18*kick,
      clamp(stance[12]+.56*look+.11*turn-.15*stride+.06*Math.sin(1.23*time),-.9,.9),-.34*bank);

    for(const {sign,leg,shin,foot,arm,elbow,hand,foil} of sides) {
      const k=sign>0?0:2;
      // The supporting foot travels backwards at walking speed. Solve the two
      // equal leg segments to that ankle, cancelling shin tilt at the sole.
      const sweep=sign*stepDistance;
      const advance=sweep*forward/(speed||1)+.21*sign*(combat?.stride||0);
      const across=sign*(.024+.44*stance[k+4])+sweep*.21*lateral/(speed||1)+.034*transfer;
      const height=hipHeight+.835-.14*Math.max(0,sign*transfer)**2;
      const roll=Math.atan2(across,height);
      const knee=2*Math.acos(clamp(Math.hypot(height,across,advance)/.86,0,1));
      const swing=knee/2+Math.atan2(advance,Math.hypot(height,across));
      const extend=sign===lead?kick:0;
      const tuck=lerp(stance[k+5]+(sign<0?.69:.17),sign<0?.29:.12,glide)+.32*lift+.37*flare;
      leg.rotation.set(lerp(lerp(swing,.61*tuck-.13*glide+.41*flare,flying),1.56,extend),0,
        lerp(roll,sign*(.09+.35*stance[k+4]-.04*glide)+.12*bank,flying),"ZXY");
      shin.rotation.x=-lerp(knee,tuck,flying)*(1-extend);
      foot.rotation.set(lerp(knee-swing,.39*tuck+.13*glide,flying)*(1-extend),0,-roll*(1-flying));

      const reach=sign===(cross?-lead:lead)?aim:0;
      const spread=stance[k]+.066+.02*breath+flying*(.33-.28*glide+.54*flare+.28*Math.abs(bank))+.26*lift;
      const swingArm=-.11-.51*stride*sign-.33*flying-.16*impact+(block?.64:hit?-.31:combat?.26:0);
      arm.rotation.set(lerp(swingArm,upper?1.13:1.51,reach),sign*.09,
        sign*lerp(spread+.15*inspection,.12,reach)*(1-.7*ko),"ZXY");
      elbow.rotation.x=lerp(stance[k+1]+.13*walk+.23*impact+inspection*(sign>0?.92:.53),upper?1.18:.16,reach)*(1-.8*ko);
      hand.rotation.z=sign*(flying*(1.02+.32*glide)*(1-reach)+.24*inspection);
      foil.rotation.z=sign*(.07+deploy*(.2*inspection+.74*flying+.47*glide+.28*flare+.19*lift));
    }
    const intensity=power*(.67+.06*breath+surge*1.6+.25*thrust+.52*lift);
    beacon.emissive.setRGB(...(profile?.light||[.35,.94,1]));
    beacon.emissiveIntensity=intensity*2.2;
    root.updateWorldMatrix(true,true);
    const center=point(latch,0,0,-.013);
    const frame=new T.Matrix4().makeRotationFromQuaternion(root.getWorldQuaternion(new T.Quaternion()).invert());
    frame.multiply(new T.Matrix4().makeTranslation(-center.x,-center.y,-center.z));
    const feet=[],hands=[],axes=[],palms=harbor?[]:null;
    for(const {foot,hand,sign} of sides) {
      feet.push({sole:point(foot,0,-.125,-.035),tip:point(foot,0,-.675,-.035)});
      hands.push(point(hand,0,-.086,0));
      axes.push(hand.getWorldQuaternion(new T.Quaternion()).multiply(alongHand));
      if(harbor)palms.push({palm:point(hand,-sign*.052,-.08,0),tip:point(hand,-sign*.602,-.08,0)});
    }
    return {core:{center,intensity},feet,palms,hands,axes,frame};
  }
  function hide(){root.visible=false;}
  function dispose() {
    hide();
    root.removeFromParent();
    root.traverse(mesh=>mesh.geometry?.dispose());
    root.clear();
    swatches.length=0;
    tracks.clear();
    cloth.dispose();glass.dispose();beacon.dispose();
  }
  return {root,pose,hide,dispose};
}
