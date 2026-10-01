import test from 'node:test';
import assert from 'node:assert/strict';
import {installDOM} from './support.mjs';
import {bindProjectInfo} from '../src/project-info.js';

test('information toggles and shows the named model with an explicitly approximate subscription cost',()=>{
  installDOM();const button=document.getElementById('info'),panel=document.getElementById('project-info'),attributes={};
  button.setAttribute=(name,value)=>{attributes[name]=value;};
  const info=bindProjectInfo({requestIterations:57,savedVersions:38,projectBytes:1048576,deploymentBytes:524288,codeLines:3000,sceneLines:2200,model:'GPT-6.1 Sol',reasoningEffort:'XHigh',estimatedCostUsd:2.5,subscriptionEstimate:{monthlyUsd:20,weeksPerMonth:4,weeklyLimitFraction:.5}});
  assert(panel.hidden);assert.equal(attributes['aria-expanded'],'false');
  button.onclick();assert(info.visible);assert.equal(attributes['aria-pressed'],'true');
  assert.equal(document.getElementById('info-size').textContent,'1 МиБ');
  assert.equal(document.getElementById('info-iterations').textContent,'57');
  assert.equal(document.getElementById('info-model').textContent,'GPT-6.1 Sol · XHigh');
  assert.match(document.getElementById('info-cost').textContent,/^≈ 2,50\s\$$/);
  assert.match(document.getElementById('info-estimate').textContent,/20,00\s\$ ÷ 4 недели × 50\s*%/);
  info.close();assert(panel.hidden);assert.equal(attributes['aria-expanded'],'false');
});
