import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {postShaderSource} from '../tools/post-shader-source.mjs';
import {dreamPaintShader} from '../src/dream-paint.js';
import {cartoonShader} from '../src/cartoon.js';
import {cinematicFinishShader,cinematicBokehFragment} from '../src/cinematic.js';
import {withFiniteHDRInput} from '../src/shader-math.js';
import {OutputShader} from 'three/addons/shaders/OutputShader.js';
import {LuminosityHighPassShader} from 'three/addons/shaders/LuminosityHighPassShader.js';
import {ShaderLib,PCFShadowMap} from 'three';
import {makeMaterials} from '../src/materials.js';
import {installLacquerReflections} from '../src/light-effects.js';
import {createLavaGlow} from '../src/lava-glow.js';
import {lavaMaterials} from '../src/lava-materials.js';
import {installDOM} from './support.mjs';
import {buildRoom} from '../src/room.js';
import {buildCoffee} from '../src/coffee.js';
import {geometryTools} from '../src/geometry.js';
import {createReferenceCamera} from '../src/camera.js';
import config from '../src/calibration.json' with {type:'json'};
import {Scene} from 'three';
import {mangaShader} from '../src/manga.js';
import {musicDotsShader,musicStrokeShader} from '../src/music-art.js';
import {matrixShader} from '../src/matrix.js';
import {speakerWaveShader} from '../src/speaker-rhythm.js';
import {trackTitleShader} from '../src/track-titles.js';
import {createSurfaceColour} from '../src/surface-colour.js';

test('all postprocessing programs compile and link with Three.js generated declarations',t=>{
  if(process.platform!=='linux'){t.skip('native EGL verifier requires Linux');return;}
  const shaders=[['speaker_wave',speakerWaveShader],['matrix',matrixShader],['track_titles',trackTitleShader],['speaker_dots',musicDotsShader],['speaker_strokes',musicStrokeShader],['manga',mangaShader],['dream_paint',dreamPaintShader],['cartoon',cartoonShader],['film',cinematicFinishShader],
    ['focus',{vertexShader:cinematicFinishShader.vertexShader,fragmentShader:cinematicBokehFragment}],
    ['bloom_input',{...LuminosityHighPassShader,fragmentShader:withFiniteHDRInput(LuminosityHighPassShader.fragmentShader)}],
    ['output',{...OutputShader,defines:{ACES_FILMIC_TONE_MAPPING:1,SRGB_TRANSFER:1},fragmentShader:withFiniteHDRInput(OutputShader.fragmentShader)},{isRawShaderMaterial:true}]];
  installDOM();const materials=makeMaterials(),lacquer=installLacquerReflections(materials.wood);
  createSurfaceColour(new Scene(),[...Object.values(materials),lacquer.reflectionPassMaterial]);
  const api=geometryTools({scene:new Scene(),refCamera:createReferenceCamera(config),config,mat:materials});api.roomYaw=config.roomYaw;buildRoom(api);buildCoffee(api,api.V(.8,0,.2),api.assembly);
  const surfaceParameters={shaderType:'MeshPhysicalMaterial',numDirLights:1,numPointLights:2,numSpotLights:1,numRectAreaLights:1,numHemiLights:1,
    numSpotLightShadows:1,numSpotLightMaps:1,numSpotLightShadowsWithMaps:1,shadowMapEnabled:true,shadowMapType:PCFShadowMap,doubleSided:true,clearcoat:true};
  for(const [name,material]of [['wood',materials.wood],['mirror_wood',lacquer.reflectionPassMaterial],['deck_glass',materials.deckGlass],['case_plastic',materials.clear],['dark_right_wall',materials.wall]]){
    const shader={defines:material.defines,uniforms:{...ShaderLib.physical.uniforms},vertexShader:ShaderLib.physical.vertexShader,fragmentShader:ShaderLib.physical.fragmentShader};
    material.onBeforeCompile(shader);shaders.push([name,shader,surfaceParameters]);
  }
  const coffee=api.all.find(o=>o.name==='Dark coffee surface recessed below the rim').material;
  const coffeeShader={uniforms:{...ShaderLib.physical.uniforms},vertexShader:ShaderLib.physical.vertexShader,fragmentShader:ShaderLib.physical.fragmentShader};coffee.onBeforeCompile(coffeeShader);shaders.push(['coffee_ripples',coffeeShader,surfaceParameters]);
  shaders.push(['music_steam',api.coffeeSteamMaterials[0]]);
  const lava=lavaMaterials(.1,.3,.04,materials.chrome),glow=createLavaGlow(.1,.2);
  for(const [name,material]of [['lava_wax',lava.wax],['lava_liquid',lava.liquid],['lava_pool',lava.pool],['lava_glow',glow.material]])shaders.push([name,material]);
  const metalShader={uniforms:{...ShaderLib.standard.uniforms},vertexShader:ShaderLib.standard.vertexShader,fragmentShader:ShaderLib.standard.fragmentShader};
  lava.metal.onBeforeCompile(metalShader);shaders.push(['lava_metal',metalShader,{...surfaceParameters,shaderType:'MeshStandardMaterial',clearcoat:false}]);
  const result=spawnSync('python3',[fileURLToPath(new URL('./support-gles.py',import.meta.url))],{
    input:JSON.stringify(shaders.map(([name,shader,parameters])=>postShaderSource(shader,name,parameters))),encoding:'utf8',timeout:15000});
  if(result.status===77||result.error?.code==='ENOENT'){t.skip('native EGL compiler unavailable');return;}
  assert.equal(result.status,0,result.stderr||String(result.error));
  for(const [name]of shaders)assert(result.stdout.includes(`PASS: ${name}`));
});
