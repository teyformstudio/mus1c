const LIMIT=256*1024;
const text=value=>String(value??'').replace(/\0/g,'').trim().slice(0,240);
export function filenameMetadata(name){
  const parts=String(name??'Audio').replace(/\.(wav|mp3)$/i,'').split(/\s[-–—]\s/);
  return {artist:parts.length>1?parts.shift():'LOCAL AUDIO',title:parts.join(' - ')||'UNTITLED'};
}
const ascii=bytes=>new TextDecoder('latin1').decode(bytes);
const syncSafe=bytes=>bytes.reduce((value,byte)=>value*128+(byte&127),0);
function id3Text(bytes){
  const encoding=bytes[0],body=bytes.subarray(1);if(!body.length)return '';
  const label=encoding===3?'utf-8':encoding===2?'utf-16be':encoding===1?(body[0]===254&&body[1]===255?'utf-16be':'utf-16le'):'latin1';
  return text(new TextDecoder(label).decode(body));
}
export async function readTrackMetadata(file){
  const fallback=filenameMetadata(file?.name);if(!file?.slice)return fallback;
  try{
    const bytes=new Uint8Array(await file.slice(0,Math.min(file.size,LIMIT)).arrayBuffer()),view=new DataView(bytes.buffer),tags={};
    if(ascii(bytes.subarray(0,3))==='ID3'&&(bytes[3]===3||bytes[3]===4)){
      const version=bytes[3],end=Math.min(bytes.length,10+syncSafe(bytes.subarray(6,10)));let offset=10;
      if(bytes[5]&0x40){const size=version===4?syncSafe(bytes.subarray(10,14)):view.getUint32(10);offset+=version===4?size:size+4;}
      while(offset+10<=end){
        const id=ascii(bytes.subarray(offset,offset+4)),size=version===4?syncSafe(bytes.subarray(offset+4,offset+8)):view.getUint32(offset+4);
        if(!size||offset+10+size>end)break;
        // Compressed/encrypted frames are deliberately ignored; tag failure
        // must never prevent loading or alter the original recording bytes.
        if((id==='TPE1'||id==='TIT2')&&!bytes[offset+9])tags[id==='TPE1'?'artist':'title']=id3Text(bytes.subarray(offset+10,offset+10+size));
        offset+=10+size;
      }
    }else if(ascii(bytes.subarray(0,4))==='RIFF'){
      // Skip PCM chunks using offsets, so metadata after a long WAV is read
      // without reading the entire file into memory.
      for(let offset=12,steps=0;offset+8<=file.size&&steps<256;steps++){
        const header=new Uint8Array(await file.slice(offset,offset+12).arrayBuffer());if(header.length<8)break;
        const size=new DataView(header.buffer).getUint32(4,true),id=ascii(header.subarray(0,4));
        if(id==='LIST'&&ascii(header.subarray(8,12))==='INFO'&&size<=LIMIT){
          const info=new Uint8Array(await file.slice(offset+12,offset+8+size).arrayBuffer());
          for(let i=0;i+8<=info.length;){const name=ascii(info.subarray(i,i+4)),length=new DataView(info.buffer).getUint32(i+4,true);if(i+8+length>info.length)break;
            if(name==='IART'||name==='INAM')tags[name==='IART'?'artist':'title']=text(ascii(info.subarray(i+8,i+8+length)));i+=8+length+(length%2);}
        }
        offset+=8+size+(size%2);
      }
    }
    return {artist:tags.artist||fallback.artist,title:tags.title||fallback.title};
  }catch{return fallback;}
}
