<div align="center">

<img src="public/brand/logo.png" width="92" alt="Lumos Launcher">

```text
  ╦  ╦ ╦╔╦╗╔═╗╔═╗
  ║  ║ ║║║║║ ║╚═╗  ✦ launcher
  ╩═╝╚═╝╩ ╩╚═╝╚═╝  v0.2.0
```

**Быстрый, изолированный и честный лаунчер Minecraft: Java Edition для Windows**

[![Release](https://img.shields.io/github/v/release/roverWayDev/lumos-launcher?style=flat-square&color=8fb983&label=Релиз)](https://github.com/roverWayDev/lumos-launcher/releases/latest)
[![Platform](https://img.shields.io/badge/Windows-10%20%2F%2011-4f6b49?style=flat-square)](https://github.com/roverWayDev/lumos-launcher/releases/latest)
[![Stack](https://img.shields.io/badge/Tauri%202-Rust%20%2B%20React-2f3e2c?style=flat-square)](#исходный-код)
[![License](https://img.shields.io/github/license/roverWayDev/lumos-launcher?style=flat-square&color=5f7a58)](LICENSE)

[**Скачать установщик (.exe)**](https://github.com/roverWayDev/lumos-launcher/releases/latest) · [**Сайт проекта**](https://roverwaydev.github.io/lumos-launcher/) · [**Мод скинов**](mod) · [**English**](README.md) · [**Build Guide**](BUILD.md)

</div>

```text
   ,___,     Lumos Launcher
   (O,O)     ──────────────────────────
   (   )     OS:      Windows 10 / 11
  --"-"--    Stack:   Tauri 2 · Rust · React
             Lang:    Русский / English
             License: MIT (Open Source)
```

<div align="center">

| ![Главная — недавние сборки и быстрый запуск](docs/img/screen-home-dark.png) |
|:---:|
| **Главная панель: недавние сборки, статистика времени, статус серверов и запуск в один клик** |

</div>

```text
  ✦ ────────────────────────────────────────────────── ✦
```

## Почему Lumos

Большинство лаунчеров перегружены рекламой и лишними сервисами либо смешивают все версии и моды в одной папке `.minecraft`. **Lumos** работает на **Rust + Tauri 2 + React**, поддерживает русский и английский интерфейсы (**RU / EN**) и хранит каждую сборку отдельно:

| Возможность | Как это работает в Lumos |
|---|---|
| **Изолированные сборки и шаблоны** | Отдельные папки для миров, модов и конфигов. Готовые стартовые шаблоны (*Максимум FPS*, *Шейдеры Iris*, *1.20.1 + Lumos Skins*, *Кооп с друзьями*, *Приключения Forge*). |
| **Общий пул модов (NTFS hardlinks)** | Одинаковые `.jar` не дублируются на диске (с автоматическим копированием на других ФС) + экран размера сборок и очистки кеша. |
| **Профили Java и JVM-флаги** | Автопоиск установленных JDK, свой `java.exe` на сборку, пресеты `Aikar`, `ZGC`, `Shenandoah` и проверка версии Java до запуска. |
| **Проверка конфликтов и целостности** | Разбор `fabric.mod.json` и `mods.toml` (`depends`, `breaks`, `conflicts`), проверка `SHA-512` и тихое восстановление повреждённых `.jar`. |
| **Снимки и откат версий модов** | Автоснимок модов и `config/` перед «Обновить всё» (`N = 5`) и переключение версии отдельного мода из Modrinth. |
| **Modrinth, CurseForge и импорт** | Поиск, `.mrpack`, ссылки `lumos://pack/...` и перенос сборок из `.minecraft`, Prism, MultiMC, CurseForge, GDLauncher, Modrinth и TLauncher. |
| **3D-гардероб и Lumos Skins** | Предпросмотр 3D (`Стив` / `Алекс`), авто-апгрейд старых скинов 64×32 → 64×64, пиксельный редактор, [`lumos-skins`](mod) (Mojang + Ely.by + Cloud) и `CustomSkinLoader`. |
| **Свобода профилей + Microsoft OAuth** | Локальные ники и аккаунт Lumos (друзья, чат, комнаты по коду) без принудительной лицензии; опциональный Microsoft OAuth для `online-mode`. |
| **Монитор логов, пинг серверов и ASCII** | Раздельные вкладки логов, пинг серверов на главной, темы одной строкой (`LUMOS1:...`), компактный режим запуска и живые ASCII-сцены. |

<div align="center">

| ![Каталог дополнений](docs/img/screen-catalog-dark.png) | ![Библиотека сборок](docs/img/screen-instances-light.png) |
|:---:|:---:|
| *Каталог Modrinth с фильтрами совместимости* | *Светлая тема — библиотека сборок и обложки* |

</div>

```text
  ✦ ────────────────────────────────────────────────── ✦
```

## Начало работы и системные требования

1. **Скачайте установщик** (`Lumos-Setup-0.2.0.exe` со страницы [Releases](https://github.com/roverWayDev/lumos-launcher/releases/latest)) — без рекламных интеграций и мусора, с откатом при отмене.
2. **Создайте или импортируйте сборку** — выберите готовый стартовый шаблон, версию и загрузчик (`Vanilla`, `Fabric`, `Quilt`, `Forge`, `NeoForge`) или перенесите существующую папку.
3. **Нажмите «Играть»** (или `Enter`) — Lumos сам проверит хеши и подготовит Eclipse Temurin Java. Уже установленные сборки работают и без интернета.

| Параметр | Минимум | Рекомендуется |
|---|---|---|
| ОС | Windows 10 / 11 (x64), WebView2 | Windows 10 / 11 (x64), NTFS |
| Процессор | 2 ядра x86_64 | 4+ ядра x86_64 |
| Память (ОЗУ) | 4 ГБ | 8+ ГБ (для сборок с модами и шейдерами) |
| Место на диске | 2 ГБ (базовая игра и Java) | 10+ ГБ на SSD |

<details>
<summary>Больше экранов интерфейса</summary>

| Настройки и кастомизация | Экран приветствия |
|:---:|:---:|
| ![Настройки](docs/img/screen-settings-light.png) | ![Приветствие](docs/img/screen-welcome-dark.png) |

</details>

```text
  ✦ ────────────────────────────────────────────────── ✦
```

## История

Lumos вырос из простого желания: сделать честный и тихий лаунчер без баннеров, тяжеловесных фреймворков и ручной возни с общим `.minecraft`. Чистый настраиваемый интерфейс со светлой и графитовой темами держит в фокусе только ваши миры, сборки и друзей — без скрытой телеметрии и навязчивых сервисов.

```text
   ,___,      Lumos ждёт вас.
   (O,O)      Миров — тысячи,
   (   )      историй — ещё больше.
  --"-"--
```

```text
  ✦ ────────────────────────────────────────────────── ✦
```

## Перспективы

```text
╭─ lumos roadmap ──────────────────────────────────────╮
│  [x] Изолированные сборки, пресеты и hardlinks       │
│  [x] Modrinth, CurseForge, .mrpack и lumos://pack    │
│  [x] Профили Java, конфликты модов и откат версий    │
│  [x] 3D-гардероб, Lumos Skins и CustomSkinLoader     │
│  [x] Друзья, чат, комнаты и вход Microsoft           │
│  [~] Автообновление и заявка на подпись SignPath     │
│  [ ] Нативный мод скинов для Forge / NeoForge / Quilt│
╰──────────────────────────────────────────────────────╯
```

```text
  ✦ ────────────────────────────────────────────────── ✦
```

## Исходный код

Весь код проекта открыт под лицензией [MIT](LICENSE): каждый может проверить сетевые запросы, работу с файлами и криптографию (DPAPI, SHA-256/SHA-512, белый список HTTPS-доменов), политику безопасности [SECURITY.md](SECURITY.md) или собрать лаунчер самостоятельно.

```text
lumos-launcher/
├── src/           # Интерфейс (React + TypeScript)
├── src-tauri/     # Ядро лаунчера (Tauri 2 + Rust)
├── mod/           # Мод скинов (Fabric / Java)
├── installer/     # Скрипты и установщик на C#
├── website/       # Лендинг проекта
└── docs/          # Скриншоты и документация
```

### Сборка из исходников (Windows)

```powershell
npm install
npm run tauri dev                                             # разработка
npm run tauri build                                           # релизный exe
powershell -ExecutionPolicy Bypass -File installer\build.ps1  # установщик
```

Проверки перед коммитом (подробности в [BUILD.md](BUILD.md)):

```powershell
npm run check                                                 # TypeScript
cargo test --features custom-protocol --manifest-path src-tauri/Cargo.toml
npm run build                                                 # Vite bundle
node scripts/qa-v02.mjs                                       # UI smoke
node website/check.mjs                                        # сайт
```

> **Почему Windows SmartScreen показывает предупреждение при первом запуске?**  
> Инсталлятор выпускается независимым open-source проектом и пока не подписан сертификатом (готовим заявку в бесплатную программу подписи **SignPath Foundation**, политика описана в [SECURITY.md](SECURITY.md)). Сверяйте `SHA-256` из файла `SHA256SUMS.txt` на странице [Releases](https://github.com/roverWayDev/lumos-launcher/releases/latest) или собирайте приложение из исходников.

<div align="center">

<sub>Lumos Launcher не является официальным продуктом Minecraft и не связан с Mojang AB или Microsoft Corporation · Лицензия <a href="LICENSE">MIT</a></sub>

</div>
