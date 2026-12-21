#!/usr/bin/env bash
# ============================================================
# 弦谱 · 本机一键部署到腾讯云服务器
# ------------------------------------------------------------
# 适用：Windows（Git Bash，或双击根目录 deploy-to-tencent.bat）、macOS、Linux
# 流程：打包 db/ server/ deploy/ → SSH 上传 → 服务器解压 → 检查/安装 Docker
#      → 首次生成 deploy/.env（随机数据库密码、JWT 密钥）→ docker compose 构建启动 → 健康检查
# 不会上传：本机 node_modules / server/.data / server/uploads / deploy/.env / *.local.env
# 配置：deploy/deploy.local.env（首次运行引导填写并保存；已 gitignore）
# 用法：
#   bash deploy/deploy-to-tencent.sh
#   bash deploy/deploy-to-tencent.sh --host 1.2.3.4 --user root --domain xianpu.example.com
# ============================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT"

CONF="$SCRIPT_DIR/deploy.local.env"

if [ -t 1 ]; then
  C_B=$'\033[1;36m'; C_G=$'\033[1;32m'; C_Y=$'\033[1;33m'; C_R=$'\033[1;31m'; C_0=$'\033[0m'
else
  C_B=""; C_G=""; C_Y=""; C_R=""; C_0=""
fi
log()  { printf '%s==> %s%s\n' "$C_B" "$*" "$C_0"; }
ok()   { printf '%s[ok] %s%s\n' "$C_G" "$*" "$C_0"; }
warn() { printf '%s[!] %s%s\n' "$C_Y" "$*" "$C_0"; }
die()  { printf '%s[x] %s%s\n' "$C_R" "$*" "$C_0" >&2; exit 1; }

usage() {
  cat <<'EOF'
弦谱 · 本机一键部署到腾讯云服务器

用法： bash deploy/deploy-to-tencent.sh [选项]

选项：
  --host <IP/域名>     服务器公网 IP（SSH 连接地址），必填
  --user <用户>        SSH 用户，默认 root（Ubuntu 镜像常用 ubuntu，需有 sudo 权限）
  --port <端口>        SSH 端口，默认 22
  --key <私钥路径>     SSH 私钥，留空由 ssh 自动使用 ~/.ssh/id_rsa 等
  --app-dir <目录>     服务器上的应用目录，默认 /opt/xianpu
  --domain <域名>      已解析到服务器的域名（不带 https://）；留空 = http://服务器IP
  --http-port <端口>   宿主机 HTTP 端口，默认 80
  --https-port <端口>  宿主机 HTTPS 端口，默认 443
  --wechat-appid <id>  微信小程序 AppID（可留空）
  --wechat-secret <s>  微信小程序 Secret（可留空）
  --dev-login <0|1>    是否允许体验登录，默认 1；正式上线前改 0
  -h, --help           显示本帮助

首次运行会把配置保存到 deploy/deploy.local.env（不入库），之后直接运行脚本即可。
EOF
}

ask() {
  local __var="$1" __prompt="$2" __default="${3:-}" __ans=""
  if [ -n "$__default" ]; then
    read -r -p "$__prompt [$__default]: " __ans || true
  else
    read -r -p "$__prompt: " __ans || true
  fi
  printf -v "$__var" '%s' "${__ans:-$__default}"
}

# ---------- 读取已有配置 ----------
if [ -f "$CONF" ]; then
  set -a
  . "$CONF"
  set +a
fi

SERVER_HOST="${SERVER_HOST:-}"
SERVER_USER="${SERVER_USER:-root}"
SERVER_PORT="${SERVER_PORT:-22}"
SSH_KEY="${SSH_KEY:-}"
APP_DIR="${APP_DIR:-/opt/xianpu}"
DOMAIN="${DOMAIN:-}"
HTTP_PORT="${HTTP_PORT:-80}"
HTTPS_PORT="${HTTPS_PORT:-443}"
WECHAT_APPID="${WECHAT_APPID:-}"
WECHAT_SECRET="${WECHAT_SECRET:-}"
ALLOW_DEV_LOGIN="${ALLOW_DEV_LOGIN:-1}"

