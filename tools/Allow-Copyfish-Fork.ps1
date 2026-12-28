# Personal Copyfish fork helper registration, 2026-12-28.
# Changes only allowed_origins in the existing Copyfish host manifest.
$ErrorActionPreference = 'Stop'

try {
    $manifestPath = Join-Path $env:LOCALAPPDATA 'UI.Vision\DesktopAutomation\com.a9t9.copyfish.xmodule2.chrome.json'
    $forkOrigin = 'chrome-extension://gcigfhklnchhkaocaohciphhlfijjbnf/'
    $manifest = [System.IO.File]::ReadAllText($manifestPath) | ConvertFrom-Json

    if ($manifest.name -ne 'com.a9t9.copyfish.xmodule2') {
        throw 'Unexpected helper name. No changes made.'
    }
    if (-not $manifest.PSObject.Properties['allowed_origins'] -or @($manifest.allowed_origins).Count -eq 0) {
        throw 'Expected an existing allowed_origins list. No changes made.'
    }
    if (@($manifest.allowed_origins) -contains $forkOrigin) {
        Write-Host 'The fork is already allowed. No changes needed.'
        exit 0
    }

    $backupPath = $manifestPath + '.backup-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff')
    Copy-Item -LiteralPath $manifestPath -Destination $backupPath
    $originalOrigins = @($manifest.allowed_origins)
    $manifest.allowed_origins = $originalOrigins + $forkOrigin
    $json = $manifest | ConvertTo-Json -Depth 20

    try {
        [System.IO.File]::WriteAllText($manifestPath, $json, [System.Text.UTF8Encoding]::new($false))
        $saved = [System.IO.File]::ReadAllText($manifestPath) | ConvertFrom-Json
        if (@($saved.allowed_origins) -notcontains $forkOrigin) {
            throw 'The new origin was not saved.'
        }
        foreach ($origin in $originalOrigins) {
            if (@($saved.allowed_origins) -notcontains $origin) {
                throw 'An existing origin was not preserved.'
            }
        }
    } catch {
        Copy-Item -LiteralPath $backupPath -Destination $manifestPath -Force
        throw
    }

    Write-Host 'Done: the personal fork was added; existing origins were preserved.'
    Write-Host ('Backup: ' + $backupPath)
    Write-Host 'Exit Chrome completely, reopen it, then test XModule2 in the personal fork.'
} catch {
    Write-Host ('ERROR: ' + $_.Exception.Message) -ForegroundColor Red
    exit 1
}
