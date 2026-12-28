const root=document.documentElement;
const button=document.querySelector('.theme-toggle');
const image=document.querySelector('#launcher-image');
const source=document.querySelector('#launcher-source');
let screen='home';
function apply(theme){root.dataset.theme=theme;if(!button)return;button.setAttribute('aria-pressed',String(theme==='light'));button.setAttribute('aria-label',theme==='light'?'Включить тёмную тему':'Включить светлую тему');button.querySelector('span').textContent=theme==='light'?'Тёмная тема':'Светлая тема';if(!image||!source)return;const path=`assets/screen-${screen}-${theme}.png`;image.src=path;source.srcset=path;const hero=document.querySelector('#hero-screen');if(hero)hero.src=`assets/screen-home-${theme}.png`;}
let saved;try{saved=localStorage.getItem('lumos-site-theme')}catch{}
apply(saved==='light'||saved==='dark'?saved:'dark');
button?.addEventListener('click',()=>{const theme=root.dataset.theme==='dark'?'light':'dark';apply(theme);try{localStorage.setItem('lumos-site-theme',theme)}catch{}});
// ASCII-сова на странице моргает глазами
const owlPre=document.querySelector('.footer-ascii');
if(owlPre){setInterval(()=>{const blink=owlPre.textContent.includes('(O,O)');owlPre.textContent=blink?owlPre.textContent.replace('(O,O)','(-,-)').replace(/O\)/g,'-)'):owlPre.textContent.replace('(-,-)','(O,O)');},3600);}

const track=document.querySelector('.art-track');
document.querySelector('.art-prev')?.addEventListener('click',()=>track.scrollBy({left:-track.clientWidth*.75,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}));
document.querySelector('.art-next')?.addEventListener('click',()=>track.scrollBy({left:track.clientWidth*.75,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}));

const labels={home:'Главная',instances:'Сборки',catalog:'Каталог',settings:'Настройки'};
const descriptions={home:'Сборки и быстрый запуск — на одном экране.',instances:'Выбирайте версию, управляйте сборками и запускайте игру.',catalog:'Находите дополнения и проверяйте совместимость с выбранной сборкой.',settings:'Меняйте оформление, параметры Java и настройки игры.'};
document.querySelectorAll('[data-screen]').forEach(tab=>tab.addEventListener('click',()=>{screen=tab.dataset.screen;document.querySelectorAll('[data-screen]').forEach(b=>b.setAttribute('aria-pressed',String(b===tab)));document.querySelector('#screen-caption').textContent=labels[screen]+' Lumos';document.querySelector('#screen-description').textContent=descriptions[screen];image.alt='Реальный экран Lumos: '+labels[screen];apply(root.dataset.theme)}));
const comparison=document.querySelector('.theme-comparison');if(comparison)comparison.querySelector('input')?.addEventListener('input',e=>comparison.querySelector('.compare-frame').style.setProperty('--compare',`${e.target.value}%`));
const screenDialog=document.querySelector('#screen-dialog'),screenFull=document.querySelector('#screen-full'),screenNav=document.querySelector('.screen-dialog-nav'),screenPosition=document.querySelector('.screen-position'),gallery=[...document.querySelectorAll('[data-gallery]')];let galleryIndex=-1;
function showGallery(index){galleryIndex=(index+gallery.length)%gallery.length;const item=gallery[galleryIndex];screenFull.src=item.dataset.gallery;screenFull.alt='Экран Lumos: '+item.dataset.label;screenPosition.textContent=`${item.dataset.label} · ${galleryIndex+1} / ${gallery.length}`}
if(screenDialog){document.querySelector('.screen-zoom')?.addEventListener('click',()=>{galleryIndex=-1;screenNav.hidden=true;screenFull.src=image.src;screenFull.alt=image.alt;screenDialog.showModal()});document.querySelector('.screen-dialog-close')?.addEventListener('click',()=>screenDialog.close());screenDialog.addEventListener('click',e=>{if(e.target===screenDialog)screenDialog.close()});gallery.forEach((item,index)=>item.addEventListener('click',()=>{screenNav.hidden=false;showGallery(index);screenDialog.showModal()}));document.querySelector('.screen-prev')?.addEventListener('click',()=>showGallery(galleryIndex-1));document.querySelector('.screen-next')?.addEventListener('click',()=>showGallery(galleryIndex+1));screenDialog.addEventListener('keydown',e=>{if(galleryIndex<0)return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();showGallery(galleryIndex+(e.key==='ArrowRight'?1:-1))}});}
if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&'IntersectionObserver'in window){const io=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('is-visible');io.unobserve(e.target)}}),{threshold:.12});document.querySelectorAll('.product,.discover,.care,.art-section,.status,.limits,.release-panel').forEach(el=>{el.classList.add('will-reveal');io.observe(el)})}

