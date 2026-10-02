const number=new Intl.NumberFormat('en-US');
const decimal=new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
const currency=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const missing='—';
const bytes=value=>Number.isFinite(value)?`${decimal.format(value/1048576)} MiB`:missing;
const count=value=>Number.isFinite(value)?number.format(value):missing;
export function bindProjectInfo(stats=window.PROJECT_INFO??{}){
  const button=document.getElementById('info'),panel=document.getElementById('project-info');
  const values={iterations:count(stats.requestIterations),versions:count(stats.savedVersions),model:[stats.model,stats.reasoningEffort].filter(Boolean).join(' · ')||missing,cost:Number.isFinite(stats.estimatedCostUsd)?`≈ ${currency.format(stats.estimatedCostUsd)}`:missing,size:bytes(stats.projectBytes),deployment:bytes(stats.deploymentBytes),lines:count(stats.codeLines),scene:count(stats.sceneLines)};
  for(const [name,value]of Object.entries(values))document.getElementById(`info-${name}`).textContent=value;
  document.getElementById('info-iterations').title=stats.requestCountBasis??'';
  for(const [id,key]of [['info-size','projectBytes'],['info-deployment','deploymentBytes']])document.getElementById(id).title=Number.isFinite(stats[key])?`${number.format(stats[key])} bytes`:missing;
  function setVisible(visible){panel.hidden=!visible;button.setAttribute('aria-expanded',String(visible));button.setAttribute('aria-pressed',String(visible));}
  setVisible(false);button.onclick=()=>setVisible(panel.hidden);
  return {open:()=>setVisible(true),close:()=>setVisible(false),get visible(){return !panel.hidden;}};
}
