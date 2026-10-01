import * as THREE from 'three';
import {canvasTexture} from './materials.js';

function printed(width,height,draw,roughness=.92){
  return new THREE.MeshStandardMaterial({map:canvasTexture(width,height,draw),roughness,metalness:0,side:THREE.DoubleSide});
}

export function astronautDrawing(){
  return printed(768,1080,c=>{
    c.fillStyle='#e5dfcd';c.fillRect(0,0,768,1080);
    // Every mark is drawn here, rather than pasted from a photograph.
    const pencil=(points,closed=false,width=2.1)=>{
      for(let pass=0;pass<3;pass++){
        c.strokeStyle=`rgba(53,57,66,${pass===0?.52:.16})`;c.lineWidth=width*(pass===0?1:.6);
        c.beginPath();points.forEach(([x,y],i)=>{const j=pass?Math.sin(i*3.71+pass*2.4)*1.3:0;if(i)c.lineTo(x+j,y-j);else c.moveTo(x+j,y-j);});if(closed)c.closePath();c.stroke();
      }
    };
    const ellipse=(x,y,rx,ry,angle=0,width=2)=>{
      const points=[];for(let i=0;i<=90;i++){const t=i/90*Math.PI*2;points.push([x+Math.cos(t)*rx*Math.cos(angle)-Math.sin(t)*ry*Math.sin(angle),y+Math.cos(t)*rx*Math.sin(angle)+Math.sin(t)*ry*Math.cos(angle)]);}pencil(points,true,width);
    };
    const hatch=(x,y,w,h,spacing=8)=>{for(let k=0;k<w;k+=spacing)pencil([[x+k,y],[x+k-12,y+h]],false,.7);};
    c.font='italic 30px cursive';c.fillStyle='rgba(54,58,65,.67)';c.fillText('невесомость',61,91);c.font='italic 16px cursive';c.fillText('эскиз / 29.IX',563,1019);
    ellipse(154,244,98,97,-.13,1.5);ellipse(153,243,101,99,-.13,.7);
    pencil([[85,204],[125,188],[151,199],[149,227],[173,236],[151,255],[169,289],[146,308],[123,289],[98,292],[89,263]],true,1.2);
    pencil([[183,168],[199,201],[185,224],[218,241],[239,266]],false,1.2);hatch(89,283,107,24,7);
    for(let i=0;i<45;i++){const x=56+(i*139.17)%646,y=126+(i*233.7)%781;if(Math.hypot(x-390,y-571)<240)continue;const r=i%4===0?5:2;pencil([[x-r,y],[x+r,y]],false,.8);pencil([[x,y-r],[x,y+r]],false,.8);}
    c.save();c.translate(400,566);c.rotate(-.14);c.translate(-400,-566);
    // Backpack, pressure suit, helmet, visor, articulated gloves and boots.
    pencil([[348,448],[323,462],[317,609],[349,650],[371,641]],false,2.4);hatch(323,486,22,102,5);
    ellipse(419,354,91,98,.08,2.5);ellipse(420,359,70,66,.09,2);
    c.fillStyle='rgba(56,61,69,.08)';c.beginPath();c.ellipse(420,359,68,64,.09,0,Math.PI*2);c.fill();
    for(let y=329;y<405;y+=6){const d=Math.sqrt(Math.max(0,1-((y-358)/65)**2))*58;pencil([[419-d,y],[419+d-11,y+6]],false,.8);}
    pencil([[378,317],[397,306],[427,310]],false,2);pencil([[446,331],[466,338],[471,362]],false,1.3);
    ellipse(414,446,57,13,.04,2);ellipse(414,451,60,12,.04,1);
    pencil([[357,463],[391,458],[471,465],[484,534],[502,618],[476,658],[361,638],[349,538]],true,2.4);
    pencil([[357,477],[306,488],[256,423],[239,379],[264,367],[289,406],[333,437],[363,443]],true,2.2);
    ellipse(251,377,19,10,-.35,1.5);pencil([[240,377],[223,352],[215,325],[225,318],[237,338],[229,303],[238,299],[250,330],[250,305],[260,305],[266,341],[273,322],[282,326],[274,359],[264,373]],false,1.8);
    pencil([[476,469],[525,478],[569,510],[610,471],[630,491],[579,555],[553,551],[497,531]],true,2.2);
    ellipse(622,480,18,10,.6,1.4);pencil([[615,471],[626,444],[641,427],[649,433],[639,454],[665,433],[672,440],[648,466],[669,454],[674,462],[649,482],[634,493]],false,1.8);
    for(const [x,y,a]of [[283,433,-.5],[532,513,.55]]){ellipse(x,y,21,13,a,1.2);ellipse(x+2,y+5,21,13,a,1.2);}
    pencil([[364,644],[355,703],[322,765],[345,789],[378,764],[412,687],[423,654]],false,2.4);
    pencil([[431,656],[454,723],[489,785],[521,766],[492,690],[478,651]],false,2.4);
    ellipse(365,710,24,12,-.62,1.3);ellipse(472,717,24,12,.53,1.3);
    pencil([[320,765],[300,785],[262,810],[268,834],[336,821],[357,802],[345,781]],true,2.4);
    pencil([[489,785],[492,821],[557,844],[578,826],[550,802],[521,766]],true,2.4);
    pencil([[267,823],[298,818],[343,799]],false,1.3);pencil([[499,818],[531,831],[565,835]],false,1.3);
    pencil([[374,490],[454,494],[461,561],[372,557]],true,1.7);pencil([[382,503],[432,507],[434,534],[381,531]],true,1);
    for(let i=0;i<4;i++)ellipse(387+i*18,546,4,4,0,1);
    ellipse(462,588,14,14,0,1.6);ellipse(461,588,7,7,0,1.2);pencil([[360,603],[424,613],[494,609]],false,1.5);
    hatch(376,569,39,27,6);hatch(457,537,23,63,6);hatch(345,691,16,41,5);hatch(491,786,18,22,5);
    for(let i=0;i<9;i++)pencil([[360+i*13,636],[364+i*13,648]],false,.8);
    c.strokeStyle='rgba(54,58,65,.5)';c.lineWidth=1.8;c.beginPath();c.moveTo(330,579);c.bezierCurveTo(174,542,147,708,248,766);c.bezierCurveTo(357,829,217,920,130,864);c.stroke();
    c.restore();
    pencil([[551,654],[679,676]],false,.8);c.font='italic 18px cursive';c.fillStyle='rgba(54,58,65,.56)';c.fillText('кислород',582,705);
    for(let i=0;i<10;i++)pencil([[60+i*3,951],[103+i*5,936]],false,.55);
  });
}

