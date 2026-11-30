<div align="center">

<img src="public/brand/logo.png" width="92" alt="Lumos Launcher">

```text
  ╦  ╦ ╦╔╦╗╔═╗╔═╗
  ║  ║ ║║║║║ ║╚═╗  ✦ launcher
  ╩═╝╚═╝╩ ╩╚═╝╚═╝  v0.2.0
```

**Fast, clean, isolated Minecraft: Java Edition launcher for Windows**

[![Release](https://img.shields.io/github/v/release/roverWayDev/lumos-launcher?style=flat-square&color=8fb983&label=Release)](https://github.com/roverWayDev/lumos-launcher/releases/latest)
[![Platform](https://img.shields.io/badge/Windows-10%20%2F%2011-4f6b49?style=flat-square)](https://github.com/roverWayDev/lumos-launcher/releases/latest)
[![Stack](https://img.shields.io/badge/Tauri%202-Rust%20%2B%20React-2f3e2c?style=flat-square)](#source--security)
[![License](https://img.shields.io/github/license/roverWayDev/lumos-launcher?style=flat-square&color=5f7a58)](LICENSE)

[**Download Installer (.exe)**](https://github.com/roverWayDev/lumos-launcher/releases/latest) · [**Website**](https://roverwaydev.github.io/lumos-launcher/) · [**Skin Mod**](mod) · [**Русский**](README.ru.md) · [**Build Guide**](BUILD.md)

</div>

```text
   ,___,     Lumos Launcher
   (O,O)     ──────────────────────────
   (   )     OS:      Windows 10 / 11
  --"-"--    Stack:   Tauri 2 · Rust · React
             Lang:    English / Русский
             License: MIT (Open Source)
```

<div align="center">

| ![Lumos Home Dashboard](docs/img/screen-home-dark.png) |
|:---:|
| **Home dashboard — recent instances, live server ping, playtime & 1-click launch** |

</div>

```text
  ✦ ────────────────────────────────────────────────── ✦
```

## Why Lumos

Many Minecraft launchers bury the game under ads, heavy frameworks, or messy shared `.minecraft` folders. **Lumos** keeps everything fast, native, bilingual (**EN / RU**), and strictly open-source on **Rust + Tauri 2 + React**:

| Feature | What you get |
|---|---|
| **Isolated Instances & Starter Templates** | Separate folders for worlds/mods/configs plus 1-click templates (*Max FPS*, *Shaders Ready*, *1.20.1 + Lumos Skins*, *Co-op Voice*, *Adventure Forge*). |
| **Shared NTFS Hardlink Mod Pool** | Duplicate `.jar` mods across instances are stored once via NTFS hardlinks (with copy fallback) and a storage cleanup screen. |
| **Per-Instance Java Profiles & JVM Presets** | Auto-detect installed JDKs or pick `java.exe` per instance, choose `Aikar`, `ZGC`, `Shenandoah` or custom flags, with pre-launch checks. |
| **Conflict Checker & Integrity Repair** | Parses `fabric.mod.json` and `mods.toml` (`depends`, `breaks`, `conflicts`) and verifies/repairs `.jar` files via `SHA-512`. |
| **Safe Updates & Version Rollback** | Automatic mod + `config/` snapshots before *Update All* (`N = 5`) and per-mod version switching from Modrinth. |
| **Modrinth, CurseForge & Launcher Import** | Full catalog, `.mrpack`, `lumos://pack/...` links, and migration from `.minecraft`, Prism, MultiMC, CurseForge, GDLauncher, Modrinth, and TLauncher. |
| **3D Skin Wardrobe & `lumos-skins`** | Interactive 3D preview (`Steve` / `Alex`), pixel editor, auto 64x32 -> 64x64 upgrade, plus bundled [`lumos-skins`](mod) (Mojang + Ely.by + Cloud) & `CustomSkinLoader`. |
| **No Forced License + Optional Microsoft OAuth** | Play with local nicknames and Lumos Accounts (friends, chat, co-op rooms), or connect official Microsoft OAuth for `online-mode` servers. |
| **Log Monitor, Server Ping & Custom ASCII** | Tabbed Game/Launcher log viewer, live Home server status ping, one-line themes (`LUMOS1:...`), compact launch mode, and reactive ASCII scenes. |

<div align="center">

| ![Modrinth Catalog](docs/img/screen-catalog-dark.png) | ![Instance Library Light Theme](docs/img/screen-instances-light.png) |
|:---:|:---:|
| *Integrated catalog with automatic compatibility filtering* | *Light theme — instances, covers & storage clarity* |

</div>

```text
  ✦ ────────────────────────────────────────────────── ✦
```

## Quick Start & System Requirements

1. **Download `Lumos-Setup-0.2.0.exe`** from [GitHub Releases](https://github.com/roverWayDev/lumos-launcher/releases/latest) — clean native installer with zero adware.
2. **Create or import an instance** — pick any starter template, Minecraft version & loader (`Vanilla`, `Fabric`, `Quilt`, `Forge`, `NeoForge`), or import an existing folder.
3. **Click Play** (or press `Enter`) — Lumos verifies hashes and prepares Eclipse Temurin Java automatically. Installed instances also run offline.

| Requirement | Minimum | Recommended |
|---|---|---|
| OS | Windows 10 / 11 (x64), WebView2 | Windows 10 / 11 (x64), NTFS |
| CPU | 2 cores x86_64 | 4+ cores x86_64 |
| Memory (RAM) | 4 GB | 8+ GB (modded & shaders) |
| Storage | 2 GB free | 10+ GB on SSD |

<details>
<summary>More UI previews</summary>

| Customization & Settings | Welcome Screen |
|:---:|:---:|
| ![Settings Light](docs/img/screen-settings-light.png) | ![Welcome Screen](docs/img/screen-welcome-dark.png) |

</details>

```text
  ✦ ────────────────────────────────────────────────── ✦
```

## Story

Lumos grew out of a simple idea: build an honest, quiet launcher free of ad banners, bloated runtimes, or messy `.minecraft` conflicts. Its clean customizable interface with light and graphite themes keeps the focus strictly on your worlds, modpacks, and friends — with zero hidden telemetry.

```text
   ,___,      Lumos awaits.
   (O,O)      Thousands of worlds,
   (   )      even more stories.
  --"-"--
```

```text
  ✦ ────────────────────────────────────────────────── ✦
```

## Roadmap

```text
╭─ lumos roadmap ──────────────────────────────────────╮
│  [x] Isolated packs, presets & NTFS hardlinks        │
│  [x] Modrinth, CurseForge, .mrpack & lumos://pack    │
│  [x] Per-instance Java, conflict check & rollback    │
│  [x] 3D wardrobe, lumos-skins & CustomSkinLoader     │
│  [x] Friends, chat, rooms & optional Microsoft OAuth │
│  [~] Auto-updater & SignPath code-signing review     │
│  [ ] Native skin mod for Forge / NeoForge / Quilt    │
╰──────────────────────────────────────────────────────╯
```

```text
  ✦ ────────────────────────────────────────────────── ✦
```

## Source & Security

Lumos is fully open-source under the [MIT License](LICENSE): inspectable networking, DPAPI session encryption, `SHA-256` / `SHA-512` verification, allowlisted HTTPS endpoints, and our [SignPath code signing & security policy](SECURITY.md).

```text
lumos-launcher/
├── src/           # UI (React + TypeScript)
├── src-tauri/     # Core backend (Tauri 2 + Rust)
├── mod/           # Lumos Skins mod (Fabric / Java)
├── installer/     # Native C# installer & scripts
├── website/       # Project website (GitHub Pages)
└── docs/          # Screenshots & documentation
```

### Building on Windows

```powershell
npm install
npm run tauri dev                                             # dev mode
npm run tauri build                                           # release exe
powershell -ExecutionPolicy Bypass -File installer\build.ps1  # installer
```

See [BUILD.md](BUILD.md) for the full verification checklist (`npm run check`, `cargo test`, `qa-v02.mjs`).

> **Note about Windows SmartScreen**  
> As an independent open-source project without a paid EV certificate yet (see [SECURITY.md](SECURITY.md) for our **SignPath Foundation** open-source signing policy), Windows may show a SmartScreen prompt on first launch. Verify `SHA-256` from `SHA256SUMS.txt` on the release page or build directly from source.

<div align="center">

<sub>Lumos Launcher is not an official Minecraft product and is not affiliated with Mojang AB or Microsoft Corporation · <a href="LICENSE">MIT License</a></sub>

</div>
