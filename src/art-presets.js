// Display-space pigment plates. Photographic grades keep their original IDs.
const plates=(cool,warm,accent,spacing=6.8,angle=.64,gain=1)=>({cool,warm,accent,spacing,angle,gain});
export const artPresets=Object.freeze({
  1:{name:'Manga · Electric Tangerine',slug:'manga-electric-tangerine',animation:'sonic-rays',camera:{speed:4.2,easing:.80},...plates(
    [[.024,.040,.15],[.10,.23,.58],[.26,.56,.98],[.77,.90,1.]],
    [[.13,.045,.06],[.52,.18,.12],[1.,.47,.12],[1.,.86,.62]],[1.,.36,.14],6.2,.40,1.10)},
  2:{name:'Manga · Ultraviolet',slug:'manga-ultraviolet',animation:'orbital-glyphs',...plates(
    [[.075,.032,.16],[.32,.14,.51],[.68,.40,.96],[.94,.82,1.]],
    [[.10,.095,.05],[.36,.40,.10],[.80,.94,.28],[.97,1.,.73]],[.94,.76,.28],7.3,.95,1.18)},
  3:{name:'Manga · Acid Bloom',slug:'manga-acid-bloom',animation:'ink-bloom',camera:{speed:4.8,easing:.84},...plates(
    [[.023,.087,.088],[.10,.34,.24],[.42,.91,.53],[.84,1.,.72]],
    [[.15,.026,.16],[.49,.12,.36],[1.,.32,.72],[1.,.79,.91]],[1.,.26,.66],6.4,-.35,1.25)},
  4:{name:'Manga · Cherry Wave',slug:'manga-cherry-wave',animation:'ripple-hearts',...plates(
    [[.042,.025,.15],[.16,.18,.48],[.44,.47,.88],[.82,.83,1.]],
    [[.17,.024,.066],[.56,.085,.19],[1.,.30,.40],[1.,.82,.67]],[1.,.26,.43],7.0,.78,1.13)},
  5:{name:'Manga · Peach Orbit',slug:'manga-peach-orbit',animation:'ribbon-orbit',...plates(
    [[.027,.075,.14],[.12,.35,.48],[.31,.77,.82],[.79,.99,.97]],
    [[.16,.046,.085],[.52,.18,.24],[.97,.52,.50],[1.,.88,.73]],[1.,.48,.63],7.6,-.68,.95)},
  8:{name:'Manga · Rose Chrome',slug:'manga-rose-chrome',animation:'chrome-constellation',...plates(
    [[.040,.051,.12],[.20,.29,.43],[.52,.75,.86],[.87,.97,1.]],
    [[.15,.033,.12],[.43,.14,.33],[.99,.40,.70],[1.,.83,.87]],[1.,.36,.68],6.6,1.12,1.07)},
  9:{name:'Manga · Neon Tokyo',slug:'manga-neon-tokyo',animation:'ink-trails',...plates(
    [[.045,.066,.16],[.11,.32,.48],[.31,.76,.78],[.83,.98,.93]],
    [[.12,.038,.20],[.43,.12,.40],[.97,.27,.50],[1.,.79,.64]],[.97,.32,.64])}
});
export const isArtPreset=id=>Object.hasOwn(artPresets,id);
export const PRESET_IDS=Object.freeze([0,1,2,3,4,5,6,7,8,9,10]);
export const presetSlug=id=>artPresets[id]?.slug??({0:'main',6:'black-white',7:'sci-fi',10:'matrix'}[id]??'main');
