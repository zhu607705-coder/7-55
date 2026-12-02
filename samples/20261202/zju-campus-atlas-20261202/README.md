# 骑行紫金港

从澄月学园上车，沿 5.92 公里的环线经过北教、球场、阳明桥和医学组团，再回到出发点。也可以在地图上点一栋楼，下车走到入口：192 栋建筑各有门前、沿街两个街景位置。路面、桥板、绿地和建筑都是三维几何，步行与鹈鹕骑行共用这座校园。

## 在本机打开

在仓库根目录使用 Node.js 22 和项目锁文件安装依赖，再构建、启动静态服务：

```sh
npm ci
cd samples/20261202/zju-campus-atlas-20261202
node tools/build.mjs
python3 -m http.server 8000 --bind 127.0.0.1
```

打开 [全校地图](http://127.0.0.1:8000/)；[从澄月骑一圈](http://127.0.0.1:8000/?activity=cycle&route=campus-loop)、[到基础图书馆门前](http://127.0.0.1:8000/?activity=street&place=830)，或[从场边用房走向单杠和攀岩墙](http://127.0.0.1:8000/?activity=street&place=813)。环线会自动前进，到终点停车；拖动画面可以环顾。直接打开构建后的 `index.html` 也能看三维校园。

[工作台](http://127.0.0.1:8000/?tools=1)可以检索地点、查看独立地表，或从当前模型导出单栋建筑和全校 GLB。要在工作台**叠看官方底图**，先在样例目录执行以下命令。它只从浙大地图服务生成本地参照图，不覆盖三维模型和路网；游览三维场景无需这一步。

```sh
python3 -m venv .venv
.venv/bin/python -m pip install Pillow numpy 'shapely>=2,<3'
.venv/bin/python tools/prepare.py --plate-only --cache .map-cache
```

## 模型与来源

- [校园记录](atlas.json)包含紫金港建筑轮廓和校图记录的层数。[逐栋站位](details/building-streets.json)、[校园植栽](details/campus-planting.json)、[运动区和街边设施](details/street-facilities.json)与路网共用局部米制坐标。未测量的门窗进深、树种分布和设备尺寸按参照图估计；不能作测绘数据使用。
- [建筑与地表组装](world.js)、[步行和骑行](walking.js)、[共享角色与自行车](../extreme-60/src/)是三个主要入口。建筑和路网参考[浙江大学校园地图](https://map.zju.edu.cn/index)；地表矢量取自 [OpenStreetMap contributors（ODbL 1.0）](https://www.openstreetmap.org/copyright)，经 [OpenFreeMap](https://openfreemap.org/) 提供。航片用于校对，实景照片保留原站链接。
- [人物素材出处](../extreme-60/assets/campus-students/README.md)及[第三方许可](../extreme-60/THIRD-PARTY.txt)。运行时使用根项目锁定的 Three.js。与骑行无关的相邻小游戏不是构建依赖。

## 修改后怎么验

在样例目录运行：

```sh
node tools/verify_walkways.mjs
node tools/verify_street_facilities.mjs
node tools/verify_paving_joints.cjs
node --test eval/gate.test.cjs
```

浏览器验收使用桌面 Chrome 与 Playwright。若未安装 Playwright，可装在样例以外：`npm install --prefix "$HOME/.cache/755-browser-tools" playwright@1.65.2`，再执行 `export NODE_PATH="$HOME/.cache/755-browser-tools/node_modules"`。用以下命令检查整圈到站、建筑街景、桌面按键和模拟触屏的骑行反馈：

```sh
node tools/verify_campus_lap.cjs
node tools/verify_building_streets.cjs
node tools/verify_cycle.cjs --ride-feel
```

[画面验收说明](eval/README.md)涵盖十段沿街画面、桥面、到站、移动中的地面闪动与竖屏骑行。要在同一机位比较不同画风，运行 `node studies/daylight/build.mjs`，再打开[街景试色](http://127.0.0.1:8000/studies/daylight/)。
