// Geometry from the university's opening photograph and the Nanhua Garden feature.
export const nanhuaCourtHeight = 1.07;

export function nanhuaQuay(d, ring, edge) {
  for (let i = edge.firstVertex; i < edge.lastVertex; i++) {
    const [x,z] = ring[i], [u,v] = ring[i+1];
    for (const [name,color,lo,hi] of [
      ["水线深石驳岸",0x666e68,0.32,0.57],["水台侧壁条石",0x92948a,0.57,0.96],
      ["石台压沿",0xbab9ae,0.96,nanhuaCourtHeight],
    ]) d.quad(name,color,[x,lo,z],[u,lo,v],[u,hi,v],[x,hi,z]);
  }
}

function tiledPitch(d, name, w, l, eave, rise, out, wood) {
  for (const z of [-out, l + out]) {
    const peak = l / 2;
    d.quad(
      name,
      z < 0 ? 0x555d5c : 0x69716d,
      [-out, eave, z],
      [w + out, eave, z],
      [w + out, eave + rise, peak],
      [-out, eave + rise, peak],
    );
    for (let x = -out; x <= w + out; x += 0.49)
      d.rod(
        "小青瓦瓦垄",
        0x616967,
        [x, eave + 0.045, z],
        [x, eave + rise + 0.045, peak],
        0.052,
        4,
      );
    d.box(
      "檐下木枋",
      wood,
      -out,
      w + out,
      eave - 0.25,
      eave,
      z - 0.11,
      z + 0.11,
    );
  }
  d.rod(
    "古宅正脊",
    0x6a726c,
    [-out - 0.24, eave + rise, l / 2],
    [w + out + 0.24, eave + rise, l / 2],
    0.18,
  );
}

// Shallow curved pans and rounded seams follow the slope. Several tiles merge
// into each patch so the distant roof reads as grey clay, without a grid of lines.
function waterHouseTiles(d, w, l, h, rise) {
  const out = 0.67, ridge = l / 2, cols = Math.round((w + 2 * out) / 0.43);
  const spacing = (w + 2 * out) / cols;
  const profile = [[0,0.09],[0.12,0.07],[0.24,0.015],[0.54,0.0],[0.84,0.03],[0.94,0.08],[1,0.09]];
  for (const z of [-out,l+out]) {
    // Overlapping runs rest on a continuous backing. The staggered lips can
    // otherwise show slivers of sky through the seams at oblique angles.
    d.quad("灰瓦屋面底板",0x605c51,[-out,h-0.035,z],[w+out,h-0.035,z],
      [w+out,h+rise-0.035,ridge],[-out,h+rise-0.035,ridge]);
    const tones = z < 0 ? [0x62645d,0x696a63,0x656760] : [0x74756c,0x6d706a,0x76776f];
    for (let col = 0; col < cols; col++) {
      const point = ([u,arc],t,joint = 0) => [
        -out + (col + u) * spacing, h + t * rise + arc + joint, z + (ridge - z) * t,
      ];
      const courses = 6;
      for (let row = 0; row < courses; row++) {
        // Stagger the transverse laps; keep the ridge and drip line unbroken.
        const shift = (col % 2) * 0.45;
        const t0 = row === 0 ? 0 : (row - shift) / courses;
        const t1 = row + 1 === courses ? 1 : (row + 1 - shift) / courses;
        const tone = tones[(Math.floor(col / 3) + Math.floor(row / 3) + (col % 5 === 0 ? 1 : 0)) % tones.length];
        for (let j = 1; j < profile.length; j++) {
          const a = profile[j-1], b = profile[j];
          const name = j === 1 || j === profile.length-1 ? "临水宅屋面合瓦垄" : "临水宅弧形瓦沟";
          d.quad(name,tone,point(a,t0,0.018),point(b,t0,0.018),point(b,t1),point(a,t1));
          d.quad(row === 0 ? "瓦檐滴水口" : "顺坡瓦搭口",row === 0 ? 0x56564f : tone,
            point(a,t0,row === 0 ? -0.065 : 0),point(b,t0,row === 0 ? -0.065 : 0),
            point(b,t0,0.018),point(a,t0,0.018));
        }
      }
    }
    d.box("檐下木枋",0x615044,-out,w+out,h-0.19,h,z-0.06,z+0.06);
  }
  d.rod("临水宅灰瓦正脊",0x656a63,[-out,h+rise+0.12,ridge],[w+out,h+rise+0.12,ridge],0.15,8);
  for (const [x,dir] of [[-out,-1],[w+out,1]])
    d.rod("正脊微翘收头",0x64665d,[x,h+rise+0.12,ridge],[x+dir*0.31,h+rise+0.24,ridge],0.12,8);
}

