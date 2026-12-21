/**
 * 小程序接口配置
 * ------------------------------------------------------------
 * - 微信开发者工具「模拟器」：自动使用 http://127.0.0.1:3000
 * - 真机调试 / 手机预览：自动使用 http://<LAN_IP>:3000（即下面这台电脑的局域网 IP）
 *   要求：① 手机与电脑连同一个 Wi-Fi；② 电脑上的后端已启动（server 目录 npm start）；
 *         ③ Windows 防火墙放行 Node.js（首次启动若弹窗请点「允许访问」）；
 *         ④ 开发者工具需勾选「不校验合法域名…」并以「真机调试」方式连接（正式预览版会强制 HTTPS 域名）。
 * - 若电脑换了网络 / 路由器重新分配 IP：在电脑 cmd 里执行 ipconfig，把「IPv4 地址」更新到 LAN_IP。
 * - 已部署到云服务器后：把 SERVER_BASE 填上对外地址即可让真机走云端（模拟器仍走本机 127.0.0.1）：
 *     暂时只有 IP： SERVER_BASE = 'http://<服务器公网IP>'          （Caddy :80，真机调试可用）
 *     配好域名后： SERVER_BASE = 'https://xianpu.example.com'      （Caddy 自动 HTTPS，可正式发布）
 *   发布前记得在微信公众平台「开发设置 → 服务器域名」配置 request / uploadFile / downloadFile 合法域名。
 */
const LAN_IP = '192.168.0.108';        // 电脑当前 Wi-Fi 的 IPv4 地址（ipconfig 查看）
const PORT = 3000;
const SERVER_BASE = 'http://101.43.103.176';   // 云服务器对外地址（当前：腾讯云 IP，真机调试用；配好备案域名后改为 'https://你的域名'）

function inDevtools() {
  try {
    const info = wx.getDeviceInfo ? wx.getDeviceInfo() : wx.getSystemInfoSync();
    return info.platform === 'devtools';
  } catch (e) {
    return true;
  }
}

function resolveBase() {
  if (inDevtools()) return 'http://127.0.0.1:' + PORT;   // 模拟器永远连本机后端，方便调样式
  if (SERVER_BASE) return SERVER_BASE.replace(/\/+$/, '');
  return 'http://' + LAN_IP + ':' + PORT;                  // 真机联调（电脑与手机同一 Wi-Fi）
}

const BASE = resolveBase();

module.exports = {
  LAN_IP,
  SERVER_BASE,
  apiBase: BASE + '/api',
  fileBase: BASE,
};
