/**
 * PM2 配置（分站）
 *
 * 目录 / 端口 / 应用名全部来自分站自己的 .env，避免多分站部署时写死冲突：
 *   APP_DIR    分站部署目录
 *   BASE_URL   对外域名
 *   NODE_PORT  本机监听端口（默认 3552）
 *   APP_NAME   PM2 应用名（默认 sub-station-<目录名>，保证同机多分站不重名）
 */
const fs = require('fs');
const path = require('path');
const { loadEnv, getEnv, getEnvInt } = require('./lib/env');

loadEnv();

const envAppDir = getEnv('APP_DIR', '');
// 本地或路径不存在时，回退到本文件所在目录
const appDir = (envAppDir && fs.existsSync(envAppDir)) ? envAppDir : __dirname;
const nodePort = getEnvInt('NODE_PORT', getEnvInt('PORT', 3552));

// 应用名默认带目录名，同一台机器跑多个分站时不会互相 pm2 delete
const baseName = path.basename(appDir);
const defaultName = baseName.startsWith('sub-station') ? baseName : 'sub-station-' + baseName;

module.exports = {
  apps: [{
    name: getEnv('APP_NAME', defaultName),
    script: path.join(appDir, 'server.js'),
    interpreter: getEnv('NODE_BIN', 'node'),
    node_args: '--max-old-space-size=512',
    cwd: appDir,
    env: {
      NODE_ENV: 'production',
      PORT: String(nodePort),
      NODE_PORT: String(nodePort),
      BASE_URL: getEnv('BASE_URL', ''),
      APP_DIR: getEnv('APP_DIR', appDir),
      DB_FILE: getEnv('DB_FILE', './data/gateway.db'),
      MASTER_BASE_URL: getEnv('MASTER_BASE_URL', ''),
      STATION_ID: getEnv('STATION_ID', ''),
      STATION_KEY: getEnv('STATION_KEY', ''),
    },
    max_memory_restart: '700M',
  }],
};
