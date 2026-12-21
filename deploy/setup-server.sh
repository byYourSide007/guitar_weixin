#!/usr/bin/env bash
# 服务器一键准备（全新 Ubuntu / Debian / CentOS）：
#   安装 git（若缺）+ Docker + Compose 插件；配置腾讯云 Docker 镜像加速与日志轮转
# 用法（root 或普通用户均可，普通用户会自动 sudo 提权）：bash deploy/setup-server.sh
set -euo pipefail

# 普通用户自动提权（保留 SUDO_USER，用于把原用户加入 docker 组）
if [ "$(id -u)" -ne 0 ]; then
  if command -v sudo >/dev/null 2>&1; then
    exec sudo bash "$0" "$@"
  fi
  echo "[setup] 请用 root 运行：sudo bash deploy/setup-server.sh"
  exit 1
fi

echo "[setup] OS: $(. /etc/os-release 2>/dev/null && echo "${PRETTY_NAME:-unknown}" || uname -a)"

APT_UPDATED=0
apt_update_once() {
  if [ "$APT_UPDATED" -eq 0 ]; then
    apt-get update -y
    APT_UPDATED=1
  fi
}

# git 部署需要 git，健康检查/安装脚本需要 curl（精简版 Ubuntu 镜像可能没预装）
if ! command -v git >/dev/null 2>&1 || ! command -v curl >/dev/null 2>&1; then
  echo "[setup] 补装 git / curl ..."
  if [ -f /etc/debian_version ]; then
    export DEBIAN_FRONTEND=noninteractive
    apt_update_once
    apt-get install -y git curl
  elif command -v dnf >/dev/null 2>&1 || command -v yum >/dev/null 2>&1; then
    PM=$(command -v dnf || command -v yum)
    $PM install -y git curl
  fi
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "[setup] 安装 Docker ..."
  if [ -f /etc/debian_version ]; then
    export DEBIAN_FRONTEND=noninteractive
    apt_update_once
    apt-get install -y ca-certificates curl gnupg
    install -m 0755 -d /etc/apt/keyrings
    . /etc/os-release
    CODENAME="${VERSION_CODENAME:-$(lsb_release -cs 2>/dev/null || echo jammy)}"
    MIRROR="https://mirrors.cloud.tencent.com/docker-ce/linux/${ID:-ubuntu}"
    curl -fsSL "$MIRROR/gpg" | gpg --dearmor --yes -o /etc/apt/keyrings/docker.gpg || true
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] $MIRROR $CODENAME stable" > /etc/apt/sources.list.d/docker.list
    apt-get update -y
    apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  elif command -v dnf >/dev/null 2>&1 || command -v yum >/dev/null 2>&1; then
    PM=$(command -v dnf || command -v yum)
    $PM install -y yum-utils
    $PM config-manager --add-repo https://mirrors.cloud.tencent.com/docker-ce/linux/centos/docker-ce.repo || true
    $PM install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin || true
  else
    curl -fsSL https://get.docker.com | sh
  fi
fi

# Docker Hub 镜像加速：腾讯云 CVM 内网源 + 日志轮转（已有自定义 daemon.json 时不覆盖）
DOCKER_CONF_CHANGED=0
if [ ! -f /etc/docker/daemon.json ]; then
  mkdir -p /etc/docker
  cat > /etc/docker/daemon.json <<'EOF'
{
  "registry-mirrors": ["https://mirror.ccs.tencentyun.com"],
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
EOF
  DOCKER_CONF_CHANGED=1
  echo "[setup] 已写入 /etc/docker/daemon.json（腾讯云镜像加速 + 日志轮转）"
fi

systemctl enable --now docker
if [ "$DOCKER_CONF_CHANGED" -eq 1 ]; then
  systemctl restart docker >/dev/null 2>&1 || true
fi

if ! docker compose version >/dev/null 2>&1; then
  echo "[setup] 安装 Docker Compose 插件 ..."
  ARCH=$(uname -m)
  case "$ARCH" in x86_64) CARCH=x86_64 ;; aarch64|arm64) CARCH=aarch64 ;; *) CARCH="$ARCH" ;; esac
  VER=v2.29.7
  mkdir -p /usr/local/lib/docker/cli-plugins
  if curl -fsSL "https://github.com/docker/compose/releases/download/${VER}/docker-compose-linux-${CARCH}" -o /usr/local/lib/docker/cli-plugins/docker-compose \
    || curl -fsSL "https://get.daocloud.io/docker/compose/releases/download/${VER}/docker-compose-linux-${CARCH}" -o /usr/local/lib/docker/cli-plugins/docker-compose; then
    chmod +x /usr/local/lib/docker/cli-plugins/docker-compose
  else
    echo "[setup] Compose 插件下载失败：Debian/Ubuntu 请重跑本脚本（走腾讯云 apt 源安装 docker-compose-plugin）；RHEL 系请安装 docker-compose-plugin"
  fi
fi

# 通过 sudo 调用的普通用户加入 docker 组（重新登录后 docker 命令免 sudo；deploy.sh 当前会话会自动用 sudo）
if [ -n "${SUDO_USER:-}" ] && [ "$SUDO_USER" != "root" ]; then
  if id -u "$SUDO_USER" >/dev/null 2>&1 && getent group docker >/dev/null 2>&1; then
    usermod -aG docker "$SUDO_USER" || true
    echo "[setup] 已将 $SUDO_USER 加入 docker 组（重新登录后生效）"
  fi
fi

docker --version
docker compose version
echo "[setup] 就绪。下一步：cd $(cd "$(dirname "$0")/.." && pwd) && bash deploy/deploy.sh"