// The anniversary aerial shows two storeys of timber facing the stone terrace.
// The unphotographed reverse keeps its plaster wall and a shaded eave.
function nanhuaWaterHouse(d, w, l, base, h, rise, wood) {
  const face = 1.16, out = 0.67, ridge = l / 2;
  const roofAt = z => h + rise * (1 - Math.abs(z - ridge) / (ridge + out));
  const lime = 0xf0eee2, timber = 0x624437;
  // Close the roof-to-wall gap on both slopes. Give the exposed gable a
  // genuinely projecting tiled verge and a white return under its dark cap.
  for (const x of [0, w]) {
    const side = x === 0 ? -1 : 1;
    // Model each gable as a single plaster face from the foot to the ridge.
    // This avoids a baked tint or a diagonal seam across an otherwise flat wall.
    const gable = [[x,base,face],[x,base,l],[x,roofAt(l),l],[x,roofAt(ridge),ridge],[x,roofAt(face),face]];
    if (side < 0) gable.reverse();
    for (const [i,j,k] of [[0,1,2],[0,2,3],[0,3,4]])
      d.triangle("临水宅白灰山墙",lime,d.frame(...gable[i]),d.frame(...gable[j]),d.frame(...gable[k]));
    for (const z of [face, l]) {
      const vergeEnd = z === l ? l + out : -out;
      for (const [name, color, height, thickness, width] of [
        ["山墙压顶白灰线脚",0xd8d6c7,-0.14,0.19,0.30],
        ["山墙薄瓦封边",0x505955,0.02,0.13,0.39],
      ]) {
        const edge = x + side * width;
        const y0 = roofAt(vergeEnd) + height, y1 = roofAt(ridge) + height;
        d.quad(name,color,[edge,y0,vergeEnd],[edge,y1,ridge],
          [edge,y1-thickness,ridge],[edge,y0-thickness,vergeEnd]);
        d.quad(name,color,[x,y0,vergeEnd],[x,y1,ridge],[edge,y1,ridge],[edge,y0,vergeEnd]);
      }
    }
  }

  d.quad("临水宅背面粉墙",lime,[0,base,l],[w,base,l],[w,roofAt(l),l],[0,roofAt(l),l]);
  d.quad("临水宅南面墙",lime,[w,base,face],[0,base,face],[0,h,face],[w,h,face]);
  d.quad("南面檐下横枋",timber,[w,h,face],[0,h,face],[0,roofAt(face),face],[w,roofAt(face),face]);

  // Rear and gables share a two-course stone skirt above the stone terrace.
  for (const [name, color, y0, y1, projection] of [
    ["临水宅石勒脚下段",0x807f73,base,base+0.39,0.13],
    ["临水宅石勒脚上段",0xa3a197,base+0.39,base+0.70,0.085],
    ["勒脚压边",0xc6c3b5,base+0.70,base+0.79,0.12],
  ]) {
    d.box(name,color,-projection,w+projection,y0,y1,l-0.02,l+projection);
    for (const x of [0,w])
      d.box(name,color,x-projection,x+projection,y0,y1,face-projection,l-0.02);
  }

  // Narrow mortar joints follow two staggered courses across the corner.
  for (let course = 0; course < 2; course++) {
    const z = l + (course ? 0.087 : 0.132), y = base + (course ? 0.41 : 0.04);
    const top = base + (course ? 0.69 : 0.37), edge = w + z - l;
    for (let x = course ? 0.64 : 1.25; x < w - 0.05; x += 1.39)
      d.quad("墙脚石缝",0x858177,[x,y,z],[x+0.026,y,z],[x+0.026,top,z],[x,top,z]);
    for (let v = face + (course ? 0.62 : 1.24); v < l - 0.05; v += 1.39)
      d.quad("墙脚石缝",0x858177,[edge,y,v],[edge,y,v+0.026],[edge,top,v+0.026],[edge,top,v]);
  }

  const eaveTip = l + out;
  d.quad("背坡檐下木望板",0x796251,[-0.33,h-0.075,eaveTip],[w+0.33,h-0.075,eaveTip],
    [w+0.33,roofAt(l)-0.075,l],[-0.33,roofAt(l)-0.075,l]);
  d.box("后檐承椽枋",wood,0.04,w-0.04,h-0.29,h-0.04,l,l+0.16);
  const rafters = Math.round(w / 0.54);
  for (let i = 0; i < rafters; i++) {
    const x = w * (i + 0.5) / rafters;
    d.rod("后檐外露椽尾",0x795d49,[x,roofAt(l)-0.14,l+0.04],
      [x,h-0.15,eaveTip+0.04],0.092,6);
  }

  // Recessed panels behind the outer posts establish a darker upper storey.
  const wall = face - 0.17, sill = 4.15, head = h - 0.32;
  d.box("楼层穿枋与木窗台",timber,0.14,w-0.14,3.83,sill,wall-0.12,face);
  d.box("上层檐枋",timber,0.14,w-0.14,head,h-0.045,wall-0.09,face);
  for (let bay = 0; bay < 6; bay++) {
    const a = 0.16 + (w - 0.32) * bay / 6, b = 0.16 + (w - 0.32) * (bay + 1) / 6;
    d.box("上层木窗暗面",0x493c33,a,b,sill,head,wall,face);
    d.box("木窗槛板",0x8d6450,a,b,sill+0.03,sill+0.33,wall-0.05,wall);
    d.box("横披下框",timber,a,b,head-0.27,head-0.19,wall-0.09,wall);
    d.box("上层窗间木柱",wood,a-0.09,a+0.09,sill,head,wall-0.12,wall);
    for (let j = 1; j < 10; j++) {
      const x = a + (b-a) * j / 10;
      d.box("上层木窗直棂",0x95725b,x-0.032,x+0.032,sill+0.30,head-0.02,wall-0.07,wall);
    }
  }
  d.box("上层窗间木柱",wood,w-0.25,w-0.07,sill,head,wall-0.12,wall);
  for (let x = 0.05; x < w; x += 0.48)
    d.rod("披檐小青瓦垄",0x6d716c,[x,3.29,-1.80],[x,4.13,face],0.051,5);
}

