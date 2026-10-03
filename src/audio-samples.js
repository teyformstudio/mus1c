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

export function audioRms(buffer,time){
  const start=Math.floor(time*buffer.sampleRate)%buffer.length;let sum=0;
  for(let channel=0;channel<buffer.numberOfChannels;channel++){
    const source=buffer.getChannelData(channel);
    for(let index=0;index<512;index++)sum+=source[(start+index)%buffer.length]**2;
  }
  return Math.sqrt(sum/(512*buffer.numberOfChannels));
}
export const audioLevel=(buffer,time)=>Math.min(1,audioRms(buffer,time)*12);

export function createAudioMeter(buffer){
  const rate=30,duration=buffer.length/buffer.sampleRate,rms=Float32Array.from({length:Math.max(1,Math.ceil(duration*rate))},(_,index)=>audioRms(buffer,index/rate)),levels=rms.map(value=>Math.min(1,value*12));
  const sample=(data,time)=>{const phase=(Math.max(0,time)%duration)*rate,index=Math.floor(phase),next=(index+1)%data.length;return data[index]+(data[next]-data[index])*(phase-index);};
  const meter=time=>sample(levels,time);meter.rms=time=>sample(rms,time);return meter;
}
