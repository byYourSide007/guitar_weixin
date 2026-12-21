#!/usr/bin/env bash
# 弦谱 · 数据备份脚本：导出 PostgreSQL（.sql.gz）+ 上传文件（.tar.gz），并清理过期备份
# 用法（在服务器上）：bash deploy/backup.sh [保留天数，默认 14]
# 备份目录：默认 ~/xianpu-backups（可用 BACKUP_DIR 环境变量覆盖；不要放在仓库目录内）
set -euo pipefail

cd "$(dirname "$0")/.."
cd deploy

KEEP_DAYS="${1:-14}"
case "$KEEP_DAYS" in ''|*[!0-9]*) echo "[backup] 保留天数必须是数字: $KEEP_DAYS"; exit 1 ;; esac

mkdir -p "${BACKUP_DIR:-$HOME/xianpu-backups}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/xianpu-backups}"

if ! command -v docker >/dev/null 2>&1; then
  echo "[backup] 未安装 Docker"
  exit 1
fi
if [ "$(id -u)" -eq 0 ] || docker info >/dev/null 2>&1; then SUDO=""; else SUDO="sudo"; fi

get_env() {
  grep -E "^$1=" .env 2>/dev/null | tail -n1 | cut -d= -f2- | tr -d ' \r' || true
}
DB_USER="$(get_env POSTGRES_USER)"; DB_USER="${DB_USER:-xianpu}"
DB_NAME="$(get_env POSTGRES_DB)"; DB_NAME="${DB_NAME:-xianpu}"

STAMP="$(date +%Y%m%d-%H%M%S)"
DB_FILE="$BACKUP_DIR/xianpu-db-$STAMP.sql.gz"
UP_FILE="$BACKUP_DIR/xianpu-uploads-$STAMP.tar.gz"

echo "[backup] 导出数据库 $DB_NAME -> $DB_FILE ..."
if ! $SUDO docker compose exec -T db pg_dump -U "$DB_USER" -d "$DB_NAME" | gzip -c > "$DB_FILE.part"; then
  rm -f "$DB_FILE.part"
  echo "[backup] 数据库导出失败（容器是否在运行？cd deploy && docker compose ps 查看）"
  exit 1
fi
mv "$DB_FILE.part" "$DB_FILE"

echo "[backup] 打包上传文件 -> $UP_FILE ..."
if $SUDO docker compose exec -T api tar czf - -C /app/server/uploads . > "$UP_FILE.part" 2>/dev/null; then
  mv "$UP_FILE.part" "$UP_FILE"
else
  rm -f "$UP_FILE.part"
  echo "[backup] 跳过上传文件备份（api 容器未运行）"
fi

echo "[backup] 清理 ${KEEP_DAYS} 天前的旧备份 ..."
find "$BACKUP_DIR" -maxdepth 1 -type f \
  \( -name 'xianpu-db-*.sql.gz' -o -name 'xianpu-uploads-*.tar.gz' \) \
  -mtime +"$KEEP_DAYS" -delete

ls -lh "$DB_FILE" 2>/dev/null || true
echo "[backup] 完成。备份目录：$BACKUP_DIR"
echo "[backup] 恢复数据库：gunzip -c <db备份.sql.gz> | $SUDO docker compose exec -T db psql -U $DB_USER -d $DB_NAME"
echo "[backup] 恢复上传文件：$SUDO docker compose exec -T api tar xzf - -C /app/server/uploads < <uploads备份.tar.gz>"
