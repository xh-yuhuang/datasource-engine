// engine_test.mjs —— 通用引擎验收脚本
// 用法： node engine_test.mjs <plugin.js> <ext-json>
//   ext-json 例如： {"base":"https://wordpress.org/news","pageSize":10}
// 只打印"条数/长度"等结构指标，不打印正文文本。

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const PLUGIN = process.argv[2];
let EXT = process.argv[3] || "{}";
if (EXT.startsWith("@")) {
  try { EXT = fs.readFileSync(EXT.slice(1), "utf8"); } catch (e) { EXT = "{}"; }
}
EXT = EXT.replace(/^\uFEFF/, "").trim();
try { JSON.parse(EXT); } catch (e) {
  console.error("ext JSON 解析失败，收到的是:", JSON.stringify(process.argv[3]));
  process.exit(2);
}

if (!PLUGIN) {
  console.error("用法: node engine_test.mjs <plugin.js> '<ext-json>'");
  process.exit(2);
}

const PROXY = process.env.PROXY || "";
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "eng-"));
let n = 0;
function curlOnce(url, opts, proxy) {
  const out = path.join(TMP, "b" + ++n);
  const args = ["-k", "-s", "-L", "--compressed", "--max-time", "30", "-o", out,
    "-H", "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"];
  for (const [k, v] of Object.entries((opts && opts.headers) || {})) args.push("-H", k + ": " + v);
  if (proxy) args.push("-x", proxy);
  args.push(url);
  spawnSync("curl.exe", args, { encoding: "utf8" });
  let body = "";
  try { body = fs.readFileSync(out, "utf8"); } catch (e) { }
  return body;
}
function req(url, opts = {}) {
  // 直连优先，空响应再回落代理（PROXY 环境变量或默认 7890）
  let body = curlOnce(url, opts, null);
  if (!body && !PROXY) body = curlOnce(url, opts, "http://127.0.0.1:7890");
  else if (!body && PROXY) body = curlOnce(url, opts, PROXY);
  return { code: 200, content: body, headers: {} };
}
class B {
  page(i, p, l, t) { return { list: i, page: p, limit: l, total: t, pagecount: Math.max(1, Math.ceil((t || 0) / (l || 1))) }; }
  log() { }
  get net() { return { req: async (u, o = {}) => req(u, o) }; }
}

let src = fs.readFileSync(PLUGIN, "utf8").replace(/import\s*\{[^}]*\}\s*from\s*["']catvod["'];?/g, "");
const cls = src.match(/export\s+default\s+class\s+([A-Za-z0-9_$]+)/)[1];
src = src.replace(/export\s+default\s+class/, "class");
const sp = new Function("Spider", "openWeb", src + "\nreturn new " + cls + "();")(B, () => { });
if (sp.init) sp.init(EXT);

const t0 = Date.now();
let reqs = 0;
const origReq = sp.net ? null : null;

function brief(list) {
  const arr = list || [];
  return {
    n: arr.length,
    withPic: arr.filter((x) => x.vod_pic).length,
    withBadge: arr.filter((x) => x.vod_remarks).length,
    types: [...new Set(arr.map((x) => x.vod_type || "-"))].slice(0, 3),
  };
}


const home = await sp.homeContent();
const tabs = (home.class || []).map((c) => c.type_id + ":" + c.type_name);
console.log("homeContent  → tabs=%d [%s]", tabs.length, tabs.slice(0, 8).join(" | "));

const p1 = await sp.categoryContent("latest", "1", false, {});
console.log("列表 p1      → %o  total=%s", brief(p1.list), p1.total);

if (tabs.length > 1) {
  const tid = tabs[1].split(":")[0];
  const cp = await sp.categoryContent(tid, "1", false, {});
  console.log("分类 %s   → %o", tid, brief(cp.list));
}

const first = (p1.list || [])[0];
if (first) {
  const d = await sp.detailContent([first.vod_id]);
  const item = (d.list || [])[0] || {};
  console.log("详情         → 标题长度=%d 角标=%s gallery=%s 相关=%d",
    (item.vod_name || "").length, item.vod_remarks || "(空)", item.gallery, (d.list || []).length - 1);

  const gal = await sp.action("gal|" + first.vod_id);
  console.log("图集 gal|    → 张数=%d", (gal.list || []).length);
}

const s = await sp.searchContent("test", false, "1");
console.log("搜索 test    → %o", brief(s.list));

const side = await sp.action("side|");
console.log("侧栏 side|   → 分组=%d", (side.groups || []).length);
if ((side.groups || []).length) {
  const facet = await sp.action("facet|tags||1");
  console.log("分面 tags    → %d 条", (facet.items || []).length);
}

console.log("\n耗时 %d ms", Date.now() - t0);
