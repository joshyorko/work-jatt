import * as T from "./three.module.min.js";
import {randomSource} from "./harbor.js";

const air=`
  uniform sampler2D panorama;
  uniform sampler2D stone;
  uniform sampler2D asphalt;
  uniform sampler2D shadows;
  uniform vec3 origin;
  const vec3 sun=vec3(.357,.151,-.9218);
  vec3 sky(vec3 d){
    vec2 uv=vec2(.8+atan(d.z,d.x)*.159155,.5+asin(clamp(d.y,-1.,1.))*.31831);
    vec3 c=textureLod(panorama,uv,0.).rgb;
    float glint=max(dot(d,sun),0.);
    c*=mix(vec3(1.06,.97,.90),vec3(.50,.73,.94),smoothstep(.1,.7,d.y));
    c+=vec3(1.,.66,.24)*(.24*pow(glint,52.)+1.3*pow(glint,1200.));
    return c;
  }
  vec3 haze(vec3 c,vec3 p) {
    vec3 v=p-cameraPosition;
    float dist=length(v);
    float k=1.-exp(-pow(dist*.00101,1.56));
    vec3 mist=mix(vec3(.24,.278,.392),vec3(.96,.53,.28),pow(max(0.,dot(normalize(v),sun)),8.)*.94);
    return mix(c,mist,k);
  }
  float sunlight(vec3 here){
    vec3 p=here+origin;
    vec2 uv=(p.xy+p.z*sun.xy/(-sun.z)+vec2(1520.,234.))/vec2(3040.,570.);
    float nearest=texture2D(shadows,clamp(uv,0.,1.)).r*2550.-1275.;
    return 1.-smoothstep(1.6,6.,p.z-nearest);
  }
  float hash(vec2 p){
    vec3 v=fract(p.xyx*vec3(.1021,.1031,.0973));
    v+=dot(v,v.yzx+31.32);
    return fract((v.x+v.y)*v.z);
  }
`;

function shadowMap(world) {
  const w=2048,h=512,depth=new Uint8Array(w*h).fill(255);
  for(const b of world.solids) {
    const near=b.z-b.d/2;
    const far=b.z+b.d/2;
    const low=Math.ceil((b.bottom+near*.164+234)*h/570);
    const high=Math.floor((b.top+far*.164+234)*h/570);
    for(let y=low;y<=high;y++){
      const z=Math.max(near,(y*570/h-234-b.top)/.164);
      const left=Math.ceil((b.x-b.w*.5+z*.387+1520)*w/3040);
      const right=Math.floor((b.x+b.w*.5+far*.387+1520)*w/3040);
      for(let x=left;x<=right;x++){
        const front=Math.max(z,(x*3040/w-1520-b.x-b.w*.5)/.387);
        const i=y*w+x;
        depth[i]=Math.min(depth[i],Math.ceil((front+1275)/10));
      }
    }
  }
  const map=new T.DataTexture(depth,w,h,T.RedFormat);
  map.minFilter=map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}
const staticVertex=`
  varying vec3 p,n;
  void main(){
    n=normal;
    p=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`;

