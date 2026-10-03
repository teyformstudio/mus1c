import {musicStyles} from './art-presets.js';

// Bounded, cached real-scene effects. Light modulation enters both the main
// render and the table reflection; no screen-space glow planes are introduced.
const profiles={
  0:{lava:.24,wash:.20,recorder:.12,desk:.07,display:.22,steam:.25,coffee:.30,cone:.0018},
  2:{lava:.08,wash:.07,recorder:.10,desk:.06,display:.12,steam:.85,coffee:.55,cone:.0018},
  5:{lava:.12,wash:.10,recorder:.10,desk:.25,display:.16,steam:.30,coffee:1,cone:.0019},
  6:{lava:.16,wash:.10,recorder:.32,desk:.09,display:.30,steam:.40,coffee:.35,cone:.0022},
  7:{lava:.13,wash:.48,recorder:.24,desk:.08,display:.36,steam:.20,coffee:.55,cone:.0020},
  10:{lava:.28,wash:.24,recorder:.18,desk:.08,display:.30,steam:.15,coffee:.45,cone:.0020}
};
const daylightGains={2:{wash:.006,lava:.02,desk:0,recorder:.28,display:.40},5:{wash:.012,lava:.08,desk:.04,recorder:.40,display:.55}};
const artProfile={lava:.28,wash:.22,recorder:.18,desk:.10,display:.24,steam:.35,coffee:.45,cone:.0022};
const lightKind=name=>/cassette|tuner/i.test(name)?'recorder':/LED display/i.test(name)?'display':/blue|pink|violet/i.test(name)?'wash':/lava|ruby/i.test(name)?'lava':/desk lamp/i.test(name)?'desk':null;

export function createPracticalMusic(scene){
  const lights=[],emissives=[],glows=[],steam=[],ripples=[],cones=[],lampPowers=new Set(),lampMaterials=[],seen=new Set();
  scene.traverse(object=>{
    const kind=object.isLight?lightKind(object.name):null;
    if(kind)lights.push({object,kind,base:object.intensity});
    if(/Loudspeaker cone|Central dust cap/.test(object.name))cones.push({object,z:object.position.z});
    const materials=object.material?(Array.isArray(object.material)?object.material:[object.material]):[];
    for(const material of materials){
      if(seen.has(material))continue;seen.add(material);
      const names=object.name+' '+(object.userData.sourceNames?.join(' ')??'');
      const lampPower=material.uniforms?.lampPower??material.userData.lampPower;if(lampPower)lampPowers.add(lampPower);
      const lampKind=/Glowing desk lamp bulb|Warm lit underside|Metal shade reflector/.test(names)?'desk':/Bright lower glass seat|Bright upper glass seat|Small slow rising bubbles/.test(names)?'lava':null;
      if(lampKind)lampMaterials.push({material,kind:lampKind,colour:material.color?.clone(),emissive:material.emissiveIntensity});
      if(material.userData.musicRipple)ripples.push(material.userData.musicRipple);
      if(material.uniforms?.uMusic)steam.push(material.uniforms.uMusic);
      if(material.uniforms?.strength&&/local red glow/.test(object.name))glows.push({uniform:material.uniforms.strength,base:material.uniforms.strength.value});
      if(/deck lamp diffuser|lower deck light diffuser|tuner backlight|individual LED lenses/i.test(object.name+material.name+(object.userData.sourceNames?.join(' ')??''))&&material.emissiveIntensity>0){
        emissives.push({material,base:material.emissiveIntensity,kind:/LED/.test(object.name+material.name)?'display':'recorder'});
      }
    }
  });
  let preset=0,profile=profiles[0],lastPulse=0,lastPhase=0;
  function reset(){
    for(const {object,base}of lights)object.intensity=base;
    for(const {material,base}of emissives)material.emissiveIntensity=base;
    for(const {uniform,base}of glows)uniform.value=base;
    for(const uniform of steam)uniform.value=0;
    for(const ripple of ripples){ripple.pulse.value=0;ripple.phase.value=0;}
    for(const {object,z}of cones)object.position.z=z;
    for(const uniform of lampPowers)uniform.value=1;
    for(const {material,colour,emissive}of lampMaterials){if(colour)material.color.copy(colour);if(emissive!==undefined)material.emissiveIntensity=emissive;}
  }
  function setPreset(value){reset();preset=value;profile=profiles[preset]??artProfile;lastPulse=lastPhase=0;
    for(const uniform of lampPowers)uniform.value=preset===2?.075:preset===5?.16:1;
    for(const {material,kind,colour,emissive}of lampMaterials){const factor=daylightGains[preset]?.[kind]??1;if(colour)material.color.copy(colour).multiplyScalar(preset===2?Math.max(.035,factor):preset===5?Math.max(.10,factor):1);if(emissive!==undefined)material.emissiveIntensity=emissive*factor;}
  }
  function update({pulse=0,rhythmPhase=0,kickActivity=0,strength=0}={}){
    lastPulse=Math.max(0,Math.min(1,pulse));lastPhase=rhythmPhase;
    const delayed=Math.pow(.5+.5*Math.cos((rhythmPhase-.16)*Math.PI*2),3)*strength;
    for(const {object,kind,base}of lights){
      const wave=kind==='wash'?Math.max(lastPulse*.45,delayed):lastPulse;
      object.intensity=base*(daylightGains[preset]?.[kind]??1)*(1+profile[kind]*wave);
    }
    for(const {material,base,kind}of emissives)material.emissiveIntensity=base*(daylightGains[preset]?.[kind]??1)*(1+profile[kind]*lastPulse);
    for(const {uniform,base}of glows)uniform.value=base*(daylightGains[preset]?.lava??1)*(1+profile.lava*lastPulse);
    for(const uniform of steam)uniform.value=profile.steam*lastPulse;
    for(const ripple of ripples){ripple.pulse.value=profile.coffee*lastPulse;ripple.phase.value=rhythmPhase;}
    const excursion=profile.cone*lastPulse*kickActivity*Math.cos(Math.min(1,rhythmPhase/.55)*Math.PI*1.8);
    for(const {object,z}of cones)object.position.z=z+excursion;
  }
  return {setPreset,update,audit:()=>({musicAnimation:musicStyles[preset]?.animation,organicMusic:true,reactiveLights:lights.length,reactiveSurfaces:emissives.length+glows.length+ripples.length,organicPulse:lastPulse,organicPhase:lastPhase,speakerExcursionMetres:profile.cone}),dispose:reset};
}
