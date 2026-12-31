// 全量重同步 - 阶段A：从 x6g.com 抓取最近6个月(>=2026-02-23)的软件/学习资源
// 仅采集，不写库。结果写入 full-sync-data.json（id=x6g{iwz}）。可断点续跑。
const https = require('https');
const fs = require('fs');

const X6G = 'https://www.x6g.com';
const CUTOFF = Date.parse('2026-02-23T00:00:00Z'); // 最近6个月
const CONC = 6;        // 详情页并发
const DELAY = 80;      // 每次请求最小间隔(ms)
const DATAFILE = 'full-sync-data.json';
const DONEFILE = 'full-sync-done.json';
const LOGFILE = 'full-sync.log';

// tid -> [category, 栏目中文名]
const COLS = {
  // software (10)
  23: ['software', '绿色软件'], 24: ['software', 'QQ微信'], 26: ['software', '办公学习'],
  28: ['software', '系统相关'], 29: ['software', '娱乐休闲'], 47: ['software', '安卓软件'],
  49: ['software', '其他软件'], 96: ['software', '游戏相关'], 97: ['software', '上传下载'],
  102: ['software', '盒子应用'],
  // learning (23)
  31: ['learning', '技巧分享'], 55: ['learning', 'QQ技巧'], 112: ['learning', '微信技巧'],
  33: ['learning', '其他教程'], 88: ['learning', '其他分享'], 18: ['learning', '宅家自学'],
  98: ['learning', '健身养生'], 94: ['learning', '摄影剪辑'], 93: ['learning', '长点知识'],
  99: ['learning', '自我提升'], 21: ['learning', '编程办公'], 22: ['learning', '职场关系'],
  114: ['learning', '装修相关'], 115: ['learning', '网络安全'], 116: ['learning', '美工修图'],
  19: ['learning', '新媒体运营'], 44: ['learning', '其他教程'],
  107: ['learning', '书籍资料'], 108: ['learning', '设计资源'], 109: ['learning', '剪辑资源'],
  110: ['learning', '办公资源'], 111: ['learning', '壁纸资源'], 113: ['learning', '编程资源']
};

function abs(u) {
  if (!u) return '';
  if (u.startsWith('//')) return 'https:' + u;
  if (u.startsWith('/')) return X6G + u;
  return u;
}
function dec(s) {
  return (s || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
}
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

let lastReq = 0;
async function fetchText(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const now = Date.now();
      const wait = Math.max(0, DELAY - (now - lastReq));
      if (wait) await sleep(wait);
      lastReq = Date.now();
      const r = await new Promise((res, rej) => {
        const req = https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, resp => {
          let d = ''; resp.on('data', c => d += c); resp.on('end', () => res({ status: resp.statusCode, body: d }));
        });
        req.on('error', rej); req.setTimeout(15000, () => req.destroy(new Error('timeout')));
      });
      if (r.status >= 200 && r.status < 400) return r.body;
    } catch (e) {}
    await sleep(300);
  }
  return '';
}