export function notebookCover(color,title='ТЕТРАДЬ'){
  return printed(512,704,c=>{
    c.fillStyle=color;c.fillRect(0,0,512,704);c.fillStyle='rgba(0,0,0,.14)';c.fillRect(0,0,32,704);
    c.strokeStyle='rgba(248,225,182,.26)';c.lineWidth=2;c.strokeRect(43,42,426,619);
    c.fillStyle='#dcd2b3';c.fillRect(100,197,312,206);c.strokeStyle='#69665e';c.strokeRect(107,204,298,192);
    c.fillStyle='#343d43';c.textAlign='center';c.font='600 36px serif';c.fillText(title,256,260);
    c.font='italic 20px cursive';c.fillText('для заметок',256,301);c.lineWidth=1;
    for(const y of [333,361]){c.beginPath();c.moveTo(135,y);c.lineTo(377,y);c.stroke();}
    c.font='16px serif';c.fillStyle='rgba(227,219,191,.8)';c.fillText('48 листов  •  в клетку',256,606);
    for(let i=0;i<60;i++){c.fillStyle=`rgba(245,225,197,${.012+(i%4)*.008})`;c.fillRect((i*103.7)%510,(i*191.3)%702,7,2);}
  });
}

export function ufoBookCover(){
  return printed(640,896,c=>{
    c.fillStyle='#172d40';c.fillRect(0,0,640,896);
    for(let i=0;i<180;i++){const x=(i*161.73)%640,y=(i*293.61)%896;c.fillStyle=i%5?'#7d94a5':'#d4d6b7';c.fillRect(x,y,i%5?1:2,i%5?1:2);}
    c.textAlign='center';c.fillStyle='#d8d4b4';c.font='700 114px serif';c.fillText('НЛО',320,155);
    c.font='600 41px serif';c.fillText('ЗАГАДКИ НЕБА',320,219);
    c.fillStyle='rgba(141,193,177,.14)';c.beginPath();c.moveTo(287,481);c.lineTo(122,780);c.lineTo(508,780);c.lineTo(353,481);c.closePath();c.fill();
    c.fillStyle='#8daba7';c.beginPath();c.ellipse(320,470,203,54,-.12,0,Math.PI*2);c.fill();c.fillStyle='#bbc2ad';c.beginPath();c.ellipse(320,450,205,47,-.12,0,Math.PI*2);c.fill();
    c.fillStyle='#6c8d98';c.beginPath();c.ellipse(305,426,90,52,-.12,Math.PI,Math.PI*2);c.fill();
    c.strokeStyle='#d1cfb3';c.lineWidth=3;c.beginPath();c.ellipse(320,451,190,35,-.12,0,Math.PI*2);c.stroke();
    for(let i=0;i<8;i++){c.fillStyle='#e6d189';c.beginPath();c.arc(160+i*44,481-12*Math.sin(i/7*Math.PI),4,0,Math.PI*2);c.fill();}
    c.fillStyle='#202f34';c.beginPath();c.moveTo(0,781);for(let x=0;x<=640;x+=10)c.lineTo(x,758+22*Math.sin(x*.019)+13*Math.sin(x*.053));c.lineTo(640,896);c.lineTo(0,896);c.fill();
    c.fillStyle='#c4c8b4';c.font='24px serif';c.fillText('НАБЛЮДЕНИЯ  •  ГИПОТЕЗЫ  •  ТАЙНЫ',320,833,575);
    c.strokeStyle='rgba(231,217,178,.38)';c.lineWidth=2;c.strokeRect(18,18,604,860);
  },.73);
}

