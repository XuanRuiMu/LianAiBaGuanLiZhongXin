#!/usr/bin/env bash
set -euo pipefail

jiaoBenMuLu="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
guanLiGen="$(dirname "$(dirname "$jiaoBenMuLu")")"
gongZuoQu="$(dirname "$guanLiGen")"
zhuPeiZhi="${ZHU_PEI_ZHI:-$gongZuoQu/和我恋爱吧/.env}"
cd "$jiaoBenMuLu/.."

set -a
# shellcheck disable=SC1091
[[ -f ./.env ]] && source ./.env
set +a
# shellcheck disable=SC1091
source "$jiaoBenMuLu/同源环境.sh"
buQiZhuPeiZhi "$zhuPeiZhi"

beiFenMuLu="${BACKUP_DIR:-./backups/$(date +%Y%m%d-%H%M%S)}"
rongQi="${DOCKER_POSTGRES:-lianaiba-postgres}"
yongHu="${POSTGRES_USER:-lianaiba}"
zhangHaoKu="${ACCOUNT_DB:-RanShaoZhiYun}"
xiangMuKu="${PROJECT_DB:-HeWoLianAiBa}"
youXiKu="${GAME_DB:-GTA6}"

: "${POSTGRES_PASSWORD:?缺少 POSTGRES_PASSWORD（环境变量或 .env）}"

# 三库是三次独立 dump，不构成一致性快照：恢复顺序固定为
# 账号库 → 项目库 → 游戏库，恢复完再重建 postgres_fdw 的 USER MAPPING 并跑一次镜像对账。
# 禁给 pg_dump 加 --include-foreign-data：那会把账号数据复制进每个项目库的备份，一份账号变三份会分叉的账号。
beifenKu() {
  local ku="$1"
  local muBiao="$beiFenMuLu/$ku-pg.sql"
  local linShi="$muBiao.partial"

  rm -f -- "$linShi"
  docker exec -e "PGPASSWORD=$POSTGRES_PASSWORD" "$rongQi" \
    pg_dump -U "$yongHu" --clean --if-exists "$ku" \
    | sed -E "s/(password[[:space:]]+')[^']*'/\1***'/g" > "$linShi"

  if [ ! -s "$linShi" ]; then
    rm -f -- "$linShi"
    echo "错误：$ku 备份产物为空，按备份失败处理: $muBiao" >&2
    exit 1
  fi
  if sed -n -E "s/.*password[[:space:]]+'([^']*)'.*/\1/p" "$linShi" | grep -qvx '\*\*\*'; then
    rm -f -- "$linShi"
    echo "错误：$ku 的 dump 里仍有未抹掉的 CREATE USER MAPPING 口令，按备份失败处理: $muBiao" >&2
    exit 1
  fi
  mv -f -- "$linShi" "$muBiao"

  # YH-149 备份加密异地：gpg加密+校验和，禁明文同盘
  if command -v gpg >/dev/null 2>&1 && [[ -n "${BACKUP_GPG_FINGERPRINT:-}" ]]; then
    gpg --batch --yes --trust-model always --encrypt --recipient "$BACKUP_GPG_FINGERPRINT" --output "$muBiao.gpg" "$muBiao"
    rm -f -- "$muBiao"
  fi
  echo "已备份 $ku"
}

if [[ "${DRY_RUN:-0}" == "1" ]]; then
  echo "[演练] 将备份三库 $rongQi：$zhangHaoKu / $xiangMuKu / $youXiKu -> $beiFenMuLu/"
  exit 0
fi

if ! docker ps --format '{{.Names}}' | grep -Fxq "$rongQi"; then
  echo "错误：容器 $rongQi 未运行" >&2
  exit 1
fi

mkdir -p "$beiFenMuLu"
chmod 700 "$beiFenMuLu"

beifenKu "$zhangHaoKu"
beifenKu "$xiangMuKu"
beifenKu "$youXiKu"

# FP-15 同类隐患收敛：校验和清单写不成就是备份失败，禁 `|| true` 静默出"备份完成"
if ! sha256sum "$beiFenMuLu"/* > "$beiFenMuLu/SHA256SUMS"; then
  echo "错误：写入 SHA256SUMS 失败，备份缺少完整性清单，按备份失败处理: $beiFenMuLu" >&2
  exit 1
fi
chmod 600 "$beiFenMuLu"/*

echo "备份完成: $beiFenMuLu（恢复顺序：$zhangHaoKu → $xiangMuKu → $youXiKu → 重建 FDW 映射）"
ls -lh "$beiFenMuLu"
