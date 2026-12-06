<div align="center">

<a href="https://roverwaydev.github.io/lumos-launcher/">
  <img src="docs/img/lumos-banner.svg" alt="Lumos Launcher — v0.2.15" width="100%">
</a>

<br>
<br>

**Быстрый, изолированный и честный лаунчер Minecraft: Java Edition для Windows (~47 МБ ОЗУ)**

> **Статус (`v0.2.15`):** Стабильный релиз. В ближайшее время обновлений не будет — все основные функции готовы и работают автономно.

[![Release](https://img.shields.io/github/v/release/roverWayDev/lumos-launcher?style=flat-square&color=8fb983&label=Релиз)](https://github.com/roverWayDev/lumos-launcher/releases/latest)
[![CI](https://github.com/roverWayDev/lumos-launcher/actions/workflows/ci.yml/badge.svg)](https://github.com/roverWayDev/lumos-launcher/actions/workflows/ci.yml)
[![Platform](https://img.shields.io/badge/Windows-10%20%2F%2011-4f6b49?style=flat-square)](https://github.com/roverWayDev/lumos-launcher/releases/latest)
[![Stack](https://img.shields.io/badge/Tauri%202-Rust%20%2B%20React-2f3e2c?style=flat-square)](#исходный-код-и-безопасность)
[![Bilingual](https://img.shields.io/badge/Языки-RU%20%2F%20EN-3d483a?style=flat-square)](https://roverwaydev.github.io/lumos-launcher/)
[![License](https://img.shields.io/github/license/roverWayDev/lumos-launcher?style=flat-square&color=5f7a58)](LICENSE)
[![Boosty](https://img.shields.io/badge/%D0%9F%D0%BE%D0%B4%D0%B4%D0%B5%D1%80%D0%B6%D0%B0%D1%82%D1%8C-Boosty_%F0%9F%92%9B-f15f2c?style=flat-square)](https://boosty.to/lumos.launcher/donate)

[**Скачать установщик (.exe)**](https://github.com/roverWayDev/lumos-launcher/releases/latest) · [**Сайт проекта**](https://roverwaydev.github.io/lumos-launcher/) · [**Новости**](https://roverwaydev.github.io/lumos-launcher/news.html) · [**Документация**](https://roverwaydev.github.io/lumos-launcher/docs.html) · [**💛 Поддержать на Boosty**](https://boosty.to/lumos.launcher/donate) · [**TikTok**](https://www.tiktok.com/@lumos_launcher) · [**Соглашение**](https://roverwaydev.github.io/lumos-launcher/terms.html) · [**Конфиденциальность**](https://roverwaydev.github.io/lumos-launcher/privacy.html) · [**English**](README.md) · [**Build Guide**](BUILD.md)

</div>

---

### Почему именно Lumos?
- **Нативное ядро на Rust (~47 МБ ОЗУ):** Tauri 2 + Rust + React 19 — никакой тяжести Electron, рекламы и скрытой телеметрии.
- **Изоляция сборок и NTFS hardlinks:** одинаковые `.jar` модов переиспользуются без дублирования гигабайтов на диске.
- **Каталог Modrinth и CurseForge:** кэширование иконок и скриншотов через Rust, проверка SHA-512, автоподбор зависимостей и откат модов в 1 клик.
- **Краш-доктор и бисекция:** автопоиск проблемного мода при вылетах, отправка лога на `mclo.gs` с очисткой путей и токенов.
- **Стеклянный UI и векторная графика StateArt:** тёмная и светлая темы, любые акцентные цвета, 4K-обои, живые ASCII-сцены и единые векторные SVG-иллюстрации.
- **13+ FPS-модов и тихое автообновление:** пресет *Lumos FPS+ Ultra*, копирование `options.txt`/Sodium в 1 клик, тихое обновление (`/S`) с проверкой `SHA-256` и встроенная форма баг-репортов.
- **3D-гардероб и друзья:** встроенный мод `Lumos Skins`, локальные и облачные профили, чат с фото (`Ctrl+V`) и кооп-комнаты.
- **Прозрачная сборка:** каждый релиз проходит тесты и собирается в GitHub Actions с `SHA256SUMS.txt` (и автопроверкой VirusTotal при наличии `VT_API_KEY`).

---

<div align="center">

<img src="docs/img/screen-home-dark.png" alt="Главная панель Lumos Launcher" width="100%">

<sub><b>Главная панель</b> — недавние сборки, профиль памяти и GC, статистика активности, пинг серверов и вход в один клик</sub>

</div>

---

## Почему Lumos

Большинство лаунчеров перегружены баннерами и лишними сервисами либо смешивают все версии и моды в одной папке `.minecraft`. **Lumos** работает на **Rust + Tauri 2 + React**, поддерживает русский и английский интерфейсы (**RU / EN**) и изолирует каждую сборку по умолчанию:

| Возможность | Как это работает в Lumos |
|---|---|
| **Изолированные сборки и шаблоны** | Отдельные папки для миров, модов и конфигов плюс шаблоны в 1 клик (*Максимум FPS*, *1.20.1 + Lumos Skins*, *Шейдеры Iris*, *Кооп с друзьями*, *Приключения Forge*). |
| **Общий пул модов (NTFS hardlinks)** | Одинаковые `.jar` хранятся на диске в одном экземпляре (с автоматическим копированием на других ФС) + экран очистки кеша. |
| **Профили Java и JVM-флаги** | Автопоиск установленных JDK, свой `java.exe` для каждой сборки, пресеты `Aikar`, `ZGC`, `Shenandoah` и проверка версии Java перед запуском. |
| **Проверка конфликтов и целостности** | Разбор `fabric.mod.json` и `mods.toml` (`depends`, `breaks`, `conflicts`), проверка `SHA-512` и автоматическое восстановление повреждённых `.jar`. |
| **Снимки и откат версий модов** | Автоматический снимок модов и `config/` перед «Обновить всё» (`N = 5`) и переключение версии отдельного мода из Modrinth. |
| **Modrinth, CurseForge, импорт и галерея** | Поиск, `.mrpack`, ссылки `lumos://pack/...`, галерея **Скриншоты** в сборке и импорт из `.minecraft`, Prism, MultiMC, CurseForge, GDLauncher, Modrinth и TLauncher. |
| **3D-гардероб и Lumos Skins** | 3D-предпросмотр (`Стив` / `Алекс`), авто-апгрейд старых скинов 64×32 → 64×64, пиксельный редактор, встроенный [`lumos-skins`](mod) (Mojang + Ely.by + Cloud) и `CustomSkinLoader`. |
| **Свобода профилей + Microsoft OAuth** | Локальные ники и аккаунт Lumos (друзья, чат, комнаты по коду, сброс пароля) работают по умолчанию; официальный Microsoft OAuth — по желанию для `online-mode`. |
| **Пинг серверов, логи и горячие клавиши** | Цветной пинг серверов со входом в один клик, раздельные вкладки логов, темы одной строкой (`LUMOS1:...`), компактный режим, `Alt+1..5` и `Ctrl+K`. |

<div align="center">

| ![Каталог дополнений](docs/img/screen-catalog-dark.png) | ![Библиотека сборок в светлой теме](docs/img/screen-instances-light.png) |
|:---:|:---:|
| *Каталог Modrinth с автоматическим фильтром совместимости* | *Светлая тема — библиотека сборок, обложки и быстрая установка* |

</div>

<details>
<summary><b>Дополнительные экраны (Настройки и Экран приветствия)</b></summary>

<br>

| Настройки и кастомизация | Экран приветствия |
|:---:|:---:|
| ![Настройки](docs/img/screen-settings-light.png) | ![Приветствие](docs/img/screen-welcome-dark.png) |

</details>

---

## Быстрый старт и системные требования

1. **Скачайте [`Lumos-Setup-0.2.15.exe`](https://github.com/roverWayDev/lumos-launcher/releases/latest)** (`~28.9 МБ`) — чистый нативный установщик без рекламы и скрытых служб.
2. **Создайте или перенесите сборку** — выберите стартовый шаблон, версию и загрузчик (`Vanilla`, `Fabric`, `Quilt`, `Forge`, `NeoForge`) или импортируйте существующую папку.
3. **Нажмите `Enter` или «Играть»** — Lumos проверит контрольные суммы и сам подготовит Eclipse Temurin Java. Уже установленные сборки работают и без интернета.

| Параметр | Минимум | Рекомендуется |
|---|---|---|
| **ОС** | Windows 10 / 11 (x64), WebView2 | Windows 10 / 11 (x64), NTFS |
| **Процессор** | 2 ядра x86_64 | 4+ ядра x86_64 |
| **ОЗУ** | 4 ГБ | 8+ ГБ (сборки с модами и шейдерами) |
| **Диск** | 2 ГБ свободно | 10+ ГБ на SSD |

---

## Дорожная карта

- [x] Изолированные сборки, пресеты модов и дедупликация через NTFS hardlinks
- [x] Modrinth, CurseForge, `.mrpack`, ссылки `lumos://pack/...` и перенос из других лаунчеров
- [x] Профили Java на сборку, проверка конфликтов модов, починка `SHA-512` и откат обновлений
- [x] 3D-гардероб скинов, встроенный мод `lumos-skins` (Fabric 1.20.1+) и `CustomSkinLoader`
- [x] Аккаунт Lumos (друзья, чат, комнаты, сброс пароля по почте) и опциональный вход Microsoft
- [x] Полная локализация RU / EN, вход на сервер с Главной и галерея скриншотов сборки
- [x] Тихое автообновление (SHA-256), встроенные баг-репорты и отзывы игроков на сайте
- [~] Оформление бесплатной подписи кода через **SignPath Foundation** ([SECURITY.md](SECURITY.md))
- [ ] Нативные версии мода `lumos-skins` для Forge / NeoForge / Quilt

---

## Исходный код и безопасность

Весь код проекта открыт под лицензией [GPL-3.0](LICENSE): белый список HTTPS-доменов, шифрование токенов через Windows DPAPI, проверка `SHA-256` / `SHA-512` и политика безопасности в [SECURITY.md](SECURITY.md).

```text
lumos-launcher/
├── src/           # Интерфейс (React + TypeScript)
├── src-tauri/     # Ядро лаунчера (Tauri 2 + Rust)
├── mod/           # Мод скинов (Fabric / Java)
├── installer/     # Скрипты и установщик на C#
├── website/       # Лендинг проекта (GitHub Pages)
└── docs/          # Скриншоты и документация
```

### Сборка из исходников (Windows)

```powershell
npm install
npm run check                                                   # Проверка TypeScript
cargo test --features custom-protocol --manifest-path src-tauri/Cargo.toml
npm run build                                                   # Production bundle Vite
cargo build --release --features custom-protocol --manifest-path src-tauri/Cargo.toml
powershell -ExecutionPolicy Bypass -File installer\build.ps1    # Нативный установщик
```

> [!NOTE]
> **Windows SmartScreen, ML-антивирусы и проверка SHA-256**  
> Инсталлятор выпускается независимым open-source проектом и пока не имеет коммерческого сертификата подписи кода. Из-за отсутствия подписи **Windows SmartScreen** и отдельные ML-эвристики могут давать ложное срабатывание на неподписанные `.exe` файлы.  
> Весь код полностью открыт под лицензией **GPL-3.0** и собирается автоматически в GitHub Actions: любые форки и переработки обязаны оставаться открытыми под GPL-3.0 с указанием автора. Название **Lumos Launcher**, логотип и сова-маскот зарезервированы за официальными сборками и не предназначены для ребрендинга сторонних форков. Всегда сверяйте `Lumos-Setup-0.2.15.exe` с `SHA256SUMS.txt` на странице [Releases](https://github.com/roverWayDev/lumos-launcher/releases/latest).

---

<div align="center">

<sub>Lumos Launcher не является официальным продуктом Minecraft и не связан с Mojang AB или Microsoft Corporation · Лицензия <a href="LICENSE">GPL-3.0</a></sub>

</div>
