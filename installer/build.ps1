param([string]$Launcher = '',[string]$Output = '')
$ErrorActionPreference='Stop'
$workspace=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
if (!$Launcher) {$Launcher=Join-Path $workspace 'src-tauri\target\release\lumos-launcher.exe'}
$Launcher=(Resolve-Path -LiteralPath $Launcher).Path
$compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$build=Join-Path $PSScriptRoot 'build'
New-Item -ItemType Directory -Force -Path $build | Out-Null
$uninstaller=Join-Path $build 'Uninstall Lumos.exe'
& $compiler /nologo /codepage:65001 /target:winexe /platform:x64 /optimize+ /reference:System.Windows.Forms.dll /win32manifest:"$PSScriptRoot\app.manifest" /out:"$uninstaller" "$PSScriptRoot\Uninstall.cs"
if($LASTEXITCODE){throw 'Не удалось собрать удаление'}
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$payload=Join-Path $build 'payload.zip'
if(Test-Path -LiteralPath $payload){Remove-Item -LiteralPath $payload}
$archive=[IO.Compression.ZipFile]::Open($payload,[IO.Compression.ZipArchiveMode]::Create)
try{
 [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$Launcher,'Lumos Launcher.exe',[IO.Compression.CompressionLevel]::Optimal)|Out-Null
 [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$uninstaller,'Uninstall Lumos.exe',[IO.Compression.CompressionLevel]::Optimal)|Out-Null
 $brand=Join-Path $workspace 'public\brand\logo.png'
 [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$brand,'brand/logo.png',[IO.Compression.CompressionLevel]::Optimal)|Out-Null
}finally{$archive.Dispose()}
$output=if($Output){[IO.Path]::GetFullPath($Output)}else{Join-Path $build 'Lumos-Setup-0.2.0.exe'}
& $compiler /nologo /codepage:65001 /target:winexe /platform:x64 /optimize+ /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.IO.Compression.dll /reference:Microsoft.CSharp.dll /win32manifest:"$PSScriptRoot\app.manifest" /win32icon:"$workspace\src-tauri\icons\icon.ico" "/resource:$payload,payload.zip" "/resource:$PSScriptRoot\installer-art-v2.png,art.png" "/resource:$PSScriptRoot\owl.png,owl.png" "/resource:$brand,logo.png" /out:"$output" "$PSScriptRoot\Setup.cs"
if($LASTEXITCODE){throw 'Не удалось собрать установщик'}
Get-FileHash -LiteralPath $output -Algorithm SHA256 | Format-List
Get-Item -LiteralPath $output | Select-Object FullName,Length
