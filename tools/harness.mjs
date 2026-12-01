// harness.mjs —— 共享验收基础件
// 作用：在没有 Android 运行时的情况下，让引擎插件跑在 Node 里。
// 只负责"请求 + 桩对象 + 加载插件"，不含任何断言逻辑。

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "dse-"));
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const PROXY = process.env.PROXY || "http://127.0.0.1:7890";
let counter = 0;

/** 读 ext 参数：支持 @file 或内联 JSON */
export function readExt(arg) {
  let raw = arg || "{}";
  if (raw.startsWith("@")) raw = fs.readFileSync(raw.slice(1), "utf8");
  raw = raw.replace(/^\uFEFF/, "").trim();
  try {
    return JSON.parse(raw);
  } catch (e) {
    throw new Error("ext JSON 解析失败: " + arg);
  }
}

function curlOnce(url, headers, proxy) {
  const out = path.join(TMP, "b" + ++counter);
  const args = ["-k", "-s", "-L", "--compressed", "--max-time", "30", "-o", out,
    "-H", "User-Agent: " + UA];
  for (const [k, v] of Object.entries(headers || {})) args.push("-H", k + ": " + v);
  if (proxy) args.push("-x", proxy);
  args.push(url);
  spawnSync("curl.exe", args, { encoding: "utf8" });
  try { return fs.readFileSync(out, "utf8"); } catch (e) { return ""; }
}

/** 直连优先，空响应回落代理（有些站点需要代理才通） */
export function request(url, opts = {}) {
  const h = (opts && opts.headers) || {};
  let body = curlOnce(url, h, null);
  if (!body) body = curlOnce(url, h, PROXY);
  return { code: 200, content: body, headers: {} };
}

class HostStub {
  page(list, pg, limit, total) {
    return {
      list: list || [], page: pg, limit: limit, total: total || 0,
      pagecount: Math.max(1, Math.ceil((total || 0) / (limit || 1))),
    };
  }
  log() { }
  get net() { return { req: async (u, o = {}) => request(u, o) }; }
}

/** 加载插件文件并 init(ext) */
export function loadPlugin(file, ext) {
  let src = fs.readFileSync(file, "utf8").replace(/import\s*\{[^}]*\}\s*from\s*["']catvod["'];?/g, "");
  const m = src.match(/export\s+default\s+class\s+([A-Za-z0-9_$]+)/);
  if (!m) throw new Error("未找到 export default class: " + file);
  const cls = m[1];
  src = src.replace(/export\s+default\s+class/, "class");
  const sp = new Function("Spider", "openWeb", src + "\nreturn new " + cls + "();")(HostStub, () => { });
  if (sp.init) sp.init(JSON.stringify(ext || {}));
  return sp;
}

/** 短哈希：用于快照里记录条目标识，不落原文 */
export function shortHash(s) {
  return createHash("sha1").update(String(s || "")).digest("hex").slice(0, 10);
}
