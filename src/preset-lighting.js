import {RectAreaLight,HemisphereLight,Vector3,Color} from 'three';

// These broad, physical window emitters illuminate paper, plaster and glass.
// Zero intensity restores the original night room without changing its lights.
export function createPresetLighting(scene,focus=new Vector3(.23,.12,0)){
  const morning=new RectAreaLight(0xffedcc,0,.8,.60),evening=new RectAreaLight(0xffb560,0,1.1,.36),sky=new HemisphereLight(0xbddfff,0x75665a,0);
  morning.name='Morning window sunlight';evening.name='Evening window sunlight';sky.name='Daylight from the window';
  morning.position.copy(focus).add(new Vector3(-.45,.95,.85));morning.lookAt(focus);
  evening.position.copy(focus).add(new Vector3(.90,.40,.60));evening.lookAt(focus);
  scene.add(morning,evening,sky);morning.updateMatrixWorld();evening.updateMatrixWorld();
  const fog=scene.fog?.color.clone(),background=scene.background?.isColor?scene.background.clone():null;
  let active=0;
  function setPreset(preset){
    active=preset===2?1:preset===5?2:0;morning.intensity=active===1?5.8:0;evening.intensity=active===2?6.2:0;sky.intensity=active===1?.42:active===2?.22:0;
    if(scene.fog&&fog)scene.fog.color.copy(active?new Color(active===1?0x8b99a3:0x957563):fog);
    if(background)scene.background.copy(active?new Color(active===1?0x242e37:0x33251f):background);
  }
  return {setPreset,audit:()=>({windowLight:active===1?'morning':active===2?'evening':null}),dispose(){setPreset(0);scene.remove(morning,evening,sky);}};
}
