// baseline.mjs —— 基线快照：把"一次验收的结构结果"存成基线，之后每次比对。
//
// 目的：站点改版 / 引擎回归 → CI 立刻红，而不是等用户报障。
//
// 用法：
//   node tools/baseline.mjs save  <plugin.js> <ext> <snapshot.json>
//   node tools/baseline.mjs check <plugin.js> <ext> <snapshot.json> [--soft]
//
// 快照里**不存任何正文/标题**：只存条数、布尔特征、条目短哈希。

import fs from "node:fs";
import path from "node:path";
import { loadPlugin, readExt, shortHash } from "./harness.mjs";

const [, , mode, plugin, extArg, snapPath, ...rest] = process.argv;
const SOFT = rest.includes("--soft");

if (!mode || !plugin || !extArg || !snapPath) {
  console.error("用法: node tools/baseline.mjs <save|check> <plugin.js> <ext|@file> <snapshot.json> [--soft]");
  process.exit(2);
}

const ext = readExt(extArg);

function brief(list) {
  const arr = list || [];
  return {
    n: arr.length,
    withPic: arr.filter((x) => x.vod_pic).length,
    withBadge: arr.filter((x) => x.vod_remarks).length,
    types: [...new Set(arr.map((x) => x.vod_type || "-"))].sort(),
  };
}

async function collect() {
  const sp = loadPlugin(plugin, ext);
  const snap = {
    schema: 1,
    plugin: path.basename(plugin),
    ext,
    tabs: [],
    list: null,
    category: null,
    detail: null,
    gallery: null,
    search: null,
  };

  const home = await sp.homeContent();
  snap.tabs = (home.class || []).map((c) => ({ id: c.type_id, name: c.type_name }));

  const p1 = await sp.categoryContent("latest", "1", false, {});
  snap.list = {
    ...brief(p1.list),
    total: p1.total,
    // 只存短哈希 + 布尔特征，用于发现"首条被动过"
    items: (p1.list || []).slice(0, 10).map((x) => ({
      h: shortHash(x.vod_id),
      pic: !!x.vod_pic,
      badge: !!x.vod_remarks,
      type: x.vod_type || "",
    })),
  };

  if (snap.tabs.length > 1) {
    const tid = snap.tabs[1].id;
    const cp = await sp.categoryContent(tid, "1", false, {});
    snap.category = { tid, ...brief(cp.list) };
  }

  const first = (p1.list || [])[0];
  if (first) {
    const d = await sp.detailContent([first.vod_id]);
    const item = (d.list || [])[0] || {};
    snap.detail = {
      titleLen: (item.vod_name || "").length,
      badge: item.vod_remarks || "",
      gallery: !!item.gallery,
      related: Math.max(0, (d.list || []).length - 1),
    };

    const gal = await sp.action("gal|" + first.vod_id);
    snap.gallery = { n: (gal.list || []).length };
  }

  const s = await sp.searchContent("test", false, "1");
  snap.search = brief(s.list);

  return snap;
}

/** 比对：返回差异列表（空数组=一致） */
function diff(base, now, prefix = "") {
  const out = [];
  if (base === null || now === null || typeof base !== typeof now) {
    if (base !== now) out.push(`${prefix}: ${JSON.stringify(base)} → ${JSON.stringify(now)}`);
    return out;
  }
  if (typeof base !== "object") {
    if (base !== now) out.push(`${prefix}: ${JSON.stringify(base)} → ${JSON.stringify(now)}`);
    return out;
  }
  if (Array.isArray(base) || Array.isArray(now)) {
    const a = base || [], b = now || [];
    if (a.length !== b.length) {
      out.push(`${prefix}.length: ${a.length} → ${b.length}`);
    }
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) out.push(...diff(a[i], b[i], `${prefix}[${i}]`));
    return out;
  }
  const keys = new Set([...Object.keys(base), ...Object.keys(now)]);
  for (const k of keys) out.push(...diff(base[k], now[k], prefix ? `${prefix}.${k}` : k));
  return out;
}

const current = await collect();

if (mode === "save") {
  fs.mkdirSync(path.dirname(snapPath), { recursive: true });
  fs.writeFileSync(snapPath, JSON.stringify(current, null, 2) + "\n", "utf8");
  console.log("基线已保存:", snapPath);
  console.log("  tabs=%d 列表=%d(封面%d/角标%d) 图集=%s 搜索=%d",
    current.tabs.length, current.list.n, current.list.withPic, current.list.withBadge,
    current.gallery ? current.gallery.n : "-", current.search.n);
  process.exit(0);
}

if (mode === "check") {
  if (!fs.existsSync(snapPath)) {
    console.error("基线不存在，先跑一次 save:", snapPath);
    process.exit(2);
  }
  const base = JSON.parse(fs.readFileSync(snapPath, "utf8").replace(/^\uFEFF/, ""));
  const a = { ...base };
  const b = { ...current };
  delete a.schema; delete b.schema;
  const differences = diff(a, b);
  if (!differences.length) {
    console.log("✅ 与基线一致（tabs=%d 列表=%d 图集=%s 搜索=%d）",
      current.tabs.length, current.list.n,
      current.gallery ? current.gallery.n : "-", current.search.n);
    process.exit(0);
  }
  console.log("⚠️ 与基线存在 %d 处差异:", differences.length);
  for (const d of differences.slice(0, 40)) console.log("   -", d);
  if (differences.length > 40) console.log("   … 另有", differences.length - 40, "处");
  process.exit(SOFT ? 0 : 1);
}

console.error("未知模式:", mode);
process.exit(2);
