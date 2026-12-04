# 接手开发

这份记录写于 2026-12-04。线上站点会随后续发布继续推进，动手前先看最近合入了什么、线上实际跑在哪一版，再按你负责的线路启动本地工程。

## 最近的开发进度

- **校园建模与骑行独立样片（12 月初）**：已有可复现的精简检出、构建与骑行验证入口，见[校园样片说明](../samples/campus-3d/20261203/zju-campus-source/README.md)。[独立剧场试作](../samples/campus-3d/20261202/zju-small-theater/README.md)与正式版的 2D 剧场分别维护。
- **主线加载与压缩整理（2026-12-04）**：`main` 已合入把入口快照改为按需读取的 `d3000ab9`，以及支持同时发布 Brotli/gzip 压缩资源的 `2315c325`。
- **源码溯源、存档契约与媒体解码检查（2026-12-04）**：相关改动集中在 [PR #273](https://github.com/zhu607705-coder/7-55/pull/273)，跟进时直接查看该 PR 下的实际检查和合并状态。

## 怎么查线上版本

无需登录后台，也不用手动翻找版本目录：打开[正式站](https://755.zjuxlab.com/)或[备用站](https://zhu607705-coder.github.io/7-55/)，在游戏页的浏览器控制台执行：

```js
(await (await fetch(new URL('build-manifest.json', document.baseURI))).json()).sourceCommit
```

这个提交号对应你打开的页面。拿到提交号后，到[发布记录](https://github.com/zhu607705-coder/7-55/actions/workflows/deploy-pages.yml)核对部署状态；打包步骤见[网页发布配置](../.github/workflows/deploy-pages.yml)。

## 三条独立线路怎么跑

运行游戏需要带源码和资源的工作目录。下面三种运行方式各有用途，只选你要改的那一种。

**正式版 Godot 工程**：使用 **Godot 4.7.1**（导出网页需配同版本 Web export templates），根目录 `.nvmrc` 指定 Node.js `22`；媒体转换需用含 `libtheora`、`libvorbis` 编码器的 `ffmpeg`，媒体检查用 `ffprobe`。在完整克隆根目录执行：

```bash
npm ci
npm run native:sync
npm run native:media
godot --path godot_native
```

游戏主线依次走过图书馆、食堂、剧场、启真湖与北教；改玩法从[场景](../godot_native/scenes/)和[控制器脚本](../godot_native/scripts/)入手，章节数据见[原生数据目录](../godot_native/data/)。前期迁移背景见[原生整合记录](../godot_native/docs/INTEGRATION_RELEASE_20261026.md)，日常改动跑[原生分阶段检查](../godot_native/docs/NATIVE_VALIDATION_STAGES.md)；导出网页版时按[Godot 网页发布说明](../godot_native/docs/GODOT_WEB_RELEASE.md)实测引擎启动、常规输入、存档读写、章节衔接与音视频切换。

**保留的 Web 参考版**：手机端为 React，地图与横版场景为 Phaser，状态与业务模块在 `src/core`、`src/modules`，留作对照原有行为。先在根目录安装依赖（`npm ci`），用 `npm run dev` 开发，改完运行 `npm run validate:critical`，细则见[Web 测试说明](TESTING.md)。

**共创平台与工具**：使用独立依赖，按[共创平台指南](../platform/README.md)在 `platform/` 下运行 `npm run validate`；改动涉及 PostgreSQL 时需连接真实数据库单测。

分支合并规则见[分支管理规范](VERSION_MANAGEMENT.md)，踩坑记录见[从失败尝试里留下什么](EXPLORATION_NOTES.md)。涉及手机操作或多章衔接时，真机与连贯手测的结果应和对应提交一起记录。
