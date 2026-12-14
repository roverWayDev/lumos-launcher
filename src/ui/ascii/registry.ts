import {registerScene} from './engine';
import {pineSnow} from './scenes/pineSnow';
import {moonStars} from './scenes/moonStars';
import {anvilSparks} from './scenes/anvilSparks';
import {defaultNoise,createRipple,owlScene,portalScene,lantern,comet} from './scenes/fallback';
import {polarStar,eclipse,silverLake,mistyPine,quietNight,starHorizon,softDrift} from './scenes/walls';
import {homeSky} from './scenes/homeSky';
import {auroraStrip,northernLights,constellationScene} from './scenes/atmosphere';
import {newyearTree} from './scenes/newyearTree';

let registered=false;
export function registerAllScenes(){
 if(registered)return;registered=true;
 registerScene(pineSnow());
 registerScene(moonStars());
 registerScene(anvilSparks());
 registerScene(defaultNoise());
 registerScene(createRipple());
 registerScene(owlScene());
 registerScene(portalScene());
 registerScene(polarStar());
 registerScene(eclipse());
 registerScene(silverLake());
 registerScene(mistyPine());
 registerScene(quietNight());
 registerScene(starHorizon());
 registerScene(softDrift());
 registerScene(lantern());
 registerScene(comet());
 registerScene(auroraStrip());
 registerScene(northernLights());
 registerScene(constellationScene());
 registerScene(homeSky(false));
 registerScene(homeSky(true));
 registerScene(newyearTree());
}
// Сцена по типу сборки: fabric → сосна, vanilla → луна, forge → наковальня, остальное → шум.
export function loaderScene(loader:string):string{
 if(loader==='fabric')return'pine-snow';
 if(loader==='vanilla')return'moon-stars';
 if(loader==='forge'||loader==='neoforge')return'anvil-sparks';
 return'default-noise';
}
// Сцена по обоям (A.2); свои обои / без фона → null.
const WALL_SCENES:Record<string,string>={
 'builtin:north-star':'polar-star',
 'builtin:eclipse':'eclipse',
 'builtin:silver-lake':'silver-lake',
 'builtin:mist':'misty-pine',
 'builtin:night-v2':'quiet-night',
 'builtin:horizon-night':'star-horizon',
 'builtin:horizon-day':'soft-drift',
 'builtin:day-v2':'soft-drift',
 'builtin:light-valley':'soft-drift',
 'builtin:light-mistlake':'misty-pine',
 'builtin:dark-moonlake':'star-horizon',
 'builtin:dark-alpine':'polar-star',
 'builtin:winter':'pine-snow',
 'builtin:alpine':'polar-star',
};
export function wallpaperScene(id:string|null):string|null{return id?WALL_SCENES[id]??null:null}
export const sceneCatalog:[string,string][]=[
 ['newyear-tree','3D Новогодняя ёлка'],
 ['northern-lights','Северное сияние'],['constellation','Созвездия'],['aurora-strip','Световая волна'],
 ['polar-star','Полярная звезда'],['eclipse','Затмение'],['silver-lake','Серебряное озеро'],['misty-pine','Туманный рассвет'],
 ['quiet-night','Ночная тишина'],['star-horizon','Звёздный горизонт'],['soft-drift','Мягкий дрейф'],
 ['pine-snow','Сосна и снег'],['moon-stars','Луна и звёзды'],['anvil-sparks','Наковальня'],['default-noise','Лёгкий шум'],
 ['portal','Портал'],['create-ripple','Рябь'],['lantern','Тёплый факел'],['comet','Комета'],
];
