param(
  [string]$备份目录 = "",
  [switch]$演练
)

$ErrorActionPreference = 'Stop'
$脚本目录 = Split-Path -Parent $MyInvocation.MyCommand.Path
$管理中心根 = Split-Path -Parent (Split-Path -Parent $脚本目录)
Set-Location -LiteralPath (Join-Path $脚本目录 '..')
. (Join-Path $脚本目录 '同源环境.ps1')

$配置 = 读取环境文件 '.env'
if ($env:ZHU_PEI_ZHI) {
  合并缺失键 $配置 (读取环境文件 $env:ZHU_PEI_ZHI)
} else {
  合并主配置 $配置 $管理中心根
}

if (-not $备份目录) {
  $备份目录 = "./backups/$(Get-Date -Format 'yyyyMMdd-HHmmss')"
}

$容器 = $配置['DOCKER_POSTGRES']
if (-not $容器) { $容器 = 'lianaiba-postgres' }
$用户 = $配置['POSTGRES_USER']
if (-not $用户) { $用户 = 'lianaiba' }
$账号库 = $配置['ACCOUNT_DB']
if (-not $账号库) { $账号库 = 'RanShaoZhiYun' }
$项目库 = $配置['PROJECT_DB']
if (-not $项目库) { $项目库 = 'HeWoLianAiBa' }
$游戏库 = $配置['GAME_DB']
if (-not $游戏库) { $游戏库 = 'GTA6' }

if (-not $配置['POSTGRES_PASSWORD']) { throw '缺少 POSTGRES_PASSWORD（环境变量或 .env）' }

if ($演练) {
  Write-Output "[演练] 将备份三库 $容器：$账号库 / $项目库 / $游戏库 -> $备份目录/"
  exit 0
}

New-Item -ItemType Directory -Force -Path $备份目录 | Out-Null

$PSNativeCommandUseErrorActionPreference = $false
$密码 = $配置['POSTGRES_PASSWORD']

foreach ($库 in @($账号库, $项目库, $游戏库)) {
  $目标 = Join-Path $备份目录 "$库-pg.sql"
  $临时 = "$目标.partial"
  Remove-Item -LiteralPath $临时 -Force -ErrorAction SilentlyContinue

  $原始 = (docker exec -e "PGPASSWORD=$密码" $容器 pg_dump -U $用户 --clean --if-exists $库) -join "`n"
  if ($LASTEXITCODE -ne 0) { throw "$库 备份失败" }
  if (-not $原始 -or $原始.Trim().Length -eq 0) { throw "$库 备份产物为空" }

  $脱敏 = [regex]::Replace($原始, "(password\s+')[^']*'", '${1}***')
  $残留 = @([regex]::Matches($脱敏, "password\s+'([^']*)'") | Where-Object { $_.Groups[1].Value -ne '***' })
  if ($残留.Count -gt 0) { throw "$库 的 dump 里仍有未抹掉的 CREATE USER MAPPING 口令，按备份失败处理" }

  Set-Content -LiteralPath $临时 -Value $脱敏 -Encoding utf8
  Move-Item -LiteralPath $临时 -Destination $目标 -Force

  if ($配置['BACKUP_GPG_FINGERPRINT'] -and (Get-Command gpg -ErrorAction SilentlyContinue)) {
    gpg --batch --yes --trust-model always --encrypt --recipient $配置['BACKUP_GPG_FINGERPRINT'] --output "$目标.gpg" $目标
    if ($LASTEXITCODE -ne 0) { throw "$库 备份加密失败" }
    Remove-Item -LiteralPath $目标 -Force
  }
  Write-Output "已备份 $库"
}

$清单 = @(Get-ChildItem -LiteralPath $备份目录 -File | Where-Object { $_.Name -ne 'SHA256SUMS' } | ForEach-Object {
  $哈希 = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLower()
  "$哈希  $($_.Name)"
})
Set-Content -LiteralPath (Join-Path $备份目录 'SHA256SUMS') -Value $清单 -Encoding utf8

Write-Output "备份完成: $备份目录（恢复顺序：$账号库 → $项目库 → $游戏库 → 重建 FDW 映射）"
Get-ChildItem -LiteralPath $备份目录
