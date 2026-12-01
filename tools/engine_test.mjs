// engine_test.mjs —— 引擎验收（结构指标）
// 用法： node tools/engine_test.mjs <plugin.js> '<ext-json>'   或   @ext.json
// 只打印条数/长度等结构指标，不打印正文；可直接用于 CI 断言。

import { loadPlugin, readExt } from "./harness.mjs";

const [, , plugin, extArg] = process.argv;
if (!plugin) {
  console.error("用法: node tools/engine_test.mjs <plugin.js> '<ext-json>' | @ext.json");
  process.exit(2);
}

const ext = readExt(extArg);
const sp = loadPlugin(plugin, ext);
const t0 = Date.now();

function brief(list) {
  const arr = list || [];
  return {
    n: arr.length,
    withPic: arr.filter((x) => x.vod_pic).length,
    withBadge: arr.filter((x) => x.vod_remarks).length,
    types: [...new Set(arr.map((x) => x.vod_type || "-"))],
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
