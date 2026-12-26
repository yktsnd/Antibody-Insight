param([string]$Python = (Join-Path $PSScriptRoot '.venv/Scripts/python.exe'), [switch]$PublicPreview)
$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    $minimumFree = 1GB
    foreach ($path in @($PSScriptRoot, [IO.Path]::GetTempPath())) {
        $drive = [IO.DriveInfo]::new([IO.Path]::GetPathRoot($path))
        if ($drive.AvailableFreeSpace -lt $minimumFree) {
            throw "Packaging requires at least 1 GiB free on $($drive.Name)."
        }
    }
    & $Python -B tools/collect_runtime_licenses.py --check
    if ($LASTEXITCODE -ne 0) { throw 'Runtime license snapshot is stale.' }
    $site = Join-Path $PSScriptRoot 'build/web-workspace'
    $previousDemo = $env:VITE_PUBLIC_DEMO
    Push-Location -LiteralPath (Join-Path $PSScriptRoot 'web')
    try {
        $env:VITE_PUBLIC_DEMO = 'false'
        & node node_modules/vite/bin/vite.js build --outDir $site --emptyOutDir
        if ($LASTEXITCODE -ne 0) { throw 'Run npm ci in web before building the Windows workspace.' }
        Copy-Item -LiteralPath THIRD_PARTY.md -Destination (Join-Path $site 'WEB_NOTICES.md')
        Copy-Item -LiteralPath src/vendor/immunum/LICENSE -Destination (Join-Path $site 'Immunum-LICENSE.txt')
    } finally {
        $env:VITE_PUBLIC_DEMO = $previousDemo
        Pop-Location
    }
    $referenceArgs = @()
    if (-not $PublicPreview) {
        $referenceArgs = @('--add-data', 'antibody_insight/data;antibody_insight/data')
    }
    & $Python -B -m PyInstaller --noconfirm --windowed --onedir --icon antibody_insight/ui/antibody-insight.ico --name AntibodyInsight --copy-metadata immunum --copy-metadata ViennaRNA --copy-metadata mcp --collect-all mcp.server --collect-all mcp.client --collect-all RNA --add-data "antibody_insight/ui;antibody_insight/ui" --add-data "build/web-workspace;build/web-workspace" @referenceArgs --add-data "web/public/structures/atlas;web/public/structures/atlas" --add-data "examples;examples" --add-data "third_party;third_party" --add-data "LICENSE;." --add-data "README.md;." --add-data "THIRD_PARTY.md;." antibody_insight/__main__.py
    if ($LASTEXITCODE -ne 0) { throw 'Packaging failed.' }
    $bundle = Join-Path $PSScriptRoot 'dist/AntibodyInsight'
    if ($PublicPreview -and (Get-ChildItem -LiteralPath $bundle -Filter codon_references.json -Recurse -File)) {
        throw 'Unexpected codon reference data in public preview.'
    }
    $archive = Join-Path $PSScriptRoot 'dist/AntibodyInsight-Windows-x64.zip'
    $temporary = "$archive.$([guid]::NewGuid()).tmp"
    try {
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [IO.Compression.ZipFile]::CreateFromDirectory($bundle, $temporary, [IO.Compression.CompressionLevel]::Optimal, $true)
        Move-Item -LiteralPath $temporary -Destination $archive -Force
    } finally {
        if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary }
    }
} finally { Pop-Location }