function parsePan(html) {
  const links = [];
  const seen = new Set();
  // 修复：[^\s"'<>]+? 要求至少 1 字符，导致 https://pan.baidu.com 这种"域名紧跟协议"的 URL 无法匹配。
  // 改成"可选子域前缀"：(?:[a-z0-9-]+\.)? —— 不要求前置字符，pan.baidu.com 可直接接 https://
  // 同时补全缺失域名：share.123pan.cn、yun.139.com（移动云盘）、cloud.189.cn（天翼网盘）、
  //                       www.aliyundrive.com、www.alipan.com
  const urlRe = /(https?:\/\/(?:[a-z0-9-]+\.)?(?:pan\.baidu\.com|lanzou[a-z]*\.com|xiaodao\.lanzoui\.com|pan\.xunlei\.com|pan\.quark\.cn|pan\.aliyun\.com|www\.aliyundrive\.com|www\.alipan\.com|www\.123pan\.com|share\.123pan\.cn|pan\.cturl\.cn|cturl\.cn|yun\.139\.com|cloud\.189\.cn)[^\s"'<>]*)/gi;
  let m;
  while ((m = urlRe.exec(html))) {
    const u = m[1];
    let type = '', name = '';
    if (/pan\.baidu/.test(u)) { type = 'baidu'; name = '百度网盘'; }
    else if (/lanzou/.test(u)) { type = 'lanzou'; name = '蓝奏云'; }
    else if (/pan\.xunlei/.test(u)) { type = 'xunlei'; name = '迅雷云盘'; }
    else if (/pan\.quark/.test(u)) { type = 'quark'; name = '夸克网盘'; }
    else if (/aliyun|alipan/.test(u)) { type = 'aliyun'; name = '移动云盘'; }
    else if (/yun\.139|189\.cn|tianyi|cturl/.test(u)) {
      if (/yun\.139/.test(u)) { type = 'tianyi'; name = '移动云盘'; }
      else { type = 'tianyi'; name = '天翼网盘'; }
    }
    else if (/123pan/.test(u)) { type = '123pan'; name = '123网盘'; }
    if (!type) continue;
    let code = '';
    const cp = u.match(/[?&]pwd=([A-Za-z0-9]+)/i);
    if (cp) code = cp[1];
    const key = type + '|' + u;
    if (seen.has(key)) continue;
    seen.add(key);
    links.push({ type, name, url: u, link: u, code });
  }
  if (links.length) {
    const cm = html.match(/提取码[\s:：]*([A-Za-z0-9]{3,8})/i) || html.match(/访问码[\s:：]*([A-Za-z0-9]{3,8})/i);
    if (cm) { const c = cm[1]; for (const l of links) if (!l.code) l.code = c; }
  }
  return links;
}

function parseDetail(html) {
  let desc = '';
  const meta = html.match(/<meta\s+name=["']description["'][^>]*content=["']([^"']+)["']/i);
  if (meta) desc = dec(meta[1]).trim();
  if (desc.length < 30) {
    const dm = html.match(/(?:软件介绍|资源介绍|内容介绍|文章简介|资源简介|详情介绍|软件详情|正文)[\s\S]*?<\/h[34]>([\s\S]*?)(?:<h[34]|软件截图|下载地址|更新日志|<\/div>\s*<\/div>)/i);
    if (dm) desc = dec(dm[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, 600);
  }
  if (desc.length < 30) {
    const ps = [...html.matchAll(/<p>([\s\S]*?)<\/p>/g)].map(x => dec(x[1]).replace(/<[^>]+>/g, '').trim()).filter(t => t.length > 12);
    desc = ps.slice(0, 3).join(' ').slice(0, 600);
  }
  const imgs = [...html.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)].map(x => x[1]).filter(s => /uploads|allimg/i.test(s));
  const shot = imgs.length ? abs(imgs[0]) : '';
  const dtm = html.match(/(20\d{2}[-/]\d{1,2}[-/]\d{1,2})(?:\s+\d{1,2}:\d{2})?/);
  const date = dtm ? dtm[1].replace(/\//g, '-') : '';
  return { desc, shot, date, pan: parsePan(html) };
}

function parseListing(html) {
  const items = [];
  const re = /<li class="layui-clear">([\s\S]*?)<\/li>/g;
  let m;
  while ((m = re.exec(html))) {
    const li = m[1];
    const hm = li.match(/href=["'](\/i-wz-\d+\.html)["']/);
    if (!hm) continue;
    const iwz = hm[1].match(/i-wz-(\d+)/)[1];
    let title = '';
    const st = li.match(/class="soft-title"[^>]*>([\s\S]*?)<\/a>/);
    if (st) title = st[1].replace(/<i[^>]*>[\s\S]*?<\/i>/gi, '').replace(/<[^>]+>/g, '').trim();
    if (!title) { const al = li.match(/alt=["']([^"']*)["']/); if (al) title = al[1].trim(); }
    if (!title) continue;
    title = dec(title);
    const im = li.match(/<img[^>]+src=["']([^"']+)["']/i);
    const thumb = im ? abs(im[1]) : '';
    const dm = li.match(/(?:时间|发布时间)：(\d{4}-\d{2}-\d{2})/);
    const date = dm ? dm[1] : '';
    items.push({ iwz, url: X6G + hm[1], title, thumb, date });
  }
  return items;
}

// ---- state ----
let data = [];
let done = new Set();
try { data = JSON.parse(fs.readFileSync(DATAFILE, 'utf8')); } catch (e) {}
try { done = new Set(JSON.parse(fs.readFileSync(DONEFILE, 'utf8'))); } catch (e) {}
const counters = { software: 0, learning: 0 };
const log = (s) => { fs.appendFileSync(LOGFILE, s + '\n'); console.log(s); };
function save() {
  fs.writeFileSync(DATAFILE, JSON.stringify(data));
  fs.writeFileSync(DONEFILE, JSON.stringify([...done]));
}

async function processItem(it, cat, colName) {
  if (done.has(it.iwz)) return;
  if (it.date && Date.parse(it.date + 'T00:00:00Z') < CUTOFF) return; // 列表已过期，跳过
  const html = await fetchText(it.url);
  if (!html) return;
  const d = parseDetail(html);
  if (d.date && Date.parse(d.date.replace(/\//g, '-') + 'T00:00:00Z') < CUTOFF) return; // 详情过期，跳过
  const iso = d.date ? new Date(d.date.replace(/\//g, '-') + 'T00:00:00Z').toISOString() : new Date().toISOString();
  const rec = {
    id: 'x6g' + it.iwz, title: it.title, description: d.desc,
    category: cat, subcategory: colName, tags: [colName],
    link: it.url, panLinks: d.pan, icon: it.thumb,
    screenshot: d.shot || it.thumb, createTime: iso, updateTime: new Date().toISOString()
  };
  data.push(rec); done.add(it.iwz); counters[cat]++;
  log(`[+${cat}] ${colName} | ${it.title.slice(0, 30)} | pan=${d.pan.length} shot=${!!rec.screenshot} desc=${d.desc.length} date=${d.date}`);
  if (data.length % 50 === 0) save();
}

function mapPool(arr, fn, conc) {
  let i = 0;
  const workers = Array.from({ length: Math.min(conc, arr.length) }, async () => {
    while (i < arr.length) { const idx = i++; await fn(arr[idx]); }
  });
  return Promise.all(workers);
}

async function crawlColumn(tid, cat, colName) {
  const first = await fetchText(`${X6G}/html/${tid}.html`);
  const tM = first.match(/共\s*<strong>(\d+)<\/strong>页/);
  let total = tM ? parseInt(tM[1], 10) : 1;
  if (!total || total < 1) total = 1;
  log(`[栏目 ${tid} ${colName}] 共 ${total} 页`);
  let stopped = false;
  for (let p = 1; p <= total && !stopped; p++) {
    const url = p === 1 ? `${X6G}/html/${tid}.html` : `${X6G}/html/${tid}-${p}.html`;
    const html = await fetchText(url);
    const items = parseListing(html);
    if (!items.length) { continue; }
    await mapPool(items, it => processItem(it, cat, colName), CONC);
    const dated = items.filter(i => i.date);
    if (dated.length) {
      const maxT = Math.max(...dated.map(i => Date.parse(i.date + 'T00:00:00Z')));
      if (maxT < CUTOFF) { log(`[栏目 ${tid} ${colName}] 第${p}页已全部早于截止日，提前结束`); stopped = true; }
    }
    if (p % 10 === 0) save();
  }
}

(async () => {
  fs.writeFileSync(LOGFILE, '');
  log(`开始全量重同步采集 | 截止日 2026-02-23 | 栏目数 ${Object.keys(COLS).length} | 已有 ${done.size} 条`);
  for (const tid of Object.keys(COLS)) {
    const [cat, name] = COLS[tid];
    try { await crawlColumn(tid, cat, name); }
    catch (e) { log(`[栏目 ${tid}] 错误: ${e.message}`); }
  }
  save();
  log('=== 采集完成 ===');
  log(`软件: ${counters.software} | 学习: ${counters.learning} | 合计: ${data.length}`);
})().catch(e => log('FATAL ' + e.stack));
