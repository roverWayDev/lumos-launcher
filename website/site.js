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
const comparison=document.querySelector('.theme-comparison');comparison.querySelector('input').addEventListener('input',e=>comparison.querySelector('.compare-frame').style.setProperty('--compare',`${e.target.value}%`));
const screenDialog=document.querySelector('#screen-dialog'),screenFull=document.querySelector('#screen-full'),screenNav=document.querySelector('.screen-dialog-nav'),screenPosition=document.querySelector('.screen-position'),gallery=[...document.querySelectorAll('[data-gallery]')];let galleryIndex=-1;
function showGallery(index){galleryIndex=(index+gallery.length)%gallery.length;const item=gallery[galleryIndex];screenFull.src=item.dataset.gallery;screenFull.alt='Экран Lumos: '+item.dataset.label;screenPosition.textContent=`${item.dataset.label} · ${galleryIndex+1} / ${gallery.length}`}
document.querySelector('.screen-zoom').addEventListener('click',()=>{galleryIndex=-1;screenNav.hidden=true;screenFull.src=image.src;screenFull.alt=image.alt;screenDialog.showModal()});document.querySelector('.screen-dialog-close').addEventListener('click',()=>screenDialog.close());screenDialog.addEventListener('click',e=>{if(e.target===screenDialog)screenDialog.close()});gallery.forEach((item,index)=>item.addEventListener('click',()=>{screenNav.hidden=false;showGallery(index);screenDialog.showModal()}));document.querySelector('.screen-prev').addEventListener('click',()=>showGallery(galleryIndex-1));document.querySelector('.screen-next').addEventListener('click',()=>showGallery(galleryIndex+1));screenDialog.addEventListener('keydown',e=>{if(galleryIndex<0)return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();showGallery(galleryIndex+(e.key==='ArrowRight'?1:-1))}});
if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&'IntersectionObserver'in window){const io=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('is-visible');io.unobserve(e.target)}}),{threshold:.12});document.querySelectorAll('.product,.discover,.care,.art-section,.status,.limits,.release-panel').forEach(el=>{el.classList.add('will-reveal');io.observe(el)})}