export function turboWrapper(variant){
  const colors=['#df6798','#f0c936','#518ebe'];
  return printed(768,512,c=>{
    c.fillStyle=colors[variant%3];c.fillRect(0,0,768,512);c.fillStyle='rgba(238,228,191,.3)';c.fillRect(0,0,98,512);c.fillRect(670,0,98,512);
    c.save();c.translate(390,200);c.transform(1,0,-.20,1,0,0);c.textAlign='center';c.font='italic 900 130px Arial';c.strokeStyle='#f5e5bf';c.lineWidth=13;c.strokeText('Turbo',0,80);c.fillStyle='#152c46';c.fillText('Turbo',0,80);c.restore();
    c.textAlign='center';c.fillStyle='#eddfb6';c.font='italic 700 50px Arial';c.fillText('kent',388,130);
    c.fillStyle='#efdaab';c.fillRect(240,326,300,50);c.fillStyle='#234460';c.font='700 38px Arial';c.fillText('SUPER',390,365);
    c.font='18px Arial';c.fillStyle='#233648';c.fillText('BUBBLE GUM',390,430);
    for(const x of [95,668]){c.strokeStyle='rgba(40,49,62,.25)';c.lineWidth=2;c.beginPath();c.moveTo(x,0);c.lineTo(x,512);c.stroke();}
    for(let i=0;i<10;i++){c.strokeStyle='rgba(254,235,196,.25)';c.lineWidth=1;c.beginPath();c.moveTo(i*93,0);c.lineTo(i*93-73,512);c.stroke();}
  },.65);
}

export function carInsert(variant){
  return printed(768,512,c=>{
    c.fillStyle='#e1dbc4';c.fillRect(0,0,768,512);c.fillStyle='#a99e87';c.fillRect(40,76,688,276);c.fillStyle='#ccc5af';c.fillRect(40,287,688,65);
    const body=variant?'#20482f':'#a62c2a';c.fillStyle=body;c.beginPath();c.moveTo(101,261);c.lineTo(157,205);c.lineTo(287,194);c.lineTo(355,133);c.lineTo(518,141);c.lineTo(590,210);c.lineTo(664,229);c.lineTo(676,289);c.lineTo(105,290);c.closePath();c.fill();
    c.fillStyle='#394b50';c.beginPath();c.moveTo(320,195);c.lineTo(370,151);c.lineTo(498,154);c.lineTo(548,207);c.closePath();c.fill();
    c.strokeStyle='#c3c8bc';c.lineWidth=3;c.beginPath();c.moveTo(420,151);c.lineTo(421,208);c.stroke();
    for(const x of [220,572]){c.fillStyle='#242526';c.beginPath();c.arc(x,288,48,0,Math.PI*2);c.fill();c.fillStyle='#b4b2a2';c.beginPath();c.arc(x,288,26,0,Math.PI*2);c.fill();for(let i=0;i<5;i++){const a=i*Math.PI*.4;c.strokeStyle='#4b4e4e';c.lineWidth=4;c.beginPath();c.moveTo(x,288);c.lineTo(x+22*Math.cos(a),288+22*Math.sin(a));c.stroke();}}
    c.textAlign='left';c.fillStyle='#273841';c.font='italic 700 38px Arial';c.fillText('Turbo',42,47);c.textAlign='right';c.font='23px Arial';c.fillText(variant?'No. 148':'No. 121',722,45);
    c.textAlign='center';c.font='700 28px Arial';c.fillText(variant?'SPORT COUPE':'GRAN TURISMO',384,402);c.font='18px Arial';c.fillText('V8   •   320 HP   •   280 KM/H',384,452);
    c.strokeStyle='#a49b80';c.lineWidth=1;c.strokeRect(12,12,744,488);
  });
}
