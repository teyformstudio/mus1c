import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';

const codeExtensions=new Set(['.js','.mjs','.cjs','.py','.html','.css','.ts','.tsx','.jsx']);
const generated=name=>name.startsWith('dist/');
const lines=text=>text.length?text.split(/\r\n|\n|\r/).length-(text.endsWith('\n')||text.endsWith('\r')?1:0):0;

export function directoryMetrics(directory){
  let bytes=0,files=0;
  for(const entry of fs.readdirSync(directory,{withFileTypes:true})){
    const filename=path.join(directory,entry.name);
    if(entry.isDirectory()){const child=directoryMetrics(filename);bytes+=child.bytes;files+=child.files;}
    else if(entry.isFile()){bytes+=fs.statSync(filename).size;files++;}
  }
  return {bytes,files};
}

export function collectProjectMetrics(root){
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'});
  const inventory=[...new Set(git('ls-files','--cached','--others','--exclude-standard','-z').split('\0').filter(Boolean))];
  let sourceBytes=0,sourceFiles=0,codeLines=0,sceneLines=0;
  for(const name of inventory){
    if(generated(name))continue;
    const filename=path.join(root,name);if(!fs.existsSync(filename)||!fs.statSync(filename).isFile())continue;
    sourceBytes+=fs.statSync(filename).size;sourceFiles++;
    if(codeExtensions.has(path.extname(name))){
      const count=lines(fs.readFileSync(filename,'utf8'));codeLines+=count;
      if(name.startsWith('src/'))sceneLines+=count;
    }
  }
  const changes=[...git('diff','--name-only','HEAD','-z').split('\0'),...git('ls-files','--others','--exclude-standard','-z').split('\0')];
  const pendingVersion=changes.some(name=>name&&!generated(name));
  const history=JSON.parse(fs.readFileSync(path.join(root,'project-history.json'),'utf8'));
  const {monthlyUsd,weeksPerMonth,weeklyLimitFraction}=history.subscriptionEstimate;
  if(!Number.isFinite(monthlyUsd)||monthlyUsd<0||!Number.isFinite(weeksPerMonth)||weeksPerMonth<=0||!Number.isFinite(weeklyLimitFraction)||weeklyLimitFraction<0||weeklyLimitFraction>1)throw new Error('Invalid subscription estimate inputs');
  const estimatedCostUsd=monthlyUsd/weeksPerMonth*weeklyLimitFraction;
  return {...history,estimatedCostUsd,savedVersions:Number(git('rev-list','--count','HEAD').trim())+Number(pendingVersion),codeLines,sceneLines,sourceBytes,sourceFiles,generatedAt:new Date().toISOString()};
}
