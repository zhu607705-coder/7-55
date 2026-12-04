# 只取紫金港校园源码

想改建筑立面、在路边增添设施，或调鹈鹕的骑行手感，下面的命令只取相应的模型代码、地图数据、13 个角色与自行车模块，以及构建和验收工具。不会检出离线网页包、GLB、ZIP、剧场工程或骑行实录。精简版与[现有校园实现](../../20261202/zju-campus-atlas/)共用一份源码。

## 下载并启动

需要 Git 2.25+、Node.js 22 和 Python 3。复现已交付的样片用 `main`；做新的校园模型或设施试作用 `explore`。精简检出会带上 [agent 入口](../../../../AGENTS.md)和[开发与合并规范](../../../../docs/VERSION_MANAGEMENT.md)。在新目录运行：

```sh
BRANCH=main  # 开发新的独立样片时改为 explore
git clone --depth 1 --filter=blob:none --no-checkout --branch "$BRANCH" https://github.com/zhu607705-coder/7-55.git campus-source
cd campus-source
git show HEAD:samples/campus-3d/20261203/zju-campus-source/sparse-checkout.txt | git sparse-checkout set --no-cone --stdin
git checkout "$BRANCH"

cd samples/campus-3d/20261202
npm ci
npm run build:atlas
python3 -m http.server 8000 --bind 127.0.0.1 --directory zju-campus-atlas
```

打开[全校地图](http://127.0.0.1:8000/)，或[从澄月直接上车](http://127.0.0.1:8000/?activity=cycle&route=campus-loop)。预设环线约 5.92 公里，到站自动停车。也可以[从蓝顶场边用房下车](http://127.0.0.1:8000/?activity=street&place=813)，走到单杠与攀岩墙；[基础图书馆入口](http://127.0.0.1:8000/?activity=street&place=830)适合近看建筑。

建筑、道路、桥面和运动设施在本机生成。只有在[工作台](http://127.0.0.1:8000/?tools=1)切换到「官方底图」时，才需要联网读取浙大校图图块；工作台也可按需导出模型。

## 改完如何复验

在 `samples/campus-3d/20261202` 下执行：

```sh
npm run check:facilities
cd zju-campus-atlas
node tools/verify_paving_joints.cjs
node --test eval/gate.test.cjs
node tools/verify_campus_lap.cjs
```

最后一条使用桌面 Chrome，实跑环线并检查回到起点和停车。要复看街景画面与路面闪动，见[取景与判定流程](../../20261202/zju-campus-atlas/eval/README.md)；验收报告和录屏只生成在本机。