export function nanhuaHouse(d, w, l, role) {
  const wood = 0x615044,
    stone = 0xb6b3a4;
  const open = role.includes("低廊"),
    shore = role === "临水民居";
  const base = open ? 0.81 : shore ? 1.20 : 1.06,
    h = open ? 3.32 : shore ? 5.85 : 6.35,
    peak = open ? 0.82 : shore ? 2.0 : 2.65;
  d.box(
    open ? "廊下石台" : "民居石砌台基",
    stone,
    -0.22,
    w + 0.22,
    0.24,
    base,
    -0.15,
    l + 0.18,
  );
  if (!open) {
    const face = shore ? 1.16 : 0.56;
    if (!shore) {
      d.box("粉墙主体", 0xdfdfcf, 0, w, base, h, face, l);
      for (const x of [0, w]) {
        d.quad("粉墙山尖", 0xd8d9cc, [x,h,face], [x,h,l],
          [x,h+peak,l/2], [x,h+peak,l/2]);
        for (const sign of [-1,1]) {
          const z = l / 2 + sign * l * 0.23;
          d.box("内院宅山墙阶封", 0xd3d5c7, x-0.16, x+0.16, h+0.1, h+peak*0.82,
            z-l*0.09, z+l*0.09);
        }
      }
    }
    const count = shore ? 6 : 3;
    const windowTop = shore ? 3.40 : h - 1.18;
    for (let i = 0; i < count; i++) {
      const a = (w * (i + 0.13)) / count,
        b = (w * (i + 0.86)) / count;
      d.box(
        shore ? "沿水木扇" : "正厅格扇",
        wood,
        a,
        b,
        base + 0.09,
        shore ? 3.87 : h - 1.03,
        face - 0.1,
        face,
      );
      d.box(
        "木窗透格",
        0x777e70,
        a + 0.11,
        b - 0.11,
        windowTop - 0.97,
        windowTop,
        face - 0.12,
        face - 0.1,
      );
      for (let k = 1; k < 4; k++) {
        const x = a + ((b - a) * k) / 4;
        d.box(
          "细木直棂",
          wood,
          x - 0.042,
          x + 0.042,
          windowTop - 0.97,
          windowTop,
          face - 0.18,
          face - 0.12,
        );
      }
    }
  }
  if (shore) {
    nanhuaWaterHouse(d, w, l, base, h, peak, wood);
    const outside = -1.42, wall = 1.14;
    d.box("临水廊石台", stone, 0, w, 0.32, base, outside - 0.23, wall);
    d.quad("临水木廊单坡瓦檐", 0x59645f,
      [-0.27, 3.25, outside - 0.38], [w + 0.27, 3.25, outside - 0.38],
      [w + 0.27, 4.08, wall], [-0.27, 4.08, wall]);
    d.box("临水廊横枋", wood, 0, w, 2.99, 3.27, outside - 0.13, outside + 0.13);
    for (let i = 0; i <= 6; i++) {
      const x = 0.16 + ((w - 0.32) * i) / 6;
      d.rod("临水廊柱", wood, [x, base, outside], [x, 3.26, outside], 0.13, 8);
      d.rod("临水廊椽", wood, [x, 3.18, outside - 0.31], [x, 4.02, wall], 0.085);
    }
  }
  const bays = open ? Math.max(1, Math.round(w / 2.5)) : shore ? 6 : 3;
  for (const z of open ? [0.17, l - 0.17] : [0.14])
    for (let i = 0; i <= bays; i++) {
      const x = 0.16 + ((w - 0.32) * i) / bays;
      d.rod("柱础", 0xaaa99b, [x, base, z], [x, base + 0.26, z], 0.21);
      d.rod(
        open ? "穿廊木柱" : "堂前檐柱",
        wood,
        [x, base + 0.26, z],
        [x, h, z],
        0.15,
        8,
      );
      d.rod(
        "檐柱撑拱",
        wood,
        [x, h - 0.48, z],
        [x + (i === bays ? -0.46 : 0.46), h - 0.06, z],
        0.09,
      );
    }
  if (shore) {
    waterHouseTiles(d,w,l,h,peak);
    return;
  }
  tiledPitch(
    d,
    open ? "南华园廊亭瓦面" : "南华园灰瓦双坡屋面",
    w,
    l,
    h,
    peak,
    open ? 0.38 : 0.67,
    wood,
  );
}

