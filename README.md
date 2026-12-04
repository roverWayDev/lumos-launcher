<div align="center">

<a href="https://roverwaydev.github.io/lumos-launcher/">
  <img src="docs/img/lumos-banner.svg" alt="Lumos Launcher — v0.2.13" width="100%">
</a>

<br>
<br>

**Fast, clean, isolated Minecraft: Java Edition launcher for Windows (~47 MB idle RAM)**

> **Status (`v0.2.13`):** Stable release. No new updates are planned in the near future — all features are complete and work offline/autonomously.

[![Release](https://img.shields.io/github/v/release/roverWayDev/lumos-launcher?style=flat-square&color=8fb983&label=Release)](https://github.com/roverWayDev/lumos-launcher/releases/latest)
[![CI](https://github.com/roverWayDev/lumos-launcher/actions/workflows/ci.yml/badge.svg)](https://github.com/roverWayDev/lumos-launcher/actions/workflows/ci.yml)
[![Platform](https://img.shields.io/badge/Windows-10%20%2F%2011-4f6b49?style=flat-square)](https://github.com/roverWayDev/lumos-launcher/releases/latest)
[![Stack](https://img.shields.io/badge/Tauri%202-Rust%20%2B%20React-2f3e2c?style=flat-square)](#source--security)
[![Bilingual](https://img.shields.io/badge/UI-EN%20%2F%20RU-3d483a?style=flat-square)](https://roverwaydev.github.io/lumos-launcher/)
[![License](https://img.shields.io/github/license/roverWayDev/lumos-launcher?style=flat-square&color=5f7a58)](LICENSE)
[![Boosty](https://img.shields.io/badge/Support-Boosty_%E2%9D%A4-f15f2c?style=flat-square)](https://boosty.to/lumos.launcher/donate)

[**Download Installer (.exe)**](https://github.com/roverWayDev/lumos-launcher/releases/latest) · [**Live Website**](https://roverwaydev.github.io/lumos-launcher/) · [**News**](https://roverwaydev.github.io/lumos-launcher/news.html) · [**Docs**](https://roverwaydev.github.io/lumos-launcher/docs.html) · [**💛 Support on Boosty**](https://boosty.to/lumos.launcher/donate) · [**TikTok**](https://www.tiktok.com/@lumos_launcher) · [**Terms**](https://roverwaydev.github.io/lumos-launcher/terms.html) · [**Privacy**](https://roverwaydev.github.io/lumos-launcher/privacy.html) · [**Русский**](README.ru.md) · [**Build Guide**](BUILD.md)

</div>

---

### Why Lumos?
- **Native Rust Core (~47 MB RAM):** Built with Tauri 2 + Rust + React 19 — no heavy Electron bloat, zero ads, zero hidden telemetry.
- **Isolated Instances & NTFS Hardlinks:** Share identical `.jar` mods across packs without duplicating gigabytes on disk.
- **Modrinth & CurseForge Catalog:** Rust-cached mod/shader icons & gallery previews, SHA-512 verification, automatic dependency resolution, and 1-click mod rollback.
- **Crash Doctor & Bisection:** Automatic crash triage, `mclo.gs` log upload with path/token redaction, and binary mod bisection.
- **Modern Glass UI & StateArt Vector Graphics:** Liquid-glass surfaces, dark & light themes, custom accent colors, 4K wallpapers, live ASCII sky scenes, and crisp theme-aware `StateArt` SVG illustrations.
- **13+ FPS Mods & Silent Auto-Update:** *Lumos FPS+ Ultra* preset, 1-click `options.txt`/Sodium copy, silent self-update (`/S`) with `SHA-256` verification, and built-in redacted bug reports.
- **3D Skin Studio & Social:** Bundled `Lumos Skins` + CustomSkinLoader, local & optional Supabase cloud profiles, friends chat with photo attachments (`Ctrl+V`), and co-op rooms.
- **Verifiable Builds:** Every release is tested and built in GitHub Actions with `SHA256SUMS.txt` checksums (and VirusTotal scan when `VT_API_KEY` is configured).

---

<div align="center">

<img src="docs/img/screen-home-dark.png" alt="Lumos Home Dashboard" width="100%">

<sub><b>Home dashboard</b> — live server ping & 1-click join, runtime badges, playtime heatmap & recent instances</sub>

</div>

---

## Why Lumos

Many Minecraft launchers bury the game under ad banners, heavy Chromium runtimes, or chaotic shared `.minecraft` folders. **Lumos** is built natively on **Rust + Tauri 2 + React**, runs cleanly in **English & Russian (EN / RU)**, and isolates every instance by default:

| Area | What Lumos delivers |
|---|---|
| **Isolated Instances & Starter Packs** | Dedicated directories per instance plus 1-click templates (*Max FPS*, *1.20.1 + Lumos Skins*, *Shaders Ready*, *Co-op Voice*, *Adventure Forge*). |
| **Shared NTFS Hardlink Mod Pool** | Duplicate `.jar` mods share disk space automatically via NTFS hardlinks (with copy fallback) + live storage cleanup tool. |
| **Per-Instance Java & JVM Presets** | Auto-detect installed JDKs or pick `java.exe` per instance, choose `Aikar`, `ZGC`, `Shenandoah` or custom flags, with pre-launch checks. |
| **Conflict Checker & Integrity Repair** | Reads `fabric.mod.json` and `mods.toml` (`depends`, `breaks`, `conflicts`) and verifies/repairs corrupted `.jar` files via `SHA-512`. |
| **Safe Updates & Snapshots** | Automatic mod + `config/` snapshots before *Update All* (`N = 5`) plus per-mod version switching directly from Modrinth. |
| **Modrinth, CurseForge & Launcher Import** | Full catalog, `.mrpack`, `lumos://pack/...` links, in-app **Screenshots gallery**, and import from `.minecraft`, Prism, MultiMC, CurseForge, GDLauncher, Modrinth, and TLauncher. |
| **3D Skin Wardrobe & `lumos-skins`** | Interactive 3D preview (`Steve` / `Alex`), pixel editor, auto 64x32 -> 64x64 upgrade, plus bundled [`lumos-skins`](mod) (Mojang + Ely.by + Cloud) & `CustomSkinLoader`. |
| **No Forced License + Optional Microsoft OAuth** | Offline nicknames & Lumos Accounts (friends, chat, co-op rooms, password recovery) work by default; official Microsoft OAuth is optional for `online-mode`. |
| **Server Ping, Log Monitor & Custom Themes** | Live Home server ping with color-coded latency & 1-click Join, tabbed logs, one-line shareable themes (`LUMOS1:...`), compact mode, and `Alt+1..5` / `Ctrl+K` navigation. |

<div align="center">

| ![Modrinth Catalog](docs/img/screen-catalog-dark.png) | ![Instance Library Light Theme](docs/img/screen-instances-light.png) |
|:---:|:---:|
| *Integrated Modrinth catalog with version & loader filtering* | *Light theme — instances, covers & one-click install* |

</div>

<details>
<summary><b>More UI Previews (Customization & Welcome)</b></summary>

<br>

| Settings & Customization | Welcome Screen |
|:---:|:---:|
| ![Settings Light](docs/img/screen-settings-light.png) | ![Welcome Screen](docs/img/screen-welcome-dark.png) |

</details>

---

## Quick Start & System Requirements

1. **Download [`Lumos-Setup-0.2.13.exe`](https://github.com/roverWayDev/lumos-launcher/releases/latest)** (`~28.9 MB`) — clean native Windows installer with zero adware or bundled telemetry.
2. **Create or import an instance** — pick any starter template, Minecraft version & loader (`Vanilla`, `Fabric`, `Quilt`, `Forge`, `NeoForge`), or import an existing pack.
3. **Press `Enter` or click Play** — Lumos verifies hashes and prepares Eclipse Temurin Java automatically. Installed instances also run offline.

| Requirement | Minimum | Recommended |
|---|---|---|
| **OS** | Windows 10 / 11 (x64), WebView2 | Windows 10 / 11 (x64), NTFS |
| **CPU** | 2 cores x86_64 | 4+ cores x86_64 |
| **Memory (RAM)** | 4 GB | 8+ GB (modded & shaders) |
| **Storage** | 2 GB free | 10+ GB SSD |

---

## Roadmap

- [x] Isolated instances, mod presets & NTFS hardlink deduplication pool
- [x] Modrinth, CurseForge, `.mrpack`, `lumos://pack/...` & multi-launcher importer
- [x] Per-instance Java profiles, mod conflict checker, SHA-512 repair & update rollback
- [x] 3D Skin Wardrobe, `lumos-skins` mod (Fabric 1.20.1+) & `CustomSkinLoader` sync
- [x] Lumos Account (friends, chat, co-op rooms, password reset) & optional Microsoft OAuth
- [x] Bilingual EN / RU UI, 1-click Home server join & instance screenshots gallery
- [x] Silent SHA-256 self-update, redacted bug reports & live website player reviews
- [~] SignPath Foundation open-source code signing review ([SECURITY.md](SECURITY.md))
- [ ] Native `lumos-skins` builds for Forge / NeoForge / Quilt

---

## Source & Security

Lumos is fully open-source under the [GPL-3.0 License](LICENSE): inspectable HTTPS allowlists, Windows DPAPI token encryption, `SHA-256` / `SHA-512` verification, and our [SignPath Code Signing & Security Policy](SECURITY.md).

```text
lumos-launcher/
├── src/           # UI (React + TypeScript)
├── src-tauri/     # Core backend (Tauri 2 + Rust)
├── mod/           # Lumos Skins mod (Fabric / Java)
├── installer/     # Native C# installer & scripts
├── website/       # Project website (GitHub Pages)
└── docs/          # Screenshots & documentation
```

### Building from Source (Windows)

```powershell
npm install
npm run check                                                   # TypeScript check
cargo test --features custom-protocol --manifest-path src-tauri/Cargo.toml
npm run build                                                   # Production Vite bundle
cargo build --release --features custom-protocol --manifest-path src-tauri/Cargo.toml
powershell -ExecutionPolicy Bypass -File installer\build.ps1    # Native Windows setup
```

See [BUILD.md](BUILD.md) for UI & website test scripts (`scripts/qa-v02.mjs`, `website/check.mjs`).

> [!NOTE]
> **Windows SmartScreen, ML Antivirus False Positives & Checksum Verification**  
> As an independent open-source project without a commercial code-signing certificate yet, **Windows SmartScreen** and occasional machine-learning heuristics may trigger false positives on unsigned `.exe` binaries, while standard AV engines report them clean.  
> All source code is open under **GPL-3.0** and built automatically in GitHub Actions: any modified or redistributed version must remain open-source under GPL-3.0 with attribution. The **Lumos Launcher** name, logo, and owl mascot artwork are reserved for official releases and may not be used to represent third-party forks. Always verify `Lumos-Setup-0.2.13.exe` against `SHA256SUMS.txt` on [Releases](https://github.com/roverWayDev/lumos-launcher/releases/latest).

---

<div align="center">

<sub>Lumos Launcher is not an official Minecraft product and is not affiliated with Mojang AB or Microsoft Corporation · <a href="LICENSE">GPL-3.0 License</a></sub>

</div>
