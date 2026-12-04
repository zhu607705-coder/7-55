# 《7:55》

《7:55》是一款校园题材叙事解谜游戏。[打开游戏](https://755.zjuxlab.com/) · [备用入口](https://zhu607705-coder.github.io/7-55/)

当前正式版运行在 `godot_native/` 工程上；根目录的 `npm run dev` 启动保留的 Web 参考版，供对照原有玩法。初次接手请先读[接手开发](docs/DEVELOPMENT_CONTEXT.md)。

## 检出代码

### 只看交接文档
跳过音视频与美术大文件，仅检出下面六份文档。这个目录不能运行游戏；文档里引用的源码与素材可在 GitHub 阅读：

```bash
git clone --depth 1 --filter=blob:none --no-checkout --branch main https://github.com/zhu607705-coder/7-55.git 7-55-notes
cd 7-55-notes
git sparse-checkout set --no-cone '/README.md' '/CONTRIBUTING.md' '/AGENTS.md' '/docs/VERSION_MANAGEMENT.md' '/docs/DEVELOPMENT_CONTEXT.md' '/docs/EXPLORATION_NOTES.md'
git checkout main
```

### 修改正式版
拉取 `dev` 最新版的完整工作目录，再按[原生运行指南](godot_native/README.md)同步资源并启动：

```bash
git clone --depth 1 --branch dev https://github.com/zhu607705-coder/7-55.git 7-55-dev
```

### 独立样片与共创站
3D 校园与骑行试作用[校园样片精简检出](samples/campus-3d/20261203/zju-campus-source/README.md)（继续改试作用 `BRANCH=explore`，复现现有样片用 `main`，它不是正式版入口）；下载现成样片见[校园与剧场 3D](samples/campus-3d/20261202/README.md)。后端与工具见[共创平台指南](platform/README.md)。

## 分支与协作
准备进正式版的功能与修复去 `dev`，未定型的玩法尝试与建模样片去 `explore`；`main` 只合入经授权、范围明确并通过 Carbon 独立审计的 PR。协作细则见[贡献说明](CONTRIBUTING.md)与[分支管理规范](docs/VERSION_MANAGEMENT.md)，过往踩坑见[从失败尝试里留下什么](docs/EXPLORATION_NOTES.md)，早期文档见[历史索引](https://github.com/zhu607705-coder/7-55/blob/5fd126ee8c70e37a4f575d549638f5ed9b8cfdda/README.md)。

## 许可与素材
源码按 Apache 2.0 授权，见[许可证](LICENSE)与[归属声明](NOTICE)；美术、音视频及字体等素材各自适用独立条款，复用前请查[素材许可清单](ASSETS.md)。
