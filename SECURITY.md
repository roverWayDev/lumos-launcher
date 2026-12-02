# Security Policy & Code Signing

## Supported Versions

Security fixes and signed releases apply to the latest `0.2.x` builds of **Lumos Launcher**.

## Reporting a Vulnerability

Please report security issues privately via [GitHub Security Advisories](https://github.com/roverWayDev/lumos-launcher/security/advisories/new) instead of opening a public issue. Include steps to reproduce and affected versions.

## Code Signing Policy (SignPath Foundation)

Free Windows code signing is requested / provided under the [SignPath Foundation](https://signpath.io/) open-source program.

- **Signed artifacts**: Only official release binaries (`lumos-launcher.exe`, `Lumos-Setup-*.exe`) built reproducibly from the `main` / release tags of `github.com/roverWayDev/lumos-launcher` via GitHub Actions are submitted for signing.
- **Approvers**: Release signing requests are reviewed and approved exclusively by repository maintainers (`roverWayDev`).
- **Privacy & Integrity**: Signed binaries contain zero adware, bundled third-party offers, or telemetry. Source code, bundled Fabric skin mod (`mod/`), and C# installer (`installer/`) are publicly inspectable under the GPL-3.0 License.
- **Verification**: Release checksums are published alongside every release in `SHA256SUMS.txt`.
