#!/usr/bin/env bash
# 服务器端 git 部署脚本：拉取最新代码 → 检查/生成 .env → 构建启动容器 → 健康检查
# 用法：cd /opt/xianpu && bash deploy/deploy.sh
# 可选环境变量：
#   DEPLOY_BRANCH=main  要部署的分支
#   SKIP_PULL=1         跳过 git 拉取（仅用当前工作区代码重建）
set -euo pipefail

cd "$(dirname "$0")/.."
APP_DIR=$(pwd)
BRANCH="${DEPLOY_BRANCH:-main}"

if [ "$(id -u)" -eq 0 ]; then SUDO=""; else SUDO="sudo"; fi
if ! command -v docker >/dev/null 2>&1; then
  echo "[deploy] 未安装 Docker，请先运行：sudo bash deploy/setup-server.sh"
  exit 1
fi

echo "[deploy] app: $APP_DIR  branch: $BRANCH"

# ---------- 1. 拉取代码 ----------
if [ "${SKIP_PULL:-0}" = "1" ]; then
  echo "[deploy] SKIP_PULL=1，跳过 git 拉取"
else
  if ! git fetch --all --prune; then
    echo "[deploy] git 拉取失败，请依次检查："
    echo "  1) 服务器公钥是否已加到 GitHub 仓库 Settings → Deploy keys（只读权限即可）"
    echo "  2) 网络能否访问 GitHub（可在 ~/.ssh/config 让 github.com 走 ssh.github.com:443，见 README）"
    echo "  3) 若报 dubious ownership：用克隆仓库的同一用户执行，或执行 git config --global --add safe.directory $APP_DIR"
    exit 1
  fi
  if ! git rev-parse --verify "origin/$BRANCH" >/dev/null 2>&1; then
    echo "[deploy] 远端不存在分支 origin/$BRANCH；当前远端分支：$(git branch -r | tr '\n' ' ')"
    exit 1
  fi
  git reset --hard "origin/$BRANCH"
fi

# ---------- 2. 环境变量 ----------
cd deploy

gen_secret() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex 24
  else
    head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n'
  fi
}

set_conf() {
  local key="$1" val="$2"
  if grep -q "^${key}=" .env 2>/dev/null; then
    sed -i "s|^${key}=.*|${key}=${val}|" .env
  else
    printf '%s=%s\n' "$key" "$val" >> .env
  fi
}

NEW_ENV=0
if [ ! -f .env ]; then
  echo "[deploy] 未找到 deploy/.env，按模板自动生成（随机数据库密码与 JWT 密钥）..."
  cp .env.example .env
  NEW_ENV=1
fi

# 首次生成或仍保留模板占位符时，自动写入随机密钥（已有真实值不覆盖，保证重复部署数据库密码不变）
if grep -q '^POSTGRES_PASSWORD=请改成' .env; then
  set_conf POSTGRES_PASSWORD "$(gen_secret)"
fi
if grep -q '^JWT_SECRET=请改成' .env; then
  set_conf JWT_SECRET "$(gen_secret)"
fi
chmod 600 .env 2>/dev/null || true

if grep -Eq '^POSTGRES_PASSWORD=($|请改成)|^JWT_SECRET=($|请改成)' .env; then
  echo "[deploy] deploy/.env 的 POSTGRES_PASSWORD / JWT_SECRET 不能为空或占位符，请修改后重试"
  exit 1
fi

if [ "$NEW_ENV" -eq 1 ]; then
  echo "[deploy] 已生成 deploy/.env。需要改域名 HTTPS / 微信登录 / 关闭体验登录时，编辑 deploy/.env 后重跑本脚本（密码与密钥不会被覆盖）。"
fi

# ---------- 3. 构建启动 ----------
echo "[deploy] 构建并启动容器 ..."
if ! $SUDO docker compose up -d --build --remove-orphans; then
  echo "[deploy] 容器启动失败：常见原因是 80/443 端口被占用（改 deploy/.env 的 HTTP_PORT / HTTPS_PORT），或镜像拉取失败（检查服务器网络与 /etc/docker/daemon.json）"
  exit 1
fi
$SUDO docker image prune -f >/dev/null 2>&1 || true

echo "[deploy] 容器状态："
$SUDO docker compose ps || true

# ---------- 4. 健康检查 ----------
PORT=$(grep -E '^HTTP_PORT=' .env | tail -n1 | cut -d= -f2- | tr -d ' \r' || true)
PORT="${PORT:-80}"
if [ "$PORT" = "80" ]; then
  HEALTH_URL="http://127.0.0.1/api/health"
else
  HEALTH_URL="http://127.0.0.1:${PORT}/api/health"
fi

echo "[deploy] 本机健康检查：${HEALTH_URL}"
for i in $(seq 1 20); do
  if body=$(curl -fsS --max-time 4 "$HEALTH_URL" 2>/dev/null); then
    echo "[deploy] 健康检查通过：$body"
    echo "[deploy] 部署成功 ✅"
    exit 0
  fi
  sleep 2
done

echo "[deploy] 健康检查未通过，最近日志："
$SUDO docker compose logs --tail=80 api || true
exit 1
