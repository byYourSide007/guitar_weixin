#!/usr/bin/env bash
# ============================================================
# 弦谱 · 服务器端部署脚本（由 deploy/deploy-to-tencent.sh 上传后自动调用；也可在服务器上手动执行）
# ------------------------------------------------------------
# 环境变量（均由本机脚本传入，不传时用默认值）：
#   APP_DIR          应用目录，默认 /opt/xianpu
#   TAR              发布包路径，默认 /tmp/xianpu-release.tar.gz
#   SITE_ADDR        Caddy 站点地址：:80 或域名，默认 :80
#   HTTP_PORT        宿主机 HTTP 端口，默认 80
#   HTTPS_PORT       宿主机 HTTPS 端口，默认 443
#   WECHAT_APPID / WECHAT_SECRET / ALLOW_DEV_LOGIN  同步到 deploy/.env
# ============================================================
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/xianpu}"
TAR="${TAR:-/tmp/xianpu-release.tar.gz}"
SITE_ADDR_VALUE="${SITE_ADDR:-:80}"
HTTP_PORT_VALUE="${HTTP_PORT:-80}"
HTTPS_PORT_VALUE="${HTTPS_PORT:-443}"
WECHAT_APPID_VALUE="${WECHAT_APPID:-}"
WECHAT_SECRET_VALUE="${WECHAT_SECRET:-}"
ALLOW_DEV_LOGIN_VALUE="${ALLOW_DEV_LOGIN:-1}"

[ -f "$TAR" ] || { echo "[x] 找不到发布包 $TAR"; exit 1; }

if [ "$(id -u)" -eq 0 ]; then SUDO=""; else SUDO="sudo"; fi

echo "[1/4] 解压代码到 $APP_DIR ..."
mkdir -p "$APP_DIR"
# 只清理代码目录（db、server/src、server/scripts），不会触碰 deploy/.env 与任何数据卷
rm -rf "$APP_DIR/server/src" "$APP_DIR/server/scripts" "$APP_DIR/db"
tar -xzf "$TAR" -C "$APP_DIR"
rm -f "$TAR"

echo "[2/4] 检查 Docker 与 Compose 插件 ..."
need_install=0
if ! command -v docker >/dev/null 2>&1; then
  need_install=1
elif ! $SUDO docker compose version >/dev/null 2>&1; then
  need_install=1
fi
if [ "$need_install" -eq 1 ]; then
  echo "    未检测到 Docker / Compose，开始安装（使用腾讯云镜像源，约 1~2 分钟）..."
  $SUDO bash "$APP_DIR/deploy/setup-server.sh"
fi
$SUDO systemctl enable --now docker >/dev/null 2>&1 || true

echo "[3/4] 检查环境变量 deploy/.env ..."
ENV_FILE="$APP_DIR/deploy/.env"

# 生成 48 位十六进制随机串（不依赖 openssl）
gen_secret() {
  head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n'
}

set_env() {
  local key="$1" val="$2"
  if grep -q "^${key}=" "$ENV_FILE" 2>/dev/null; then
    sed -i "s|^${key}=.*|${key}=${val}|" "$ENV_FILE"
  else
    printf '%s=%s\n' "$key" "$val" >> "$ENV_FILE"
  fi
}

if [ ! -f "$ENV_FILE" ]; then
  cat > "$ENV_FILE" <<EOF
# 由部署脚本自动生成（$(date '+%Y-%m-%d %H:%M:%S')）
# POSTGRES_PASSWORD / JWT_SECRET 只在首次生成，之后再次部署不会改动
SITE_ADDR=${SITE_ADDR_VALUE}
HTTP_PORT=${HTTP_PORT_VALUE}
HTTPS_PORT=${HTTPS_PORT_VALUE}
POSTGRES_DB=xianpu
POSTGRES_USER=xianpu
POSTGRES_PASSWORD=$(gen_secret)
JWT_SECRET=$(gen_secret)
ALLOW_DEV_LOGIN=${ALLOW_DEV_LOGIN_VALUE}
WECHAT_APPID=${WECHAT_APPID_VALUE}
WECHAT_SECRET=${WECHAT_SECRET_VALUE}
EOF
  chmod 600 "$ENV_FILE" 2>/dev/null || true
  echo "    已生成 $ENV_FILE（随机数据库密码 + JWT 密钥）"
else
  echo "    沿用已有 $ENV_FILE（数据库密码 / JWT 密钥保持不变）"
  set_env SITE_ADDR "$SITE_ADDR_VALUE"
  set_env HTTP_PORT "$HTTP_PORT_VALUE"
  set_env HTTPS_PORT "$HTTPS_PORT_VALUE"
  set_env ALLOW_DEV_LOGIN "$ALLOW_DEV_LOGIN_VALUE"
  if [ -n "$WECHAT_APPID_VALUE" ]; then set_env WECHAT_APPID "$WECHAT_APPID_VALUE"; fi
  if [ -n "$WECHAT_SECRET_VALUE" ]; then set_env WECHAT_SECRET "$WECHAT_SECRET_VALUE"; fi
fi

echo "[4/4] 构建并启动容器（首次约 2~5 分钟，会拉取镜像并安装依赖）..."
cd "$APP_DIR/deploy"
# 确保外部数据卷存在（重复部署 / 误执行 docker compose down -v 都不会删除数据）
$SUDO docker volume create xianpu_pgdata >/dev/null
$SUDO docker volume create xianpu_uploads >/dev/null
if ! $SUDO docker compose up -d --build --remove-orphans; then
  echo "[x] 容器启动失败。常见原因："
  echo "    - 80 / 443 端口被占用：修改本机 deploy/deploy.local.env 的 HTTP_PORT / HTTPS_PORT 后重试"
  echo "    - 拉取镜像超时：检查服务器能否访问镜像源（deploy/setup-server.sh 已配置腾讯云内网加速）"
  exit 1
fi
$SUDO docker image prune -f >/dev/null 2>&1 || true

PORT="$HTTP_PORT_VALUE"
echo "    健康检查 http://127.0.0.1:${PORT}/api/health ..."
ok=0
body=""
for _ in $(seq 1 15); do
  if command -v curl >/dev/null 2>&1; then
    if body=$(curl -fsS --max-time 4 "http://127.0.0.1:${PORT}/api/health" 2>/dev/null); then ok=1; break; fi
  else
    if body=$(wget -qO- --timeout=4 "http://127.0.0.1:${PORT}/api/health" 2>/dev/null); then ok=1; break; fi
  fi
  sleep 2
done

$SUDO docker compose ps || true
if [ "$ok" -ne 1 ]; then
  echo "[x] 健康检查未通过，最近日志："
  $SUDO docker compose logs --tail=80 api || true
  exit 1
fi
echo "    API 响应: $body"
echo "[ok] 服务器端部署完成"
