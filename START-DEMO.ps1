param([Parameter(Mandatory=$true)][string]$ProjectRoot)
$ErrorActionPreference = 'Stop'
try {
    $root = (Resolve-Path -LiteralPath $ProjectRoot).Path
    Push-Location -LiteralPath $root
    try {
        & node (Join-Path $root 'demo/start-demo.js')
        if ($LASTEXITCODE -ne 0) { throw 'Demo did not complete successfully. Review console output.' }
    } finally { Pop-Location }
} catch { Write-Host $_.Exception.Message -ForegroundColor Red; exit 1 }
