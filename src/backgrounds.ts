export function createTitleBackground(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  // 空のグラデーション（ドット絵風の段階帯）
  const skyBands = ['#2f6690', '#3a7ca5', '#5aa0c8', '#81c3d7', '#b8e0ea'];
  const bandH = 28;
  skyBands.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(0, i * bandH, width, bandH);
  });

  // 雲
  ctx.fillStyle = '#f4f9fb';
  const drawCloud = (cx: number, cy: number, s: number) => {
    ctx.fillRect(cx, cy, 24 * s, 6 * s);
    ctx.fillRect(cx + 4 * s, cy - 4 * s, 16 * s, 4 * s);
    ctx.fillRect(cx + 8 * s, cy - 6 * s, 8 * s, 2 * s);
  };
  drawCloud(36, 26, 1);
  drawCloud(280, 18, 1);
  drawCloud(150, 42, 1);

  // 遠景の山
  ctx.fillStyle = '#4f6d7a';
  const drawMountain = (mx: number, baseY: number, halfW: number, h: number) => {
    for (let y = 0; y < h; y += 2) {
      const w = Math.round(((h - y) / h) * halfW * 2);
      ctx.fillRect(mx - w / 2, baseY - y, w, 2);
    }
  };
  drawMountain(65, 138, 85, 58);
  drawMountain(335, 138, 90, 64);

  // 中景の丘
  ctx.fillStyle = '#3f6a4f';
  ctx.fillRect(0, 128, width, 24);
  ctx.fillRect(0, 120, 140, 10);
  ctx.fillRect(260, 120, 140, 10);

  // ダンジョン入口がある岩崖（中央）
  ctx.fillStyle = '#4a4e69';
  ctx.fillRect(128, 86, 144, 62);
  ctx.fillStyle = '#5c607d';
  ctx.fillRect(136, 78, 128, 10);
  ctx.fillRect(150, 72, 100, 8);
  // 岩の陰影
  ctx.fillStyle = '#343850';
  ctx.fillRect(128, 120, 22, 28);
  ctx.fillRect(250, 120, 22, 28);
  ctx.fillRect(132, 92, 14, 10);
  ctx.fillRect(254, 96, 12, 12);

  // 洞窟の入口（石のアーチ＋暗い奥）
  ctx.fillStyle = '#6c757d';
  ctx.fillRect(166, 98, 68, 50);
  ctx.fillStyle = '#8b95a5';
  ctx.fillRect(170, 94, 60, 6);
  ctx.fillStyle = '#141622';
  ctx.fillRect(174, 106, 52, 42);
  ctx.fillRect(180, 100, 40, 8);
  // 入口の奥を少しだけ赤黒くして危険さを演出
  ctx.fillStyle = '#241824';
  ctx.fillRect(184, 114, 32, 34);

  // 入口脇のたいまつ（台座と炎）
  const drawTorch = (tx: number, ty: number) => {
    ctx.fillStyle = '#5c4033';
    ctx.fillRect(tx, ty, 3, 10);
    ctx.fillStyle = '#ff922b';
    ctx.fillRect(tx - 1, ty - 5, 5, 5);
    ctx.fillStyle = '#ffd43b';
    ctx.fillRect(tx, ty - 4, 3, 3);
  };
  drawTorch(162, 126);
  drawTorch(235, 126);

  // 手前の草原
  ctx.fillStyle = '#4d7c0f';
  ctx.fillRect(0, 148, width, height - 148);
  ctx.fillStyle = '#65a30d';
  ctx.fillRect(0, 148, width, 16);

  // ダンジョン入口へ続く石畳の道
  for (let y = 148; y < height; y += 6) {
    const spread = Math.floor((y - 148) * 0.45);
    ctx.fillStyle = '#9ca3af';
    ctx.fillRect(174 - spread, y, 52 + spread * 2, 5);
    ctx.fillStyle = '#6b7280';
    ctx.fillRect(174 - spread, y + 5, 52 + spread * 2, 1);
  }

  // 草のディテール
  ctx.fillStyle = '#365314';
  const tufts = [
    [24, 168], [58, 192], [86, 174], [38, 214],
    [320, 166], [352, 188], [306, 204], [368, 216],
  ];
  for (const [tx, ty] of tufts) {
    ctx.fillRect(tx, ty, 6, 2);
    ctx.fillRect(tx + 2, ty - 2, 2, 2);
  }

  // 左右の木（簡易ドット）
  const drawTree = (tx: number, ty: number) => {
    ctx.fillStyle = '#5c4033';
    ctx.fillRect(tx - 3, ty, 6, 16);
    ctx.fillStyle = '#2d6a4f';
    ctx.fillRect(tx - 14, ty - 20, 28, 22);
    ctx.fillRect(tx - 10, ty - 28, 20, 8);
    ctx.fillStyle = '#40916c';
    ctx.fillRect(tx - 10, ty - 24, 12, 8);
  };
  drawTree(42, 142);
  drawTree(92, 152);
  drawTree(312, 150);
  drawTree(360, 140);

  return canvas;
}

