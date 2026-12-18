#!/bin/bash
# ============================================================================
#  分站部署脚本（云端执行）
#  用法： cd <分站目录> && bash deploy-sub.sh [安装包路径]
#    - 可省略路径：脚本会自动在当前目录、/root、/tmp、上级目录查找 sub-station*.tar.gz
#    - 多个候选包时取最新的一个
#
#  设计要点：
#    - 目录完全跟随当前工作目录（pwd），不写死任何站点路径
#      同一台机器部署多个分站时，各自 cd 到自己目录执行即可互不影响
#    - 只覆盖代码，不动 .env / data/（分站用户、Key、订单全在 data/）
#    - sqlite3 是原生模块：node_modules 已存在时绝不重装，避免弄坏可用绑定
# ============================================================================
set -euo pipefail

# 2026-12-15：PM2 可能通过 nvm 安装而不在 PATH 中，自动探测绝对路径
PM2_BIN=""
for cand in "$(command -v pm2 2>/dev/null)" \
            "/root/.nvm/versions/node/"*/bin/pm2 \
            "/usr/local/bin/pm2"; do
  if [ -n "$cand" ] && [ -x "$cand" ]; then PM2_BIN="$cand"; break; fi
done
if [ -n "$PM2_BIN" ]; then
  echo "  PM2: $PM2_BIN"
else
  echo "  !! 未找到 pm2，将退回 nohup 启动"
fi

# 目录基准：优先 APP_DIR 环境变量，否则取当前目录
APP_DIR="${APP_DIR:-$(pwd)}"
PKG="${1:-}"

# 未指定包时自动查找：当前目录 → 上级目录 → /root → /tmp，取最新的 sub-station*.tar.gz
if [ -z "$PKG" ]; then
  echo "未指定安装包，自动查找 sub-station*.tar.gz …"
  PKG="$(find "$(pwd)" "$(dirname "$(pwd)")" /root /tmp -maxdepth 2 -type f -name 'sub-station*.tar.gz' 2>/dev/null \
        | xargs -r ls -t 2>/dev/null | head -1)"
  if [ -z "$PKG" ]; then
    echo ""
    echo "!! 没找到安装包。请先把 sub-station.tar.gz 上传到服务器，然后重跑，或显式指定路径："
    echo "     bash deploy-sub.sh /root/sub-station.tar.gz"
    echo ""
    echo "   常见上传位置："
    echo "     - 当前目录：$(pwd)/sub-station.tar.gz"
    echo "     - /root/sub-station.tar.gz"
    exit 1
  fi
  echo "  自动选定：$PKG"
fi
# 端口：优先环境变量，否则从 .env 的 NODE_PORT 读取，最后回落 3552
NODE_PORT="${NODE_PORT:-}"
if [ -z "$NODE_PORT" ] && [ -f "$APP_DIR/.env" ]; then
  NODE_PORT="$(grep -E '^NODE_PORT=' "$APP_DIR/.env" | head -1 | cut -d= -f2 | tr -d ' \r')"
fi
NODE_PORT="${NODE_PORT:-3552}"

# 时间戳只算一次，避免跨越秒边界导致备份目录名不一致
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_DIR="$APP_DIR/backups/manual-$STAMP"

cd "$APP_DIR"

echo "== 0/5 环境确认 =="
echo "  部署目录：$APP_DIR"
echo "  监听端口：$NODE_PORT"
echo "  安装包  ：$PKG"

echo "== 1/5 校验包 =="
[ -f "$PKG" ] || { echo "找不到包：$PKG"; exit 1; }
echo "  包大小：$(du -h "$PKG" | cut -f1)"

echo "== 2/5 备份当前代码 =="
mkdir -p "$BACKUP_DIR"
for f in server.js db.js proxy.js admin.js auth-routes.js sync.js models.js package.json; do
  [ -f "$f" ] && cp "$f" "$BACKUP_DIR/" && echo "  备份 $f"
