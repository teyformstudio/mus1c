const STORAGE_KEY='mus1c-camera-frames-v1';
const vector=(value,size)=>Array.isArray(value)&&value.length===size&&value.every(Number.isFinite);
export function validCameraFrame(frame){
  return frame&&vector(frame.position,3)&&vector(frame.quaternion,4)&&vector(frame.up,3)&&frame.up.some(v=>v!==0)&&frame.quaternion.reduce((sum,v)=>sum+v*v,0)>.99&&frame.quaternion.reduce((sum,v)=>sum+v*v,0)<1.01&&Number.isFinite(frame.fov)&&frame.fov>=5&&frame.fov<=120;
}
export function createCameraFrames(rig,{storage}={}){
  if(storage===undefined){try{storage=window.localStorage;}catch{storage=null;}}
  let slots=[null,null,null,null];
  try{const saved=JSON.parse(storage?.getItem(STORAGE_KEY)??'null');if(Array.isArray(saved)&&saved.length===4)slots=saved.map(frame=>validCameraFrame(frame)?structuredClone(frame):null);}catch{/* Unavailable storage must not prevent camera use. */}
  const check=index=>{if(!Number.isInteger(index)||index<0||index>3)throw new RangeError('Invalid camera frame.');};
  const persist=()=>{try{storage?.setItem(STORAGE_KEY,JSON.stringify(slots));return !!storage;}catch{return false;}};
  return {
    save(index){check(index);slots[index]=rig.snapshot();const persistent=persist();return {frame:structuredClone(slots[index]),persistent};},
    recall(index){check(index);if(!slots[index])return false;rig.restore(structuredClone(slots[index]));return true;},
    clear(index){check(index);slots[index]=null;persist();},
    get(index){check(index);return slots[index]?structuredClone(slots[index]):null;},
    export(){return slots.map((frame,index)=>frame?{slot:index+1,...structuredClone(frame)}:null).filter(Boolean);}
  };
}
