#!/usr/bin/env bash
# 服务器端部署脚本（在应用目录执行）：git 拉取最新代码 → 重建并滚动启动容器
# 用法：bash deploy/deploy.sh
set -euo pipefail

cd "$(dirname "$0")/.."
APP_DIR=$(pwd)
BRANCH="${DEPLOY_BRANCH:-main}"

echo "[deploy] app: $APP_DIR  branch: $BRANCH"
git fetch --all --prune
git reset --hard "origin/$BRANCH"

cd deploy
if [ ! -f .env ]; then
  echo "[deploy] 缺少 deploy/.env：请先 cp .env.example .env 并修改 POSTGRES_PASSWORD / JWT_SECRET"
  exit 1
fi

docker compose up -d --build --remove-orphans
docker image prune -f >/dev/null 2>&1 || true

echo "[deploy] 容器状态："
docker compose ps

PORT="${HTTP_PORT:-80}"
echo "[deploy] 本机健康检查："
for i in 1 2 3 4 5 6 7 8 9 10; do
  if curl -fsS --max-time 4 "http://127.0.0.1:${PORT}/api/health"; then
    echo
    echo "[deploy] 部署成功 ✅"
    exit 0
  fi
  sleep 2
done
echo "[deploy] 健康检查未通过，最近日志："
docker compose logs --tail=60 api
exit 1
