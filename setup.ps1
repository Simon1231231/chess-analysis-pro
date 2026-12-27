[CmdletBinding()]
param([switch]$Uninstall, [switch]$BuildOnly)
$ErrorActionPreference = 'Stop'
$source = Join-Path $PSScriptRoot 'chess-analysis-extension\stockfish\win32-native-backend'
$runtime = Join-Path $PSScriptRoot 'native-runtime'
$manifest = Join-Path $runtime 'native-messenger.json'
$hostFile = Join-Path $runtime 'native-messenger.exe'
$engine = Join-Path $runtime 'stockfish.exe'
$archive = Join-Path $PSScriptRoot 'stockfish-windows-x86-64-universal.zip'
$hostName = 'com.chessanalysis.stockfish'
$keys = @('Google\Chrome','Microsoft\Edge','Chromium') | ForEach-Object { "Software\$_\NativeMessagingHosts\$hostName" }
$registry = [Microsoft.Win32.Registry]::CurrentUser
function Get-HostRegistration([string]$key) {
    $sub = $registry.OpenSubKey($key)
    if ($sub) {
        try { return $sub.GetValue('') } finally { $sub.Close() }
    }
}
if ((Test-Path -LiteralPath $runtime) -and ((Get-Item -LiteralPath $runtime).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    throw 'The native-runtime folder must be a regular directory.'
}
if ($Uninstall) {
    foreach ($key in $keys) {
        if ((Get-HostRegistration $key) -ne $manifest) { continue }
        $sub = $registry.OpenSubKey($key,$true)
        try {
            $sub.DeleteValue('')
            $empty = ($sub.ValueCount -eq 0 -and $sub.SubKeyCount -eq 0)
        } finally { $sub.Close() }
        if ($empty) { $registry.DeleteSubKey($key,$false) }
    }
    if (Test-Path -LiteralPath "$runtime\.chess-analysis-pro") {
        foreach ($file in @($engine,$hostFile,$manifest,"$runtime\.chess-analysis-pro")) {
            if (Test-Path -LiteralPath $file -PathType Leaf) { Remove-Item -LiteralPath $file -Force }
        }
        if (!(Get-ChildItem -LiteralPath $runtime -Force)) { [IO.Directory]::Delete($runtime) }
    }
    Write-Host 'Native host removed from this account. Remove Chess Analysis Pro in the browser too.'
    exit 0
}
if (!$BuildOnly) {
    foreach ($key in $keys) {
        $other = Get-HostRegistration $key
        if ($other -and $other -ne $manifest) { throw "Another copy is registered at $other. Run its uninstaller first." }
    }
}
function Get-VerifiedFileDigest([string]$path) {
    $stream = [IO.File]::OpenRead($path)
    $sha = [Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','') }
    finally { $stream.Dispose(); $sha.Dispose() }
}
if ((Get-VerifiedFileDigest $archive) -ne '3C8BF1F9EA66A09350A40DF4F632288285AC206D99F33AB5842C408FC30B48A7') {
    throw 'Stockfish archive checksum mismatch. Extract the complete distribution again.'
}
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (!(Test-Path -LiteralPath $csc)) { throw 'Windows .NET Framework 4.x x64 compiler is missing.' }
if ((Test-Path -LiteralPath $runtime) -and !(Test-Path -LiteralPath "$runtime\.chess-analysis-pro") -and (Get-ChildItem -LiteralPath $runtime -Force)) {
    throw 'The native-runtime directory is already in use.'
}
[void][IO.Directory]::CreateDirectory($runtime)
[IO.File]::WriteAllText("$runtime\.chess-analysis-pro",'Chess Analysis Pro 1.1')
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead($archive)
try {
    $entry = $zip.GetEntry('stockfish/stockfish-windows-x86-64-universal.exe')
    [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$engine,$true)
} finally { $zip.Dispose() }
if ((Get-VerifiedFileDigest $engine) -ne '45BC8E4969147DB9C2EB533810637994619BFF0EACC81CCFD9854394901BCBD0') {
    throw 'Stockfish executable verification failed.'
}
& $csc /nologo /target:exe /optimize+ /platform:x64 /r:System.Web.Extensions.dll "/out:$hostFile" "$source\NativeMessenger.cs"
if ($LASTEXITCODE -ne 0) { throw 'Native host compilation failed.' }
Copy-Item -LiteralPath "$source\native-messenger.json" -Destination $manifest -Force
if ($BuildOnly) { Write-Host "Built $hostFile"; exit 0 }
foreach ($key in $keys) {
    $sub = $registry.CreateSubKey($key)
    try { $sub.SetValue('', $manifest, [Microsoft.Win32.RegistryValueKind]::String) } finally { $sub.Close() }
}
Write-Host 'Installed Stockfish 19 for the current Windows user.'
Write-Host "Load unpacked in your browser and choose $PSScriptRoot\chess-analysis-extension"
