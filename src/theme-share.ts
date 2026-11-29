import type {AsciiConfigDto} from './api';
import {visualThemes} from './visual-themes';

export type ThemeBundle={
 v:1;
 settings:Record<string,string>;
 ascii?:Partial<AsciiConfigDto>;
};

const ALLOWED_KEYS=['visualTheme','themeMode','accent','buttonColor','canvasColor','font','radius','density','surfaceStyle','panelOpacity','panelBlur','overlayBlur','motionLevel','backgroundImage','backgroundBlur','backgroundOpacity','backgroundFit','navPosition','navLabels','navWidth'] as const;

const CHOICES:Record<string,string[]>={
 visualTheme:visualThemes.map(t=>t.id),
 themeMode:['dark','deep','light'],
 font:['Segoe UI','Segoe UI Variable','Tahoma','Arial'],
 density:['comfortable','compact'],
 surfaceStyle:['matte','glass'],
 motionLevel:['calm','expressive'],
 backgroundFit:['cover','contain'],
 navPosition:['left','right'],
 navLabels:['on','off'],
};

const RANGES:Record<string,[number,number]>={
 radius:[0,18],
 panelOpacity:[40,100],
 panelBlur:[0,30],
 overlayBlur:[0,12],
 backgroundBlur:[0,24],
 backgroundOpacity:[0,60],
 navWidth:[180,260],
};

function toB64Url(bytes:Uint8Array){
 let bin='';
 for(let i=0;i<bytes.length;i++)bin+=String.fromCharCode(bytes[i]);
 return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}

function fromB64Url(str:string){
 const norm=str.replace(/-/g,'+').replace(/_/g,'/');
 const pad=norm.length%4?norm+'='.repeat(4-norm.length%4):norm;
 const bin=atob(pad);
 const bytes=new Uint8Array(bin.length);
 for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
 return bytes;
}

export async function exportThemeCode(settings:Record<string,string>,ascii?:AsciiConfigDto|null):Promise<string>{
 const picked:Record<string,string>={};
 for(const k of ALLOWED_KEYS){
  if(settings[k]!==undefined&&settings[k]!=='')picked[k]=settings[k];
 }
 const payload:ThemeBundle={
  v:1,
  settings:picked,
  ascii:ascii?{enabled:ascii.enabled,density:ascii.density,speed:ascii.speed,fps:ascii.fps,charset:ascii.charset,scene:ascii.scene}:undefined,
 };
 const raw=new TextEncoder().encode(JSON.stringify(payload));
 if(typeof CompressionStream!=='undefined'){
  const cs=new CompressionStream('deflate-raw');
  const writer=cs.writable.getWriter();
  await writer.write(raw);
  await writer.close();
  const compressed=new Uint8Array(await new Response(cs.readable).arrayBuffer());
  return 'LUMOS1:'+toB64Url(compressed);
 }
 return 'LUMOS0:'+toB64Url(raw);
}

export async function parseThemeCode(rawCode:string):Promise<ThemeBundle>{
 const trimmed=rawCode.trim();
 if(!trimmed.startsWith('LUMOS1:')&&!trimmed.startsWith('LUMOS0:')){
  throw new Error('Ожидается код темы с префиксом LUMOS1: или LUMOS0:');
 }
 if(trimmed.length>32768)throw new Error('Строка темы слишком длинная');

 let jsonText='';
 try{
  const body=fromB64Url(trimmed.slice(7));
  if(trimmed.startsWith('LUMOS1:')){
   if(typeof DecompressionStream==='undefined')throw new Error('Браузер не поддерживает распаковку deflate');
   const ds=new DecompressionStream('deflate-raw');
   const writer=ds.writable.getWriter();
   await writer.write(body);
   await writer.close();
   const decompressed=await new Response(ds.readable).arrayBuffer();
   if(decompressed.byteLength>32768)throw new Error('Данные темы превышают лимит');
   jsonText=new TextDecoder().decode(decompressed);
  }else{
   jsonText=new TextDecoder().decode(body);
  }
 }catch(e){
  throw new Error(e instanceof Error&&e.message.includes('лимит')?e.message:'Не удалось декодировать строку темы: данные повреждены');
 }

 let parsed:unknown;
 try{parsed=JSON.parse(jsonText)}catch{throw new Error('Повреждённый JSON внутри кода темы')}
 if(!parsed||typeof parsed!=='object'||(parsed as {v?:unknown}).v!==1){
  throw new Error('Неподдерживаемая версия или структура кода темы');
 }
 const rawSettings=(parsed as {settings?:unknown}).settings;
 if(!rawSettings||typeof rawSettings!=='object')throw new Error('В коде темы отсутствуют настройки');

 const clean:Record<string,string>={};
 for(const key of ALLOWED_KEYS){
  const val=(rawSettings as Record<string,unknown>)[key];
  if(typeof val!=='string')continue;
  if(['accent','buttonColor','canvasColor'].includes(key)){
   if(/^#[0-9a-f]{6}$/i.test(val))clean[key]=val;
   continue;
  }
  if(CHOICES[key]){
   if(CHOICES[key].includes(val))clean[key]=val;
   continue;
  }
  if(RANGES[key]){
   const n=Number(val);
   const [min,max]=RANGES[key];
   if(Number.isInteger(n)&&n>=min&&n<=max)clean[key]=String(n);
   continue;
  }
  if(key==='backgroundImage'){
   // Внешние локальные пути чужого ПК отбрасываем; встроенные id пропускаем безопасно.
   if(!val.endsWith('.png')&&val.length<=64)clean[key]=val;
  }
 }

 let cleanAscii:Partial<AsciiConfigDto>|undefined;
 const rawAscii=(parsed as {ascii?:unknown}).ascii;
 if(rawAscii&&typeof rawAscii==='object'){
  const a=rawAscii as Record<string,unknown>;
  cleanAscii={};
  if(typeof a.enabled==='boolean')cleanAscii.enabled=a.enabled;
  if(typeof a.density==='number'&&Number.isFinite(a.density))cleanAscii.density=Math.min(1,Math.max(0.1,a.density));
  if(typeof a.speed==='number'&&Number.isFinite(a.speed))cleanAscii.speed=Math.min(2,Math.max(0.25,a.speed));
  if(typeof a.fps==='number'&&[10,15,30,45,60].includes(a.fps))cleanAscii.fps=a.fps;
  if(typeof a.charset==='string'&&['dots','blocks','minimal'].includes(a.charset))cleanAscii.charset=a.charset as AsciiConfigDto['charset'];
  if(typeof a.scene==='string'&&a.scene.length<=64)cleanAscii.scene=a.scene;
 }

 return {v:1,settings:clean,ascii:cleanAscii};
}
