# datasource-engine

[![ci](https://github.com/xh-yuhuang/datasource-engine/actions/workflows/ci.yml/badge.svg)](https://github.com/xh-yuhuang/datasource-engine/actions/workflows/ci.yml)

**声明式数据源引擎**：把「同一建站家族」的站点解析收敛成一份引擎，站点差异只写配置。
面向插件化内容聚合客户端（catvod `Spider` 协议），但引擎本身只依赖 HTTP + JSON。

> 一个数据源从「写 10~30 KB 脚本」变成「写 15 行配置」。

---

## Quick start（3 条命令）

```bash
git clone https://github.com/xh-yuhuang/datasource-engine
cd datasource-engine
npm run demo
```

实测输出（公开示例站，节选）：

```
homeContent  → tabs=6 [latest:最新 | cat:13:Personal | cat:34:WordPress | cat:49:Gallery | …]
列表 p1      → { n: 10, withPic: 3, withBadge: 10, types: [ 'gallery' ] }  total=11
分类 cat:13  → { n: 10, … }
详情         → 标题长度=17 角标=(空) gallery=true 相关=0
搜索 test    → { n: 10, withPic: 5, … }
```

`withPic` 不足 100% 是因为该站点多数文章本身没有配图——属于内容属性，不是解析问题。

## 它是怎么工作的

```
┌──────────────────────────────┐
│ 客户端（Android，catvod 协议）│
└──────────────▲───────────────┘
               │ JSON（home/category/detail/player/search/action）
┌──────────────┴───────────────┐
│ 引擎 plugins/wp-rest.js      │  ← 本仓库
│  · 读 init(extend) 里的配置   │
│  · 调用站点标准接口           │
│  · 输出统一卡片结构           │
└──────────────▲───────────────┘
               │ 配置（每条 15 行）
        config 里的 ext
```

一次配置：

```jsonc
{
  "api": "./wp-rest.js",
  "ext": {
    "base": "https://example.com",
    "pageSize": 30,
    "kind": "gallery",              // 写进每张卡的 vod_type
    "countFrom": "content",         // 角标张数来源：content | slug | none
    "stripCoverRe": "-cover-",      // 计数/图集时剔除封面拼图
    "tags": true                    // 标签侧栏分面
  }
}
```

## 基线快照：把"站点改版"变成 CI 红灯

```bash
npm run baseline:save     # 首次：把当前结构结果存成基线（tests/baseline/ma-tt.json）
npm run baseline:check    # 之后：每次比对，漂移即退出码 1
```

快照里**不存正文/标题**，只存结构指纹：tab 列表、条数、封面/角标命中数、条目前 10 条的短哈希与布尔特征、详情/图集/搜索摘要。

漂移示例（故意改基线后）：

```
⚠️ 与基线存在 2 处差异:
   - tabs[1].name: "CHANGED" → "Personal"
   - list.n: 999 → 10
```

用法要点：

| 场景 | 命令 |
|---|---|
| 站点确实改版了，需要接受新状态 | `npm run baseline:save` 后提交快照，diff 就是"这次改了什么" |
| 只想看漂移不阻断 | `node tools/baseline.mjs check … --soft` |

## 设计取舍（详见 [ARCHITECTURE.md](ARCHITECTURE.md) 与 [docs/adr.md](docs/adr.md)）

| 决策 | 一句话 |
|---|---|
| 引擎 + 配置，而非万能规则引擎 | 规则引擎对懒加载/JS 渲染无解，且失败难定位；分层更实用 |
| 只覆盖「结构规整 + 内容在正文里」的站点 | 图片在自定义字段、纯视频站仍需定制实现，这是**有意划界** |
| 路由显式声明 | 从「角标文案正则猜」改为站点 `kind` + 条目 `type`，旧规则仅作回退 |
| 验收脚本输出结构指标 | 不打印正文，既能做 CI 断言，也不泄露数据 |

## 仓库结构

```
plugins/wp-rest.js          引擎（单文件，可被插件运行时直接加载）
tools/harness.mjs           共享基础件：请求（直连优先/代理回落）+ 桩对象 + 加载插件
tools/engine_test.mjs       引擎验收：给 ext → 输出结构指标
tools/baseline.mjs          基线快照：save / check（支持 --soft）
tests/baseline/ma-tt.json   示例站的结构基线（可提交，无正文）
examples/wp-rest/           可运行示例（公开站点）
docs/adr.md                 5 条决策记录（含踩坑）
ARCHITECTURE.md             分层 / 数据流 / 约束 / 演进
NOTICE.md                   归属与使用限制
```

## 能力边界（诚实版）

- ✅ WordPress REST 家族：分类、列表、分页、详情、图集、搜索、标签分面
- ⚠️ 图片在自定义字段的站点：需要再加一个 `imageField` 扩展
- ❌ 无标准接口 / 需要签名流播放的站点：引擎不覆盖（那属于客户端能力，见 ADR-0003）

## License

MIT（见 [LICENSE](LICENSE)）。归属与使用限制见 [NOTICE.md](NOTICE.md)。
