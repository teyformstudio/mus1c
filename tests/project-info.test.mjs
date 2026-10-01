import test from 'node:test';
import assert from 'node:assert/strict';
import {installDOM} from './support.mjs';
import {bindProjectInfo} from '../src/project-info.js';

test('information can be opened and closed, and missing accounting values stay unknown',()=>{
  installDOM();const button=document.getElementById('info'),panel=document.getElementById('project-info'),attributes={};
  button.setAttribute=(name,value)=>{attributes[name]=value;};
  const info=bindProjectInfo({requestIterations:56,savedVersions:37,projectBytes:1048576,deploymentBytes:524288,codeLines:3000,sceneLines:2200,computeSeconds:null,tokens:null,costUsd:null});
  assert(panel.hidden);assert.equal(attributes['aria-expanded'],'false');
  button.onclick();assert(info.visible);assert.equal(attributes['aria-pressed'],'true');
  assert.equal(document.getElementById('info-size').textContent,'1 МиБ');
  assert.equal(document.getElementById('info-iterations').textContent,'56');
  for(const name of ['compute','tokens','cost'])assert.equal(document.getElementById(`info-${name}`).textContent,'нет данных');
  info.close();assert(panel.hidden);assert.equal(attributes['aria-expanded'],'false');
  bindProjectInfo({computeSeconds:0,tokens:0,costUsd:0});
  assert.equal(document.getElementById('info-compute').textContent,'0 ч 0 мин 0 с');
  assert.equal(document.getElementById('info-tokens').textContent,'0');
  assert.notEqual(document.getElementById('info-cost').textContent,'нет данных');
});
