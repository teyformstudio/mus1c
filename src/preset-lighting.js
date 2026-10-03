import {RectAreaLight,HemisphereLight,Vector3,Color} from 'three';

// These broad, physical window emitters illuminate paper, plaster and glass.
// Zero intensity restores the original night room without changing its lights.
export function createPresetLighting(scene,focus=new Vector3(.23,.12,0)){
  const morning=new RectAreaLight(0xff96ba,0,1.5,1.1),evening=new RectAreaLight(0xffc06c,0,1.15,.24),sky=new HemisphereLight(0xc6e4ff,0x716981,0);
  morning.name='Morning window sunlight';evening.name='Evening window sunlight';sky.name='Daylight from the window';
  morning.position.copy(focus).add(new Vector3(-.55,.85,.65));morning.lookAt(focus);
  evening.position.copy(focus).add(new Vector3(.85,.24,.55));evening.lookAt(focus);
  scene.add(morning,evening,sky);morning.updateMatrixWorld();evening.updateMatrixWorld();
  const fog=scene.fog?.color.clone(),background=scene.background?.isColor?scene.background.clone():null;
  let active=0,morningPower=0,eveningPower=0;
  function setPreset(preset){
    active=preset===2?1:preset===5?2:0;morningPower=active===1?8.8:0;eveningPower=active===2?10.5:0;
    morning.intensity=morningPower;evening.intensity=eveningPower;sky.intensity=active===1?.58:active===2?.38:0;
    sky.color.setHex(active===1?0xd5e8ff:0xb5ceff);sky.groundColor.setHex(active===1?0x967d90:0x6d6582);
    // Cool air/shadows stay neutral. Only the low sun and its reflections turn gold.
    if(scene.fog&&fog)scene.fog.color.copy(active?new Color(active===1?0x84929e:0x5c687e):fog);
    if(background)scene.background.copy(active?new Color(active===1?0x344352:0x252e43):background);
  }
  function update({pulse=0,rhythmPhase=0}={}){
    morning.intensity=morningPower*(1+.15*pulse);
    evening.intensity=eveningPower*(1+.18*pulse*(.85+.15*Math.cos(rhythmPhase*Math.PI*2)));
  }
  return {setPreset,update,audit:()=>({windowLight:active===1?'morning':active===2?'evening':null,windowColour:active===1?morning.color.getHex():active===2?evening.color.getHex():null,windowIntensity:morning.intensity+evening.intensity}),dispose(){setPreset(0);scene.remove(morning,evening,sky);}};
}
