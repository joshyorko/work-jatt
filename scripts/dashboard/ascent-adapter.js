import {loadFlight} from "./flight.js";
import {fitProjector} from "./hardware.js";
import {coat} from "/ascent/assembly.js";
import {preset} from "/ascent/arsenal.js";
import * as physics from "/ascent/physics.js";

export async function ascentPilot(T,renderer){
  const root=new T.Group();
  const build={coat:{value:new T.Color()},trim:{value:new T.Color()},finish:{value:0}};
  const nano={nanoBoot:{value:1},nanoFrame:{value:new T.Matrix4()}};
  const prepared=new WeakSet();
  function assembles(material) {
    if (prepared.has(material)) return material;
    prepared.add(material);
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,build);
      if (material.map && !material.emissiveMap) {
        shader.fragmentShader="uniform vec3 coat,trim;uniform float finish;\n"+shader.fragmentShader.replace(
          "#include <map_fragment>",`#include <map_fragment>
          float sat=clamp((diffuseColor.r-diffuseColor.g)/max(.001,diffuseColor.r),0.,1.);
          float lacquer=smoothstep(.26,.67,sat);
          float value=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b));
          diffuseColor.rgb*=1.+lacquer*vec3(3.55,1.85,1.3);
          vec3 rim=mix(trim,coat,smoothstep(.20,.73,sat));
          float boost=mix(1.05,4.2,lacquer);
          diffuseColor.rgb=mix(diffuseColor.rgb,rim*value*boost,finish*smoothstep(.006,.045,value));`);
      }
    };
    coat(material,false,nano);
    return material;
  }
  const weapons=[0,1,2].map(code=>fitProjector(root,preset,code));
  const [mk85,mk42]=await Promise.all(["flight","Mark42"].map(file=>loadFlight(renderer,assembles,file)));
  root.add(mk85.root,mk42.root);
  function pose(name,profile,options){
    const rig=profile.magnetic?mk42:mk85;
    (rig===mk85?mk42:mk85).hide();
    mk85.root.visible=rig===mk85;
    mk42.root.visible=rig===mk42;
    const joints=rig.pose(name,profile,options);
    const {hands,axes,frame}=joints;
    nano.nanoBoot.value=1-options.apart;
    nano.nanoFrame.value.copy(frame);
    const weapon=options.weapon;
    weapons.forEach((show,i)=>show({novaCharge:options.surge,pulse:options.surge},
      i===weapon?.code?weapon.open:0,hands,axes));
    build.finish.value=name.startsWith("mk")?0:.88;
    build.trim.value.setRGB(...(profile.trim||[1,1,1]));
    build.coat.value.setRGB(...(profile.plate||[1,1,1]));
    return joints;
  }
  return {root,pose,physics};
}
