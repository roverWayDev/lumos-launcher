(()=>{
 const saved=localStorage.getItem('lumos-site-lang');
 const auto=navigator.webdriver?'ru':((navigator.language||'').toLowerCase().startsWith('ru')?'ru':'en');
 let current=(saved==='en'||saved==='ru')?saved:auto;

 const dict=new Map([
  ['Главная','Home'],['Скачать','Download'],['Перспективы','Roadmap'],['Войти','Sign in'],['Светлая тема','Light theme'],['Тёмная тема','Dark theme'],
  ['Ваши миры.','Your worlds.'],['Ваш Lumos.','Your Lumos.'],['Создавайте сборки, находите дополнения и настраивайте игру под себя — всё в одном лаунчере.','Create isolated instances, browse mods, and customize your Minecraft setup in one clean launcher.'],
  ['Скачать установщик ','Download Installer '],['Статус релиза ','Release Status '],['Windows 10 / 11 · Работает без обязательного аккаунта','Windows 10 / 11 · No forced account or license'],
  ['Всё под контролем','Fully Isolated'],['Сборки, моды и настройки рядом','Instances, mods & configs stay separate'],
  ['Играйте по-своему','Your Way'],['Свой стиль и свои миры','Custom skins, themes & Java profiles'],
  ['Без обязательного аккаунта','Offline Ready'],['Локальная работа на вашем ПК','Runs offline directly on your PC'],
  ['Знакомая игра.','Familiar game.'],['Ваш порядок.','Your order.'],
  ['Сборки','Instances'],['Каталог','Catalog'],['Настройки','Settings'],['Увеличить ↗','Zoom ↗'],
  ['Сборки и быстрый запуск — на одном экране.','Instances, live server ping, and 1-click launch on one screen.'],
  ['Одна версия — своё пространство.','One version — its own space.'],['Нужное находится внутри.','Everything built right in.'],['Меньше лишних движений.','Less friction, more play.'],
  ['Ваши сборки','Your Builds'],['От версии до игры.','From version to launch.'],['Всё по шагам.','Step by step.'],
  ['Выберите версию Minecraft','Pick a Minecraft version'],['Подберите загрузчик','Choose a mod loader'],['Добавьте дополнения и запустите игру','Add mods & press Play'],
  ['Сделано для игры','Made for Playing'],['Всё, что нужно.','Everything you need.'],['В одном месте.','In one place.'],
  ['Персонализация','Personalization'],['Светлая или тёмная?','Light or Dark?'],['Сравните реальные экраны лаунчера.','Compare real launcher screens.'],
  ['Ваши миры','Your worlds'],['имеют значение.','matter.'],['Галерея','Gallery'],['Посмотрите ближе.','Take a closer look.'],
  ['Возможности','Features'],['версии 0.2.0.','in 0.2.0.'],['Доступно уже сейчас','Available now'],['В ближайших обновлениях','Up next'],
  ['Перед знакомством','FAQ'],['Нужно покупать аккаунт или лицензию?','Do I need to buy an account or license?'],['Какие системные требования для запуска?','What are the system requirements?'],['Мой скин увидят все игроки?','Will other players see my skin?'],
  ['Windows · версия 0.2.0','Windows · v0.2.0'],['доступен для установки.','is ready to install.'],['Скачать с GitHub ↗','Download from GitHub ↗'],
  ['Понравился Lumos?','Enjoying Lumos?'],['⭐ Поставить звезду на GitHub','⭐ Star on GitHub'],['Создано для ваших миров.','Built for your worlds.'],
  ['Один установщик.','One installer.'],['И вы в игре.','And you are in.'],['Три шага до игры','Three steps to play'],
  ['Установите Lumos','Install Lumos'],['Создайте сборку','Create an instance'],['Играйте','Play'],
  ['Системные требования','System Requirements'],['Минимальные','Minimum'],['Рекомендуемые','Recommended'],
  ['Про SmartScreen и «неизвестного издателя»','About Windows SmartScreen'],['История','Story'],['Окно, профиль','A window, a profile'],['и кнопка «Играть».','and a Play button.'],
  ['Куда двигаемся дальше.','Where we are heading next.'],['Дальше по плану','Planned'],['Уже работает','Already working'],
  ['50.8 МБ','50.8 MB'],['установщик','installer'],['~47 МБ','~47 MB'],['ОЗУ в работе','idle RAM'],['EN / RU','EN / RU'],['два языка','bilingual UI'],['MIT','MIT'],['открытый код','open source'],
  ['Готовые шаблоны','Starter Templates'],['Соберите мир в один клик.','Assemble a pack in one click.'],
  ['Совместимые моды подбираются автоматически под выбранный загрузчик и версию Minecraft — без конфликтов Iris и Sodium.','Compatible mods are resolved automatically for your chosen loader & Minecraft release — no Iris/Sodium conflicts.'],
  ['Максимум FPS','Max FPS'],['1.20.1 + Lumos Skins','1.20.1 + Lumos Skins'],['Шейдеры Iris','Iris Shaders'],['Кооп с друзьями','Co-op & Voice'],['Приключения Forge','Adventure Forge'],
  ['Максимум FPS Pack','Max FPS Pack'],['Чистая производительность без лишних модов — для высокого FPS и стабильного времени кадра.','Pure performance with zero bloat — smooth frame times and high FPS out of the box.'],
  ['Нативный установщик (50.8 МБ · приложение 37.4 МБ, ядро Rust ~47 МБ ОЗУ) опубликован на GitHub. Никаких лишних сервисов — Java и файлы игры Lumos скачает сам.','Native Windows installer (50.8 MB · 37.4 MB app, ~47 MB Rust core RAM) published on GitHub. Zero adware — Lumos fetches Java and game files automatically.'],
  ['Пользовательское соглашение','Terms of Use'],['Политика конфиденциальности','Privacy Policy'],['💛 Поддержать на Boosty ↗','💛 Support on Boosty ↗'],['Поддержать (Boosty)','Support (Boosty)'],
  ['Копировать','Copy'],['Посмотреть лаунчер ','Explore Launcher '],['Скачать с GitHub ','Download from GitHub '],
  ['Аккаунт Lumos','Lumos Account'],['Для друзей и общих скинов.','For friends and shared skins.'],['Регистрация','Create account'],['Ник Lumos','Lumos username'],['Почта','Email'],['Пароль','Password']
 ]);

 const orig=new Map();
 function walkTextNodes(fn){
  const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  let node;while((node=w.nextNode())){
   const p=node.parentElement;
   if(!p||p.closest('script,style,pre,code'))continue;
   fn(node);
  }
 }
 function applyLang(lang){
  current=lang;
  localStorage.setItem('lumos-site-lang',lang);
  document.documentElement.lang=lang;
  walkTextNodes(node=>{
   if(!orig.has(node))orig.set(node,node.nodeValue||'');
   const ru=orig.get(node);
   if(lang==='ru'){node.nodeValue=ru;return;}
   const trimmed=ru.trim();
   if(dict.has(trimmed)){
    const lead=ru.match(/^\s*/)?.[0]||'';
    const trail=ru.match(/\s*$/)?.[0]||'';
    node.nodeValue=lead+dict.get(trimmed)+trail;
   }
  });
  const btn=document.querySelector('.site-lang-toggle');
  if(btn)btn.textContent=lang.toUpperCase();
 }

 window.addEventListener('DOMContentLoaded',()=>{
  const hdr=document.querySelector('.header');
  if(hdr&&!hdr.querySelector('.site-lang-toggle')){
   const b=document.createElement('button');
   b.type='button';b.className='site-lang-toggle';b.title='Switch language / Сменить язык';
   b.textContent=current.toUpperCase();
   b.addEventListener('click',()=>applyLang(current==='ru'?'en':'ru'));
   hdr.insertBefore(b,hdr.querySelector('.theme-toggle'));
  }
  if(current!=='ru')applyLang(current);
 });
})();
