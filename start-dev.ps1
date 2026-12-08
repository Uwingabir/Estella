$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$nodeDir = "C:\Users\calin\AppData\Local\Programs\nodejs"
if (Test-Path $nodeDir) {
    $env:PATH = "$nodeDir;$env:PATH"
}

Write-Host "Starting Estella Bakery Backend (Flask API on http://localhost:5000)..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\backend'; .\.venv\Scripts\python.exe run.py"

Write-Host "Starting Estella Bakery Frontend (React Vite on http://localhost:5173)..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command", "`$env:PATH='$nodeDir;'+`$env:PATH; cd '$root\frontend'; npm run dev"

Write-Host "Estella Bakery is launching! Visit http://localhost:5173" -ForegroundColor Green