done
[ -d lib ] && cp -r lib "$BACKUP_DIR/lib"
[ -d public ] && cp -r public "$BACKUP_DIR/public"
echo "  备份完成：$BACKUP_DIR"
echo "  data/ 与 .env 未触碰"

echo "== 3/5 解包覆盖（不动 .env 与 data/）=="
tar -xzf "$PKG" -C "$APP_DIR"
if [ ! -f .env ]; then
  echo "  !! 未检测到 .env，请先 cp .env.example .env 并填 STATION_ID/STATION_KEY，再重跑"
  exit 1
fi
echo "  解包完成（.env 保留）"

echo "== 4/5 依赖检查 =="
if [ ! -d node_modules ]; then
  echo "  首次部署，安装依赖…"
  if [ -f scripts/install-deps.sh ]; then
    sh scripts/install-deps.sh
  else
    npm install --omit=dev --no-audit --no-fund
  fi
else
  echo "  node_modules 已存在，跳过安装（保护 sqlite3 原生绑定）"
fi

echo "== 5/5 重启 =="
if [ -n "$PM2_BIN" ]; then
  # 应用名从本目录 ecosystem.config.js 读取（默认带目录名，多分站不重名）
  APP_NAME="$(node -e "try{console.log(require('$APP_DIR/ecosystem.config.js').apps[0].name)}catch(e){console.log('sub-station-' + require('path').basename('$APP_DIR'))}" 2>/dev/null)"
  [ -n "$APP_NAME" ] || APP_NAME="sub-station-$(basename "$APP_DIR")"
  echo "  PM2 应用名：$APP_NAME"
  "$PM2_BIN" delete "$APP_NAME" >/dev/null 2>&1 || true
  if [ -f "$APP_DIR/ecosystem.config.js" ]; then
    "$PM2_BIN" start "$APP_DIR/ecosystem.config.js"
  else
    "$PM2_BIN" start "$APP_DIR/server.js" --name "$APP_NAME"
  fi
  "$PM2_BIN" save
  sleep 3
  "$PM2_BIN" list | grep -E "$APP_NAME|name"
else
  # 兜底：按端口精确清理（只杀占用本端口的进程）
  if command -v fuser >/dev/null 2>&1; then
    fuser -k "$NODE_PORT"/tcp 2>/dev/null || true
  fi
  sleep 2
  PORT="$NODE_PORT" setsid bash -c "cd '$APP_DIR' && exec node server.js >> '$APP_DIR/server.out.log' 2>> '$APP_DIR/server.err.log'" < /dev/null > /dev/null 2>&1 &
  sleep 3
fi

echo "== 健康检查 =="
if ss -tlnp 2>/dev/null | grep -q ":$NODE_PORT"; then
  echo "  OK $NODE_PORT listening"
else
  echo "  !! $NODE_PORT 未监听，请检查下面的日志"
fi
curl -s "http://127.0.0.1:$NODE_PORT/api/models" | head -c 200
echo

echo
echo "== 本应用最近错误日志（只读本应用，不混入同机其他站点）=="
if [ -n "$PM2_BIN" ]; then
  "$PM2_BIN" logs "$APP_NAME" --nostream --lines 20 --err 2>/dev/null \
    | grep -vE "^\[TAILING\]|last .* lines|^$" | tail -20 || echo "  (无错误日志)"
else
  tail -20 "$APP_DIR/server.err.log" 2>/dev/null || echo "  (无错误日志)"
fi

echo
echo "== 致命错误自检 =="
if [ -n "$PM2_BIN" ]; then
  FATAL=$("$PM2_BIN" logs "$APP_NAME" --nostream --lines 200 --err 2>/dev/null \
    | grep -iE "MODULE_NOT_FOUND|Cannot find module|EADDRINUSE|Cannot start transaction|密钥无效|station_auth_error" \
    | head -5)
  if [ -n "$FATAL" ]; then
    echo "  !! 检测到致命错误："
    echo "$FATAL" | sed 's/^/     /'
  else
    echo "  ok 无致命错误"
  fi
fi

echo
echo "备份位置：$BACKUP_DIR"
