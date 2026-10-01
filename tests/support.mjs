export class Element{
  constructor(){this.listeners=new Map();this.style={};this.clientWidth=1448;this.clientHeight=1086;this.hidden=false;this.classList={add(){}};}
  addEventListener(type,callback){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(callback);}
  removeEventListener(type,callback){this.listeners.get(type)?.delete(callback);}
  dispatch(type,event={}){for(const callback of [...(this.listeners.get(type)||[])])callback({type,preventDefault(){},stopPropagation(){},...event});}
  getRootNode(){return globalThis.document;}
  setPointerCapture(){}releasePointerCapture(){}setAttribute(){}
  getBoundingClientRect(){return {left:0,top:0,width:1448,height:1086};}
}
export function installDOM(){
  const noop=()=>{},context=new Proxy({}, {get:(_,key)=>key==='createImageData'?((w,h)=>({data:new Uint8ClampedArray(w*h*4)})):key==='createRadialGradient'?(()=>({addColorStop:noop})):key==='measureText'?(()=>({width:200})):noop,set:()=>true});
  const root=new Element(),elements=new Map();
  root.createElement=()=>({width:1,height:1,getContext:()=>context});
  root.getElementById=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
  globalThis.document=root;globalThis.window=new Element();Object.assign(window,{devicePixelRatio:2,innerWidth:1448,innerHeight:1086});return {root,elements};
}
