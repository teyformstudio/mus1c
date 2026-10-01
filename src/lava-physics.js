const STEP=1/120;
const INITIAL=[
  {x:.64,y:.24,z:.50,vx:0,vy:.018,vz:0,temperature:.78,heating:true,stretch:1.65,strength:2.8},
  {x:.36,y:.52,z:.52,vx:0,vy:.024,vz:0,temperature:.84,heating:true,stretch:1.35,strength:3.4},
  {x:.57,y:.83,z:.48,vx:0,vy:-.012,vz:0,temperature:.28,heating:false,stretch:1.65,strength:3.0}
];
const clamp=(value,lo,hi)=>Math.min(hi,Math.max(lo,value));
const SAMPLE_KEYS=['x','y','z','stretch','temperature','vx','vy','vz'];

// A small deterministic thermal/viscous model. Fixed steps and interpolation keep
// buoyancy, cooling, drag and shape relaxation independent of the display rate.
export function createLavaPhysics(taperRatio){
  let stepIndex=0,bodies;
  const output=INITIAL.map(body=>({...body}));
  function reset(){stepIndex=0;bodies=INITIAL.map(body=>({...body,previous:{...body}}));}
  reset();
  function step(){
    const time=stepIndex*STEP;
    for(let i=0;i<bodies.length;i++){
      const body=bodies[i];for(const key of SAMPLE_KEYS)body.previous[key]=body[key];
      if(body.y<.22)body.heating=true;
      if(body.y>.79)body.heating=false;
      body.temperature+=((body.heating?.91:.12)-body.temperature)*STEP*.32;
      const wallForce=Math.max(0,.18-body.y)*1.8-Math.max(0,body.y-.82)*1.8;
      body.vy+=((body.temperature-.5)*.20-body.vy*2.2+wallForce)*STEP;
      body.y+=body.vy*STEP;
      const taper=1-(1-taperRatio)*body.y;
      const targetX=.5+(INITIAL[i].x-.5)*taper+.022*Math.sin(time*.037+i*2.2);
      const targetZ=.5+.033*Math.sin(time*.031+i*2.3);
      body.vx+=((targetX-body.x)*.48-body.vx*1.6)*STEP;
      body.vz+=((targetZ-body.z)*.48-body.vz*1.6)*STEP;
      body.x+=body.vx*STEP;body.z+=body.vz*STEP;
      const targetStretch=1.4+.35*Math.tanh(Math.abs(body.vy)*25)+.18*(body.temperature-.5);
      body.stretch+=(targetStretch-body.stretch)*STEP*.75;
    }
    stepIndex++;
  }
  function sample(time){
    const requested=Math.max(0,Math.ceil(time/STEP-1e-9));
    if(requested<stepIndex)reset();
    while(stepIndex<requested)step();
    const alpha=requested===0?1:clamp(time/STEP-requested+1,0,1);
    for(let i=0;i<bodies.length;i++){
      const body=bodies[i],previous=body.previous,point=output[i];
      for(const key of SAMPLE_KEYS)point[key]=previous[key]+(body[key]-previous[key])*alpha;
      point.heating=body.heating;
      // Preserve the isolated blob's volume as viscous motion stretches it.
      point.strength=INITIAL[i].strength*(point.stretch/INITIAL[i].stretch)**(2/3);
    }
    return output;
  }
  return {sample};
}

const GOLDEN_ANGLE=Math.PI*(3-Math.sqrt(5));
const smooth=value=>{const t=clamp(value,0,1);return t*t*(3-2*t);};
export function smallBubblePose(index,time,{count=28,bottom,height,maxRadius,topRadius},output={}){
  const progress=(index*.38196601125+Math.max(0,time)*(.0175+(index%5)*.001))%1;
  const allowed=maxRadius+(topRadius-maxRadius)*progress-.004;
  const radial=.18+.61*Math.sqrt((index+.5)/count),angle=index*GOLDEN_ANGLE+time*.028+.045*Math.sin(time*.075+index);
  const fade=smooth(progress/.055)*smooth((1-progress)/.09);
  output.x=Math.cos(angle)*allowed*radial;output.y=bottom+.007+progress*(height-.016);output.z=Math.sin(angle)*allowed*radial;output.radius=(.00065+(index%4)*.00025)*Math.max(.005,fade);
  return output;
}
