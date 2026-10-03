// One display-referred white curve for every visual style. The toe and lower
// midtones are exact identity; only the upper half reaches further towards
// SDR white. The smooth, monotonic shoulder retains detail without clipping.
export const highlightSettings=Object.freeze({knee:.50,shoulder:.94,strength:.84});
export const displayHighlightsGLSL=`
  vec3 openDisplayHighlights(vec3 colour){
    vec3 c=clamp(colour,vec3(0.),vec3(1.));
    float light=dot(c,vec3(.2126,.7152,.0722));
    float white=smoothstep(${highlightSettings.knee.toFixed(4)},${highlightSettings.shoulder.toFixed(4)},light)*${highlightSettings.strength.toFixed(4)};
    // Converging bright pigment to white keeps channel ordering and hue;
    // independently clipping lifted RGB channels would colour the highlights.
    return mix(c,vec3(1.),white);
  }
`;
