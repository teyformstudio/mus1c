const number=new Intl.NumberFormat('ru-RU');
const decimal=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
const missing='нет данных';
const bytes=value=>Number.isFinite(value)?`${decimal.format(value/1048576)} МиБ`:missing;
const count=value=>Number.isFinite(value)?number.format(value):missing;
function duration(seconds){
  if(!Number.isFinite(seconds))return missing;
  const total=Math.round(seconds),hours=Math.floor(total/3600),minutes=Math.floor(total%3600/60);
  return `${hours} ч ${minutes} мин ${total%60} с`;
}

export function bindProjectInfo(stats=window.PROJECT_INFO??{}){
  const button=document.getElementById('info'),panel=document.getElementById('project-info');
  const values={iterations:count(stats.requestIterations),versions:count(stats.savedVersions),compute:duration(stats.computeSeconds),tokens:count(stats.tokens),cost:Number.isFinite(stats.costUsd)?new Intl.NumberFormat('ru-RU',{style:'currency',currency:'USD'}).format(stats.costUsd):missing,size:bytes(stats.projectBytes),deployment:bytes(stats.deploymentBytes),lines:count(stats.codeLines),scene:count(stats.sceneLines)};
  for(const [name,value]of Object.entries(values))document.getElementById(`info-${name}`).textContent=value;
  document.getElementById('info-iterations').title=stats.requestCountBasis??'';
  for(const [id,key]of [['info-size','projectBytes'],['info-deployment','deploymentBytes']])document.getElementById(id).title=Number.isFinite(stats[key])?`${number.format(stats[key])} байт`:missing;
  function setVisible(visible){panel.hidden=!visible;button.setAttribute('aria-expanded',String(visible));button.setAttribute('aria-pressed',String(visible));}
  setVisible(false);button.onclick=()=>setVisible(panel.hidden);
  return {close:()=>setVisible(false),get visible(){return !panel.hidden;}};
}
