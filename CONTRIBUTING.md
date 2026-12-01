# Contributing to Lumos Launcher

Thank you for your interest in contributing to **Lumos Launcher**!

## Prerequisites

- **Windows 10 / 11 (x64)** with WebView2 Runtime
- **Node.js 22+** and `npm`
- **Rust** (stable toolchain via `rustup`)
- **Java 17+** & **Gradle 8.8+** (only if modifying `mod/`)

## Local Setup

```bash
git clone https://github.com/roverWayDev/lumos-launcher.git
cd "lumos-launcher"
npm ci
```

### Useful Commands

```bash
# TypeScript check & Vite build
npm run check
npm run build

# Rust unit tests
cargo test -j 1 --features custom-protocol --manifest-path src-tauri/Cargo.toml

# Playwright UI & website checks (after npm run build)
node scripts/qa-v02.mjs
node website/check.mjs

# Run desktop app in dev mode
npm run tauri dev
```

## Pull Request Guidelines

1. Keep changes focused and well-tested.
2. Run `npm run check`, `npm run build`, and `cargo test` before opening a PR.
3. Do not commit personal secrets, `.env` files, or local `data/` databases.
4. For security vulnerabilities, please follow [SECURITY.md](SECURITY.md).
