export interface SpriteSet {
  normal: HTMLCanvasElement;
  flash: HTMLCanvasElement;
}

export interface SpriteSheet {
  player: SpriteSet;
  playerDash: HTMLCanvasElement;
  melee: SpriteSet;
  meleeWindup: HTMLCanvasElement;
  shooter: SpriteSet;
  boss: SpriteSet;
  bossTroll: SpriteSet;
  bossTrollWindup: HTMLCanvasElement;
}

function bakeSprite(
  pattern: string[],
  palette: Record<string, string>,
  overrideColor?: string
): HTMLCanvasElement {
  const h = pattern.length;
  const w = pattern[0].length;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  for (let y = 0; y < h; y++) {
    const row = pattern[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const color = overrideColor ?? palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}

// 勇者（16x16）: 右向き・細身剣士（金髪・青目・ダークコート）
const PLAYER_ART = [
  '.....KKKKK......',
  '....KHHHHHK.....',
  '...KHHHHHHK.....',
  '...KHHHSSSK.....',
  '....KSSSSEK.....',
  '..KKRRRRRKK...K.',
  '.KRRKRRRRK...KWK',
  'KRKK.KGGGK..KWK.',
  '.KK..KBBBK.KWK..',
  '.....KYYYK.SYK..',
  '....KBBKBBKKK...',
  '....KBK.KBK.....',
  '....KDK.KDK.....',
  '....KDK.KDK.....',
  '...KDDK.KDDK....',
  '...KKKK.KKKK....',
];

const PLAYER_PALETTE: Record<string, string> = {
  K: '#0b0d17', // 黒い縁取り
  H: '#fde047', // 金髪
  S: '#f8d5b0', // 肌・手
  E: '#38bdf8', // 青い目
  R: '#e63946', // 赤いマフラー・マント
  B: '#334155', // ダークスレート（落ち着いたコート）
  G: '#94a3b8', // 胸当て・シルバーのハイライト
  Y: '#eab308', // 金のベルト・剣の鍔
  W: '#f8fafc', // 剣の刃
  D: '#1e293b', // ブーツ
};

// 近接敵：ゴブリン戦士（16x16）
const MELEE_ART = [
  '................',
  '....GG....GG....',
  '...GGGGGGGGGG...',
  '..GGGGGGGGGGGG..',
  '..GGEEGGGGEEGG..',
  '..GGRRGGGGRRGG..',
  '...GGGGGGGGGG...',
  '....DDTTTTDD....',
  '...DTTTTTTTTD...',
  '..DDTTTTTTTTDD..',
  '..G.TTTTTTTT.W..',
  '....TTTTTTTT.W..',
  '....DD....DD.W..',
  '....DD....DD....',
  '...DDD....DDD...',
  '................',
];

const MELEE_PALETTE: Record<string, string> = {
  G: '#6a994e', // 緑の肌
  E: '#181a28', // 目
  R: '#ff595e', // 目の光
  T: '#8d6e63', // 革鎧
  D: '#4e342e', // 暗い茶
  W: '#cbd5e1', // ナイフ
};

// 射撃敵：フードの魔導士（16x16）
const SHOOTER_ART = [
  '......PPPP......',
  '.....PPPPPP.....',
  '....PPPPPPPP....',
  '...PPDDDDDDPP...',
  '...PDDEEEEDDP...',
  '...PDDYDDYDDP...',
  '...PPDDDDDDPP...',
  '....PPPPPPPP....',
  '...PPPPYYPPPP...',
  '..PPP.PYYP.PPP..',
  '..PP..PPPP..PP..',
  '......PPPP..CC..',
  '.....PPPPPP.CC..',
  '....PPPPPPPP.W..',
  '....PP....PP.W..',
  '................',
];

const SHOOTER_PALETTE: Record<string, string> = {
  P: '#7e22ce', // 紫ローブ
  D: '#1e1b4b', // フードの奥
  E: '#0f172a', // 闇
  Y: '#fde047', // 光る目 / 紋章
  C: '#38bdf8', // 杖の宝珠
  W: '#78350f', // 杖の木
};

// ボス：溶岩の魔王（16x16 を描画時に 32x32 に拡大）
const BOSS_ART = [
  '..YY........YY..',
  '.YYY..RRRR..YYY.',
  '.YYRRRRRRRRRRYY.',
  '..RRRRRRRRRRRR..',
  '..RRKKRRRRKKRR..',
  '..RRYKRRRRYKRR..',
  '..RRRRRRRRRRRR..',
  '.RRRRDDDDDDRRRR.',
  'RRR.DDDDDDDD.RRR',
  'RR..DDYYYYDD..RR',
  'R...DDDDDDDD...R',
  '....DDDOODDD....',
  '...DDDOOOODDD...',
  '...DDD.DD.DDD...',
  '..DDD......DDD..',
  '..KKK......KKK..',
];

const BOSS_PALETTE: Record<string, string> = {
  Y: '#ffd43b', // ツノ / 目 / 紋章
  R: '#c92a2a', // 赤い装甲
  D: '#4a151b', // 暗い胴体
  O: '#ff922b', // 溶岩コア
  K: '#181a28', // 影
};

// ボス2：溶岩トロール（16x16 を描画時に 36x36 に拡大）
const TROLL_ART = [
  '....KKKKKKKK....',
  '...KGGGGGGGGK...',
  '..KGGDDDDDDGGK..',
  '..KGGRRGGRRGGK..',
  '..KGGGGWWGGGGK..',
  '.KKGGGGGGGGGGKK.',
  'KGGKGGGBBGGGKGGK',
  'KGGKGBBBBBBGKGGK',
  'KGGKBBBBBBBBKGGK',
  'KGGKBBBBBBBBKGGK',
  'KKK.KBBKKBBK.KKK',
  '.KK.KBBKKBBK.KK.',
  '....KGG..GGK..B.',
  '....KGG..GGK.BBB',
  '...KDDK..KDDK.B.',
  '...KKKK..KKKK...',
];

const TROLL_PALETTE: Record<string, string> = {
  K: '#141622', // 黒縁
  G: '#4d7c0f', // 苔緑の皮膚
  D: '#365314', // 額の影
  R: '#ff595e', // 赤い目
  W: '#f8fafc', // 牙
  B: '#78350f', // こん棒・腰布
};

let cached: SpriteSheet | null = null;

export function getSprites(): SpriteSheet {
  if (cached) return cached;

  cached = {
    player: {
      normal: bakeSprite(PLAYER_ART, PLAYER_PALETTE),
      flash: bakeSprite(PLAYER_ART, PLAYER_PALETTE, '#ffffff'),
    },
    playerDash: bakeSprite(PLAYER_ART, PLAYER_PALETTE, '#8eecf5'),
    melee: {
      normal: bakeSprite(MELEE_ART, MELEE_PALETTE),
      flash: bakeSprite(MELEE_ART, MELEE_PALETTE, '#ffffff'),
    },
    meleeWindup: bakeSprite(MELEE_ART, MELEE_PALETTE, '#ffd166'),
    shooter: {
      normal: bakeSprite(SHOOTER_ART, SHOOTER_PALETTE),
      flash: bakeSprite(SHOOTER_ART, SHOOTER_PALETTE, '#ffffff'),
    },
    boss: {
      normal: bakeSprite(BOSS_ART, BOSS_PALETTE),
      flash: bakeSprite(BOSS_ART, BOSS_PALETTE, '#ffffff'),
    },
    bossTroll: {
      normal: bakeSprite(TROLL_ART, TROLL_PALETTE),
      flash: bakeSprite(TROLL_ART, TROLL_PALETTE, '#ffffff'),
    },
    bossTrollWindup: bakeSprite(TROLL_ART, TROLL_PALETTE, '#ff922b'),
  };
  return cached;
}