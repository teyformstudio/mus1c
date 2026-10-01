export class Element{
  constructor(){this.listeners=new Map();this.ownerDocument=globalThis.document;this.style={setProperty(name,value){this[name]=value;}};this.clientWidth=1448;this.clientHeight=1086;this.hidden=false;const classes=new Set();this.classList={add:(...names)=>names.forEach(name=>classes.add(name)),contains:name=>classes.has(name),toggle:(name,force)=>{const add=force??!classes.has(name);if(add)classes.add(name);else classes.delete(name);return add;}};}
  addEventListener(type,callback){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(callback);}
  removeEventListener(type,callback){this.listeners.get(type)?.delete(callback);}
  dispatch(type,event={}){let stopped=false;const e={type,target:this,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},stopPropagation(){},stopImmediatePropagation(){stopped=true;},...event};for(const callback of [...(this.listeners.get(type)||[])]){callback(e);if(stopped)break;}return e;}
  getRootNode(){return globalThis.document;}
  setPointerCapture(){}releasePointerCapture(){}setAttribute(){}
  matches(){return false;}blur(){}
  getBoundingClientRect(){return {left:0,top:0,width:1448,height:1086};}
}
export function installDOM(){
  const noop=()=>{},context=new Proxy({}, {get:(_,key)=>key==='createImageData'?((w,h)=>({data:new Uint8ClampedArray(w*h*4)})):key==='createRadialGradient'?(()=>({addColorStop:noop})):key==='measureText'?(()=>({width:200})):noop,set:()=>true});
  const root=new Element(),elements=new Map();
  root.createElement=()=>({width:1,height:1,getContext:()=>context});
  root.getElementById=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
  globalThis.document=root;globalThis.window=new Element();Object.assign(window,{devicePixelRatio:2,innerWidth:1448,innerHeight:1086});root.defaultView=window;root.body=new Element();root.documentElement=new Element();root.pointerLockElement=null;root.exitPointerLock=()=>{root.pointerLockElement=null;root.dispatch('pointerlockchange');};return {root,elements};
}
