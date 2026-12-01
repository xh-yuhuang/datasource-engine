# 示例：用引擎接入一个 WordPress 站点

以公开站点 `https://ma.tt`（WordPress 官方联合创始人博客，REST 接口开放）为例。

## 1. 先确认协议可用

```bash
curl -s "https://ma.tt/wp-json/wp/v2/posts?per_page=1&_fields=id,slug,title"
# → [{"id":...,"slug":"...","title":{"rendered":"..."}}]
```

有返回就能走引擎，不用抓 HTML。

## 2. 写配置（config 的一条）

```jsonc
{
  "key": "demo-wp",
  "name": "Demo WP",
  "type": 3,
  "api": "./wp-rest.js",
  "style": { "type": "rect", "ratio": 1.78, "kind": "gallery" },
  "ext": {
    "base": "https://ma.tt",
    "pageSize": 10,
    "maxCats": 5,
    "countFrom": "content",
    "coverFrom": "content",
    "tags": false
  }
}
```

## 3. 用引擎验收脚本跑一遍

```bash
node tools/engine_test.mjs plugins/wp-rest.js @examples/wp-rest/ext.ma-tt.json
```

实测输出（2026-12 一次运行，节选）：

```
homeContent  → tabs=6 [latest:最新 | cat:13:Personal | cat:34:WordPress | cat:49:Gallery | …]
列表 p1      → { n: 10, withPic: 3, withBadge: 10, types: [ 'gallery' ] }  total=11
分类 cat:13  → { n: 10, … }
详情         → 标题长度=17 角标=(空) gallery=true 相关=0
搜索 test    → { n: 10, withPic: 5, … }
```

> `withPic` 不是 100% 是因为该博客多数文章是纯文字，没有封面图 —— 属于内容本身，不是解析问题。

## 4. ext 字段说明

| 字段 | 必填 | 说明 |
|---|---|---|
| `base` | ✅ | 站点根地址 |
| `kind` | | `gallery` / `video` / `mixed`，写进每张卡 `vod_type` |
| `pageSize` | | 每页条数（WP 上限 100） |
| `cats` | | 手动指定 tab `[{id,name}]`；缺省自动读 `/wp/v2/categories` |
| `maxCats` | | 自动读分类时最多几个 tab |
| `countFrom` | | 角标张数来源：`content`（正文图数）/ `slug`（slug 里的数字）/ `none` |
| `slugCountRe` | | `countFrom=slug` 时的正则 |
| `stripCoverRe` | | 计数与图集时剔除的图片 URL 正则（如封面拼图） |
| `coverFrom` | | `content` / `featured` |
| `tags` | | `true` 时侧栏给标签分面（`action("side|")` + `facet|tags|…`） |

## 5. 什么时候不该用引擎

- 站点没有 REST/标准接口，只能抓 HTML（先跑 `api_probe` 判断）
- 播放需要签名流（走 `web://` 抓流，见 ADR-0003）
- 分类不是 WP 的 categories/tags，而是站方自定义维度
