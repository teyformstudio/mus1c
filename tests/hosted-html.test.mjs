import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {writeHostedHtml} from '../tools/hosted-html.mjs';

test('invalid regeneration preserves the last complete hosted page',()=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'scene-html-'));
  const filename=path.join(directory,'index.html');
  const valid='<!doctype html><html><body><main>Scene</main><script src="./scene.js" defer></script></body></html>';
  try{
    writeHostedHtml(filename,valid);
    for(const invalid of ['',valid.slice(0,-14),valid.replace('Scene','__ASSETS__'),valid.replace('<script src="./scene.js" defer></script>','')]){
      assert.throws(()=>writeHostedHtml(filename,invalid));
      assert.equal(fs.readFileSync(filename,'utf8'),valid);
      assert.deepEqual(fs.readdirSync(directory),['index.html']);
    }
    const replacement=valid.replace('Scene','Updated scene');
    writeHostedHtml(filename,replacement);
    assert.equal(fs.readFileSync(filename,'utf8'),replacement);
    assert.deepEqual(fs.readdirSync(directory),['index.html']);
  }finally{fs.rmSync(directory,{recursive:true,force:true});}
});
