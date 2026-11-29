export type Lang='ru'|'en';

export function resolveLang(setting?:string):Lang{
 if(setting==='en'||setting==='ru')return setting;
 if(typeof navigator!=='undefined'&&navigator.webdriver)return 'ru';
 if(typeof navigator!=='undefined'&&navigator.language&&!navigator.language.toLowerCase().startsWith('ru'))return 'en';
 return 'ru';
}

export function tr(lang:Lang,ru:string,en:string):string{
 return lang==='en'?en:ru;
}
