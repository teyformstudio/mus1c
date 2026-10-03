// Preset IDs stay stable when a style is reworked; film styles keep their ink.
const plates=(cool,warm,accent,spacing=6.8,angle=.64,gain=1)=>({cool,warm,accent,spacing,angle,gain});
export const artPresets=Object.freeze({
  1:{name:'Dynamic · Electric Tangerine',slug:'manga-electric-tangerine',animation:'sonic-rays',camera:{speed:1.2,impact:true},...plates(
    [[.11,.17,.34],[.18,.38,.74],[.35,.69,1.],[.83,.95,1.]],
    [[.35,.15,.09],[.74,.29,.12],[1.,.60,.19],[1.,.94,.72]],[1.,.44,.16],6.2,.40,1.10)},
  2:{name:'Cinema · Morning Sun',slug:'cinema-morning-sun',render:'film',animation:'sun-prisms',accent:[1.,.85,.47],gain:1.05},
  3:{name:'Dynamic · Acid Bloom',slug:'manga-acid-bloom',animation:'ink-bloom',camera:{speed:1.2,impact:true},...plates(
    [[.09,.21,.16],[.18,.54,.33],[.50,1.,.60],[.92,1.,.77]],
    [[.24,.06,.25],[.65,.23,.54],[1.,.46,.78],[1.,.88,.95]],[1.,.34,.74],8.4,-.35,1.25)},
  4:{name:'Manga · Coral Daydream',slug:'manga-coral-daydream',animation:'ripple-hearts',typography:'split',...plates(
    [[.10,.28,.30],[.12,.53,.59],[.46,.87,.88],[.86,1.,.96]],
    [[.27,.10,.09],[.80,.30,.25],[1.,.64,.47],[1.,.93,.78]],[1.,.34,.31],10.0,.78,1.13)},
  5:{name:'Cinema · Golden Hour',slug:'cinema-golden-hour',render:'film',animation:'ribbon-orbit',accent:[1.,.65,.27],gain:1.10},
  8:{name:'Manga · Violet Starlight',slug:'manga-violet-starlight',animation:'chrome-constellation',typography:'echo',...plates(
    [[.18,.10,.36],[.38,.26,.63],[.69,.57,.95],[.94,.90,1.]],
    [[.26,.12,.07],[.74,.42,.15],[1.,.79,.33],[1.,.96,.78]],[1.,.81,.32],8.8,1.12,1.07)},
  9:{name:'Manga · Neon Tokyo',slug:'manga-neon-tokyo',animation:'ink-trails',...plates(
    [[.045,.066,.16],[.11,.32,.48],[.31,.76,.78],[.83,.98,.93]],
    [[.12,.038,.20],[.43,.12,.40],[.97,.27,.50],[1.,.79,.64]],[.97,.32,.64])}
});
export const isArtPreset=id=>Object.hasOwn(artPresets,id);
export const isMangaPreset=id=>isArtPreset(id)&&artPresets[id].render!=='film';
export const isCinemaPreset=id=>artPresets[id]?.render==='film';
export const PRESET_IDS=Object.freeze([0,1,2,3,4,5,6,7,8,9,10]);
export const presetSlug=id=>artPresets[id]?.slug??({0:'main',6:'black-white',7:'sci-fi',10:'matrix'}[id]??'main');
export const musicStyles=Object.freeze({
  ...artPresets,
  0:{animation:'speaker-rings',accent:[1.,.69,.34],gain:.82},
  6:{animation:'paper-slashes',accent:[.96,.96,.95],gain:1.12},
  7:{animation:'holo-scan',accent:[.25,.94,1.],gain:1.12},
  10:{animation:'code-spires',accent:[.44,1.,.58],gain:1.25}
});
