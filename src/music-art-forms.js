export const inkHash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
export const inkEase=n=>{n=Math.max(0,Math.min(1,n));return n*n*(3-2*n);};
const constellationNodes=[[-.07,0,.02],[-.11,.10,.08],[.035,.06,.15],[.10,.18,.085],[-.025,.235,.12],[-.11,.10,.08]];
export const inkForms=Object.freeze({
  'practical-glow':{shape:7,source:'display',burst:.18,life:.50,size:.72,width:.50,taper:0,ink:0,strokes:1},
  'rose-breath':{shape:11,source:'coffee',burst:.38,life:.62,size:.95,width:.55,taper:0,ink:0,strokes:1},
  'golden-caustics':{shape:11,source:'desk',burst:.36,life:.60,size:.85,width:.58,taper:1,ink:0,strokes:1},
  'silver-pulse':{shape:6,source:'speakers',burst:.42,life:.56,size:.90,width:.55,taper:0,ink:0,strokes:0},
  'ion-flow':{shape:9,source:'display',burst:.48,life:.70,size:1.3,width:.80,taper:0,ink:0,strokes:1},
  'ink-trails':{shape:0,source:'speakers',rate:1,burst:1,life:1,size:1,width:1,taper:1},
  'sonic-rays':{shape:1,source:'speakers',rate:.65,burst:.8,life:.70,size:1.25,width:1.05,taper:1},
  'orbital-glyphs':{shape:2,source:'lava',rate:.55,burst:.55,life:1.6,size:1.45,width:.72,taper:0},
  'ink-bloom':{shape:3,source:'mixed',rate:.45,burst:.85,life:1.5,size:1.6,width:.95,taper:0},
  'ripple-hearts':{shape:4,source:'lava',rate:.38,burst:.45,life:1.6,size:1.25,width:.8,taper:0},
  'ribbon-orbit':{shape:5,source:'lava',rate:.28,burst:.30,life:1.8,size:1.1,width:2.5,taper:1},
  'chrome-constellation':{shape:6,source:'lava',rate:0,burst:0,life:1.6,size:1.2,width:.65,taper:0},
  'speaker-rings':{shape:7,source:'speakers',burst:.25,life:.58,size:1.4,width:.7,taper:0,ink:0},
  'paper-slashes':{shape:8,source:'desk',burst:.45,life:.80,size:1.7,width:1.9,taper:1,ink:.25},
  'holo-scan':{shape:9,source:'display',burst:.50,life:1.0,size:1.9,width:.8,taper:0,ink:0},
  'code-orbit':{shape:10,source:'lava',burst:.60,life:1.55,size:2.4,width:.55,taper:0,ink:0,strokes:0},
  'sun-prisms':{shape:11,source:'coffee',burst:.45,life:1.2,size:1.2,width:.8,taper:0,ink:0}
});

// Coordinates are local to an emitter. No texture or scene-sized overlay is used.
export function inkStrokePoint(kind,seed,power,u,out){
  const phase=inkHash(seed+1)*Math.PI*2,angle=u*Math.PI*2,hand=inkHash(seed+2)<.5?-1:1;
  let x=0,y=0,z=0;
  if(kind==='rose-breath'){
    x=Math.cos(angle)*.047;y=.006+Math.sin(angle)*.008;z=Math.sin(angle)*.047;
  }else if(kind==='golden-caustics'){
    x=(u-.5)*.17;y=.003+Math.sin(u*Math.PI)*.002;z=Math.sin(u*Math.PI*2+phase)*.027;
  }else if(kind==='practical-glow'||kind==='ion-flow'){
    x=(u-.5)*.20;y=.008+Math.sin(u*Math.PI*2)*.006;z=.006+(kind==='ion-flow'?u*.035:0);
  }else if(kind==='sonic-rays'){
    const a=phase,reach=.16+.12*power,zig=Math.sin(u*Math.PI*8)*.013*Math.sin(u*Math.PI);
    x=Math.cos(a)*u*reach-Math.sin(a)*zig;y=Math.sin(a)*u*reach+Math.cos(a)*zig;z=.008+u*(.11+.16*power);
  }else if(kind==='orbital-glyphs'){
    const theta=phase+u*Math.PI*3.6,r=.030+u*(.060+.025*power);
    x=Math.cos(theta)*r;y=.006+u*(.11+.10*power);z=.014+Math.sin(theta)*r+u*.045;
  }else if(kind==='ink-bloom'){
    const radius=(.057+.025*power)*(1.+.42*Math.cos(angle*5.+phase));
    x=Math.cos(angle)*radius;y=Math.sin(angle)*radius+.028;z=.018+Math.sin(angle*3.+phase)*.014;
  }else if(kind==='ripple-hearts'){
    const radius=.055+.030*power;x=Math.cos(angle)*radius;y=Math.sin(angle)*radius;z=.010;
  }else if(kind==='ribbon-orbit'){
    const theta=phase+u*Math.PI*5.2,r=.036+.048*Math.sin(u*Math.PI)+power*.014;
    x=Math.cos(theta)*r;y=u*(.18+.075*power);z=.020+Math.sin(theta)*r+u*.045;
  }else if(kind==='speaker-rings'){
    const radius=.066+.008*power;x=Math.cos(angle)*radius;y=Math.sin(angle)*radius;z=.008;
  }else if(kind==='paper-slashes'){
    x=(u-.5)*(.21+.10*power);y=.012+Math.sin(u*Math.PI)*.060;z=(u-.5)*hand*.075;
  }else if(kind==='holo-scan'){
    const a=Math.min(3,Math.floor(u*4)),v=u*4-a,r=.10+.045*power;
    const nodes=[[-r,0],[r,0],[r,.13],[-r,.13],[-r,0]];
    x=nodes[a][0]+(nodes[a+1][0]-nodes[a][0])*v;y=nodes[a][1]+(nodes[a+1][1]-nodes[a][1])*v;z=.020;
  }else if(kind==='code-orbit'){
    const r=.045+power*.018;x=Math.cos(angle)*r;y=.015+u*.11;z=.012+Math.sin(angle)*r;
  }else if(kind==='sun-prisms'){
    x=Math.cos(angle)*(.031+.012*power);y=.045+Math.sin(angle)*.041;z=.015+Math.sin(angle*2)*.023;
  }else if(kind==='chrome-constellation'){
    // A faceted constellation is drawn node by node; particles share these nodes.
    const at=Math.min(4,Math.floor(u*5)),blend=Math.min(1,u*5-at),a=constellationNodes[at],b=constellationNodes[at+1],mirror=hand;
    x=(a[0]+(b[0]-a[0])*blend)*mirror;y=a[1]+(b[1]-a[1])*blend;z=a[2]+(b[2]-a[2])*blend;
  }else{
    const bend=(inkHash(seed)+.35)*hand,spiral=u*Math.PI*(2.4+inkHash(seed+3)*1.7),radius=(.016+.045*power)*Math.sin(u*Math.PI);
    x=bend*u*.19+Math.sin(spiral+phase)*radius;y=.035+u*(.11+.13*power)+Math.cos(spiral+phase)*radius;z=.013+u*(.13+.11*power)+Math.sin(u*Math.PI*2+phase)*.012;
  }
  out[0]=x;out[1]=y;out[2]=z;return out;
}

