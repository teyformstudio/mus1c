import fs from 'node:fs';
import path from 'node:path';

export function validateHostedHtml(html){
  if(!/^<!doctype html>/i.test(html)||!html.trimEnd().endsWith('</body></html>'))
    throw new Error('Hosted HTML is empty or incomplete');
  if(!(/<script (?:src="\.\/scene\.js" defer|type="module" src="\.\/scene\.js\?v=[a-f0-9]{12}")><\/script>/).test(html)||/__ASSETS__|__PROJECT_INFO__|__SCENE_RUNTIME__/.test(html))
    throw new Error('Hosted HTML has no runtime or contains unresolved placeholders');
  if(Buffer.byteLength(html)>=4*1024*1024)throw new Error('Hosted HTML exceeds the build limit');
}

// Never truncate the live entrypoint while replacing it. Flush the complete
// sibling file before renaming, then verify the bytes actually on disk.
export function writeHostedHtml(filename,html){
  validateHostedHtml(html);
  const temporary=`${filename}.${process.pid}.tmp`;
  try{
    const fd=fs.openSync(temporary,'wx');
    try{fs.writeFileSync(fd,html);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
    fs.renameSync(temporary,filename);
    const directory=fs.openSync(path.dirname(filename),'r');
    try{fs.fsyncSync(directory);}finally{fs.closeSync(directory);}
    if(fs.readFileSync(filename,'utf8')!==html)throw new Error('Hosted HTML readback differs from the generated page');
  }finally{
    fs.rmSync(temporary,{force:true});
  }
}
