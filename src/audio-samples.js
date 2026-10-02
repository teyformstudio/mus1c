// Samples belong to the source recording. The scene only reads their level;
// camera position, recorder controls and render timing never change them.
export function audioSlice(buffer,start,count){
  const channels=buffer.numberOfChannels,data=new Float32Array(count*channels);
  for(let channel=0;channel<channels;channel++){
    const source=buffer.getChannelData(channel);
    for(let index=0;index<count;index++)data[index*channels+channel]=source[(start+index)%buffer.length];
  }
  return {data,numberOfChannels:channels,sampleRate:buffer.sampleRate,format:'f32',timestamp:start/buffer.sampleRate};
}

export function audioLevel(buffer,time){
  const start=Math.floor(time*buffer.sampleRate)%buffer.length;let sum=0;
  for(let channel=0;channel<buffer.numberOfChannels;channel++){
    const source=buffer.getChannelData(channel);
    for(let index=0;index<512;index++)sum+=source[(start+index)%buffer.length]**2;
  }
  return Math.min(1,Math.sqrt(sum/(512*buffer.numberOfChannels))*12);
}

export function createAudioMeter(buffer){
  const rate=30,duration=buffer.length/buffer.sampleRate,levels=Float32Array.from({length:Math.max(1,Math.ceil(duration*rate))},(_,index)=>audioLevel(buffer,index/rate));
  return time=>{const phase=(Math.max(0,time)%duration)*rate,index=Math.floor(phase),next=(index+1)%levels.length;return levels[index]+(levels[next]-levels[index])*(phase-index);};
}
