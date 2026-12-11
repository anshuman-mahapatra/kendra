$nodeDir = "$env:LOCALAPPDATA\Programs\nodejs"
$mysqlBin = "$env:LOCALAPPDATA\Programs\mysql\bin"
$mysqlData = "$env:LOCALAPPDATA\Programs\mysql-data"

$env:Path = "$nodeDir;$mysqlBin;$env:Path"

$dbRunning = Get-NetTCPConnection -LocalPort 3306 -State Listen -ErrorAction SilentlyContinue
if (-not $dbRunning) {
  Write-Host "Starting MySQL-compatible server on port 3306..."
  Start-Process -FilePath "$mysqlBin\mariadbd.exe" -ArgumentList "--datadir=`"$mysqlData`" --port=3306" -WindowStyle Hidden
  Start-Sleep -Seconds 3
}

Write-Host "Starting LifeOS API (port 4000) and Web (port 5173)..."
npm run dev
