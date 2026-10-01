import test from 'node:test';import assert from 'node:assert/strict';import {SoundDeck} from '../src/audio.js';

test('finished musical voices disconnect their own nodes without stopping active voices',()=>{
  const nodes=[],sources=[];
  const param=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}});
  function node(source=false){const n={gain:param(),frequency:param(),connect(){},disconnect(){this.disconnected=true;},start(){},stop(time){this.stopTime=time;}};nodes.push(n);if(source)sources.push(n);return n;}
  const sound=new SoundDeck();sound.context={createOscillator:()=>node(true),createBufferSource:()=>node(true),createGain:()=>node(),createBiquadFilter:()=>node()};
  sound.filter=node();sound.noise={};
  sound.note(60,0,1,.03);sound.percussion(0,'kick');sound.percussion(0,'hat');sound.percussion(0,'snare');
  assert.equal(sources.length,4);assert.equal(sources[0].stopTime,1.05);assert(nodes.every(n=>!n.disconnected));
  sources[0].onended();assert(sources[0].disconnected);assert(sources.slice(1).every(n=>!n.disconnected));assert(!sound.filter.disconnected);
  for(const source of sources.slice(1))source.onended();assert(nodes.filter(n=>n!==sound.filter).every(n=>n.disconnected));assert(!sound.filter.disconnected);
});