const templateData={
 maxfps:{title:'Максимум FPS Pack',enTitle:'Max FPS Pack',loader:'Fabric · Minecraft 1.21.4',desc:'Чистая производительность без лишних модов — для высокого FPS и стабильного времени кадра.',enDesc:'Pure performance with zero bloat — smooth frame times and high FPS out of the box.',mods:['Sodium','Lithium','FerriteCore','EntityCulling']},
 skins:{title:'Lumos Skins + Ванилла+',enTitle:'Lumos Skins + Vanilla+',loader:'Fabric · Minecraft 1.20.1',desc:'Автоустановка встроенного мода Lumos Skins (Mojang + Ely.by + Cloud) и базовых QoL-модов.',enDesc:'Includes the bundled Lumos Skins mod (Mojang + Ely.by + Cloud) with clean Vanilla+ QoL tweaks.',mods:['Lumos Skins 0.1.0','Fabric API','AppleSkin','Jade','Zoomify']},
 shaders:{title:'Шейдеры Iris Ready',enTitle:'Iris Shaders Ready',loader:'Fabric · Minecraft 1.21.4',desc:'Автоматически подобранные совместимые версии Iris и Sodium без конфликтов библиотек.',enDesc:'Automatically matches compatible Iris & Sodium releases with zero dependency mismatches.',mods:['Iris Shaders','Sodium (matched)','Indium / Fabric API','Lithium']},
 coop:{title:'Кооп с друзьями',enTitle:'Co-op & Voice Pack',loader:'Fabric · Minecraft 1.21.4',desc:'Голосовой чат прямо в игре плюс комнаты совместной игры по коду в интерфейсе Lumos.',enDesc:'Proximity voice chat paired with Lumos 1-click co-op room codes and LAN sharing.',mods:['Simple Voice Chat','Sodium','Lithium','Mod Menu']},
 rpg:{title:'Приключения Forge',enTitle:'Adventure Forge',loader:'Forge · Minecraft 1.20.1',desc:'Карта мира, рецепты, подсказки блоков и оптимизация Embeddium под классический Forge.',enDesc:'World minimap, tooltips, recipe browser, and Embeddium optimization pre-tuned for Forge.',mods:['Embeddium','Xaero Minimap','Jade','JEI','Oculus']}
};
document.querySelectorAll('[data-template]').forEach(btn=>btn.addEventListener('click',()=>{
 const item=templateData[btn.dataset.template];if(!item)return;
 const en=document.documentElement.lang==='en';
 document.querySelectorAll('[data-template]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
 const t=document.querySelector('#tpl-title'),l=document.querySelector('#tpl-loader'),d=document.querySelector('#tpl-desc'),m=document.querySelector('#tpl-mods');
 if(t)t.textContent=en?item.enTitle:item.title;
 if(l)l.textContent=item.loader;
 if(d)d.textContent=en?item.enDesc:item.desc;
 if(m){m.textContent='';item.mods.forEach(x=>{const s=document.createElement('span');s.textContent=x;m.appendChild(s);});}
}));
document.querySelectorAll('[data-copy-hash]').forEach(btn=>btn.addEventListener('click',()=>{
 const hash=btn.dataset.copyHash||'';
 void navigator.clipboard?.writeText(hash).catch(()=>{});
 const orig=btn.textContent;
 btn.textContent=document.documentElement.lang==='en'?'Copied ✓':'Скопировано ✓';
 setTimeout(()=>{btn.textContent=orig},1800);
}));
const featSearch=document.querySelector('#feature-search'),featCount=document.querySelector('#feature-count'),featCards=[...document.querySelectorAll('#feature-grid .matrix-card')];
if(featSearch&&featCards.length){featSearch.addEventListener('input',()=>{const q=featSearch.value.trim().toLocaleLowerCase('ru');let vis=0;featCards.forEach(c=>{const show=!q||c.textContent.toLocaleLowerCase('ru').includes(q);c.hidden=!show;if(show)vis++});if(featCount)featCount.textContent=`Разделов: ${vis}`})}
document.querySelectorAll('[data-copy-code]').forEach(btn=>btn.addEventListener('click',()=>{
 const pre=btn.closest('.docs-code-wrap')?.querySelector('pre');
 const text=pre?.textContent?.trim()||'';
 if(!text)return;
 void navigator.clipboard?.writeText(text).catch(()=>{});
 const orig=btn.textContent;
 btn.textContent='Скопировано ✓';
 setTimeout(()=>{btn.textContent=orig},1800);
}));
const tocLinks=[...document.querySelectorAll('.docs-toc a[href^="#"]')];
if(tocLinks.length&&'IntersectionObserver'in window){
 const ioDocs=new IntersectionObserver(entries=>{entries.forEach(e=>{if(e.isIntersecting){tocLinks.forEach(a=>a.classList.toggle('is-active',a.getAttribute('href')==='#'+e.target.id))}})},{rootMargin:'-120px 0px -65% 0px'});
 document.querySelectorAll('.docs-section[id]').forEach(s=>ioDocs.observe(s));
}
(()=>{
 const countEls=[...document.querySelectorAll('[data-dl-count]')];
 const labelEls=[...document.querySelectorAll('[data-dl-label]')];
 if(!countEls.length)return;
 const CACHE_KEY='lumos_dl_stats_v1';
 const pluralRu=(n)=>{
  const m10=n%10,m100=n%100;
  if(m10===1&&m100!==11)return 'скачивание';
  if(m10>=2&&m10<=4&&(m100<12||m100>14))return 'скачивания';
  return 'скачиваний';
 };
 const render=(total)=>{
  if(!Number.isFinite(total)||total<0)return;
  const isEn=(document.documentElement.lang||'ru').toLowerCase().startsWith('en');
  const formatted=new Intl.NumberFormat(isEn?'en-US':'ru-RU').format(total);
  countEls.forEach(el=>{el.textContent=formatted});
  labelEls.forEach(el=>{el.textContent=isEn?(total===1?'download':'downloads'):pluralRu(total)});
 };
 let currentTotal=Number(countEls[0]?.textContent?.replace(/\D+/g,'')||0);
 try{
  const cached=JSON.parse(localStorage.getItem(CACHE_KEY)||'null');
  if(cached&&typeof cached.total==='number'){currentTotal=Math.max(currentTotal,cached.total);render(currentTotal);}
 }catch{}
 if(location.hostname==='lumos-site.test')return;
 const refresh=async()=>{
  try{
   const res=await fetch('https://api.github.com/repos/roverWayDev/lumos-launcher/releases?per_page=100',{cache:'no-store',headers:{Accept:'application/vnd.github+json'}});
   if(!res.ok)return;
   const releases=await res.json();
   if(!Array.isArray(releases))return;
   let total=0;
   for(const r of releases){
    for(const a of (r.assets||[])){
     if(/\.exe$/i.test(a.name||''))total+=Number(a.download_count||0);
    }
   }
   let optimisticTs=0;
   try{const c=JSON.parse(localStorage.getItem(CACHE_KEY)||'null');if(c?.optimisticTs)optimisticTs=c.optimisticTs;}catch{}
   if(Date.now()-optimisticTs<300000)total=Math.max(total,currentTotal);
   currentTotal=total;
   render(total);
   try{localStorage.setItem(CACHE_KEY,JSON.stringify({total,ts:Date.now(),optimisticTs}))}catch{}
  }catch{}
 };
 document.querySelectorAll('a[href*="/releases/latest"]').forEach(link=>{
  link.addEventListener('click',()=>{
   currentTotal+=1;
   render(currentTotal);
   try{localStorage.setItem(CACHE_KEY,JSON.stringify({total:currentTotal,ts:Date.now(),optimisticTs:Date.now()}))}catch{}
   setTimeout(()=>{void refresh()},4000);
  });
 });
 void refresh();
 setInterval(()=>{if(!document.hidden)void refresh()},30000);
})();

// Лёгкий зимний снегопад на сайте (уважает prefers-reduced-motion)
(()=>{
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const c=document.createElement('canvas');
 c.setAttribute('aria-hidden','true');
 Object.assign(c.style,{position:'fixed',inset:'0',pointerEvents:'none',zIndex:'1'});
 document.body.appendChild(c);
 const ctx=c.getContext('2d');if(!ctx)return;
 let w=0,h=0,raf=0,paused=document.hidden;
 const resize=()=>{const d=Math.min(devicePixelRatio||1,2);w=innerWidth;h=innerHeight;c.width=Math.floor(w*d);c.height=Math.floor(h*d);c.style.width=w+'px';c.style.height=h+'px';ctx.setTransform(d,0,0,d,0,0);};
 resize();
 const flakes=Array.from({length:28},()=>({x:Math.random()*w,y:Math.random()*h,r:1+Math.random()*1.6,s:.3+Math.random()*.5,d:.15+Math.random()*.25,p:Math.random()*6.28,a:.2+Math.random()*.35}));
 const tick=()=>{
  raf=0;if(paused)return;
  ctx.clearRect(0,0,w,h);
  const rgb=root.dataset.theme==='light'?'110,136,168':'232,242,255';
  for(const f of flakes){
   f.y+=f.s;f.p+=.011;f.x+=Math.sin(f.p)*f.d;
   if(f.y>h+5){f.y=-5;f.x=Math.random()*w;}
   if(f.x>w+5)f.x=-5;else if(f.x<-5)f.x=w+5;
   ctx.beginPath();ctx.arc(f.x,f.y,f.r,0,6.283);ctx.fillStyle=`rgba(${rgb},${f.a})`;ctx.fill();
  }
  raf=requestAnimationFrame(tick);
 };
 addEventListener('resize',resize);
 document.addEventListener('visibilitychange',()=>{paused=document.hidden;if(!paused&&!raf)raf=requestAnimationFrame(tick);});
 raf=requestAnimationFrame(tick);
})();

// Таймер до Нового года по МСК (UTC+3)
(()=>{
 const d=document.getElementById('ny-days'),h=document.getElementById('ny-hours'),m=document.getElementById('ny-mins'),s=document.getElementById('ny-secs'),title=document.getElementById('ny-title');
 if(!d||!h||!m||!s)return;
 const target=Date.parse('2027-01-01T00:00:00+03:00');
 const pad=n=>String(n).padStart(2,'0');
 const tick=()=>{
  const diff=target-Date.now();
  if(diff<=0){
   if(title)title.textContent='С Новым 2027 годом! ✦';
   d.textContent='00';h.textContent='00';m.textContent='00';s.textContent='00';
   return;
  }
  const sec=Math.floor(diff/1000);
  d.textContent=pad(Math.floor(sec/86400));
  h.textContent=pad(Math.floor((sec%86400)/3600));
  m.textContent=pad(Math.floor((sec%3600)/60));
  s.textContent=pad(sec%60);
 };
 tick();
 setInterval(tick,1000);
})();
