# Building Lumos Launcher from Source (Windows)

## Prerequisites

- **Windows 10 / 11 (x64)**
- **Node.js 20+** and `npm`
- **Rust toolchain (`stable`)** via [rustup](https://rustup.rs/)
- **Microsoft C++ Build Tools / Visual Studio Build Tools** (Desktop development with C++)
- **WebView2 Runtime** (pre-installed on Windows 11)
- **Java 17+** (only needed if rebuilding the bundled `mod/` JAR)

---

## Quick Development Run

```powershell
npm install
npm run tauri dev
```

In development, runtime data defaults to `./data` (or whatever directory `LUMOS_DATA_DIR` points to).

---

## Production Build

```powershell
npm run build
npm run tauri build
```

Built binaries will appear under `src-tauri/target/release/`.

### Building the Native Installer

```powershell
powershell -ExecutionPolicy Bypass -File installer\build.ps1
```

This packages the release executable and assets into `installer/build/Lumos-Setup-0.2.0.exe`.

### Rebuilding the Bundled `lumos-skins` Fabric Mod (Optional, Gradle 8.8)

```powershell
cd mod
gradle build
Copy-Item build\libs\lumos-skins-0.1.0.jar ..\src-tauri\resources\lumos-skins-0.1.0.jar -Force
```

---

## Verification Suite

Before pushing changes:

```powershell
npm run check                                                   # TypeScript type check
cargo test --features custom-protocol --manifest-path src-tauri/Cargo.toml
npm run build                                                   # Production Vite bundle
node scripts/qa-v02.mjs                                         # UI smoke suite
node website/check.mjs                                          # Static website link & asset check
```
