param([int]$Port = 8766, [switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$projectDirectory = $PSScriptRoot
$pythonPath = Join-Path $projectDirectory '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $pythonPath)) { throw 'Run Setup-ShivAi.ps1 first to install the local Python environment.' }
$dataDirectory = Join-Path $projectDirectory 'data'
New-Item -ItemType Directory -Path $dataDirectory -Force | Out-Null
$baseUrl = "http://127.0.0.1:$Port"
$running = $false
try { $health = Invoke-RestMethod -Uri "$baseUrl/api/health" -TimeoutSec 2; $running = $health.service -eq 'shivai-sales' } catch {}
if (-not $running) {
    Start-Process -FilePath $pythonPath -ArgumentList '-m','uvicorn','backend.api:app','--host','127.0.0.1','--port',"$Port" -WorkingDirectory $projectDirectory -WindowStyle Hidden -RedirectStandardOutput (Join-Path $dataDirectory 'server.stdout.log') -RedirectStandardError (Join-Path $dataDirectory 'server.stderr.log') | Out-Null
    for ($attempt = 0; $attempt -lt 20; $attempt++) {
        Start-Sleep -Milliseconds 500
        try { $health = Invoke-RestMethod -Uri "$baseUrl/api/health" -TimeoutSec 2; if ($health.service -eq 'shivai-sales') { $running = $true; break } } catch {}
    }
}
if (-not $running) { throw 'The app could not start. Check data/server.stderr.log.' }
Write-Output "ShivAi Sales Automation is ready: $baseUrl"
if (-not $NoBrowser) { Start-Process $baseUrl }