export function inkParticleOffset(kind,seed,age,power,out){
  const a=inkHash(seed+5)*Math.PI*2,sway=Math.sin(age*2.8+seed)*age;
  if(kind==='rose-breath'||kind==='golden-caustics'||kind==='practical-glow'||kind==='silver-pulse'||kind==='ion-flow'){
    out[0]=Math.cos(a)*age*.035;out[1]=age*(kind==='rose-breath'?.04:.016);out[2]=Math.sin(a)*age*.025;
  }else if(kind==='code-orbit'){
    const theta=a+age*1.5,r=.014+age*.024;
    out[0]=Math.cos(theta)*r;out[1]=age*(.10+.05*power);out[2]=Math.sin(theta)*r;
  }else if(kind==='paper-slashes'){
    out[0]=age*Math.cos(a)*.060;out[1]=.006+age*.024;out[2]=age*Math.sin(a)*.09;
  }else if(kind==='holo-scan'){
    out[0]=Math.cos(a)*age*.072;out[1]=age*.055;out[2]=.01+age*.065;
  }else if(kind==='sun-prisms'){
    out[0]=Math.sin(age*2+a)*age*.027;out[1]=age*.085;out[2]=Math.cos(a)*age*.025;
  }else if(kind==='rose-breath'){
    x=Math.cos(angle)*.047;y=.006+Math.sin(angle)*.008;z=Math.sin(angle)*.047;
  }else if(kind==='golden-caustics'){
    x=(u-.5)*.17;y=.003+Math.sin(u*Math.PI)*.002;z=Math.sin(u*Math.PI*2+phase)*.027;
  }else if(kind==='practical-glow'||kind==='ion-flow'){
    x=(u-.5)*.20;y=.008+Math.sin(u*Math.PI*2)*.006;z=.006+(kind==='ion-flow'?u*.035:0);
  }else if(kind==='sonic-rays'){
    out[0]=Math.cos(a)*age*(.10+.12*power);out[1]=Math.sin(a)*age*(.07+.09*power)+age*.035;out[2]=age*(.17+.15*inkHash(seed+6));
  }else if(kind==='orbital-glyphs'||kind==='ribbon-orbit'){
    const theta=a+age*(kind==='orbital-glyphs'?2.1:.8),radius=age*(kind==='orbital-glyphs'?.040:.030);
    out[0]=Math.cos(theta)*radius;out[1]=age*(kind==='orbital-glyphs'?.080:.055);out[2]=Math.sin(theta)*radius+age*.045;
  }else if(kind==='ink-bloom'){
    const spread=.13*inkEase(age/.9);out[0]=Math.cos(a)*spread;out[1]=Math.sin(a)*spread+age*.073;out[2]=age*.068+.022*Math.sin(age*1.8+a);
  }else if(kind==='ripple-hearts'){
    out[0]=Math.sin(age*1.6+a)*age*.028;out[1]=age*(.075+.035*power);out[2]=age*.052;
  }else if(kind==='chrome-constellation'){
    out[0]=0;out[1]=age*.034;out[2]=0;
  }else{
    out[0]=Math.cos(a)*age*(.026+.050*power)+sway*.013;out[1]=age*(.052+.072*power)+age*age*.019;out[2]=age*(.065+.11*inkHash(seed+6))+.011*sway;
  }
  return out;
}
