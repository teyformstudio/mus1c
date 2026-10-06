import fs from 'node:fs';
import {execFileSync} from 'node:child_process';

const key=fs.readFileSync(new URL('../public/seo/indexnow-key.txt',import.meta.url),'utf8').trim();
if(!/^[a-f0-9]{32}$/.test(key))throw new Error('Invalid IndexNow key');
const payload={host:'mus1c.pages.dev',key,keyLocation:'https://mus1c.pages.dev/indexnow-key.txt',urlList:['https://mus1c.pages.dev/','https://mus1c.pages.dev/about/']};
const result=execFileSync('curl',['--max-time','30','--silent','--show-error','--request','POST','--header','Content-Type: application/json; charset=utf-8','--data-binary','@-','--write-out','\n%{http_code}','https://api.indexnow.org/indexnow'],{input:JSON.stringify(payload),encoding:'utf8'});
const status=Number(result.trim().split('\n').at(-1));
console.log(JSON.stringify({status,urls:payload.urlList,accepted:[200,202].includes(status),verificationPending:status===202}));
if(![200,202].includes(status))process.exitCode=1;