# ---------- 解析命令行参数 ----------
CONF_CHANGED=0
while [ $# -gt 0 ]; do
  case "$1" in
    --host)          SERVER_HOST="${2:?--host 缺少值}"; CONF_CHANGED=1; shift 2 ;;
    --user)          SERVER_USER="${2:?--user 缺少值}"; CONF_CHANGED=1; shift 2 ;;
    --port)          SERVER_PORT="${2:?--port 缺少值}"; CONF_CHANGED=1; shift 2 ;;
    --key)           SSH_KEY="${2:?--key 缺少值}"; CONF_CHANGED=1; shift 2 ;;
    --app-dir)       APP_DIR="${2:?--app-dir 缺少值}"; CONF_CHANGED=1; shift 2 ;;
    --domain)        DOMAIN="${2:?--domain 缺少值}"; CONF_CHANGED=1; shift 2 ;;
    --http-port)     HTTP_PORT="${2:?--http-port 缺少值}"; CONF_CHANGED=1; shift 2 ;;
    --https-port)    HTTPS_PORT="${2:?--https-port 缺少值}"; CONF_CHANGED=1; shift 2 ;;
    --wechat-appid)  WECHAT_APPID="${2:?--wechat-appid 缺少值}"; CONF_CHANGED=1; shift 2 ;;
    --wechat-secret) WECHAT_SECRET="${2:?--wechat-secret 缺少值}"; CONF_CHANGED=1; shift 2 ;;
    --dev-login)     ALLOW_DEV_LOGIN="${2:?--dev-login 缺少值}"; CONF_CHANGED=1; shift 2 ;;
    -h|--help)       usage; exit 0 ;;
    *) echo "未知参数: $1"; echo; usage; exit 1 ;;
  esac
done

# ---------- 首次运行：交互引导 ----------
if [ ! -f "$CONF" ]; then
  CONF_CHANGED=1
  if [ -z "$SERVER_HOST" ]; then
    if [ -t 0 ]; then
      echo "首次部署：请填写服务器信息（括号内为默认值，直接回车即可）"
      ask SERVER_HOST "服务器公网 IP 或域名（SSH 连接地址）" ""
      ask SERVER_USER "SSH 登录用户" "root"
      ask SERVER_PORT "SSH 端口" "22"
      ask APP_DIR "服务器上的应用目录" "/opt/xianpu"
      echo "域名需已解析到该服务器并完成 ICP 备案；暂时没有域名直接回车，先用 http://IP 真机调试"
      ask DOMAIN "域名（不带 https://，可留空）" ""
      ask WECHAT_APPID "微信小程序 AppID（可留空，之后可再填）" ""
      ask WECHAT_SECRET "微信小程序 Secret（可留空）" ""
      ask ALLOW_DEV_LOGIN "允许体验登录？正式上线前请改 0（1/0）" "1"
    else
      die "缺少配置：请先 cp deploy/deploy.local.env.example deploy/deploy.local.env 并填写 SERVER_HOST，或加 --host 参数"
    fi
  fi
fi

# 域名清洗（允许误填 https:// 前缀或结尾斜杠）
DOMAIN="${DOMAIN#http://}"
DOMAIN="${DOMAIN#https://}"
DOMAIN="${DOMAIN%/}"

