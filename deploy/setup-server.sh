#!/usr/bin/env bash
# 服务器一键准备：安装 Docker 与 Compose 插件（Ubuntu/Debian 优先用腾讯云镜像；其他发行版回退官方脚本）
# 用法（在服务器上，root）：bash deploy/setup-server.sh
set -euo pipefail

echo "[setup] OS: $(. /etc/os-release 2>/dev/null && echo "${PRETTY_NAME:-unknown}" || uname -a)"

if ! command -v docker >/dev/null 2>&1; then
  echo "[setup] 安装 Docker ..."
  if [ -f /etc/debian_version ]; then
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -y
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

systemctl enable --now docker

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

docker --version
docker compose version
echo "[setup] docker 就绪。下一步：cd deploy && cp .env.example .env && 修改 .env && docker compose up -d --build"
