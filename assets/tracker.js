/* 博客访客统计（类似 cookies 的回访识别）
   - 用第一方 cookie 保存随机访客 ID，识别回访，不跨站追踪。
   - 收集：浏览器、系统、设备型号（能识别时）、显卡字符串、屏幕、语言、时区、
     CPU 核心数（浏览器只给核心数，给不了 CPU 型号和主板品牌）、访问页面与时间。
   - IP 与推测地点通过 ipwho.is 查询。
   - 数据默认只存在访客自己浏览器里（/data 页面可查看和清除）；
     填入 STATS_ENDPOINT 后，每次访问会把一条记录 POST 到该后端做全站汇总。
   - 访客可在 /data 页面一键停止统计并删除 cookie。 */
(function () {
  'use strict';
  var STATS_ENDPOINT = ''; // 后端地址，留空则不上传，只做本地记录
  var COOKIE_NAME = 'blog_visitor_id';
  var OPT_OUT_KEY = 'blog_stats_opt_out';
  var LOCAL_KEY = 'blog_stats_local';

  function getCookie(name) {
    var m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : null;
  }
  function setCookie(name, value, days) {
    var d = new Date(Date.now() + days * 864e5);
    document.cookie = name + '=' + encodeURIComponent(value) +
      '; expires=' + d.toUTCString() + '; path=/; SameSite=Lax';
  }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'v-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }
  function parseUA(ua) {
    var browser = '未知浏览器', os = '未知系统', device = '';
    var m;
    if (/Edg\//.test(ua)) browser = 'Edge';
    else if (/OPR\//.test(ua)) browser = 'Opera';
    else if (/Firefox\//.test(ua)) browser = 'Firefox';
    else if (/Chrome\//.test(ua)) browser = 'Chrome';
    else if (/Safari\//.test(ua)) browser = 'Safari';
    m = ua.match(/(?:Chrome|Firefox|Edg|OPR|Version)\/([\d.]+)/);
    if (m) browser += ' ' + m[1].split('.')[0];
    if (/Windows NT 10/.test(ua)) os = 'Windows 10/11';
    else if (/Windows/.test(ua)) os = 'Windows';
    else if (/Android/.test(ua)) { os = 'Android'; m = ua.match(/Android [\d.]+; ([^;)]+)/); if (m) device = m[1].trim(); }
    else if (/iPhone/.test(ua)) { os = 'iOS'; device = 'iPhone'; }
    else if (/iPad/.test(ua)) { os = 'iPadOS'; device = 'iPad'; }
    else if (/Mac OS X/.test(ua)) os = 'macOS';
    else if (/Linux/.test(ua)) os = 'Linux';
    return { browser: browser, os: os, device: device };
  }
  function gpuInfo() {
    try {
      var c = document.createElement('canvas');
      var gl = c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) return '';
      var ext = gl.getExtension('WEBGL_debug_renderer_info');
      return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
    } catch (e) { return ''; }
  }
  function loadLocal() {
    try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}'); } catch (e) { return {}; }
  }
  function saveLocal(v) {
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(v)); } catch (e) {}
  }

  // 右下角统计入口（也是告知访客本站有统计）
  function addStatsLink() {
    if (document.getElementById('blog-stats-link')) return;
    var a = document.createElement('a');
    a.id = 'blog-stats-link';
    a.href = 'https://Rocky0720.github.io/blog/data/';
    a.textContent = '访问统计';
    a.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:9999;' +
      'background:rgba(0,0,0,.55);color:#fff;padding:4px 10px;border-radius:12px;' +
      'font-size:12px;text-decoration:none;';
    document.body.appendChild(a);
  }
  if (document.body) addStatsLink();
  else document.addEventListener('DOMContentLoaded', addStatsLink);

  var optedOut = false;
  try { optedOut = localStorage.getItem(OPT_OUT_KEY) === '1'; } catch (e) {}
  if (optedOut) return;

  var visitorId = getCookie(COOKIE_NAME);
  var isNew = !visitorId;
  if (isNew) { visitorId = uuid(); }
  setCookie(COOKIE_NAME, visitorId, 365); // 每次访问续期一年

  var ua = parseUA(navigator.userAgent || '');
  var now = new Date();
  var record = {
    visitor_id: visitorId,
    is_new_visitor: isNew,
    time: now.toISOString(),
    page: location.pathname,
    referrer: document.referrer || '',
    browser: ua.browser,
    os: ua.os,
    device: ua.device,
    gpu: gpuInfo(),
    screen: screen.width + 'x' + screen.height,
    language: navigator.language || '',
    timezone: (Intl.DateTimeFormat().resolvedOptions().timeZone || ''),
    cpu_cores: navigator.hardwareConcurrency || null,
    device_memory_gb: navigator.deviceMemory || null,
    touch: ('ontouchstart' in window) || navigator.maxTouchPoints > 0,
    user_agent: navigator.userAgent || ''
  };

  // 本地记录：自己的访问次数、首次/最近访问、最近一条设备信息
  var local = loadLocal();
  local.visitor_id = visitorId;
  local.visit_count = (local.visit_count || 0) + 1;
  if (!local.first_seen) local.first_seen = record.time;
  local.last_seen = record.time;
  local.last_record = record;
  saveLocal(local);
  window.__blogStatsRecord = record;

  function send(rec) {
    // 设备信息作为 GoatCounter 事件上报（只报汇总类别，不报 IP 明细）
    try {
      var gc = window.goatcounter;
      if (gc && gc.count) {
        var slug = function (s) { return String(s || 'unknown').replace(/[^\w\u4e00-\u9fa5.-]+/g, '-').slice(0, 60); };
        gc.count({ path: 'device/' + slug(rec.os) + '/' + slug(rec.device || rec.browser), event: true });
        if (rec.gpu) gc.count({ path: 'gpu/' + slug(rec.gpu), event: true });
        if (rec.city || rec.region) gc.count({ path: 'place/' + slug(rec.region) + '/' + slug(rec.city), event: true });
      }
    } catch (e) {}
    if (!STATS_ENDPOINT) return;
    try {
      var body = JSON.stringify(rec);
      if (navigator.sendBeacon) {
        navigator.sendBeacon(STATS_ENDPOINT, new Blob([body], { type: 'application/json' }));
      } else {
        fetch(STATS_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true }).catch(function () {});
      }
    } catch (e) {}
  }

  // IP 与推测地点，拿到后补进本地记录并上传
  fetch('https://ipwho.is/').then(function (r) { return r.json(); }).then(function (d) {
    if (d && d.success) {
      record.ip = d.ip || '';
      record.country = d.country || '';
      record.region = d.region || '';
      record.city = d.city || '';
      record.isp = (d.connection && d.connection.isp) || '';
      var l = loadLocal(); l.last_record = record; saveLocal(l);
    }
    send(record);
  }).catch(function () { send(record); });
})();
