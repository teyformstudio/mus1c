// pow(x, 2.) is undefined in GLSL when x is negative. Signed distances and
// angles must be squared by multiplication before taking a Gaussian falloff.
export const signedGaussianGLSL=`float signedGaussian(float x){return exp(-(x*x));}`;

// Float render targets and wide blur kernels must never spread a NaN/Infinity
// over an image tile. Ordinary scene colours are unchanged by this HDR ceiling.
export const finiteHDRGLSL=`
  float finiteHDRChannel(float x){return x>=0.?min(x,64.):0.;}
  vec4 finiteHDR(vec4 c){return vec4(finiteHDRChannel(c.r),finiteHDRChannel(c.g),finiteHDRChannel(c.b),min(finiteHDRChannel(c.a),1.));}
`;

export function withFiniteHDRInput(fragmentShader){
  return fragmentShader.replace('void main()',`${finiteHDRGLSL}\nvoid main()`)
    .replace('texture2D( tDiffuse, vUv )','finiteHDR(texture2D( tDiffuse, vUv ))');
}
