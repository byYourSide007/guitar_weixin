/** 网络请求封装：统一 baseURL、鉴权头、错误提示、文件上传 */
const config = require('../config');

function toast(title) {
  if (!title) return;
  if (title.length > 16) {
    wx.showToast({ title: title.slice(0, 16) + '…', icon: 'none', duration: 2200 });
  } else {
    wx.showToast({ title, icon: 'none', duration: 2000 });
  }
}

function request(method, path, data, opts) {
  opts = opts || {};
  const header = { 'Content-Type': 'application/json' };
  if (opts.auth !== false) {
    const token = wx.getStorageSync('xp_token');
    if (token) header.Authorization = 'Bearer ' + token;
  }
  return new Promise((resolve, reject) => {
    wx.request({
      url: config.apiBase + path,
      method,
      data: data === undefined || data === null ? undefined : data,
      header,
      timeout: 15000,
      success(res) {
        const body = res.data || {};
        if (res.statusCode >= 200 && res.statusCode < 300 && body.code === 0) {
          resolve(body.data);
          return;
        }
        if (res.statusCode === 401 && opts.auth !== false) {
          wx.removeStorageSync('xp_token');
          const app = getApp();
          if (app) app.globalData.token = '';
        }
        const message = body.message || '请求失败（' + res.statusCode + '）';
        if (!opts.silent) toast(message);
        reject(Object.assign(new Error(message), { statusCode: res.statusCode }));
      },
      fail(err) {
        const message = '连不上服务，请确认后端已启动';
        if (!opts.silent) toast(message);
        reject(Object.assign(new Error(message), { network: true, raw: err }));
      },
    });
  });
}

const get = (path, data, opts) => request('GET', path, data, opts);
const post = (path, data, opts) => request('POST', path, data, opts);
const patch = (path, data, opts) => request('PATCH', path, data, opts);
const del = (path, data, opts) => request('DELETE', path, data, opts);

/** 上传单个文件到 /uploads，返回 { url, name, isPdf } */
function upload(filePath) {
  return new Promise((resolve, reject) => {
    const token = wx.getStorageSync('xp_token');
    wx.uploadFile({
      url: config.apiBase + '/uploads',
      filePath,
      name: 'file',
      header: token ? { Authorization: 'Bearer ' + token } : {},
      timeout: 60000,
      success(res) {
        let body = null;
        try { body = JSON.parse(res.data); } catch (e) { /* ignore */ }
        if (res.statusCode >= 200 && res.statusCode < 300 && body && body.code === 0) {
          resolve(body.data);
        } else {
          const message = (body && body.message) || '上传失败，请重试';
          toast(message);
          reject(new Error(message));
        }
      },
      fail(err) {
        toast('上传失败，请检查网络');
        reject(err);
      },
    });
  });
}

/** 把服务端相对路径（/uploads/x.png）转为可访问地址 */
function mediaUrl(url) {
  if (!url) return '';
  if (/^https?:\/\//.test(url)) return url;
  return config.fileBase + url;
}

module.exports = { get, post, patch, del, upload, mediaUrl, toast };