export interface DungeonThemeColors {
  wall: string;
  wallDark: string;
  wallLight: string;
  floorA: string;
  floorB: string;
  floorDetail: string;
  floorMoss?: string;
}

function hash2d(x: number, y: number, seed: number): number {
  let n = x * 374761393 + y * 668265263 + seed * 1442695041;
  n = (n ^ (n >> 13)) * 1274126177;
  return (n ^ (n >> 16)) >>> 0;
}

export function createRoomBackground(
  width: number,
  height: number,
  marginX: number,
  marginTop: number,
  marginBottom: number,
  theme: DungeonThemeColors,
  seed: number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const floorW = width - marginX * 2;
  const floorH = height - marginTop - marginBottom;

  // 外側フレーム背景
  ctx.fillStyle = '#141622';
  ctx.fillRect(0, 0, width, height);

  // 石レンガの外壁（上下左右の枠）
  const wallX = marginX - 6;
  const wallY = marginTop - 6;
  const wallW = floorW + 12;
  const wallH = floorH + 12;

  ctx.fillStyle = theme.wallDark;
  ctx.fillRect(wallX, wallY, wallW, wallH);

  // レンガ模様を敷き詰める
  const bw = 12;
  const bh = 6;
  for (let row = 0; row * bh < wallH; row++) {
    const py = wallY + row * bh;
    const offset = row % 2 === 0 ? 0 : bw / 2;
    for (let col = -1; col * bw < wallW + bw; col++) {
      const px = wallX + col * bw + offset;
      const rx = Math.max(wallX, px);
      const rw = Math.min(wallX + wallW, px + bw - 1) - rx;
      const rh = Math.min(wallY + wallH, py + bh - 1) - py;
      if (rw <= 0 || rh <= 0) continue;

      const h = hash2d(col, row, seed);
      ctx.fillStyle = h % 5 === 0 ? theme.wallLight : theme.wall;
      ctx.fillRect(rx, py, rw, rh);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(rx, py, rw, 1);
    }
  }

  // 床タイル（16x16）: 目地・ひび割れ・小石・苔
  const tileSize = 16;
  for (let ty = 0; ty < floorH; ty += tileSize) {
    for (let tx = 0; tx < floorW; tx += tileSize) {
      const gx = tx / tileSize;
      const gy = ty / tileSize;
      const px = marginX + tx;
      const py = marginTop + ty;
      const tw = Math.min(tileSize, floorW - tx);
      const th = Math.min(tileSize, floorH - ty);
      const h = hash2d(gx, gy, seed + 17);

      const isEven = (gx + gy) % 2 === 0;
      ctx.fillStyle = isEven ? theme.floorA : theme.floorB;
      ctx.fillRect(px, py, tw, th);

      // タイルの薄い目地とハイライト
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(px, py + th - 1, tw, 1);
      ctx.fillRect(px + tw - 1, py, 1, th);
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.fillRect(px, py, tw - 1, 1);
      ctx.fillRect(px, py, 1, th - 1);

      // 小石・ひび割れなどのディテール
      const mod = h % 11;
      if (mod === 0 || mod === 1) {
        // ひび割れ
        ctx.fillStyle = theme.floorDetail;
        ctx.fillRect(px + 3, py + 4, 4, 1);
        ctx.fillRect(px + 6, py + 5, 1, 3);
        ctx.fillRect(px + 7, py + 7, 3, 1);
      } else if (mod === 2 || mod === 3) {
        // 小石
        ctx.fillStyle = theme.floorDetail;
        ctx.fillRect(px + 4 + (h % 6), py + 4 + ((h >> 3) % 6), 2, 2);
        ctx.fillRect(px + 9, py + 10, 1, 1);
      } else if (theme.floorMoss && (mod === 4 || mod === 5)) {
        // 苔・焼け跡
        ctx.fillStyle = theme.floorMoss;
        ctx.fillRect(px + 1, py + 1, 4, 2);
        ctx.fillRect(px + 2, py + 3, 2, 1);
      }
    }
  }

  // 壁際の落とし影（立体感アップ）
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.fillRect(marginX, marginTop, floorW, 4);
  ctx.fillRect(marginX, marginTop, 3, floorH);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.fillRect(marginX + floorW - 3, marginTop, 3, floorH);

  return canvas;
}