# 《7:55》男女大学生角色

男生穿藏蓝短袖、深灰长裤和浅色鞋，背双肩包。女生留齐颌短发，穿砖红外套、长裤和浅色鞋，佩单肩斜挎包。每个模型都保留分指、双侧肩胛至手腕以及髋至前脚掌的蒙皮链。眼球、眉毛、发丝透明边缘、衣料接缝和鞋面使用嵌入纹理。

## 使用

`male.glb` 和 `female.glb` 是可直接导入 Blender、Three.js 或其他 glTF 2.0 工具的独立资产。它们在自身的 A 姿势绑定，跑、走、骑车、抓握的实时目标由游戏的 `src/studentMotion.js` 提供。普通角色的轮廓、控件和碰撞仍由场景管理。

网页从 `src/campusStudent.js` 同步调用 `createCampusStudent("male")` 或 `createCampusStudent("female")`，返回独立 Three.js Group。每个实例有自己的骨骼和材质，几何与贴图共用。网页对漫反射贴图使用阶调光照。文件 URL 和离线包可使用同一接口。更新两份 GLB 后运行 `node tools/embed-campus-students.cjs` 重新嵌入，再运行原有 sample build。每份 GLB 自带绑定信息与材质，外部引擎可以自行指定光照方式。

模型以米为单位，Y 向上，正面朝 −Z。导出时保留角色左侧为 +X 的既有游戏约定。53 个关节使用单位旋转作绑定基准。角色几何身高分别约为 1.77 和 1.65 米，鞋和头发超出人体的距离来自单独网格。阅读 `skeleton.json` 可取得完整骨名、世界绑定点、腕至掌心和踝至鞋底的局部偏移。

## 来源

- 身体、青年男女形体目标、游戏骨架和人工蒙皮权重来自 MakeHuman / MPFB 2。固定源版本为 `9de0707fdc88438d7c53a1a2ac7937d9221e2431`。官方将核心图形素材和代码分别授权，所用图形素材为 CC0。原始底模标注 Data Collection AB、Joel Palmius 和 Jonas Hauquier。[MPFB 固定版本](https://github.com/makehumancommunity/mpfb2/tree/9de0707fdc88438d7c53a1a2ac7937d9221e2431/src/mpfb/data) · [官方素材许可](https://static.makehumancommunity.org/about/license.html)
- 服装与装饰取自官方 CC0 系统包。男生使用 `male_casualsuit06` 和 `short02`，女生把 `male_casualsuit05` 的外套及长裤按自己的人体目标适配，短发取 `bob01`。两人均用 `shoes05`、底模配套低面数眼球、棕色眼图和 `eyebrow002`。肤色使用各自的青年亚裔底图。[官方系统包说明和下载](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html) · [CC0 正文](https://creativecommons.org/publicdomain/zero/1.0/)
- 本项目为两人分别适配衣物、重绘配色、调整额前发束，制作双肩包及斜挎包，重新计算肩带随胸腰转动的权重，并将所有材质、透明图、四权重顶点和统一关节整理入 GLB。源文件逐项 SHA-256 见 `source-hashes.json`。
- 浏览器内解包采用 Three.js 随附的 fflate 0.8.2，许可证为 MIT。[fflate 许可](https://github.com/101arrowz/fflate/blob/master/LICENSE)

## 验证

`validation.json` 记录 Blender 独立导入、关节和混合顶点，`preview.jpg` 是浏览器中使用实际角色及游戏姿态函数得到的画面。双膝的裤面各有 63 和 71 个顶点同时受大腿、小腿影响。每个顶点的导入权重和均在 1 ± 0.0005 以内。

重新导入或改动游戏动作之后，手掌是否贴合具体车把或托盘应以相应场景的接触测试和实际镜头复核。
