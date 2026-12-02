# 紫金港校园 3D 图集 · 自行车与校园设施

如需编辑而不下载模型包和骑行演示，见[精简源码：下载、构建与验收](../../20261203/zju-campus-source/README.md)。

下载这份样本后，打开 [index.html](index.html)。点道路进入步行街景，点红色自行车上车。桌面按住空格前进、左右键转向；触屏上车后自动前进，横拖骑手转向。轻点车身下车，双指轻点或 Esc 返回地图。GitHub 的文件页显示源码；要游玩，请在本地打开，或按[上一级说明](../README.md)启动静态服务器。

![紫金港校园全景](previews/campus.jpg)

- **[从澄月骑一圈](index.html?activity=cycle&route=campus-loop)**：沿校园路网经过宿舍、教学区和桥面。靠近工地，遇到倒车挡路可以停车等待，也可走硬路肩绕行。[骑行画面](previews/ride.jpg) · [沿途与操作](RIDE_STREETS.md)
- **看设施**：从[西一停车区](index.html?place=zjg-west-one-bikes&activity=street)看私人车和停车架；到[东区食堂北面](index.html?place=zjg-dining-shared-bikes&activity=street)看共享车。在[蓝顶场边用房](index.html?tools=1&place=813)可沿步道去单杠区、绳网和[攀岩墙](index.html?place=zjg-field-climb&activity=street)。[岩场近景](previews/climbing.jpg)
- **查建筑或路网**：打开[地图工作台](index.html?tools=1)搜索地点、切换独立地表或导出 GLB。完整校园包含 192 栋登记建筑；[逐栋清单](exports/zju-buildings.csv)列出模型部件与参照。三维校园和骑行不需要外部底图；点「官方底图」时才向[浙大校图](https://map.zju.edu.cn/index)加载图块。

### 下载模型

[完整校园 ZIP](exports/zju-campus-scenes-20261202.zip)和[独立地表 ZIP](exports/zju-campus-ground-20261202.zip)内有米制 GLB、来源说明和建模数据；解压后可在 Blender 中导入。只需要西一、西二、西三时，可直接下载[西教学组团 GLB](exports/zju-west-teaching.glb)。GLB 用于编辑静态几何；骑行、停车与交通灯的运行逻辑在上面的网页中。

### 修改与重建

在[上级目录](../package.json)运行 `npm ci`、`npm run build:atlas`。生成的 `atlas.bundle.js` 与 `index.html` 一起分发。运行 `npm run check:facilities` 检查停车架、岩壁、信号与设施的道路连接；`npm run check:commute` 核对主图到食堂的骑行路线。在安装 Chrome 的电脑上，从本目录运行 `node tools/verify_campus_lap.cjs` 可沿实际环线骑回出发点。

更新模型下载包时，在工作台分别导出完整校园、独立地表及西教学组团，把三个 GLB 放进同一目录，再运行 `python3 tools/package_exports.py <GLB所在目录>`。打包工具会核对浏览器版本、地表来源和每栋建筑的标识。自行车、骑手、蹬踏接触与羽化模型位于[共用角色源码](../extreme-60/src/)，两套学生模型与原始署名见[角色说明](../extreme-60/assets/campus-students/README.md)。

### 取材

建筑与地点参考[浙大校园地图](https://map.zju.edu.cn/index)；道路和地表还使用 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 的 ODbL 1.0 数据，经 [OpenFreeMap](https://openfreemap.org/) 获取。建筑轮廓、动线和设施关系供游戏创作使用，未实测的材质、座位数及局部尺寸是建模估计。现场照片、校图图块与核对用航片不随仓库分发。Three.js、fflate 与角色素材的第三方许可见[随附许可](../extreme-60/THIRD-PARTY.txt)。
