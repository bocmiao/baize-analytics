param(
  [string]$NasTarget = $env:BAIZE_NAS_TARGET,
  [string]$IdentityFile = $env:BAIZE_NAS_KEY,
  [string]$RemoteDir = $env:BAIZE_NAS_DIR,
  [int]$Port = 0,
  [int]$TunnelPort = 0,
  [string]$PublicUrl = $env:BAIZE_PUBLIC_URL,
  [switch]$SeedDemo
)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$localCfgPath = Join-Path $root '.baize\nas.local.json'

if (Test-Path $localCfgPath) {
  $cfg = Get-Content -Raw $localCfgPath | ConvertFrom-Json
  if (-not $NasTarget -and $cfg.NasTarget) { $NasTarget = $cfg.NasTarget }
  if (-not $IdentityFile -and $cfg.IdentityFile) { $IdentityFile = $cfg.IdentityFile }
  if (-not $RemoteDir -and $cfg.RemoteDir) { $RemoteDir = $cfg.RemoteDir }
  if ($Port -le 0 -and $cfg.Port) { $Port = [int]$cfg.Port }
  if ($TunnelPort -le 0 -and $cfg.TunnelPort) { $TunnelPort = [int]$cfg.TunnelPort }
  if (-not $PublicUrl -and $cfg.PublicUrl) { $PublicUrl = $cfg.PublicUrl }
}

if (-not $NasTarget -or -not $IdentityFile) {
  throw 'Please pass -NasTarget user@nas-ip -IdentityFile /path/to/ssh_key (or save them in .baize/nas.local.json).'
}
if (-not $RemoteDir) { $RemoteDir = '/volume2/docker/baize-v2' }
if ($Port -le 0) { $Port = 3456 }
if ($TunnelPort -le 0) { $TunnelPort = 3100 }

$nasHost = $NasTarget.Split('@')[-1]
if (-not $PublicUrl) { $PublicUrl = "http://${nasHost}:${Port}" }

$sshArgs = @(
  '-o', 'BatchMode=yes',
  '-o', 'IdentitiesOnly=yes',
  '-o', 'StrictHostKeyChecking=yes',
  '-o', 'ConnectTimeout=10',
  '-i', $IdentityFile,
  $NasTarget
)

Write-Host "[1/4] Packing clean source archive..."
$archive = Join-Path $env:TEMP 'baize-analytics-v2-nas.tar.gz'
if (Test-Path $archive) { Remove-Item -Force $archive }
& tar.exe -czf $archive -C $root `
  package.json package-lock.json tsconfig.json tsconfig.server.json vite.config.ts index.html Dockerfile .dockerignore `
  deploy packages public scripts server shared web
if ($LASTEXITCODE -ne 0) { throw 'Source archive creation failed' }

Write-Host "[2/4] Preparing NVMe SSD directory $RemoteDir on $NasTarget..."
$parentDir = Split-Path $RemoteDir -Parent
$parentDirUnix = $parentDir.Replace('\', '/')
$leafName = Split-Path $RemoteDir -Leaf
& ssh.exe @sshArgs "if [ ! -d '$RemoteDir' ]; then docker run --rm -v '${parentDirUnix}:/parent' node:24-bookworm-slim sh -c 'mkdir -p /parent/$leafName && chown 1000:10 /parent/$leafName && chmod 700 /parent/$leafName'; fi && mkdir -p '$RemoteDir/src' '$RemoteDir/data' && chmod 700 '$RemoteDir/data'"
if ($LASTEXITCODE -ne 0) { throw 'Failed to prepare NAS SSD directory' }

& scp.exe -O -q -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -i $IdentityFile $archive "${NasTarget}:$RemoteDir/release.tar.gz"
if ($LASTEXITCODE -ne 0) { throw 'Failed to upload release archive to NAS' }

Write-Host "[3/4] Extracting, building image, and starting container on NAS SSD..."
$envContent = @(
  "BAIZE_IMAGE=baize-analytics:2.3",
  "BAIZE_BIND_IP=0.0.0.0",
  "BAIZE_TUNNEL_PORT=$TunnelPort",
  "BAIZE_PORT=$Port",
  "BAIZE_UID=1000",
  "BAIZE_GID=1000",
  "BAIZE_DATA_DIR=$RemoteDir/data",
  "PUBLIC_URL=$PublicUrl",
  "NPM_REGISTRY=https://registry.npmmirror.com"
) -join "`n"

& ssh.exe @sshArgs "rm -rf $RemoteDir/src/* && tar -xzf $RemoteDir/release.tar.gz -C $RemoteDir/src && rm -f $RemoteDir/release.tar.gz && cp $RemoteDir/src/deploy/docker-compose.nas.yml $RemoteDir/src/compose.yaml && printf '$envContent\n' > $RemoteDir/src/.env && cd $RemoteDir/src && docker compose -f compose.yaml build && docker compose -f compose.yaml up -d --wait --wait-timeout 90"
if ($LASTEXITCODE -ne 0) { throw 'Docker Compose build or startup failed on NAS' }

if ($SeedDemo) {
  Write-Host "[4/4] Seeding default admin account and demo dataset..."
  & ssh.exe @sshArgs "docker exec baize-analytics node dist/server/scripts/seed-demo.js"
  if ($LASTEXITCODE -ne 0) { throw 'Demo seeding failed inside container' }
}

Remove-Item -Force $archive -ErrorAction SilentlyContinue
Write-Host "Done! Baize Analytics v2 is live at $PublicUrl (LAN: http://${nasHost}:${TunnelPort} & http://${nasHost}:${Port})"
