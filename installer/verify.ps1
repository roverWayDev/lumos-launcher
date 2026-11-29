Add-Type -AssemblyName System.IO.Compression
$assembly=[Reflection.Assembly]::LoadFile((Resolve-Path -LiteralPath 'artifacts/Lumos-Setup-0.2.0.exe').Path)
$stream=$assembly.GetManifestResourceStream('payload.zip')
$zip=[IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Read)
$names=@($zip.Entries|ForEach-Object {$_.FullName})
if($names -contains 'data/lumos.sqlite3' -or @($names|Where-Object {$_ -match '(^|/)(data|private)/|\.key$'}).Count){throw 'Forbidden payload entry'}
if(!($names -contains 'Lumos Launcher.exe') -or !($names -contains 'Uninstall Lumos.exe')){throw 'Missing component'}
$result=[ordered]@{Compiled=$true;InstallerExecuted=$false;PayloadEntries=$names.Count;SetupBytes=(Get-Item -LiteralPath 'artifacts/Lumos-Setup-0.2.0.exe').Length;PlayerDataIncluded=$false;SourceLauncherSha256=(Get-FileHash -LiteralPath 'Lumos Launcher.exe' -Algorithm SHA256).Hash;SetupSha256=(Get-FileHash -LiteralPath 'artifacts/Lumos-Setup-0.2.0.exe' -Algorithm SHA256).Hash}
$result|ConvertTo-Json|Set-Content -Encoding utf8 installer/build/verification.json
$zip.Dispose();$stream.Dispose();$result|ConvertTo-Json
