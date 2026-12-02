# 紫金港剧场 · 3D 版

[下载可编辑 Blender 工程](剧场_排练前.blend)（在 GitHub 文件页点 **Download raw file**）。贴图已经打包，直接打开即可。它是为《7:55》制作的独立室内排练场景；游戏内继续使用原有 2D 剧场，章节入口、碰撞与存档均不切换到此模型。

![从台前回看五段侧墙木栏板、斜向扶手和曲面吊顶](renders/07-gallery.jpg)

**先看侧墙，再回头看舞台。** 观众面向舞台时，右手侧墙上有五段木栏板逐级挑出，短边包回侧墙，顶部留一道细金属栏杆；后端转接楼座。下面的斜扶手沿池座逐排抬高，让人能从台阶读出坡度。弧形吊顶、嵌灯和台前通道仍保留。五个挑台可以在 Blender 的 `Side gallery · five stepped timber fronts` 集合内分别展开编辑。对应机位是 `Across the stepped side fronts`。

[池座看舞台](renders/01-house.jpg) · [从台前看钢琴与反声板](renders/02-stage.jpg) · [回看阶梯与后场](renders/03-aisles.jpg) · [灯光工作台](renders/04-booth.jpg) · [翻椅近景](renders/05-seats.jpg) · [钢琴拾音](renders/06-piano.jpg)

七张图都来自同一个场景：Blender 5.2.2、EEVEE、2560 × 1440；镜头高出各自脚下地面 1.80 米。五排池座共 70 席，另有 20 个楼座。选椅子根对象，可用 `seat_open` 在收起（0）与放平（1）之间切换。后方调音台、灯控台与三脚架是独立物件；三脚架朝向钢琴，前方留有约 1.40 米横向通道。

### 参照与素材

侧墙挑台、木饰面、红座席与带嵌灯的曲面吊顶参照[浙大文琴键盘乐团在紫金港剧场的演出照片](https://www.zju.edu.cn/2021/0606/c33482a2718432/pagem.htm)。挑台比例、排练布台和技术位按本模型的空间布置；这是一段缩编场景，并非全馆测绘。照片仅作参照。

| 可复用模型 | 本版用途 | 许可 |
|---|---|---|
| [Playhouse Stage and House](https://3dassets.dev/assets/theatre-stage-and-backstage-playhouse-st-bcd91a59-starter-scene) | 建筑底稿；在此基础上重做台口、座席、挑台、木饰面和舞台光 | CC0 |
| [tevy · Grand Piano](https://tevy.dev/models/grand-piano) | 钢琴、琴盖、支杆与琴凳；保留原贴图 | CC0 |
| [Live Audio Control Kit](https://3d.freegameui.net/en/models/live-audio-control-kit) · [三脚架摄影机](https://3dassets.dev/assets/tv-studio-and-broadcast-gallery-shoulder-camera-on-tri-31dde6ba) | 后排的调音、灯控和拍摄工位 | CC0 |

### 重新渲染

在本目录运行；`render/` 用于接收可编辑工程及七张无损 PNG。

```sh
blender -b --factory-startup --python-exit-code 1 \
  --python authoring/cel/render_playhouse_finish.py -- --final-dir render
```

若只调整侧墙，最后一段改为 `-- --preview proofs gallery` 即可出半尺寸试图。曲面吊顶和木栏板由[布景脚本](authoring/cel/craft_playhouse_interior.py)生成；显示屏图稿、材质、设备模型与翻椅底稿均在 [authoring](authoring/) 内。