# ---------- 校验 ----------
[ -n "$SERVER_HOST" ] || die "服务器地址不能为空"
[ -n "$SERVER_USER" ] || die "SSH 用户不能为空"
case "$SERVER_PORT" in ''|*[!0-9]*) die "SSH 端口必须是数字: $SERVER_PORT" ;; esac
case "$HTTP_PORT" in ''|*[!0-9]*) die "HTTP_PORT 必须是数字: $HTTP_PORT" ;; esac
case "$HTTPS_PORT" in ''|*[!0-9]*) die "HTTPS_PORT 必须是数字: $HTTPS_PORT" ;; esac
case "$APP_DIR" in /*) ;; *) die "APP_DIR 必须是绝对路径: $APP_DIR" ;; esac
case "$ALLOW_DEV_LOGIN" in 0|1) ;; *) die "ALLOW_DEV_LOGIN 只能是 0 或 1" ;; esac

command -v ssh >/dev/null 2>&1 || die "未找到 ssh：Windows 请使用 Git Bash 运行，或安装 OpenSSH"
command -v tar >/dev/null 2>&1 || die "未找到 tar"

[ -f "$SCRIPT_DIR/remote-deploy.sh" ] || die "缺少 deploy/remote-deploy.sh"

# ---------- 保存配置 ----------
write_conf() {
  cat > "$CONF" <<EOF
# 弦谱部署配置（由 deploy/deploy-to-tencent.sh 生成；手工修改后重跑脚本生效；本文件不入库）
SERVER_HOST=${SERVER_HOST}
SERVER_USER=${SERVER_USER}
SERVER_PORT=${SERVER_PORT}
SSH_KEY=${SSH_KEY}
APP_DIR=${APP_DIR}
DOMAIN=${DOMAIN}
HTTP_PORT=${HTTP_PORT}
HTTPS_PORT=${HTTPS_PORT}
WECHAT_APPID=${WECHAT_APPID}
WECHAT_SECRET=${WECHAT_SECRET}
ALLOW_DEV_LOGIN=${ALLOW_DEV_LOGIN}
EOF
  chmod 600 "$CONF" 2>/dev/null || true
}
if [ "$CONF_CHANGED" -eq 1 ]; then
  write_conf
fi

# 展开 ~ 并检查私钥路径
case "$SSH_KEY" in "~/"*) SSH_KEY="$HOME/${SSH_KEY#~/}" ;; esac
if [ -n "$SSH_KEY" ] && [ ! -f "$SSH_KEY" ]; then
  die "SSH 私钥不存在: $SSH_KEY"
fi

SSH_OPTS=(-p "$SERVER_PORT" -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15 -o ServerAliveInterval=30)
if [ -n "$SSH_KEY" ]; then
  SSH_OPTS+=(-i "$SSH_KEY" -o IdentitiesOnly=yes)
fi
TARGET="${SERVER_USER}@${SERVER_HOST}"

# ---------- [1/5] 检查 SSH 连接 ----------
log "[1/5] 检查 SSH 连接（${TARGET}:${SERVER_PORT}）..."
if ! ssh -n "${SSH_OPTS[@]}" -o BatchMode=yes "$TARGET" "true" 2>/dev/null; then
  if [ ! -t 0 ]; then
    die "无法免密登录 $TARGET。请先手动执行一次 ssh ${TARGET} -p ${SERVER_PORT} 并配置公钥后重试"
  fi
  warn "尚未配置免密登录（首次连接需要确认主机指纹并验证服务器密码）"
  read -r -p "是否自动把本机 SSH 公钥安装到服务器？（只需输入一次服务器登录密码）[Y/n]: " ans
  ans="${ans:-Y}"
  case "$ans" in
    Y|y|yes|YES) ;;
    *) die "已取消。请先配置 SSH 免密登录（把本机公钥追加到服务器的 ~/.ssh/authorized_keys）后重试。" ;;
  esac

  # 找到公钥；没有则生成
  PUB_FILE=""
  if [ -n "$SSH_KEY" ] && [ -f "${SSH_KEY}.pub" ]; then
    PUB_FILE="${SSH_KEY}.pub"
  elif [ -f "$HOME/.ssh/id_ed25519.pub" ]; then
    PUB_FILE="$HOME/.ssh/id_ed25519.pub"
  elif [ -f "$HOME/.ssh/id_rsa.pub" ]; then
    PUB_FILE="$HOME/.ssh/id_rsa.pub"
  else
    KEY_FILE="${SSH_KEY:-$HOME/.ssh/id_rsa}"
    log "未找到 SSH 公钥，正在生成新密钥：$KEY_FILE"
    mkdir -p "$HOME/.ssh"
    ssh-keygen -t rsa -b 4096 -f "$KEY_FILE" -N "" -q
    PUB_FILE="${KEY_FILE}.pub"
  fi

  PUB_CONTENT="$(cat "$PUB_FILE")"
  log "正在把公钥安装到服务器（如提示 Are you sure，输入 yes；随后输入一次服务器登录密码）..."
  if ! ssh "${SSH_OPTS[@]}" "$TARGET" \
    "umask 077; mkdir -p ~/.ssh; touch ~/.ssh/authorized_keys; grep -qxF '$PUB_CONTENT' ~/.ssh/authorized_keys 2>/dev/null || echo '$PUB_CONTENT' >> ~/.ssh/authorized_keys; chmod 700 ~/.ssh; chmod 600 ~/.ssh/authorized_keys"; then
    die "公钥安装失败：请确认密码输入正确；也可手动把 $PUB_FILE 的内容追加到服务器的 ~/.ssh/authorized_keys 后重试"
  fi

  if ! ssh -n "${SSH_OPTS[@]}" -o BatchMode=yes "$TARGET" "true" 2>/dev/null; then
    die "仍无法免密登录：请确认服务器 sshd 开启了 PubkeyAuthentication，或手动把 $PUB_FILE 的内容追加到服务器 ~/.ssh/authorized_keys"
  fi
  ok "公钥已安装，免密登录成功"
else
  ok "SSH 免密登录正常"
fi

# ---------- [2/5] 本机打包 ----------
log "[2/5] 打包项目（仅业务代码，不含 node_modules / 本地数据 / 密钥）..."
# 临时发布包放在项目根目录（Windows Git Bash 下 mktemp 可能返回 C:\... 路径，GNU tar 会把冒号误判为远程主机）
TAR_LOCAL="$ROOT/.deploy-release.$$.tar.gz"
cleanup() { rm -f "$TAR_LOCAL"; }
trap cleanup EXIT
tar -czf "$TAR_LOCAL" \
  --exclude='server/node_modules' \
  --exclude='server/.data' \
  --exclude='server/uploads' \
  --exclude='server/.env' \
  --exclude='deploy/.env' \
  --exclude='deploy/deploy.local.env' \
  --exclude='*.log' \
  db server deploy
ok "发布包大小: $(du -h "$TAR_LOCAL" | cut -f1)"

# ---------- [3/5] 上传 ----------
log "[3/5] 上传发布包与服务器端脚本..."
REMOTE_TAR="/tmp/xianpu-release.tar.gz"
ssh -T "${SSH_OPTS[@]}" "$TARGET" "cat > '$REMOTE_TAR'" < "$TAR_LOCAL" \
  || die "上传发布包失败，请检查服务器磁盘空间与网络"
ssh -T "${SSH_OPTS[@]}" "$TARGET" "cat > /tmp/xianpu-remote-deploy.sh" < "$SCRIPT_DIR/remote-deploy.sh" \
  || die "上传服务器端脚本失败"
ok "上传完成"

# ---------- [4/5] 服务器端部署 ----------
log "[4/5] 服务器端部署（解压 → Docker → 环境变量 → 构建启动）..."
SITE_ADDR_VALUE="${DOMAIN:-:80}"
REMOTE_ENV="APP_DIR=$(printf '%q' "$APP_DIR")"
REMOTE_ENV="$REMOTE_ENV TAR=$(printf '%q' "$REMOTE_TAR")"
REMOTE_ENV="$REMOTE_ENV SITE_ADDR=$(printf '%q' "$SITE_ADDR_VALUE")"
REMOTE_ENV="$REMOTE_ENV HTTP_PORT=$(printf '%q' "$HTTP_PORT")"
REMOTE_ENV="$REMOTE_ENV HTTPS_PORT=$(printf '%q' "$HTTPS_PORT")"
REMOTE_ENV="$REMOTE_ENV WECHAT_APPID=$(printf '%q' "$WECHAT_APPID")"
REMOTE_ENV="$REMOTE_ENV WECHAT_SECRET=$(printf '%q' "$WECHAT_SECRET")"
REMOTE_ENV="$REMOTE_ENV ALLOW_DEV_LOGIN=$(printf '%q' "$ALLOW_DEV_LOGIN")"

SSH_TTY_OPT="-t"
if [ ! -t 0 ]; then SSH_TTY_OPT="-T"; fi

if ! ssh "$SSH_TTY_OPT" "${SSH_OPTS[@]}" "$TARGET" "$REMOTE_ENV bash /tmp/xianpu-remote-deploy.sh"; then
  die "服务器端部署失败，请查看上面的日志（常见：安全组未放行、80 端口被占用、Docker 安装失败）"
fi

# ---------- [5/5] 结果 ----------
if [ -n "$DOMAIN" ]; then
  VISIT_URL="https://${DOMAIN}"
else
  VISIT_URL="http://${SERVER_HOST}"
  if [ "$HTTP_PORT" != "80" ]; then
    VISIT_URL="${VISIT_URL}:${HTTP_PORT}"
  fi
fi

echo
ok "部署完成！"
log "访问地址：${VISIT_URL}"
log "健康检查：${VISIT_URL}/api/health"
echo
echo "下一步："
if [ -n "$DOMAIN" ]; then
  echo "  1) 腾讯云控制台 → 安全组 / 防火墙：确认入站放行 TCP ${HTTP_PORT}、443（443 用于 HTTPS）"
else
  echo "  1) 腾讯云控制台 → 安全组 / 防火墙：确认入站放行 TCP ${HTTP_PORT}（直连 IP 调试，正式发布需 HTTPS 域名）"
fi
echo "  2) 小程序 miniprogram/config.js：把 SERVER_BASE 改为 '${VISIT_URL}'（真机调试 / 发布走云端）"
echo "  3) 查看日志：ssh -p ${SERVER_PORT} ${TARGET} 'cd ${APP_DIR}/deploy && docker compose logs -f api'"
echo "  4) 再次发布：本地改完代码后重跑 bash deploy/deploy-to-tencent.sh（数据库与上传文件不会丢）"
