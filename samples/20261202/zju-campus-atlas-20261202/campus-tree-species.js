// Local atlas.json coordinates. These bands select existing canopy points, so
// the documented groves never create new trees on a path or a building.
// Historical field survey, Zhejiang University plant society, slide 24:
// https://www.cncdiversitas.cn/gxzy/ppt_57988/202502/P020250304373416359696.pdf#page=24
// Narrow bands trace clusters relative to the present buildings and road axes.
// Widths allow for the illustrated map's oblique projection and older imagery.
const ginkgoBands = [
  [[-170, -362], [507, -646], 18], // 遵义路，南华园湿地南界
  [[6, 18], [-45, -39], 18], // 安中建筑群西侧
  [[62, 6], [60, -47], 22], // 安中内院
  [[240, -14], [168, -94], 18], // 迪臣路对街，西一、西二的院落
  [[591, -116], [670, -142], 15], // 基础图书馆至东一教学楼
  [[532, -201], [508, -228], 14], // 东教学区内部小片树阵
  [[404, -239], [475, -255], 13],
  [[501, -374], [520, -398], 14],
  [[727, -27], [927, -95], 13], // 基础图书馆北侧、临水通道
  [[818, 3], [967, -39], 13], // 体育馆南侧、临水通道
  [[353, 386], [413, 358], 16], // 紫云宿舍区南侧
  [[484, 416], [543, 389], 13], // 东区食堂北侧现存树带
  // New management school forecourt planting, 2021. The row is approximate.
  // https://edp.zju.edu.cn/news/1113
  [[-874, -18], [-842, -28], 13],
];

// The campus gardeners record sweetgum, plane, magnolia and camphor for
// these streets collectively. Species within each short stretch are illustrative.
// https://zulg.zju.edu.cn/info/1036/3405.htm
const mixedStreetBands = [
  [[95, -98], [153, -31], 19], // 迪臣路，西教学区
  [[268, 111], [323, 180], 20], // 迪臣路，体育场侧
  [[742, 487], [885, 431], 18], // 泰和路
];

function withinBand([x, y], [start, end, width]) {
  const dx = end[0] - start[0], dy = end[1] - start[1];
  const t = Math.max(0, Math.min(1,
    ((x - start[0]) * dx + (y - start[1]) * dy) / (dx * dx + dy * dy)));
  return (x - start[0] - t * dx) ** 2 + (y - start[1] - t * dy) ** 2 < width ** 2;
}

export function streetLeafType(mapPoint, seed) {
  if (ginkgoBands.some(band => withinBand(mapPoint, band)))
    return seed % 7 === 0 ? "deciduous" : "ginkgo";
  // 藕舫路宜山桥以北，2014 年局部试植珊瑚朴，2015 年公告延伸换植。
  // https://zulg.zju.edu.cn/info/1035/5602.htm
  if (withinBand(mapPoint, [[733, 141], [934, 392], 18])) return "deciduous";
  if (mixedStreetBands.some(band => withinBand(mapPoint, band)))
    return ["sweetgum", "broadleaf", "sweetgum", "deciduous"][seed % 4];
  // Unsurveyed positions retain unnamed crowns. Small groups turn together.
  const block = Math.floor(mapPoint[0] / 38) * 7 + Math.floor(mapPoint[1] / 32) * 3;
  return block % 5 === 0 && seed % 4 !== 0 ? "deciduous" : "broadleaf";
}