function skyline(uniforms) {
  return new T.ShaderMaterial({
    uniforms,
    vertexShader:`
      varying vec3 p,n,local,dim;
      varying float style;
      void main(){
        dim=vec3(instanceMatrix[0][0],instanceMatrix[1][1],instanceMatrix[2][2]);
        style=instanceColor.r;
        n=normal;
        local=position*dim;
        p=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:air+`
      varying vec3 p,n,local,dim;
      varying float style;
      void main(){
        vec3 N=normalize(n), ray=normalize(p-cameraPosition);
        vec3 absP=p+origin;
        float shade=sunlight(p);
        float lit=max(0.,dot(N,sun))*shade,roof=step(.7,N.y);
        float depth=dim.y*.5-local.y;
        vec2 xy=vec2(abs(n.x)>.5?local.z:local.x,depth);
        float width=abs(n.x)>.5?dim.z:dim.x;
        vec2 grid=xy/vec2(1.26+style*1.16,3.55);
        vec2 cell=floor(grid),edge=min(fract(grid),1.-fract(grid));
        vec2 filterWidth=clamp(fwidth(grid),.0001,.45);
        float tint=hash(cell+style);
        vec2 glass=smoothstep(vec2(.022,.095),vec2(.044,.132)+filterWidth*.32,edge);
        float mullion=glass.x*glass.y;
        float blinds=hash(vec2(floor(grid.x/3.),cell.y)+style*46.);
        vec3 reflection=reflect(ray,N);
        float down=reflection.y;
        reflection.y=abs(reflection.y)+.019*tint;
        vec3 mirror=sky(normalize(reflection));
        vec3 concrete=mix(vec3(.075,.079,.108),vec3(.45,.345,.29),style);
        vec3 c=concrete*(.34+.91*lit);
        vec3 pane=mix(vec3(.009,.022,.031),vec3(.02,.032,.052),style);
        pane+=mirror*(.10+.3*lit+.035*shade+.065*tint+.2*pow(1.-abs(dot(ray,N)),3.))*(.43+.57*smoothstep(-.18,.19,down));
        float interior=step(.72,blinds)*(.072+.48*tint);
        interior*=mix(.48,1.,step(.31,fract(grid.y-ray.y*.45)));
        pane+=mix(vec3(1.,.54,.19),vec3(.62,.85,1.),step(.83,tint))*interior;
        float trim=step(width*.5-.45,abs(xy.x));
        float rib=step(.78,style)*step(.82,fract(grid.x*.33));
        float belt=step(.93,fract(grid.y*.2))*step(style,.42);
        c=mix(c,pane,mullion*(1.-max(rib,trim))*(1.-belt));
        c*=.34+.66*smoothstep(0.,95.,absP.y);
        c+=vec3(.89,.57,.29)*step(.47,style)*step(depth,.39);
        vec2 panel=abs(fract(absP.xz/2.1)-.5);
        vec3 top=texture2D(asphalt,absP.xz*.064).rgb*vec3(.61,.69,.81)*(.33+.67*shade);
        top+=vec3(.07)*(.72+.32*hash(floor(absP.xz/2.1)))*(.33+.67*shade);
        top+=vec3(.032)*step(.484,max(panel.x,panel.y));
        c=mix(c,top,roof);
        gl_FragColor=vec4(haze(c,p),1.);
        #include <colorspace_fragment>
      }`
  });
}

function mountainBelt(uniforms,{width,segments,heights}){
  const geo=new T.PlaneGeometry(width,width,segments,segments);
  geo.rotateX(-Math.PI/2);
  const at=geo.attributes.position;
  for(let i=0;i<at.count;i++)at.setY(i,heights[i]);
  geo.computeVertexNormals();
  return new T.Mesh(geo,new T.ShaderMaterial({uniforms,vertexShader:staticVertex,fragmentShader:air+`
    varying vec3 p,n;
    void main(){
      vec3 v=p+origin;
      vec3 N=normalize(n);
      vec3 weight=abs(N);
      weight/=dot(weight,vec3(1.));
      vec3 rock=weight.x*texture2D(stone,v.zy*.0037).rgb
               +weight.y*texture2D(stone,v.xz*.0037).rgb
               +weight.z*texture2D(stone,v.xy*.0037).rgb;
      float relief=.32+1.7*texture2D(stone,(v.xz+v.y*.38)*.016).r;
      float h=smoothstep(26.,211.,v.y+120.*rock.r);
      vec3 face=mix(vec3(.02,.052,.043),vec3(.12,.097,.091),h);
      vec3 light=vec3(.38,.49,.65)+vec3(1.72,1.03,.63)*max(0.,dot(N,sun));
      vec3 c=(face+rock*.48)*light*relief;
      c+=vec3(.41,.39,.38)*smoothstep(155.,263.,v.y+rock.r*76.)*max(0.,N.y-.32);
      gl_FragColor=vec4(haze(c,p*.285),1.);
      #include <colorspace_fragment>
    }`}));
}

function sea(uniforms){
  const geo=new T.PlaneGeometry(18000,18000);
  geo.rotateX(-Math.PI/2);
  return new T.Mesh(geo,new T.ShaderMaterial({
    uniforms,vertexShader:staticVertex,
    fragmentShader:air+`
      uniform float clock;
      uniform sampler2D reflected,grain;
      uniform vec2 resolution;
      varying vec3 p;
      void main(){
        vec2 uv=gl_FragCoord.xy/resolution;
        uv.y=1.-uv.y;
        vec3 ray=normalize(p-cameraPosition);
        vec2 s=p.xz+origin.xz;
        float dist=distance(cameraPosition,p);
        vec2 ripple=texture2D(grain,s*.005*vec2(.91,2.71)+vec2(clock*.008,0.)).rg-.5;
        ripple+=texture2D(grain,s*.013+vec2(0.,clock*.021)).rg-.5;
        ripple+=texture2D(grain,s*.0012+clock*.002).rg-.5;
        float wave=.5+.5*sin(6.7*length(p.xz)+ripple.x*1.2+clock*-9.);
        float wash=exp(-length(p.xz)*.42-max(0.,origin.y-1.)*.42);
        ripple+=wave*wash;
        vec3 normal=normalize(vec3(ripple.x*.16,1.,ripple.y*.15));
        vec3 r=reflect(ray,normal);
        vec2 delta=ripple*vec2(.008,.046)*min(1.,32./max(1.,dist)+.37);
        vec3 view=texture2D(reflected,clamp(uv+delta,.001,.999)).rgb;
        float grazing=pow(clamp(1.+ray.y,0.,1.),3.);
        vec3 deep=mix(vec3(.012,.054,.078),vec3(.029,.126,.15),.45+.45*ripple.x);
        vec3 c=mix(deep,view,.19+.62*grazing);
        c+=vec3(1.,.58,.21)*pow(max(0.,dot(r,sun)),370.)*.63*sunlight(p);
        c+=vec3(.46,.86,.99)*wash*(.32+wave*wave*.47+.13*ripple.x);
        gl_FragColor=vec4(mix(c,vec3(.49,.45,.54),smoothstep(900.,5200.,dist)),1.);
        #include <colorspace_fragment>
      }`
  }));
}

function streets(uniforms) {
  return new T.ShaderMaterial({
    uniforms,
    vertexShader:`
      varying vec3 p;
      varying vec2 local;
      void main(){
        local=position.xz*117.;
        p=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:air+`
      varying vec3 p;
      varying vec2 local;
      void main(){
        vec2 city=p.xz+origin.xz;
        vec2 road=58.5-abs(local);
        float d=min(road.x,road.y);
        float end=max(road.x,road.y);
        float along=road.x<road.y?city.y:city.x;
        float wear=texture2D(asphalt,city*.041).r;
        float light=sunlight(p);
        vec3 c=vec3(.026,.033,.039)+vec3(.24,.27,.31)*wear;
        float yellow=(1.-smoothstep(.08,.161,abs(d-.28)))*step(8.,end);
        float divider=(1.-smoothstep(.03,.115,abs(d-3.2)))*step(.43,fract(along*.14))*step(9.,end);
        float crossing=step(6.5,end)*step(end,8.1)*step(.37,fract(d*1.26))*step(d,5.5);
        c+=vec3(.81,.48,.11)*yellow+vec3(.52,.56,.57)*(crossing+divider);
        vec3 paving=vec3(.18,.179,.19)*(.85+.26*hash(floor(city/1.6))+.39*wear);
        c=mix(c,paving,step(6.,d));
        c+=vec3(.54,.34,.17)*exp(-abs(d-6.)*9.);
        c*=vec3(.33,.43,.65)+light*vec3(.72,.51,.23);
        gl_FragColor=vec4(haze(c,p),1.);
        #include <colorspace_fragment>
      }`
  });
}

function architecture(city,world,uniforms) {
  const rng=randomSource(1341),solids=[],glass=[],green=[],beacons=[],roads=[];
  const matrix=new T.Matrix4(),scale=new T.Vector3(),q=new T.Quaternion(),axis=new T.Vector3(0,1,0);
  const point=new T.Vector3(),delta=new T.Vector3();
  function box(x,y,z,w,h,d,color,batch=solids) {
    batch.push([matrix.makeScale(w,h,d).setPosition(x,y,z).clone(),color]);
  }
  function span(a,b,width,depth,color){
    point.addVectors(a,b).multiplyScalar(.5);
    delta.subVectors(b,a);
    scale.set(width,delta.length(),depth);
    q.setFromUnitVectors(axis,delta.normalize());
    solids.push([matrix.compose(point,q,scale).clone(),color]);
  }
  function glow(x,y,z,w,h,d,color=0xffc379) {
    box(x,y,z,w,h,d,color,beacons);
  }
  const slate=0x455163,pearl=0xb8c5c7,blue=0x5ee7ff;
  for(const {x,z,w,d,bottom,top,kind,style} of world.solids){
    const h=top-bottom,y=bottom+h*.5;
    if(kind==="glass"){
      box(x,y,z,w,h,d,new T.Color(style,0,0),glass);
      box(x,top-.68,z,w+.49,1.25,d+.49,slate);
      if(x===0 && top===103){
        for(const side of [-1,1]){
          for(const sign of [-1,1]){
            for(let i=0;i<3;i++){
              const a=new T.Vector3(side*(27-i*3),20,z+sign*20.3);
              const b=new T.Vector3(side*(18-i*2),103,z+sign*20.3);
              span(a,b,1.4,.6,i===1?0x655348:pearl);
            }
            glow(side*22.72,63,z+sign*19,.66,78,.22,blue);
          }
        }
        for(let i=0;i<6;i++)glow(0,94+i*1.25,z,46.16,.14,40.16,0xffc489);
      }
      if(h>52) {
        for(const sign of [-1,1]){
          for(const back of [-1,1])
            box(x+sign*(w/2-.46),y,z+back*(d/2-.46),1.07,h,1.07,style>.51?pearl:0x263346);
          if(style>.7)glow(x+sign*w*.48,y,z+d*.5+.26,.17,h,.08,0xf8d29a);
        }
        if(style>.63)glow(x,top-.53,z,w+.66,.29,d+.66);
      }
      const pad=world.pads.some(p=>p.x===x && p.z===z && p.y===top);
      if(!pad && top>100&&style>.45)glow(x+w*.46,top+.33,z+d*.44,.55,.72,.55,0xff4034);
      if(!pad && h<67 && style<.51 && w<43){
        for(let i=-1;i<=1;i++) {
          box(x+w*.24,top+.39,z+3.3*i,4.2,.83,2.74,0x798083);
          box(x+w*.24,top+.82,z+3.3*i,3.41,.12,2.06,0x24323c);
        }
        box(x-w*.34,top+.09,z,1.29,.2,d*.63,0x919296);
      }
    } else if(kind==="lounge" || kind==="console"){
      box(x,y,z,w,h,d,0x233448);
      glow(x,top-.12,z,w+.04,.07,d+.04,blue);
      if(kind==="console"){
        box(x,bottom+.14,z,w+.04,.18,d+.04,slate);
        for(const side of [-1,1]){
          box(x+side*(w/2-.08),y,z,.18,h+.01,d+.04,pearl);
          glow(x+side*(w/2-.08),top-.22,z+d/2+.025,.085,.21,.018);
        }
        for(let i=-1;i<=1;i++){
          glow(x+i*1.25,top+.012,z,1.1,.02,.68,i?0x3d9acc:blue);
          for(let j=0;j<4;j++)glow(x+i*1.25,y+j*.1,z+d/2,.8-j*.14,.025,.02,blue);
        }
      }else if(w<1){
        // Frame the opening without putting a support in the console sightline.
        const front=z+d/2;
        box(x,y,front,w,.93*h,.06,pearl);
        box(x,y,front+.033,.19,.93*h,.016,slate);
        glow(x,y+.42,front+.045,.035,2.78,.012,blue);
        for(const side of [-1,1]){
          for(let j=0;j<5;j++){
            const panelZ=z-4+j*2;
            box(x+side*(w/2+.01),y,panelZ,.02,h-.72,1.94,j%2?slate:0x344355);
            glow(x+side*(w/2+.025),bottom+.24,panelZ,.012,.032,1.86);
          }
        }
      }else if(d>1){
        box(x,y+.06,z,w+.08,.28,d+.08,pearl);
        for(const side of [-1,1]){
          const edge=x+side*(w/2-.92);
          box(edge,bottom,z,1.8,.045,d,slate);
          glow(edge,bottom-.03,z,.055,.02,d-.6);
          for(let j=0;j<7;j++)box(edge+side*(j-3)*.19,y,z+d/2+.06,.084,.37,.05,slate);
        }
      }
    } else if(kind==="roof"){
      box(x,y,z,w,h,d,slate);
      for(let k=0;k<3;k++)box(x,top-.73-k*.42,z,w+.14,.18,d+.14,pearl);
      if(style>.6) {
        box(x,top+6.5,z,.26,13,.26,pearl);
        glow(x,top+13,z,.47,.56,.47,0xff4829);
      }
    } else if(kind==="land"){
      const park=style===3;
      box(x,y,z,w,h,d,0x414956);
      box(x,top-.68,z,w+.3,.8,d+.3,0x9c9895);
      if(w===117)box(x,top+.032,z,w,1,d,pearl,roads);
      if(park)box(x,top+.02,z,w-18,.05,d-18,0x3e6650);
      for(const side of [-1,1]){
        if(w===117) {
          for(let k=-1;k<=1;k++){
            const px=x+side*51,pz=z+35*k;
            box(px,top+2.9,pz,.14,5.8,.14,slate);
            glow(px+side*.45,top+5.82,pz,1.3,.24,.37);
          }
        }else glow(x+side*(w/2),top-.2,z,.32,.23,d-3,0xffb474);
        const count=park?24:4;
        for(let i=0;i<count;i++){
          const dx=side*(park?rng()*46:47),dz=(rng()-.5)*94,r=1.7+rng()*2.5;
          box(x+dx,top+2,z+dz,.34,4,.34,0x3c322f);
          box(x+dx,top+3+r*.43,z+dz,r,r*(.93+rng()),r,rng()<.5?0x283a31:0x456245,green);
          for(const i of [-1,1])box(x+dx+i*r*.57,top+2.8+r*.45,z+dz+i*.7,r*.69,r*.71,r*.73,0x355443,green);
        }
      }
    } else if(kind==="deck"){
      box(x,y,z,w,h,d,0x344355);
      box(x,top-.75,z,w+.12,.26,d+.12,0x7795aa);
      glow(x,top-.95,z,w+.15,.12,d+.15,blue);
      for(const side of [-1,1])for(let i=0;i<7;i++){
        const end=new T.Vector3(x+side*22,top-13,z-19+i*6);
        span(end,new T.Vector3(x+side*26,top-2,z-19+i*6),.47,1.3,pearl);
      }
    } else box(x,y,z,w,h,d,kind==="bridge"?slate:0xb06547);
  }
  for(const {z,h,span:width} of world.bridges) {
    for(const side of [-1,1]){
      const offset=z+side*8.15;
      box(0,h+.32,offset,1290,.68,.38,pearl);
      glow(0,h+.77,offset,1290,.14,.26);
      for(let i=-17;i<=17;i++){
        box(i*36,h+2.9,offset,.13,5.8,.13,pearl);
        glow(i*36,h+5.86,offset,.68,.28,.56);
      }
      let prev=null;
      for(let i=-40;i<=40;i++) {
        const u=i/20;
        const height=Math.abs(u)<=1?11+55*u*u:66*(2-Math.abs(u))**2;
        const pt=new T.Vector3(u*width/2,h+Math.max(.4,height),offset);
        if(prev)span(prev,pt,.69,.69,0xb85f3b);
        if(i%2===0&&height>1){
          box(pt.x,h+height*.5,offset,.17,height,.17,0xc6ad8d);
          glow(pt.x,pt.y+.34,offset,.55,.43,.55);
        }
        prev=pt;
      }
    }
  }

  const blocks=world.lots.filter(l=>l.style===1);
  for(const {x,z} of blocks) {
    const dir=rng()<.5?-1:1;
    for(let i=0;i<4;i++){
      const stop=dir*(12+i*7+rng()*2),lane=dir*(i<2?1.55:4.6),c=[0xb5afad,0x753a22,0x364466,0x28283c][i];
      const cx=x+stop,cz=z-58.5+lane;
      box(cx,3.62,cz,4.28,1.15,1.81,c);
      box(cx-.22*dir,4.4,cz,2.51,.58,1.6,0x394350);
      glow(cx+dir*2.14,3.7,cz,.13,.18,1.64,0xffefd6);
    }
  }

  const cube=new T.BoxGeometry();
  function batch(list,geometry,material) {
    const mesh=new T.InstancedMesh(geometry,material,list.length);
    list.forEach(([matrix,color],i)=>{
      mesh.setMatrixAt(i,matrix);
      mesh.setColorAt(i,color.isColor?color:new T.Color(color));
    });
    city.add(mesh);
    return mesh;
  }
  batch(glass,cube,skyline(uniforms));
  batch(roads,new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),streets(uniforms));
  const diffuse=new T.ShaderMaterial({uniforms,vertexShader:`
    varying vec3 p,tint,n;
    void main(){
      p=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      n=normalize(mat3(instanceMatrix)*normal);
      tint=instanceColor;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader:air+`
      varying vec3 p,tint,n;
      void main(){
        float fx=.94+.06*hash(floor((p.xz+origin.xz)*5.));
        vec3 c=tint*fx*(vec3(.35,.42,.6)*(.7+.3*n.y)+vec3(1.09,.69,.40)*max(0.,dot(sun,n))*sunlight(p));
        gl_FragColor=vec4(haze(c,p),1.);
        #include <colorspace_fragment>
      }`});
  batch(solids,cube,diffuse);
  batch(green,new T.IcosahedronGeometry(1,0),diffuse);
  batch(beacons,cube,new T.MeshBasicMaterial({toneMapped:false}));
  const cars=[],lamps=[];
  const traffic=Array.from({length:100},(_,i)=>{
    const bridge=world.bridges[i%2],dir=(i%4<2?-1:1);
    const z=bridge.z+dir*(i%8<4?2.08:5.54);
    const y=bridge.h+.72;
    const length=3.5+rng()*2.5;
    box(0,y,z,length,1.48,1.92,[0x252c3d,0x8d9eb3,0xb56744,0xd0c5af][i%4],cars);
    box(0,y,z,.32,.36,1.85,dir===1?0xff693a:0xffecb2,lamps);
    return {x:rng()*1200,dir,length,speed:14+rng()*10};
  });
  const bodies=batch(cars,cube,diffuse);
  const lights=batch(lamps,cube,new T.MeshBasicMaterial({toneMapped:false}));
  bodies.frustumCulled=lights.frustumCulled=false;
  return time=>{
    traffic.forEach(({x,speed,dir,length},i)=>{
      const dx=((x+time*speed)%1240-620)*dir;
      bodies.instanceMatrix.array[i*16+12]=dx;
      lights.instanceMatrix.array[i*16+12]=dx-dir*length*.5;
    });
    bodies.instanceMatrix.needsUpdate=lights.instanceMatrix.needsUpdate=true;
  };
}

function infinityStation(city,hall){
  const base=new T.Group();base.position.set(5,106,266);city.add(base);
  const dark=new T.MeshStandardMaterial({color:0x24394d,metalness:.6,roughness:.32});
  const rim=new T.MeshStandardMaterial({color:0xb2c9cd,metalness:.4,roughness:.3});
  const mint=new T.MeshBasicMaterial({color:0x5ffff3,toneMapped:false});
  const slab=(x,y,z,w,h,d,material)=>{
    const panel=new T.Mesh(new T.BoxGeometry(w,h,d),material);base.add(panel);panel.position.set(x,y,z);return panel;
  };
  if(!hall)slab(0,1.23,0,1.62,2.46,.45,dark);
  for(const sign of [-1,1]){
    if(hall){slab(sign*.53,.038,3.9,.034,.012,3.1,mint);continue;}
    slab(sign*.76,1.3,.23,.11,2.49,.12,rim);
    slab(sign*.65,1.3,.235,.022,1.48,.026,mint);
    const ring=new T.Mesh(new T.TorusGeometry(.245,.029,8,36),mint);
    ring.position.set(sign*.22,1.53,.26);base.add(ring);
    slab(sign*.53,.038,2.9,.034,.012,5.1,mint);
  }
  const card=new OffscreenCanvas(768,132),ctx=card.getContext('2d');
  ctx.fillStyle='#072633';ctx.fillRect(0,0,768,132);ctx.fillStyle='#b6fff8';ctx.font='bold 88px system-ui';ctx.textAlign='center';ctx.fillText('INFINITY',384,97);
  const map=new T.CanvasTexture(card);map.colorSpace=T.SRGBColorSpace;
  const sign=new T.Mesh(new T.PlaneGeometry(1.4,.24),new T.MeshBasicMaterial({map,toneMapped:false}));
  if(hall){sign.position.set(.1,3.91,3.58);sign.scale.setScalar(1.9);}
  else sign.position.set(0,2.23,.25);
  base.add(sign);
  for(let i=0;i<6;i++)for(const side of [-1,1]){
    slab(-4.5+i*.82+side*.14,.046,8.9-i*.79+side*.13,.34,.012,.076,mint).rotation.y=side>0?-1.48:0;
  }
}

function landmarks(city,pads) {
  const face=new T.PlaneGeometry(1,1);
  for(const pad of pads){
    const label=typeof document==='undefined'?new OffscreenCanvas(1024,160):document.createElement("canvas");
    label.width=1024;label.height=160;
    const ctx=label.getContext("2d");
    ctx.fillStyle="#e5fcff";ctx.textAlign="center";ctx.font="italic 900 126px system-ui";
    ctx.letterSpacing="18px";
    ctx.fillText(pad.label,512,124);
    const texture=new T.CanvasTexture(label);
    texture.colorSpace=T.SRGBColorSpace;
    texture.anisotropy=4;
    const mat=new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,toneMapped:false});
    const type=new T.Mesh(face,mat);
    type.scale.set(6.9,1.08,1);
    type.rotation.x=-Math.PI/2;
    type.position.set(pad.x,pad.y+.04,pad.z-3.47);
    city.add(type);
    if(pad.label!=="YORKO")continue;
    const sign=new T.Mesh(face,mat);
    sign.position.set(0,86,pad.z-20.31);
    sign.rotation.y=Math.PI;
    sign.scale.set(30,4.69,1);
    city.add(sign);
    const hub=new T.Group();
    hub.position.set(0,64,pad.z-20.1);
    hub.scale.z=.07;
    for(const [radius,tube,color] of [[13.6,1.23,0x2a3443],[13.28,.46,0xb3d1db],[12.72,.16,0x81e9ff]]){
      const rim=new T.Mesh(new T.TorusGeometry(radius,tube,10,72),
        new T.MeshBasicMaterial({color,toneMapped:false}));
      hub.add(rim);
    }
    city.add(hub);
  }
}

function roof(uniforms,pad,light) {
  const size=pad.label==="YORKO"?46:34;
  const surface=new T.PlaneGeometry(size,size);
  surface.rotateX(-Math.PI/2);
  const deck=new T.Mesh(surface,new T.ShaderMaterial({
    uniforms:{...uniforms,padLight:{value:light}},vertexShader:staticVertex.replace("varying vec3 p,n;","varying vec3 p,n; varying vec2 deck;")
      .replace("n=normal;","n=normal;deck=position.xz;"),
    fragmentShader:air+`
      uniform sampler2D grain;
      uniform vec3 padLight;
      varying vec3 p;varying vec2 deck;
      void main(){
        float d=length(deck);
        float angle=atan(deck.y,deck.x);
        float wear=texture2D(grain,deck*.027).x;
        float cloud=texture2D(grain,deck*.0023).y;
        float tile=hash(floor(deck/2.));
        vec2 cell=abs(fract(deck/2.)-.5);
        float gaps=smoothstep(.491,.5,max(cell.x,cell.y));
        float bolt=1.-smoothstep(.007,.012,length(cell-.444));
        vec3 r=reflect(normalize(p-cameraPosition),vec3(0.,1.,0.));
        vec3 scuffs=texture2D(asphalt,deck*.052).rgb;
        vec3 c=vec3(.032,.044,.066)*(.64+.33*tile+.35*wear)+scuffs*.33+sky(r)*(.035+.15*cloud*cloud);
        c*=1.-.63*max(gaps,bolt);
        float edge=abs(d-5.6);
        float line=1.-smoothstep(.025,.057,edge);
        float bars=step(.68,fract(angle*15.279))*step(abs(d-5.23),.12);
        float crossline=step(abs(deck.x),.048)*step(6.,abs(deck.y))*step(.5,fract(deck.y*.5));
        c=mix(c,vec3(.70,.73,.72)*(.45+.46*wear),max(max(line,bars),crossline));
        c+=padLight*step(.045,fract(angle*1.91+.022))*(exp(-70.*edge)+.071*exp(-4.*edge));
        c+=vec3(.79,.32,.074)*step(abs(d-6.25),.054);
        gl_FragColor=vec4(haze(c,p),1.);
        #include <colorspace_fragment>
      }`
  }));
  deck.position.set(pad.x,pad.y+.022,pad.z);
  return deck;
}

export function waterfront(world,panorama,images) {
  const root=new T.Group(),city=new T.Group();
  const loader=images?{load:path=>{const texture=new T.Texture(images[path]);texture.needsUpdate=true;return texture;}}:new T.TextureLoader();
  function texture(map) {
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=4;
    return {value:map};
  }
  const random=randomSource(3320);
  const data=Uint8Array.from({length:256*256*4},()=>random()*255);
  const grain=new T.DataTexture(data,256,256);
  grain.wrapS=grain.wrapT=T.RepeatWrapping;
  grain.generateMipmaps=grain.needsUpdate=true;
  grain.magFilter=T.LinearFilter;
  grain.minFilter=T.LinearMipmapLinearFilter;
  const mirror=new T.PerspectiveCamera();
  const target=new T.WebGLRenderTarget(512,288);
  const origin=new T.Vector3();
  const sunset=new T.Texture(panorama);
  sunset.needsUpdate=true;
  const uniforms={origin:{value:origin},panorama:texture(sunset),grain:{value:grain},shadows:{value:shadowMap(world)},
    stone:texture(loader.load("/coast.webp")),asphalt:texture(loader.load("/asphalt.webp")),
    clock:{value:0},reflected:{value:target.texture},resolution:{value:new T.Vector2()}};
  const sky=new T.Mesh(new T.SphereGeometry(9500,20,16),new T.ShaderMaterial({
    uniforms,vertexShader:staticVertex,depthWrite:false,side:T.BackSide,
    fragmentShader:air+`
      varying vec3 p;
      void main(){
        gl_FragColor=vec4(sky(normalize(p-cameraPosition)),1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.renderOrder=-100;
  const ocean=sea(uniforms);
  const traffic=architecture(city,world,uniforms);
  city.add(mountainBelt(uniforms,world.coast));
  const padLights=world.pads.map(pad=>{
    const light=new T.Color(.34,1,1.35);
    if(!world.customTower||pad!==world.pads[0])city.add(roof(uniforms,pad,light));
    return light;
  });
  function lights(pads){
    pads.forEach(({light},i)=>{
      if(light)padLights[i].set(light).multiplyScalar(2);
      else padLights[i].setRGB(.34,1,1.35);
    });
  }
  landmarks(city,world.customTower?world.pads.slice(1):world.pads);
  infinityStation(city,world.hall);
  city.traverse(o=>o.layers.enable(1));sky.layers.enable(1);
  root.add(sky,ocean,city);
  const direction=new T.Vector3(),up=new T.Vector3(0,1,0);
  function reflect(renderer,scene,camera,s,width,height) {
    if(s.pos){origin.copy(s.pos);origin.y+=.96;}
    else origin.set(0,0,0);
    city.position.copy(origin).negate();
    ocean.position.y=-origin.y;
    sky.position.copy(camera.position);
    uniforms.clock.value=s.time;
    uniforms.resolution.value.set(width,height);
    traffic(s.time);
    camera.updateMatrixWorld();
    mirror.copy(camera);
    mirror.layers.set(1);
    mirror.position.y=-2*origin.y-camera.position.y;
    mirror.up.set(0,1,0).applyQuaternion(camera.quaternion).reflect(up).negate();
    camera.getWorldDirection(direction).reflect(up).add(mirror.position);
    mirror.lookAt(direction);
    renderer.setRenderTarget(target);
    renderer.render(scene,mirror);
    renderer.setRenderTarget(null);
  }
  function dispose(){
    root.traverse(o=>{
      if(o.isInstancedMesh)o.dispose();
      o.geometry?.dispose();
      o.material?.map?.dispose();
      o.material?.dispose();
    });
    for(const u of Object.values(uniforms))if(u.value?.isTexture)u.value.dispose();
    target.dispose();
  }
  return {root,city,reflect,lights,dispose};
}
