import * as THREE from 'three';

// Geometry ends at the ellipse, not at the corners of a textured billboard.
// There is no canvas / alpha texture that can become an opaque black rectangle.
export function createLavaGlow(width,height){
  const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,
    uniforms:{colour:{value:new THREE.Color(0xff1548)},strength:{value:.42}},
    vertexShader:`varying vec2 vGlow;void main(){
      vGlow=position.xy;
      vec4 centre=modelViewMatrix*vec4(0.,0.,0.,1.);
      centre.xy+=position.xy*vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));
      gl_Position=projectionMatrix*centre;
    }`,
    fragmentShader:`varying vec2 vGlow;uniform vec3 colour;uniform float strength;void main(){
      float radius=length(vGlow);if(radius>=1.)discard;
      float alpha=radius<.4?mix(.24,.13,radius/.4):.13*(1.-(radius-.4)/.6);
      alpha*=strength;if(alpha<.0001)discard;
      gl_FragColor=vec4(colour,alpha);
      #include <colorspace_fragment>
    }`});
  const glow=new THREE.Mesh(new THREE.CircleGeometry(1,48),material);glow.name='Soft local red glow around the liquid';
  glow.scale.set(width/2,height/2,1);glow.frustumCulled=false;glow.castShadow=false;glow.receiveShadow=false;return glow;
}