export function memorialPavilion(d) {
  const sides = 6,
    brown = 0x584238,
    base = 0.86;
  const vertex = (r, k, y) => [
    Math.cos(((k + 0.5) * 2 * Math.PI) / sides) * r,
    y,
    Math.sin(((k + 0.5) * 2 * Math.PI) / sides) * r,
  ];
  for (let j = 0; j < 3; j++) {
    const r = 4.35 - j * 0.19,
      y = 0.26 + j * 0.3,
      ring = Array.from({ length: sides }, (_, k) => vertex(r, k, y));
    d.flat(
      "六边石阶踏面",
      0xc3c2b6,
      ring.map(([x, , z]) => [x, z]),
      y,
    );
    for (let k = 0; k < sides; k++) {
      const a = ring[k],
        b = ring[(k + 1) % sides];
      d.quad(
        "石台侧面",
        0xa6a799,
        [a[0], y - 0.29, a[2]],
        [b[0], y - 0.29, b[2]],
        b,
        a,
      );
    }
  }
  d.box("碑座", 0x80877d, -1.0, 1.0, base, base + 0.36, -0.47, 0.47);
  d.box(
    "西迁办学纪念石碑",
    0x979e8f,
    -0.65,
    0.65,
    base + 0.36,
    base + 2.52,
    -0.115,
    0.115,
  );
  // The cap is part of the 2.5 metre stele described in the opening report.
  d.box("纪念碑方帽", 0xb0aa93, -0.70, 0.70, base + 2.52, base + 2.86, -0.17, 0.17);
  for (let k = 0; k < sides; k++) {
    const a = vertex(3.25, k, base),
      b = vertex(3.25, k + 1, base);
    d.rod("亭柱石础", 0x989b90, a, [a[0], base + 0.28, a[2]], 0.25);
    d.rod(
      "碑亭木柱",
      brown,
      [a[0], base + 0.28, a[2]],
      [a[0], 4.65, a[2]],
      0.19,
      10,
    );
    d.rod("亭顶额枋", brown, [a[0],4.29,a[2]], [b[0],4.29,b[2]], .15);
    const normal = (k + 1) * 2 * Math.PI / sides;
    const along = (t, y, out = 0) => [
      a[0] + (b[0] - a[0]) * t + Math.cos(normal) * out,
      y,
      a[2] + (b[2] - a[2]) * t + Math.sin(normal) * out,
    ];
    // The interior photo shows a continuous stepped fret, daylight between the bars.
    for (let i = 0; i < 5; i++) {
      const from = (u, h) => along(0.055 + (i + u) * 0.178, h);
      const fret = [[0,3.77],[0.2,3.77],[0.2,4.02],[0.78,4.02],[0.78,3.88],[0.55,3.88],[0.55,3.71],[1,3.71],[1,3.77]];
      d.rod("挂落上框", 0x735748, from(0,4.14), from(1,4.14), .048, 4);
      d.rod("挂落竖接", 0x735748, from(0.20,4.14), from(0.20,4.01), .032, 4);
      for (let j = 1; j < fret.length; j++)
        d.rod("额下回纹挂落", 0x745548, from(...fret[j - 1]), from(...fret[j]), 0.029, 4);
    }
    for (const [t,u] of [[.02,.21],[.98,.79]]) {
      d.rod("柱头斜雀替",0x7a5947,along(t,3.67),along(u,4.25),.12,5);
      const [x,,z] = along(u,0);
      const edgeY = 4.24 + .76 * Math.abs(2*u-1)**3;
      d.rod("檐下挑椽",0x725746,along(u,4.23),[x*1.36,edgeY,z*1.36],.08,5);
    }
    if (k !== 0 && k !== 3) {
      const seat = (t, y, out) => along(t, base + y, out);
      d.quad("围合靠栏座板", 0x85705e,
        seat(.04,.47,-.46), seat(.96,.47,-.46), seat(.96,.47,.04), seat(.04,.47,.04));
      d.quad("座板前沿", 0x584a43,
        seat(.04,.33,-.46), seat(.96,.33,-.46), seat(.96,.47,-.46), seat(.04,.47,-.46));
      for (const t of [.14,.86])
        d.rod("座板支脚", brown, seat(t,0,-.24), seat(t,.44,-.24), .12, 6);
      d.rod("靠背扶手", brown, seat(.04,1.01,.14), seat(.96,1.01,.14), .075);
      for (let i = 1; i <= 12; i++) {
        const t = i / 13;
        d.rod("靠背斜木条", 0x775a49, seat(t,.43,-.05), seat(t,1.02,.14), .045, 4);
      }
    }
    const screen = (t, y) => {
      const p = along(t, y);
      return [p[0] * 0.71, y, p[2] * 0.71];
    };
    for (const y of [5.52, 5.82, 6.17])
      d.rod("重檐间木格横枋", brown, screen(0,y), screen(1,y), .067, 6);
    for (let i = 0; i < 10; i++)
      d.rod("重檐间透空格栅", 0x715749, screen(i/10,5.50), screen(i/10,6.25), .032, 4);
  }
  // Dip the middle of each eave and raise the corners; each tier has its own roof profile.
  for (const [radius, edge, rise, end] of [
    [4.7, 4.42, 1.34, 1.9],
    [3.55, 6.04, 2.02, 0.08],
  ]) {
    const surface = (k, u, t) => {
      const a = vertex(1, k, 0),
        b = vertex(1, k + 1, 0),
        r = radius + (end - radius) * t;
      return [
        (a[0] * (1 - u) + b[0] * u) * r,
        edge +
          rise * t * t +
          0.98 * Math.pow(Math.abs(2 * u - 1), 3) * (1 - t) ** 2,
        (a[2] * (1 - u) + b[2] * u) * r,
      ];
    };
    for (let k = 0; k < sides; k++) {
      for (let i = 0; i < 10; i++)
        for (let j = 0; j < 5; j++) {
          const a = surface(k, i / 10, j / 5),
            b = surface(k, (i + 1) / 10, j / 5),
            c = surface(k, (i + 1) / 10, (j + 1) / 5),
            e = surface(k, i / 10, (j + 1) / 5);
          d.quad(
            "纪念亭双层翼角瓦顶",
            [0x494c4a, 0x555952, 0x626461][k % 3],
            a,
            b,
            c,
            e,
          );
          if (!i) d.rod("翘角垂脊", 0x73756a, a, e, 0.105);
          if (!j) {
            const below = ([x,y,z]) => [x,y-.15,z];
            d.rod("瓦口", 0x5a605b, a, b, 0.087);
            d.quad("重檐深色封檐板", 0x574237, a, b, below(b), below(a));
            d.quad("重檐木色檐底", 0x694f40, below(a), below(b), below(c), below(e));
            d.rod("檐底出挑椽头", 0x896751, below(a), below(e), .060, 5);
          }
        }
    }
  }
  d.rod("攒尖宝顶", 0x5b5c54, [0, 8.02, 0], [0, 8.67, 0], 0.14, 8);
}
