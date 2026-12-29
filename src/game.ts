import type { ActionName, InputState } from './input';
import {
  SKILL_DEFS,
  SKILL_SLOT_ACTIONS,
  SKILL_SLOT_LABELS,
  getSkillCooldown,
  pickRandomRewards,
  type EquippedSkill,
  type RewardId,
  type SkillId,
} from './skills';

import { getSprites, type SpriteSheet } from './sprites';
import { createRoomBackground, createTitleBackground } from './backgrounds';

export const INTERNAL_WIDTH = 400;
export const INTERNAL_HEIGHT = 240;

const ROOM_MARGIN_X = 24;
const ROOM_MARGIN_TOP = 24;
const ROOM_MARGIN_BOTTOM = 46;

const FLOOR_W = INTERNAL_WIDTH - ROOM_MARGIN_X * 2;
const FLOOR_H = INTERNAL_HEIGHT - ROOM_MARGIN_TOP - ROOM_MARGIN_BOTTOM;
const MAX_ROOMS = 7;
const MAX_ACTIVE_ENEMIES = 8; // 実機で重くならない同時出現上限

type GamePhase = 'TITLE' | 'PLAYING' | 'CLEAR_WAIT' | 'REWARD' | 'REPLACE' | 'GAME_OVER';
type EnemyKind = 'MELEE' | 'SHOOTER' | 'BOSS' | 'BOSS_TROLL';
type DirCmd = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

const DEV_CODE: DirCmd[] = ['UP', 'UP', 'DOWN', 'DOWN', 'LEFT', 'RIGHT', 'LEFT', 'RIGHT'];

interface RoomTheme {
  wall: string;
  wallDark: string;
  wallLight: string;
  floorA: string;
  floorB: string;
  floorDetail: string;
  floorMoss?: string;
  pillarTop: string;
  pillarSide: string;
}

const ROOM_THEMES: RoomTheme[] = [
  {
    wall: '#3d4261',
    wallDark: '#26293d',
    wallLight: '#50567a',
    floorA: '#252940',
    floorB: '#21253a',
    floorDetail: '#181b2b',
    pillarTop: '#646b8c',
    pillarSide: '#454a66',
  }, // 1-2: 地下石室
  {
    wall: '#3b5249',
    wallDark: '#23332d',
    wallLight: '#4e6b60',
    floorA: '#24342e',
    floorB: '#1f2d28',
    floorDetail: '#16211d',
    floorMoss: '#3d6b4e',
    pillarTop: '#5e7d6e',
    pillarSide: '#3c5449',
  }, // 3-4: 苔むした遺跡
  {
    wall: '#5c3d4a',
    wallDark: '#38242c',
    wallLight: '#754e5e',
    floorA: '#33222a',
    floorB: '#2b1d23',
    floorDetail: '#1f1419',
    floorMoss: '#6e3240',
    pillarTop: '#85586b',
    pillarSide: '#593b48',
  }, // 5-6: 深紅の回廊
  {
    wall: '#5e4b2c',
    wallDark: '#362b19',
    wallLight: '#78603a',
    floorA: '#2b241d',
    floorB: '#241e18',
    floorDetail: '#1a1510',
    floorMoss: '#5c2c16',
    pillarTop: '#7d6952',
    pillarSide: '#4f4030',
  }, // 7: ボス部屋
];

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

// 通常部屋用の安全な柱テンプレート（中央下のプレイヤー出現位置は必ず空ける）
const NORMAL_PILLAR_TEMPLATES: Rect[][] = [
  // パターン1: 四隅に4本
  [
    { x: 76, y: 60, w: 24, h: 24 },
    { x: 300, y: 60, w: 24, h: 24 },
    { x: 76, y: 128, w: 24, h: 24 },
    { x: 300, y: 128, w: 24, h: 24 },
  ],
  // パターン2: 中央左右に2本
  [
    { x: 112, y: 94, w: 28, h: 28 },
    { x: 260, y: 94, w: 28, h: 28 },
  ],
  // パターン3: 少し縦長の柱を左右に2本
  [
    { x: 96, y: 74, w: 22, h: 64 },
    { x: 282, y: 74, w: 22, h: 64 },
  ],
  // パターン4: 柱なし（見通しのいい部屋）
  [],
];

// ボス部屋用の柱（中央上のボス位置・中央下のプレイヤー位置は空ける）
const BOSS_PILLARS: Rect[] = [
  { x: 100, y: 106, w: 24, h: 24 },
  { x: 276, y: 106, w: 24, h: 24 },
];

// ボス部屋用のマグマ床（ダッシュ無敵で飛び越えられる配置）
const BOSS_LAVA_ZONES: Rect[] = [
  { x: ROOM_MARGIN_X, y: ROOM_MARGIN_TOP, w: 28, h: 72 }, // 左上端
  { x: INTERNAL_WIDTH - ROOM_MARGIN_X - 28, y: ROOM_MARGIN_TOP, w: 28, h: 72 }, // 右上端
  { x: ROOM_MARGIN_X, y: ROOM_MARGIN_TOP + FLOOR_H - 42, w: 68, h: 42 }, // 左下隅
  { x: INTERNAL_WIDTH - ROOM_MARGIN_X - 68, y: ROOM_MARGIN_TOP + FLOOR_H - 42, w: 68, h: 42 }, // 右下隅
];

interface AfterImage {
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

interface AttackSlash {
  x: number;
  y: number;
  angle: number;
  life: number;
  maxLife: number;
  radius: number;
  damage: number;
  hitIds: Set<number>;
}

interface EnemySlash {
  x: number;
  y: number;
  angle: number;
  life: number;
  maxLife: number;
  scale: number;
  damage: number;
  hitPlayer: boolean;
}

interface TrollSlam {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
}

interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  shootTimer: number;
  patternStep: number;
  radius: number;
  meleeState: 'CHASE' | 'WINDUP' | 'COOLDOWN';
  meleeTimer: number;
  meleeAngle: number;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  damage: number;
  fromPlayer: boolean;
  homing?: boolean;
  color: string;
}

interface AreaEffect {
  kind: 'SHOCKWAVE' | 'SPIN' | 'BOMB_WAIT' | 'EXPLOSION' | 'THUNDER';
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  damage: number;
  tickTimer: number;
  hitIds: Set<number>;
}

interface BeamEffect {
  x: number;
  y: number;
  dx: number;
  dy: number;
  length: number;
  width: number;
  life: number;
  maxLife: number;
}

export class Game {
  private phase: GamePhase = 'TITLE';
  private titleTimer = 0;
  private animTimer = 0;
  private clearWaitTimer = 0;
  private room = 1;
  private loop = 1;
  private bossDefeats = 0;
  private sprites: SpriteSheet = getSprites();
  private titleBg: HTMLCanvasElement = createTitleBackground(INTERNAL_WIDTH, INTERNAL_HEIGHT);
  private trollSlams: TrollSlam[] = [];
  private get trollSlamRadius(): number {
    return Math.min(72, 50 + (this.loop - 1) * 5);
  }

  private get trollWindupDuration(): number {
    return Math.max(0.55, 0.95 - (this.loop - 1) * 0.08);
  }

  // 開発者モード
  private devMode = false;
  private devInputIndex = 0;
  private titleNavLock = false;

  // 地形（柱・マグマ）
  private pillars: Rect[] = [];
  private lavaZones: Rect[] = [];
  private roomBgCache: Map<number, HTMLCanvasElement> = new Map();

  private getThemeIndex(): number {
    if (this.room >= MAX_ROOMS) return 3;
    if (this.room >= 5) return 2;
    if (this.room >= 3) return 1;
    return 0;
  }

  private getRoomBg(): HTMLCanvasElement {
    const idx = this.getThemeIndex();
    let bg = this.roomBgCache.get(idx);
    if (!bg) {
      bg = createRoomBackground(
        INTERNAL_WIDTH,
        INTERNAL_HEIGHT,
        ROOM_MARGIN_X,
        ROOM_MARGIN_TOP,
        ROOM_MARGIN_BOTTOM,
        ROOM_THEMES[idx],
        idx + 1
      );
      this.roomBgCache.set(idx, bg);
    }
    return bg;
  }

  // プレイヤー
  private x = INTERNAL_WIDTH / 2;
  private y = ROOM_MARGIN_TOP + FLOOR_H / 2;
  private dirX = 1;
  private dirY = 0;

  private readonly maxHp = 6;
  private hp = this.maxHp;
  private hurtInvincibleTimer = 0;

  // バリア
  private barrierTimer = 0;
  private barrierLevel = 1;

  // ループ用強化
  private atkLevel = 1;
  private skillPowerLevel = 0;

  private readonly speed = 96;

  // ダッシュ
  private dashTimer = 0;
  private dashCooldown = 0;
  private dashDirX = 1;
  private dashDirY = 0;

  private readonly dashInvincibleDuration = 0.22;
  private readonly dashNormalDuration = 0.08;
  private readonly dashTotalDuration = this.dashInvincibleDuration + this.dashNormalDuration;
  private readonly dashCooldownDuration = 0.90;
  private readonly dashSpeed = 245;

  // 通常攻撃
  private attackCooldown = 0;
  private slashes: AttackSlash[] = [];
  private enemySlashes: EnemySlash[] = [];
  private afterImages: AfterImage[] = [];
  private afterImageTimer = 0;

  // スキル6枠
  private slots: (EquippedSkill | null)[] = [null, null, null, null, null, null];
  private areaEffects: AreaEffect[] = [];
  private beamEffects: BeamEffect[] = [];

  // 報酬画面状態
  private rewardChoices: RewardId[] = [];
  private rewardCursor = 0;
  private replaceCursor = 0;
  private pendingSkill: SkillId | null = null;
  private navLock = false;
  private justBeatBoss = false;

  // ボスの召喚回数管理
  private bossSummonCount = 0;

  // 敵・増援ストック・弾
  private nextEnemyId = 1;
  private enemies: Enemy[] = [];
  private spawnQueue: EnemyKind[] = [];
  private spawnCooldown = 0;
  private bullets: Bullet[] = [];

  private lastInput: InputState | null = null;

  constructor() {
    this.startRoom(1);
    this.phase = 'TITLE';
  }

  public get isDashInvincible(): boolean {
    if (this.dashTimer <= 0) return false;
    return this.dashTotalDuration - this.dashTimer <= this.dashInvincibleDuration;
  }

  private get skillPowerMult(): number {
    return 1 + this.skillPowerLevel * 0.2;
  }

  private scaleSkillDmg(base: number): number {
    return Math.max(1, Math.round(base * this.skillPowerMult));
  }

  private get currentTheme(): RoomTheme {
    if (this.room >= MAX_ROOMS) return ROOM_THEMES[3];
    if (this.room >= 5) return ROOM_THEMES[2];
    if (this.room >= 3) return ROOM_THEMES[1];
    return ROOM_THEMES[0];
  }

  private get enemyBulletRadius(): number {
    return Math.min(7, 3 + (this.loop - 1) * 0.6);
  }

  private get enemyHomingRadius(): number {
    return Math.min(8, 4 + (this.loop - 1) * 0.6);
  }

  private get enemySlashScale(): number {
    return Math.min(1.8, 1 + (this.loop - 1) * 0.1);
  }

  private get meleeWindupDuration(): number {
    return Math.max(0.25, 0.45 - (this.loop - 1) * 0.03);
  }

  private get barrierHalfArc(): number {
    if (this.barrierLevel >= 3) return Math.PI;
    if (this.barrierLevel === 2) return Math.PI / 2;
    return Math.PI / 3;
  }

  private isBlockedByBarrier(srcX: number, srcY: number): boolean {
    if (this.barrierTimer <= 0) return false;
    if (this.barrierLevel >= 3) return true;

    const toSrcAngle = Math.atan2(srcY - this.y, srcX - this.x);
    const faceAngle = Math.atan2(this.dirY, this.dirX);
    let diff = toSrcAngle - faceAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    return Math.abs(diff) <= this.barrierHalfArc;
  }

  private isPointInRect(px: number, py: number, r: Rect): boolean {
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }

  private isOverlappingAnyPillar(x: number, y: number, radius: number): boolean {
    for (const p of this.pillars) {
      const nearestX = Math.max(p.x, Math.min(x, p.x + p.w));
      const nearestY = Math.max(p.y, Math.min(y, p.y + p.h));
      if (Math.hypot(x - nearestX, y - nearestY) < radius) return true;
    }
    return false;
  }

  private resolvePillars(obj: { x: number; y: number }, radius: number): void {
    for (const p of this.pillars) {
      const nearestX = Math.max(p.x, Math.min(obj.x, p.x + p.w));
      const nearestY = Math.max(p.y, Math.min(obj.y, p.y + p.h));
      const dx = obj.x - nearestX;
      const dy = obj.y - nearestY;
      const dist = Math.hypot(dx, dy);

      if (dist === 0) {
        // 中心が矩形内部に入った場合、最も近い辺へ押し出す
        const left = obj.x - p.x;
        const right = p.x + p.w - obj.x;
        const top = obj.y - p.y;
        const bottom = p.y + p.h - obj.y;
        const minPen = Math.min(left, right, top, bottom);
        if (minPen === left) obj.x = p.x - radius;
        else if (minPen === right) obj.x = p.x + p.w + radius;
        else if (minPen === top) obj.y = p.y - radius;
        else obj.y = p.y + p.h + radius;
      } else if (dist < radius) {
        const push = radius - dist;
        obj.x += (dx / dist) * push;
        obj.y += (dy / dist) * push;
      }
    }
  }

  private reset(): void {
    this.phase = 'PLAYING';
    this.room = 1;
    this.loop = 1;
    this.bossDefeats = 0;
    this.hp = this.maxHp;
    this.atkLevel = 1;
    this.skillPowerLevel = 0;
    this.justBeatBoss = false;
    this.slots = [null, null, null, null, null, null];
    this.startRoom(1);
  }

  private startRoom(roomNum: number): void {
    this.room = roomNum;
    this.phase = 'PLAYING';
    this.x = INTERNAL_WIDTH / 2;
    this.y = ROOM_MARGIN_TOP + FLOOR_H - 26;
    this.dirX = 0;
    this.dirY = -1;
    this.hurtInvincibleTimer = 0;
    this.barrierTimer = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.attackCooldown = 0;
    this.slashes = [];
    this.enemySlashes = [];
    this.afterImages = [];
    this.bullets = [];
    this.areaEffects = [];
    this.beamEffects = [];
    this.spawnQueue = [];
    this.trollSlams = [];
    this.spawnCooldown = 0;
    this.bossSummonCount = 0;

    // 部屋に応じた柱・マグマを配置
    if (roomNum >= MAX_ROOMS) {
      this.pillars = BOSS_PILLARS;
      this.lavaZones = BOSS_LAVA_ZONES;
    } else {
      const idx = Math.floor(Math.random() * NORMAL_PILLAR_TEMPLATES.length);
      this.pillars = NORMAL_PILLAR_TEMPLATES[idx];
      this.lavaZones = [];
    }

    for (const s of this.slots) {
      if (s) s.cooldown = 0;
    }

    this.spawnEnemiesForRoom(roomNum);
  }

  private spawnEnemiesForRoom(roomNum: number): void {
    this.enemies = [];
    this.spawnQueue = [];

    if (roomNum === MAX_ROOMS) {
      const bossKind: EnemyKind = this.loop % 2 === 1 ? 'BOSS' : 'BOSS_TROLL';
      this.addEnemy(bossKind, INTERNAL_WIDTH / 2, ROOM_MARGIN_TOP + 58);
      return;
    }

    const baseTotal = 2 + roomNum + Math.floor((roomNum + 1) / 2);
    const totalCount = Math.round(baseTotal * Math.pow(1.35, this.loop - 1));
    const meleeRatio = 0.62;

    const allKinds: EnemyKind[] = [];
    for (let i = 0; i < totalCount; i++) {
      allKinds.push(Math.random() < meleeRatio ? 'MELEE' : 'SHOOTER');
    }

    const initialCount = Math.min(MAX_ACTIVE_ENEMIES, allKinds.length);
    for (let i = 0; i < initialCount; i++) {
      const kind = allKinds[i];
      let ex = ROOM_MARGIN_X + 36 + ((i * 73) % (FLOOR_W - 72));
      let ey = ROOM_MARGIN_TOP + 24 + (i % 2) * 28;
      // 柱と重なっていたら少しずらす
      if (this.isOverlappingAnyPillar(ex, ey, 10)) {
        ex = INTERNAL_WIDTH / 2;
        ey = ROOM_MARGIN_TOP + 28;
      }
      this.addEnemy(kind, ex, ey);
    }

    this.spawnQueue = allKinds.slice(initialCount);
  }

  private spawnReinforcement(): void {
    const kind = this.spawnQueue.shift();
    if (!kind) return;

    let ex = ROOM_MARGIN_X + 24 + Math.random() * (FLOOR_W - 48);
    let ey = ROOM_MARGIN_TOP + 20;
    for (let tries = 0; tries < 6; tries++) {
      const edge = Math.floor(Math.random() * 3);
      ex = ROOM_MARGIN_X + 24 + Math.random() * (FLOOR_W - 48);
      ey = ROOM_MARGIN_TOP + 20;
      if (edge === 1) {
        ex = ROOM_MARGIN_X + 20;
        ey = ROOM_MARGIN_TOP + 24 + Math.random() * (FLOOR_H * 0.55);
      } else if (edge === 2) {
        ex = INTERNAL_WIDTH - ROOM_MARGIN_X - 20;
        ey = ROOM_MARGIN_TOP + 24 + Math.random() * (FLOOR_H * 0.55);
      }
      if (!this.isOverlappingAnyPillar(ex, ey, 10)) break;
    }
    this.addEnemy(kind, ex, ey);
  }

  private addEnemy(kind: EnemyKind, x: number, y: number): void {
    const loopHpScale = Math.pow(1.45, this.loop - 1);
    const baseHp =
      kind === 'BOSS_TROLL'
        ? 52
        : kind === 'BOSS'
          ? 42
          : kind === 'MELEE'
            ? 2 + Math.floor(this.room / 2)
            : 2 + Math.floor(this.room / 3);
    const maxHp = Math.ceil(baseHp * loopHpScale);

    this.enemies.push({
      id: this.nextEnemyId++,
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      hp: maxHp,
      maxHp,
      hitFlash: 0,
      shootTimer: kind === 'BOSS' ? 1.1 : kind === 'SHOOTER' ? 1.0 + Math.random() * 0.8 : 0,
      patternStep: 0,
      radius: kind === 'BOSS_TROLL' ? 16 : kind === 'BOSS' ? 14 : 6,
      meleeState: 'CHASE',
      meleeTimer: 0,
      meleeAngle: 0,
    });
  }

  public update(dt: number, input: InputState): void {
    this.lastInput = input;
    this.animTimer += dt;

    if (this.phase === 'TITLE') {
      this.titleTimer += dt;
      this.checkDevCodeInput(input);
      if (input.justPressed.START || input.justPressed.ATTACK) {
        this.reset();
      }
      return;
    }

    if (this.phase === 'GAME_OVER') {
      if (input.justPressed.START) this.reset();
      return;
    }

    if (this.phase === 'CLEAR_WAIT') {
      this.clearWaitTimer -= dt;
      for (const a of this.afterImages) a.life -= dt;
      this.afterImages = this.afterImages.filter((a) => a.life > 0);
      if (this.clearWaitTimer <= 0) {
        this.openRewardScreen();
      }
      return;
    }

    if (this.phase === 'REWARD') {
      this.updateRewardScreen(input);
      return;
    }

    if (this.phase === 'REPLACE') {
      this.updateReplaceScreen(input);
      return;
    }

    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.hurtInvincibleTimer > 0) {
      this.hurtInvincibleTimer = Math.max(0, this.hurtInvincibleTimer - dt);
    }
    if (this.barrierTimer > 0) {
      this.barrierTimer = Math.max(0, this.barrierTimer - dt);
    }

    for (const s of this.slots) {
      if (s && s.cooldown > 0) {
        s.cooldown = Math.max(0, s.cooldown - dt);
      }
    }

    if (input.moveX !== 0 || input.moveY !== 0) {
      this.dirX = input.moveX;
      this.dirY = input.moveY;
    }

    // ダッシュ
    if (input.justPressed.DASH && this.dashCooldown <= 0 && this.dashTimer <= 0) {
      this.dashTimer = this.dashTotalDuration;
      this.dashCooldown = this.dashCooldownDuration;
      this.dashDirX = input.moveX !== 0 || input.moveY !== 0 ? input.moveX : this.dirX;
      this.dashDirY = input.moveX !== 0 || input.moveY !== 0 ? input.moveY : this.dirY;
      this.afterImageTimer = 0;
    }

    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      this.x += this.dashDirX * this.dashSpeed * dt;
      this.y += this.dashDirY * this.dashSpeed * dt;

      this.afterImageTimer -= dt;
      if (this.afterImageTimer <= 0) {
        this.afterImages.push({ x: this.x, y: this.y, life: 0.14, maxLife: 0.14 });
        this.afterImageTimer = 0.035;
      }
    } else {
      this.x += input.moveX * this.speed * dt;
      this.y += input.moveY * this.speed * dt;
    }

    const playerPos = { x: this.x, y: this.y };
    this.resolvePillars(playerPos, 7);
    this.clampToRoom(playerPos, 8);
    this.x = playerPos.x;
    this.y = playerPos.y;

    // マグマ床ダメージ判定（ダッシュ無敵中は飛び越えられる / バリア不可）
    for (const lava of this.lavaZones) {
      if (this.isPointInRect(this.x, this.y, lava)) {
        this.tryDamagePlayer(1, this.x, this.y, true);
        break;
      }
    }

    // 通常攻撃
    if (input.justPressed.ATTACK && this.attackCooldown <= 0) {
      const cd = Math.max(0.14, 0.24 - (this.atkLevel - 1) * 0.015);
      this.attackCooldown = cd;
      const angle = Math.atan2(this.dirY, this.dirX);
      const reach = 16 + Math.min(8, (this.atkLevel - 1) * 2);
      const radius = 18 + Math.min(10, (this.atkLevel - 1) * 2);
      this.slashes.push({
        x: this.x + Math.cos(angle) * reach,
        y: this.y + Math.sin(angle) * reach,
        angle,
        life: 0.12,
        maxLife: 0.12,
        radius,
        damage: this.atkLevel,
        hitIds: new Set<number>(),
      });
    }

    // 6つのスキル発動チェック
    SKILL_SLOT_ACTIONS.forEach((action, idx) => {
      if (!input.justPressed[action]) return;
      const eq = this.slots[idx];
      if (!eq || eq.cooldown > 0) return;
      this.triggerSkill(eq);
    });

    // プレイヤー斬撃ヒット判定
    for (const s of this.slashes) {
      s.life -= dt;
      for (const e of this.enemies) {
        if (s.hitIds.has(e.id)) continue;
        if (Math.hypot(e.x - s.x, e.y - s.y) <= s.radius + e.radius - 6) {
          s.hitIds.add(e.id);
          this.damageEnemy(e, s.damage, Math.cos(s.angle) * 120, Math.sin(s.angle) * 120);
        }
      }
    }
    this.slashes = this.slashes.filter((s) => s.life > 0);

    // 敵（近接）の斬撃ヒット判定
    for (const es of this.enemySlashes) {
      es.life -= dt;
      if (!es.hitPlayer && Math.hypot(this.x - es.x, this.y - es.y) <= 16 * es.scale) {
        es.hitPlayer = true;
        this.tryDamagePlayer(es.damage, es.x, es.y);
      }
    }
    this.enemySlashes = this.enemySlashes.filter((es) => es.life > 0);
    for (const ts of this.trollSlams) ts.life -= dt;
    this.trollSlams = this.trollSlams.filter((ts) => ts.life > 0);

    this.updateAreaEffects(dt);

    for (const b of this.beamEffects) b.life -= dt;
    this.beamEffects = this.beamEffects.filter((b) => b.life > 0);

    // 敵の指数関数スケール
    const loopSpeedScale = Math.pow(1.12, this.loop - 1);
    const loopBulletSpeed = Math.pow(1.12, this.loop - 1);
    const enemyDmg = 1 + Math.floor((this.loop - 1) / 2);
    const maxBossSummons = Math.min(6, 1 + this.loop);
    const slashScale = this.enemySlashScale;
    const bulletRad = this.enemyBulletRadius;
    const homingRad = this.enemyHomingRadius;

    for (const e of this.enemies) {
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

      const dx = this.x - e.x;
      const dy = this.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;

      e.vx *= Math.pow(0.05, dt);
      e.vy *= Math.pow(0.05, dt);

      if (e.kind === 'MELEE') {
        if (e.meleeState === 'CHASE') {
          const moveSpeed = (36 + this.room * 2) * loopSpeedScale;
          e.x += (nx * moveSpeed + e.vx) * dt;
          e.y += (ny * moveSpeed + e.vy) * dt;

          if (dist <= 28 * Math.min(1.4, slashScale)) {
            e.meleeState = 'WINDUP';
            e.meleeTimer = this.meleeWindupDuration;
            e.meleeAngle = Math.atan2(dy, dx);
          }
        } else if (e.meleeState === 'WINDUP') {
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          e.meleeTimer -= dt;
          if (e.meleeTimer <= 0) {
            this.enemySlashes.push({
              x: e.x + Math.cos(e.meleeAngle) * (14 * Math.min(1.4, slashScale)),
              y: e.y + Math.sin(e.meleeAngle) * (14 * Math.min(1.4, slashScale)),
              angle: e.meleeAngle,
              life: 0.14,
              maxLife: 0.14,
              scale: slashScale,
              damage: enemyDmg,
              hitPlayer: false,
            });
            e.meleeState = 'COOLDOWN';
            e.meleeTimer = Math.max(0.35, 0.65 - (this.loop - 1) * 0.04);
          }
        } else {
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          e.meleeTimer -= dt;
          if (e.meleeTimer <= 0) {
            e.meleeState = 'CHASE';
          }
        }
      } else if (e.kind === 'SHOOTER') {
        const moveSpeed = dist < 70 ? -24 * loopSpeedScale : 0;
        e.x += (nx * moveSpeed + e.vx) * dt;
        e.y += (ny * moveSpeed + e.vy) * dt;

        e.shootTimer -= dt;
        if (e.shootTimer <= 0) {
          e.shootTimer = Math.max(0.9, 2.0 * Math.pow(0.9, this.loop - 1));
          this.bullets.push({
            x: e.x,
            y: e.y,
            vx: nx * 82 * loopBulletSpeed,
            vy: ny * 82 * loopBulletSpeed,
            radius: bulletRad,
            life: 4.0,
            damage: enemyDmg,
            fromPlayer: false,
            color: '#ff595e',
          });
        }
      } else if (e.kind === 'BOSS_TROLL') {
        const slamRadius = this.trollSlamRadius;
        const slamDmg = 2 + Math.floor((this.loop - 1) / 2); // ベースでハート2分

        if (e.meleeState === 'CHASE') {
          // 動きは遅め
          const moveSpeed = 18 * loopSpeedScale;
          e.x += (nx * moveSpeed + e.vx * 0.1) * dt;
          e.y += (ny * moveSpeed + e.vy * 0.1) * dt;

          // 範囲内に入ったら広範囲叩きつけの予兆へ
          if (dist <= slamRadius - 4) {
            e.meleeState = 'WINDUP';
            e.meleeTimer = this.trollWindupDuration;
          }
        } else if (e.meleeState === 'WINDUP') {
          // 予兆中はその場で踏ん張る
          e.meleeTimer -= dt;
          if (e.meleeTimer <= 0) {
            // 広範囲叩きつけ発動
            this.trollSlams.push({
              x: e.x,
              y: e.y,
              radius: slamRadius,
              life: 0.28,
              maxLife: 0.28,
            });
            if (Math.hypot(this.x - e.x, this.y - e.y) <= slamRadius) {
              this.tryDamagePlayer(slamDmg, e.x, e.y);
            }
            e.meleeState = 'COOLDOWN';
            e.meleeTimer = Math.max(0.55, 0.9 - (this.loop - 1) * 0.06);
          }
        } else {
          // 攻撃後の硬直（殴りチャンス）
          e.meleeTimer -= dt;
          if (e.meleeTimer <= 0) {
            e.meleeState = 'CHASE';
          }
        }
      } else {
        // 魔法系らしく一定の間合いを保つ（近すぎたら下がる・遠すぎたら少し寄る）
        let moveSpeed = 0;
        if (dist < 75) {
          moveSpeed = -24 * loopSpeedScale;
        } else if (dist > 135) {
          moveSpeed = 22 * loopSpeedScale;
        }
        e.x += (nx * moveSpeed + e.vx * 0.15) * dt;
        e.y += (ny * moveSpeed + e.vy * 0.15) * dt;

        e.shootTimer -= dt;
        if (e.shootTimer <= 0) {
          e.shootTimer = Math.max(0.85, 1.55 * Math.pow(0.92, this.loop - 1));
          const step = e.patternStep % 3;
          e.patternStep++;

          if (step === 0 || (step === 2 && this.bossSummonCount >= maxBossSummons)) {
            const baseAngle = Math.atan2(dy, dx);
            for (let k = -2; k <= 2; k++) {
              const ang = baseAngle + k * 0.3;
              this.bullets.push({
                x: e.x,
                y: e.y,
                vx: Math.cos(ang) * 80 * loopBulletSpeed,
                vy: Math.sin(ang) * 80 * loopBulletSpeed,
                radius: bulletRad,
                life: 4.0,
                damage: enemyDmg,
                fromPlayer: false,
                color: '#ff595e',
              });
            }
          } else if (step === 1) {
            for (const offset of [-0.5, 0.5]) {
              const ang = Math.atan2(dy, dx) + offset;
              this.bullets.push({
                x: e.x,
                y: e.y,
                vx: Math.cos(ang) * 74 * loopBulletSpeed,
                vy: Math.sin(ang) * 74 * loopBulletSpeed,
                radius: homingRad,
                life: 3.4,
                damage: enemyDmg,
                fromPlayer: false,
                homing: true,
                color: '#ff9f1c',
              });
            }
          } else {
            if (this.bossSummonCount < maxBossSummons) {
              this.bossSummonCount++;
              const summonKind: EnemyKind = Math.random() < 0.65 ? 'MELEE' : 'SHOOTER';
              let sx = Math.max(
                ROOM_MARGIN_X + 20,
                Math.min(INTERNAL_WIDTH - ROOM_MARGIN_X - 20, e.x + (Math.random() < 0.5 ? -36 : 36))
              );
              let sy = Math.max(
                ROOM_MARGIN_TOP + 20,
                Math.min(INTERNAL_HEIGHT - ROOM_MARGIN_BOTTOM - 20, e.y + 10)
              );
              if (this.isOverlappingAnyPillar(sx, sy, 10)) {
                sx = INTERNAL_WIDTH / 2;
                sy = ROOM_MARGIN_TOP + 36;
              }
              this.addEnemy(summonKind, sx, sy);
            }
          }
        }
      }

      this.resolvePillars(e, e.radius);
      this.clampToRoom(e, e.radius + 1);


    }

    this.enemies = this.enemies.filter((e) => e.hp > 0);

    // 弾更新（柱に当たったら消去）
    for (const b of this.bullets) {
      if (b.homing) {
        if (b.fromPlayer && this.enemies.length > 0) {
          let nearest = this.enemies[0];
          let minD = Math.hypot(nearest.x - b.x, nearest.y - b.y);
          for (const e of this.enemies) {
            const d = Math.hypot(e.x - b.x, e.y - b.y);
            if (d < minD) {
              minD = d;
              nearest = e;
            }
          }
          const spd = 190;
          const tx = ((nearest.x - b.x) / (minD || 1)) * spd;
          const ty = ((nearest.y - b.y) / (minD || 1)) * spd;
          b.vx += (tx - b.vx) * Math.min(1, dt * 10);
          b.vy += (ty - b.vy) * Math.min(1, dt * 10);
          const curLen = Math.hypot(b.vx, b.vy) || 1;
          b.vx = (b.vx / curLen) * spd;
          b.vy = (b.vy / curLen) * spd;
        } else if (!b.fromPlayer) {
          const dx = this.x - b.x;
          const dy = this.y - b.y;
          const d = Math.hypot(dx, dy) || 1;
          const spd = 82 * loopBulletSpeed;
          const tx = (dx / d) * spd;
          const ty = (dy / d) * spd;
          b.vx += (tx - b.vx) * Math.min(1, dt * 2.8);
          b.vy += (ty - b.vy) * Math.min(1, dt * 2.8);
          const curLen = Math.hypot(b.vx, b.vy) || 1;
          b.vx = (b.vx / curLen) * spd;
          b.vy = (b.vy / curLen) * spd;
        }
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      if (
        b.x < ROOM_MARGIN_X ||
        b.x > ROOM_MARGIN_X + FLOOR_W ||
        b.y < ROOM_MARGIN_TOP ||
        b.y > ROOM_MARGIN_TOP + FLOOR_H
      ) {
        b.life = 0;
        continue;
      }

      // 柱との衝突で弾消去
      if (this.isOverlappingAnyPillar(b.x, b.y, b.radius)) {
        b.life = 0;
        continue;
      }

      if (b.fromPlayer) {
        for (const e of this.enemies) {
          if (Math.hypot(e.x - b.x, e.y - b.y) < b.radius + e.radius) {
            this.damageEnemy(e, b.damage, b.vx * 0.4, b.vy * 0.4);
            b.life = 0;
            break;
          }
        }
      } else if (Math.hypot(this.x - b.x, this.y - b.y) < b.radius + 5) {
        this.tryDamagePlayer(b.damage, b.x, b.y);
        b.life = 0;
      }
    }
    this.bullets = this.bullets.filter((b) => b.life > 0);
    this.enemies = this.enemies.filter((e) => e.hp > 0);

    // 増援補充
    if (this.spawnCooldown > 0) this.spawnCooldown -= dt;
    if (this.spawnQueue.length > 0 && this.enemies.length < MAX_ACTIVE_ENEMIES && this.spawnCooldown <= 0) {
      this.spawnReinforcement();
      this.spawnCooldown = 0.45;
    }

    for (const a of this.afterImages) a.life -= dt;
    this.afterImages = this.afterImages.filter((a) => a.life > 0);

    // 部屋クリア判定
    if (this.enemies.length === 0 && this.spawnQueue.length === 0 && this.phase === 'PLAYING') {
      if (this.room >= MAX_ROOMS) {
        this.hp = this.maxHp;
        this.bossDefeats += 1;
        this.justBeatBoss = true;
      } else {
        this.justBeatBoss = false;
      }
      this.bullets = [];
      this.enemySlashes = [];
      this.clearWaitTimer = 0.75;
      this.phase = 'CLEAR_WAIT';
    }
  }

  private checkDevCodeInput(input: InputState): void {
    let dir: DirCmd | null = null;
    if (input.moveY < -0.5) dir = 'UP';
    else if (input.moveY > 0.5) dir = 'DOWN';
    else if (input.moveX < -0.5) dir = 'LEFT';
    else if (input.moveX > 0.5) dir = 'RIGHT';

    if (!dir) {
      this.titleNavLock = false;
      return;
    }
    if (this.titleNavLock) return;
    this.titleNavLock = true;

    if (dir === DEV_CODE[this.devInputIndex]) {
      this.devInputIndex++;
      if (this.devInputIndex >= DEV_CODE.length) {
        this.devMode = !this.devMode;
        this.devInputIndex = 0;
      }
    } else {
      this.devInputIndex = dir === DEV_CODE[0] ? 1 : 0;
    }
  }

  private tryDamagePlayer(amount: number, srcX: number, srcY: number, ignoreBarrier = false): void {
    if (this.devMode) return;
    if (this.isDashInvincible || this.hurtInvincibleTimer > 0) return;
    if (!ignoreBarrier && this.isBlockedByBarrier(srcX, srcY)) return;

    this.hp = Math.max(0, this.hp - amount);
    this.hurtInvincibleTimer = 0.8;
    if (this.hp <= 0) {
      this.phase = 'GAME_OVER';
    }
  }

  private triggerSkill(eq: EquippedSkill): void {
    eq.cooldown = getSkillCooldown(eq.id, eq.level);
    const lv = eq.level;

    switch (eq.id) {
      case 'SHOCKWAVE': {
        this.areaEffects.push({
          kind: 'SHOCKWAVE',
          x: this.x,
          y: this.y,
          radius: 12,
          maxRadius: 56 + lv * 10,
          life: 0.28,
          maxLife: 0.28,
          damage: this.scaleSkillDmg(1),
          tickTimer: 0,
          hitIds: new Set<number>(),
        });
        break;
      }
      case 'SPIN_SLASH': {
        const base = lv * 2 + (this.atkLevel - 1);
        this.areaEffects.push({
          kind: 'SPIN',
          x: this.x,
          y: this.y,
          radius: 30 + lv * 7,
          maxRadius: 30 + lv * 7,
          life: 0.2,
          maxLife: 0.2,
          damage: this.scaleSkillDmg(base),
          tickTimer: 0,
          hitIds: new Set<number>(),
        });
        break;
      }
      case 'LASER': {
        const len = Math.hypot(this.dirX, this.dirY) || 1;
        const dx = this.dirX / len;
        const dy = this.dirY / len;
        const beamLen = 220;
        const width = 4 + lv * 2;
        this.beamEffects.push({
          x: this.x,
          y: this.y,
          dx,
          dy,
          length: beamLen,
          width,
          life: 0.18,
          maxLife: 0.18,
        });
        const dmg = this.scaleSkillDmg(2 + lv);
        for (const e of this.enemies) {
          const px = e.x - this.x;
          const py = e.y - this.y;
          const proj = px * dx + py * dy;
          if (proj < 0 || proj > beamLen) continue;
          const perp = Math.abs(px * -dy + py * dx);
          if (perp <= width + e.radius) {
            this.damageEnemy(e, dmg, dx * 90, dy * 90);
          }
        }
        break;
      }
      case 'THREE_WAY': {
        const baseAngle = Math.atan2(this.dirY, this.dirX);
        const count = 2 + lv;
        const spread = 0.22;
        const startOffset = -((count - 1) * spread) / 2;
        const dmg = this.scaleSkillDmg(1 + (lv >= 3 ? 1 : 0));
        for (let i = 0; i < count; i++) {
          const ang = baseAngle + startOffset + i * spread;
          this.bullets.push({
            x: this.x,
            y: this.y,
            vx: Math.cos(ang) * 165,
            vy: Math.sin(ang) * 165,
            radius: 3,
            life: 1.4,
            damage: dmg,
            fromPlayer: true,
            color: '#a3e635',
          });
        }
        break;
      }
      case 'BOMB': {
        this.areaEffects.push({
          kind: 'BOMB_WAIT',
          x: this.x,
          y: this.y,
          radius: 6,
          maxRadius: 42 + lv * 10,
          life: 0.9,
          maxLife: 0.9,
          damage: this.scaleSkillDmg(3 + lv * 2),
          tickTimer: 0,
          hitIds: new Set<number>(),
        });
        break;
      }
      case 'THUNDER_ZONE': {
        this.areaEffects.push({
          kind: 'THUNDER',
          x: this.x,
          y: this.y,
          radius: 30 + lv * 8,
          maxRadius: 30 + lv * 8,
          life: 2.5 + lv * 0.6,
          maxLife: 2.5 + lv * 0.6,
          damage: this.scaleSkillDmg(1),
          tickTimer: 0,
          hitIds: new Set<number>(),
        });
        break;
      }
      case 'HOMING': {
        const count = lv;
        const dmg = this.scaleSkillDmg(2 + (lv >= 2 ? 1 : 0));
        for (let i = 0; i < count; i++) {
          const ang = Math.atan2(this.dirY, this.dirX) + (i - (count - 1) / 2) * 0.5;
          this.bullets.push({
            x: this.x,
            y: this.y,
            vx: Math.cos(ang) * 190,
            vy: Math.sin(ang) * 190,
            radius: 4,
            life: 3.5,
            damage: dmg,
            fromPlayer: true,
            homing: true,
            color: '#60a5fa',
          });
        }
        break;
      }
      case 'BARRIER': {
        this.barrierLevel = lv;
        this.barrierTimer = 1.6 + lv * 0.5;
        break;
      }
    }
  }

  private updateAreaEffects(dt: number): void {
    const spawned: AreaEffect[] = [];

    for (const a of this.areaEffects) {
      a.life -= dt;
      const progress = 1 - Math.max(0, a.life / a.maxLife);

      if (a.kind === 'SHOCKWAVE') {
        a.radius = 12 + (a.maxRadius - 12) * progress;
        for (const b of this.bullets) {
          if (!b.fromPlayer && Math.hypot(b.x - a.x, b.y - a.y) <= a.radius + b.radius) {
            b.life = 0;
          }
        }
        for (const e of this.enemies) {
          if (a.hitIds.has(e.id)) continue;
          const dist = Math.hypot(e.x - a.x, e.y - a.y);
          if (dist <= a.radius + e.radius) {
            a.hitIds.add(e.id);
            const nx = (e.x - a.x) / (dist || 1);
            const ny = (e.y - a.y) / (dist || 1);
            this.damageEnemy(e, a.damage, nx * 220, ny * 220);
          }
        }
      } else if (a.kind === 'SPIN') {
        a.x = this.x;
        a.y = this.y;
        for (const e of this.enemies) {
          if (a.hitIds.has(e.id)) continue;
          const dist = Math.hypot(e.x - a.x, e.y - a.y);
          if (dist <= a.radius + e.radius) {
            a.hitIds.add(e.id);
            const nx = (e.x - a.x) / (dist || 1);
            const ny = (e.y - a.y) / (dist || 1);
            this.damageEnemy(e, a.damage, nx * 60, ny * 60);
          }
        }
      } else if (a.kind === 'BOMB_WAIT' && a.life <= 0) {
        spawned.push({
          kind: 'EXPLOSION',
          x: a.x,
          y: a.y,
          radius: a.maxRadius,
          maxRadius: a.maxRadius,
          life: 0.22,
          maxLife: 0.22,
          damage: a.damage,
          tickTimer: 0,
          hitIds: new Set<number>(),
        });
      } else if (a.kind === 'EXPLOSION') {
        for (const e of this.enemies) {
          if (a.hitIds.has(e.id)) continue;
          const dist = Math.hypot(e.x - a.x, e.y - a.y);
          if (dist <= a.radius + e.radius) {
            a.hitIds.add(e.id);
            const nx = (e.x - a.x) / (dist || 1);
            const ny = (e.y - a.y) / (dist || 1);
            this.damageEnemy(e, a.damage, nx * 180, ny * 180);
          }
        }
      } else if (a.kind === 'THUNDER') {
        a.tickTimer -= dt;
        if (a.tickTimer <= 0) {
          a.tickTimer = 0.45;
          for (const e of this.enemies) {
            if (Math.hypot(e.x - a.x, e.y - a.y) <= a.radius + e.radius) {
              this.damageEnemy(e, a.damage, 0, 0);
            }
          }
        }
      }
    }

    this.areaEffects = this.areaEffects.filter((a) => a.life > 0).concat(spawned);
  }

  private damageEnemy(e: Enemy, amount: number, kx: number, ky: number): void {
    e.hp -= amount;
    e.hitFlash = 0.1;
    const resist = e.kind === 'BOSS' ? 0.25 : 1.0;
    e.vx = kx * resist;
    e.vy = ky * resist;
  }

  private openRewardScreen(): void {
    const maxLevelIds = new Set<SkillId>();
    for (const s of this.slots) {
      if (s && s.level >= 3) maxLevelIds.add(s.id);
    }
    const allowSkillPwrUp = this.bossDefeats >= 2;
    this.rewardChoices = pickRandomRewards(3, maxLevelIds, allowSkillPwrUp);
    this.rewardCursor = 0;
    this.pendingSkill = null;
    this.navLock = true;
    this.phase = 'REWARD';
  }

  private advanceToNextRoom(): void {
    if (this.justBeatBoss) {
      this.justBeatBoss = false;
      this.loop += 1;
      this.startRoom(1);
    } else {
      this.startRoom(this.room + 1);
    }
  }

  private updateRewardScreen(input: InputState): void {
    if (Math.abs(input.moveY) < 0.3) this.navLock = false;
    if (!this.navLock) {
      if (input.moveY < -0.5) {
        this.rewardCursor = (this.rewardCursor + this.rewardChoices.length - 1) % this.rewardChoices.length;
        this.navLock = true;
      } else if (input.moveY > 0.5) {
        this.rewardCursor = (this.rewardCursor + 1) % this.rewardChoices.length;
        this.navLock = true;
      }
    }

    if (input.justPressed.START || input.justPressed.ATTACK) {
      const chosen = this.rewardChoices[this.rewardCursor];
      if (!chosen) {
        this.advanceToNextRoom();
        return;
      }

      if (chosen === 'ATK_UP') {
        this.atkLevel += 1;
        this.advanceToNextRoom();
        return;
      }

      if (chosen === 'SKILL_PWR_UP') {
        this.skillPowerLevel += 1;
        this.advanceToNextRoom();
        return;
      }

      const existing = this.slots.find((s) => s?.id === chosen);
      if (existing) {
        existing.level = Math.min(3, existing.level + 1);
        this.advanceToNextRoom();
        return;
      }

      const emptyIdx = this.slots.findIndex((s) => s === null);
      if (emptyIdx !== -1) {
        this.slots[emptyIdx] = { id: chosen, level: 1, cooldown: 0 };
        this.advanceToNextRoom();
        return;
      }

      this.pendingSkill = chosen;
      this.replaceCursor = 0;
      this.navLock = true;
      this.phase = 'REPLACE';
    }
  }

  private updateReplaceScreen(input: InputState): void {
    if (Math.abs(input.moveY) < 0.3 && Math.abs(input.moveX) < 0.3) {
      this.navLock = false;
    }
    if (!this.navLock) {
      if (input.moveX > 0.5 || input.moveY > 0.5) {
        this.replaceCursor = (this.replaceCursor + 1) % 6;
        this.navLock = true;
      } else if (input.moveX < -0.5 || input.moveY < -0.5) {
        this.replaceCursor = (this.replaceCursor + 5) % 6;
        this.navLock = true;
      }
    }

    if (input.justPressed.MENU || input.justPressed.DASH) {
      this.pendingSkill = null;
      this.phase = 'REWARD';
      return;
    }

    if ((input.justPressed.START || input.justPressed.ATTACK) && this.pendingSkill) {
      this.slots[this.replaceCursor] = { id: this.pendingSkill, level: 1, cooldown: 0 };
      this.pendingSkill = null;
      this.advanceToNextRoom();
    }
  }

  private clampToRoom(obj: { x: number; y: number }, half: number): void {
    obj.x = Math.max(ROOM_MARGIN_X + half, Math.min(INTERNAL_WIDTH - ROOM_MARGIN_X - half, obj.x));
    obj.y = Math.max(ROOM_MARGIN_TOP + half, Math.min(INTERNAL_HEIGHT - ROOM_MARGIN_BOTTOM - half, obj.y));
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.imageSmoothingEnabled = false;
    const theme = this.currentTheme;

    ctx.drawImage(this.getRoomBg(), 0, 0);

    // マグマ床（ボス部屋）
    this.renderLavaZones(ctx);

    // エリア系エフェクト
    this.renderAreaEffects(ctx);

    // 石の柱（遮蔽物）
    this.renderPillars(ctx, theme);

    // 残像
    for (const a of this.afterImages) {
      const alpha = a.life / a.maxLife;
      ctx.fillStyle = `rgba(142, 236, 245, ${alpha * 0.6})`;
      ctx.fillRect(Math.round(a.x - 6), Math.round(a.y - 6), 12, 12);
    }

    // トロールの攻撃予兆リング（内側が外枠に満ちたら発動）
    for (const e of this.enemies) {
      if (e.kind !== 'BOSS_TROLL' || e.meleeState !== 'WINDUP') continue;
      const slamR = this.trollSlamRadius;
      const windupMax = this.trollWindupDuration;
      const progress = Math.max(0, Math.min(1, 1 - e.meleeTimer / windupMax));

      ctx.fillStyle = `rgba(255, 89, 94, ${0.14 + progress * 0.2})`;
      ctx.beginPath();
      ctx.arc(Math.round(e.x), Math.round(e.y), slamR, 0, Math.PI * 2);
      ctx.fill();

      // 外枠
      ctx.strokeStyle = progress > 0.8 ? '#ffd43b' : '#ff595e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(Math.round(e.x), Math.round(e.y), slamR, 0, Math.PI * 2);
      ctx.stroke();

      // 広がるタイミングゲージ
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(Math.round(e.x), Math.round(e.y), slamR * progress, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
    }

    // トロールの叩きつけ衝撃波
    for (const ts of this.trollSlams) {
      const t = Math.max(0, ts.life / ts.maxLife);
      ctx.fillStyle = `rgba(255, 146, 43, ${0.45 * t})`;
      ctx.beginPath();
      ctx.arc(Math.round(ts.x), Math.round(ts.y), ts.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = t > 0.5 ? '#ffffff' : '#ffd43b';
      ctx.lineWidth = Math.max(1, 4 * t);
      ctx.beginPath();
      ctx.arc(Math.round(ts.x), Math.round(ts.y), ts.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
    }

    // 敵描画
    for (const e of this.enemies) this.drawEnemy(ctx, e);

    // 敵の近接斬撃描画
    for (const es of this.enemySlashes) {
      const t = es.life / es.maxLife;
      const arcR = 12 * es.scale;
      ctx.save();
      ctx.translate(Math.round(es.x), Math.round(es.y));
      ctx.rotate(es.angle);

      // 外側の赤い斬撃
      ctx.strokeStyle = '#ff595e';
      ctx.lineWidth = Math.max(2, 6 * t * es.scale);
      ctx.beginPath();
      ctx.arc(-5 * es.scale, 0, arcR, -1.0, 1.0);
      ctx.stroke();

      // 内側の白い閃光
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1, 2.5 * t * es.scale);
      ctx.beginPath();
      ctx.arc(-3 * es.scale, 0, arcR, -0.8, 0.8);
      ctx.stroke();

      ctx.lineWidth = 1;
      ctx.restore();
    }

    // プレイヤー描画
    const shouldBlinkHide =
      this.hurtInvincibleTimer > 0 && Math.floor(this.hurtInvincibleTimer * 16) % 2 === 0;
    if (!shouldBlinkHide) {
      this.drawPlayer(ctx, Math.round(this.x), Math.round(this.y));
    }

    // バリア描画
    if (this.barrierTimer > 0) {
      const faceAngle = Math.atan2(this.dirY, this.dirX);
      const halfArc = this.barrierHalfArc;
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      if (this.barrierLevel >= 3) {
        ctx.arc(Math.round(this.x), Math.round(this.y), 13, 0, Math.PI * 2);
      } else {
        ctx.arc(
          Math.round(this.x),
          Math.round(this.y),
          13,
          faceAngle - halfArc,
          faceAngle + halfArc
        );
      }
      ctx.stroke();
      ctx.lineWidth = 1;
    }

    // ビーム描画
    for (const b of this.beamEffects) {
      const t = Math.max(0, b.life / b.maxLife);
      const outerW = Math.max(2, b.width * 2.2 * t);
      const midW = Math.max(1.5, b.width * 1.4 * t);
      const coreW = Math.max(1, b.width * 0.75 * t);

      // 外光
      ctx.strokeStyle = 'rgba(255, 89, 94, 0.7)';
      ctx.lineWidth = outerW;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x + b.dx * b.length, b.y + b.dy * b.length);
      ctx.stroke();

      // 中間
      ctx.strokeStyle = '#ff9f1c';
      ctx.lineWidth = midW;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x + b.dx * b.length, b.y + b.dy * b.length);
      ctx.stroke();

      // 芯（白）
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = coreW;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x + b.dx * b.length, b.y + b.dy * b.length);
      ctx.stroke();
      ctx.lineWidth = 1;

      // 発射口フラッシュ
      const mSize = Math.round(outerW + 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(b.x - mSize / 2), Math.round(b.y - mSize / 2), mSize, mSize);
    }

    // プレイヤー斬撃
    for (const s of this.slashes) {
      const t = s.life / s.maxLife;
      const arcR = 14 + Math.min(8, (this.atkLevel - 1) * 2);
      ctx.save();
      ctx.translate(Math.round(s.x), Math.round(s.y));
      ctx.rotate(s.angle);
      // 斬撃の外側（金）
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = Math.max(2, 6 * t);
      ctx.beginPath();
      ctx.arc(-6, 0, arcR, -1.05, 1.05);
      ctx.stroke();
      // 刃先の白い閃光
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1, 2.5 * t);
      ctx.beginPath();
      ctx.arc(-4, 0, arcR, -0.85, 0.85);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.restore();
    }

    // 弾
    const bulletPulse = Math.floor(this.animTimer * 16) % 2 === 0;
    for (const b of this.bullets) {
      const bx = Math.round(b.x);
      const by = Math.round(b.y);
      const r = Math.max(2, Math.round(b.radius));

      if (b.fromPlayer) {
        if (b.homing) {
          // 自機ホーミング弾：青いオーブ＋白芯
          ctx.fillStyle = '#1e3a8a';
          ctx.fillRect(bx - r, by - r, r * 2, r * 2);
          ctx.fillStyle = b.color;
          ctx.fillRect(bx - r + 1, by - r, (r - 1) * 2, r * 2);
          ctx.fillRect(bx - r, by - r + 1, r * 2, (r - 1) * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(bx - 1, by - 1, 2, 2);
        } else {
          // 自機3-WAY：進行方向を向いた細長い矢弾
          const ang = Math.atan2(b.vy, b.vx);
          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(ang);
          ctx.fillStyle = b.color;
          ctx.fillRect(-5, -2, 8, 4);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-1, -1, 4, 2);
          ctx.restore();
        }
      } else if (b.homing) {
        // 敵の追尾弾：黒縁＋オレンジ点滅＋十字トゲ
        ctx.fillStyle = '#141622';
        ctx.fillRect(bx - r - 1, by - r - 1, (r + 1) * 2, (r + 1) * 2);
        ctx.fillStyle = bulletPulse ? '#ff922b' : '#ff595e';
        ctx.fillRect(bx - r, by - r, r * 2, r * 2);
        ctx.fillStyle = '#ffd43b';
        ctx.fillRect(bx - r - 1, by - 1, (r + 1) * 2, 2);
        ctx.fillRect(bx - 1, by - r - 1, 2, (r + 1) * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(bx - 1, by - 1, 2, 2);
      } else {
        // 敵の通常弾：軽量なドット円（arcを使わずfillRectで高速描画）
        ctx.fillStyle = '#141622';
        ctx.fillRect(bx - r - 1, by - r, (r + 1) * 2, r * 2);
        ctx.fillRect(bx - r, by - r - 1, r * 2, (r + 1) * 2);
        ctx.fillStyle = b.color;
        ctx.fillRect(bx - r, by - r + 1, r * 2, (r - 1) * 2);
        ctx.fillRect(bx - r + 1, by - r, (r - 1) * 2, r * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(bx - 1, by - 1, 2, 2);
      }
    }

    // 上部ステータス
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '8px monospace';
    const queueText = this.spawnQueue.length > 0 ? `+${this.spawnQueue.length}` : '';
    const pwrText = this.skillPowerLevel > 0 ? ` P:${this.skillPowerLevel}` : '';
    ctx.fillText(
      `L${this.loop} R${this.room}/${MAX_ROOMS} E:${this.enemies.length}${queueText} A:${this.atkLevel}${pwrText}`,
      24,
      14
    );

    if (this.devMode) {
      ctx.fillStyle = '#ffd166';
      ctx.fillText('DEV HP:INF', INTERNAL_WIDTH - 104, 14);
    } else {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText('HP', INTERNAL_WIDTH - 116, 14);
      for (let i = 0; i < this.maxHp; i++) {
        ctx.fillStyle = i < this.hp ? '#e63946' : '#2d3250';
        ctx.fillRect(INTERNAL_WIDTH - 100 + i * 12, 7, 9, 7);
      }
    }

    this.drawButtonHud(ctx);

    if (this.phase === 'CLEAR_WAIT') {
      ctx.textAlign = 'center';
      ctx.fillStyle = this.justBeatBoss ? '#ffd166' : '#8eecf5';
      ctx.font = 'bold 16px monospace';
      ctx.fillText(
        this.justBeatBoss ? 'BOSS CLEAR!' : 'ROOM CLEAR!',
        INTERNAL_WIDTH / 2,
        INTERNAL_HEIGHT / 2 - 8
      );
      ctx.textAlign = 'left';
    }

    if (this.phase === 'TITLE') this.drawTitleOverlay(ctx);
    if (this.phase === 'REWARD') this.drawRewardOverlay(ctx);
    if (this.phase === 'REPLACE') this.drawReplaceOverlay(ctx);
    if (this.phase === 'GAME_OVER') this.drawGameOverOverlay(ctx);
  }

  private renderLavaZones(ctx: CanvasRenderingContext2D): void {
    const pulse = Math.floor(this.animTimer * 4) % 2 === 0;
    for (const l of this.lavaZones) {
      ctx.fillStyle = pulse ? '#d9480f' : '#c92a2a';
      ctx.fillRect(l.x, l.y, l.w, l.h);
      ctx.strokeStyle = '#ff922b';
      ctx.strokeRect(l.x + 0.5, l.y + 0.5, l.w - 1, l.h - 1);
      // 溶岩の泡っぽいハイライト
      ctx.fillStyle = '#ffd43b';
      for (let by = l.y + 8; by < l.y + l.h - 4; by += 14) {
        const bx = l.x + 6 + ((by * 7 + (pulse ? 8 : 0)) % Math.max(8, l.w - 12));
        ctx.fillRect(bx, by, 4, 2);
      }
    }
  }

  private renderPillars(ctx: CanvasRenderingContext2D, theme: RoomTheme): void {
    for (const p of this.pillars) {
      const topH = Math.max(6, p.h - 8);

      // 地面の影
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.fillRect(p.x + 2, p.y + 4, p.w, p.h);

      // 側面（縦溝のある石柱）
      ctx.fillStyle = theme.pillarSide;
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      for (let sx = p.x + 4; sx < p.x + p.w - 2; sx += 6) {
        ctx.fillRect(sx, p.y + topH, 2, p.h - topH - 1);
      }

      // 上面
      ctx.fillStyle = theme.pillarTop;
      ctx.fillRect(p.x, p.y, p.w, topH);
      // 上面の中央に段差模様
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(p.x + 1, p.y + 1, p.w - 2, 1);
      ctx.fillRect(p.x + 1, p.y + 1, 1, topH - 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
      ctx.fillRect(p.x + 4, p.y + 4, Math.max(2, p.w - 8), Math.max(2, topH - 8));

      // 外枠
      ctx.strokeStyle = '#141622';
      ctx.strokeRect(p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1);
    }
  }

  private renderAreaEffects(ctx: CanvasRenderingContext2D): void {
    for (const a of this.areaEffects) {
      const ax = Math.round(a.x);
      const ay = Math.round(a.y);
      const t = Math.max(0, a.life / a.maxLife); // 1 -> 0
      const progress = 1 - t; // 0 -> 1

      if (a.kind === 'SHOCKWAVE') {
        // 薄い内側の広がり
        ctx.fillStyle = `rgba(142, 236, 245, ${0.18 * t})`;
        ctx.beginPath();
        ctx.arc(ax, ay, a.radius, 0, Math.PI * 2);
        ctx.fill();

        // 外側の太いリング
        ctx.strokeStyle = '#8eecf5';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ax, ay, a.radius, 0, Math.PI * 2);
        ctx.stroke();

        // 内側の白い鋭いリング
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(ax, ay, Math.max(2, a.radius - 4), 0, Math.PI * 2);
        ctx.stroke();

        // 8方向の火花ドット
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 8; i++) {
          const ang = (i * Math.PI) / 4 + progress * 0.4;
          const sx = Math.round(ax + Math.cos(ang) * (a.radius + 2));
          const sy = Math.round(ay + Math.sin(ang) * (a.radius + 2));
          ctx.fillRect(sx - 1, sy - 1, 2, 2);
        }
      } else if (a.kind === 'SPIN') {
        // 回転する斬撃アーク（2枚刃）
        const rot = progress * Math.PI * 2.5;
        ctx.strokeStyle = 'rgba(255, 209, 102, 0.35)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(ax, ay, a.radius - 3, 0, Math.PI * 2);
        ctx.stroke();

        for (let k = 0; k < 2; k++) {
          const startAng = rot + k * Math.PI;
          const endAng = startAng + Math.PI * 0.72;
          ctx.strokeStyle = '#ffd166';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(ax, ay, a.radius, startAng, endAng);
          ctx.stroke();

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(ax, ay, a.radius + 1, endAng - 0.55, endAng);
          ctx.stroke();
        }
        ctx.lineWidth = 1;
      } else if (a.kind === 'BOMB_WAIT') {
        const blink = Math.floor(a.life * (a.life < 0.35 ? 20 : 10)) % 2 === 0;

        // 爆発予定範囲（破線風の点リング）
        ctx.strokeStyle = blink ? 'rgba(255, 89, 94, 0.85)' : 'rgba(255, 89, 94, 0.35)';
        ctx.lineWidth = 1;
        const segments = 16;
        for (let i = 0; i < segments; i += 2) {
          const s0 = (i / segments) * Math.PI * 2 + this.animTimer;
          const s1 = ((i + 1) / segments) * Math.PI * 2 + this.animTimer;
          ctx.beginPath();
          ctx.arc(ax, ay, a.maxRadius, s0, s1);
          ctx.stroke();
        }

        // ドット絵爆弾本体
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(ax - 5, ay + 4, 10, 3);
        ctx.fillStyle = '#181a28';
        ctx.fillRect(ax - 5, ay - 4, 10, 9);
        ctx.fillStyle = blink ? '#ff595e' : '#4a4e69';
        ctx.fillRect(ax - 4, ay - 3, 8, 7);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ax - 3, ay - 2, 2, 2); // ツヤ

        // 口金と導火線の火花
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(ax - 2, ay - 6, 4, 2);
        ctx.fillStyle = blink ? '#ffd43b' : '#ff922b';
        const sparkX = ax + (blink ? 2 : -1);
        ctx.fillRect(sparkX, ay - 9, 3, 3);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sparkX + 1, ay - 8, 1, 1);
      } else if (a.kind === 'EXPLOSION') {
        const r = Math.round(a.radius * (0.7 + 0.35 * progress));
        // 外層（赤橙）
        ctx.fillStyle = `rgba(255, 89, 94, ${0.85 * t})`;
        ctx.beginPath();
        ctx.arc(ax, ay, r, 0, Math.PI * 2);
        ctx.fill();
        // 中層（オレンジ）
        ctx.fillStyle = `rgba(255, 159, 28, ${0.9 * t})`;
        ctx.beginPath();
        ctx.arc(ax, ay, Math.round(r * 0.72), 0, Math.PI * 2);
        ctx.fill();
        // 内層（黄〜白フラッシュ）
        ctx.fillStyle = t > 0.55 ? '#ffffff' : '#ffd43b';
        ctx.beginPath();
        ctx.arc(ax, ay, Math.round(r * 0.42), 0, Math.PI * 2);
        ctx.fill();

        // 飛び散る破片
        ctx.fillStyle = '#ffd43b';
        for (let i = 0; i < 6; i++) {
          const ang = (i * Math.PI) / 3 + 0.2;
          const dist = Math.round(a.radius * (0.4 + 0.7 * progress));
          ctx.fillRect(
            Math.round(ax + Math.cos(ang) * dist) - 2,
            Math.round(ay + Math.sin(ang) * dist) - 2,
            3,
            3
          );
        }
      } else if (a.kind === 'THUNDER') {
        const pulse = Math.floor(this.animTimer * 12) % 2 === 0;
        // 薄い紫のフィールド
        ctx.fillStyle = pulse ? 'rgba(168, 85, 247, 0.22)' : 'rgba(168, 85, 247, 0.12)';
        ctx.beginPath();
        ctx.arc(ax, ay, a.radius, 0, Math.PI * 2);
        ctx.fill();

        // 外枠（回転する破線リング）
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 2;
        const segs = 12;
        for (let i = 0; i < segs; i += 2) {
          const s0 = (i / segs) * Math.PI * 2 + this.animTimer * 1.8;
          const s1 = ((i + 1) / segs) * Math.PI * 2 + this.animTimer * 1.8;
          ctx.beginPath();
          ctx.arc(ax, ay, a.radius, s0, s1);
          ctx.stroke();
        }
        // 内枠の細いリング
        ctx.strokeStyle = 'rgba(233, 213, 255, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(ax, ay, Math.max(4, a.radius * 0.58), 0, Math.PI * 2);
        ctx.stroke();

        // 上から落ちる縦の落雷（ドット段差）
        const phase = Math.floor(this.animTimer * 10);
        const strikeOn = phase % 3 === 0 || phase % 5 === 0;
        if (strikeOn) {
          const offsetX = ((phase * 17) % Math.max(8, Math.round(a.radius))) - Math.round(a.radius / 2);
          const offsetY = ((phase * 11) % Math.max(8, Math.round(a.radius * 0.6))) - Math.round(a.radius * 0.3);
          const lx = ax + offsetX;
          const ly = ay + offsetY;

          // 着弾点のリング
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(lx - 4, ly - 1, 8, 2);
          ctx.strokeStyle = '#e9d5ff';
          ctx.beginPath();
          ctx.arc(lx, ly, 6, 0, Math.PI * 2);
          ctx.stroke();

          // 縦に落ちる太い稲妻（黄〜白の段差）
          for (let sy = 0; sy < 26; sy += 4) {
            const zig = (Math.floor(sy / 4) % 2 === 0 ? -1 : 1) * 2;
            const by = ly - sy - 4;
            ctx.fillStyle = '#c084fc';
            ctx.fillRect(lx + zig - 2, by, 4, 4);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(lx + zig - 1, by, 2, 4);
          }
        }

        // 外周の小さな火花ドット（2個）
        ctx.fillStyle = '#fde047';
        for (let i = 0; i < 2; i++) {
          const ang = this.animTimer * 4 + i * Math.PI;
          const sx = Math.round(ax + Math.cos(ang) * (a.radius - 2));
          const sy = Math.round(ay + Math.sin(ang) * (a.radius - 2));
          ctx.fillRect(sx - 1, sy - 1, 2, 2);
        }
      }
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, px: number, py: number): void {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(px - 6, py + 5, 12, 4);

    const img = this.isDashInvincible ? this.sprites.playerDash : this.sprites.player.normal;
    const isMoving =
      this.lastInput !== null && (this.lastInput.moveX !== 0 || this.lastInput.moveY !== 0);
    const bobY = isMoving ? (Math.floor(this.animTimer * 10) % 2 === 0 ? -1 : 0) : 0;

    ctx.save();
    ctx.translate(px, py + bobY);
    if (this.dirX < 0) ctx.scale(-1, 1);
    ctx.drawImage(img, -8, -8, 16, 16);
    ctx.restore();
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy): void {
    const ex = Math.round(e.x);
    const ey = Math.round(e.y);
    const r = e.radius;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(ex - r + 1, ey + r - 1, r * 2 - 2, 3);

    const bobY = Math.floor(this.animTimer * 6 + e.id) % 2 === 0 ? -1 : 0;
    const faceLeft = this.x < e.x;

    let img: HTMLCanvasElement;
    let drawSize = 16;

    if (e.kind === 'BOSS_TROLL') {
      if (e.hitFlash > 0) {
        img = this.sprites.bossTroll.flash;
      } else if (e.meleeState === 'WINDUP' && Math.floor(e.meleeTimer * 12) % 2 === 0) {
        img = this.sprites.bossTrollWindup;
      } else {
        img = this.sprites.bossTroll.normal;
      }
      drawSize = 36;
    } else if (e.kind === 'BOSS') {
      img = e.hitFlash > 0 ? this.sprites.boss.flash : this.sprites.boss.normal;
      drawSize = 32;
    } else if (e.kind === 'MELEE') {
      if (e.hitFlash > 0) {
        img = this.sprites.melee.flash;
      } else if (e.meleeState === 'WINDUP' && Math.floor(e.meleeTimer * 20) % 2 === 0) {
        img = this.sprites.meleeWindup;
      } else {
        img = this.sprites.melee.normal;
      }
    } else {
      img = e.hitFlash > 0 ? this.sprites.shooter.flash : this.sprites.shooter.normal;
    }

    ctx.save();
    ctx.translate(ex, ey + bobY);
    if (faceLeft && e.kind !== 'BOSS' && e.kind !== 'BOSS_TROLL') ctx.scale(-1, 1);
    ctx.drawImage(img, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
    ctx.restore();

    const barW = r * 2 + 2;
    ctx.fillStyle = '#181a28';
    ctx.fillRect(ex - barW / 2, ey - drawSize / 2 - 4, barW, 2);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(ex - barW / 2, ey - drawSize / 2 - 4, Math.round((barW * e.hp) / e.maxHp), 2);
  }

  private drawButtonHud(ctx: CanvasRenderingContext2D): void {
    const startX = 112;
    const baseY = INTERNAL_HEIGHT - 38;
    const sizeX = 64;
    const sizeY = 14;
    const gap = 4;

    const slotsConfig: { action: ActionName; skillIdx?: number; label: string }[] = [
      { action: 'SKILL_1', skillIdx: 0, label: 'U' },
      { action: 'SKILL_2', skillIdx: 1, label: 'I' },
      { action: 'SKILL_3', skillIdx: 2, label: 'O' },
      { action: 'SKILL_4', skillIdx: 3, label: 'P' },
      { action: 'ATTACK', label: 'ATK(J)' },
      { action: 'DASH', label: 'DSH(K)' },
      { action: 'SKILL_5', skillIdx: 4, label: 'L' },
      { action: 'SKILL_6', skillIdx: 5, label: ';' },
    ];

    slotsConfig.forEach((slot, i) => {
      const row = i < 4 ? 0 : 1;
      const col = i % 4;
      const x = startX + col * (sizeX + gap);
      const y = baseY + row * (sizeY + gap);
      const active = this.lastInput?.held[slot.action] ?? false;

      if (slot.skillIdx === undefined) {
        ctx.fillStyle = active ? '#ffd166' : '#2d3250';
        ctx.fillRect(x, y, sizeX, sizeY);
        ctx.strokeStyle = '#8eecf5';
        ctx.strokeRect(x + 0.5, y + 0.5, sizeX - 1, sizeY - 1);
        ctx.fillStyle = active ? '#181a28' : '#f4f1de';
        ctx.font = '8px monospace';
        ctx.fillText(slot.label, x + 6, y + 10);
        return;
      }

      const eq = this.slots[slot.skillIdx];
      ctx.fillStyle = active ? '#ffd166' : eq ? '#2b304d' : '#1b1e2e';
      ctx.fillRect(x, y, sizeX, sizeY);

      if (eq) {
        const def = SKILL_DEFS[eq.id];
        const maxCd = getSkillCooldown(eq.id, eq.level);
        if (eq.cooldown > 0) {
          const ratio = eq.cooldown / maxCd;
          ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
          ctx.fillRect(x, y, Math.round(sizeX * ratio), sizeY);
        }
        ctx.strokeStyle = eq.cooldown <= 0 ? def.color : '#4a4e69';
        ctx.strokeRect(x + 0.5, y + 0.5, sizeX - 1, sizeY - 1);
        ctx.fillStyle = active ? '#181a28' : '#f4f1de';
        ctx.font = '8px monospace';
        ctx.fillText(`${def.shortLabel}L${eq.level}(${slot.label})`, x + 3, y + 10);
      } else {
        ctx.strokeStyle = '#3a3e58';
        ctx.strokeRect(x + 0.5, y + 0.5, sizeX - 1, sizeY - 1);
        ctx.fillStyle = '#5c627e';
        ctx.font = '8px monospace';
        ctx.fillText(`-- (${slot.label})`, x + 6, y + 10);
      }
    });

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '8px monospace';
    ctx.fillText('DASH CD', 24, baseY + 10);
    ctx.fillStyle = '#1f2235';
    ctx.fillRect(24, baseY + 14, 70, 6);
    const ratio = 1 - this.dashCooldown / this.dashCooldownDuration;
    ctx.fillStyle = ratio >= 1 ? '#8eecf5' : '#e07a5f';
    ctx.fillRect(24, baseY + 14, Math.round(70 * ratio), 6);
  }

  private drawTitleOverlay(ctx: CanvasRenderingContext2D): void {
    // 地上＋ダンジョン入口の背景
    ctx.drawImage(this.titleBg, 0, 0);

    // 入口の前に勇者を立たせる
    ctx.save();
    ctx.translate(INTERNAL_WIDTH / 2, 178);
    ctx.drawImage(this.sprites.player.normal, -12, -12, 24, 24);
    ctx.restore();

    // 文字が見やすいように上部と下部だけうっすら暗くする
    ctx.fillStyle = 'rgba(16, 16, 24, 0.35)';
    ctx.fillRect(0, 0, INTERNAL_WIDTH, 110);
    ctx.fillRect(0, 178, INTERNAL_WIDTH, 62);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '8px monospace';
    ctx.fillText('— 8-BUTTON ROGUELIKE —', INTERNAL_WIDTH / 2, 34);

    ctx.font = 'bold 26px monospace';
    ctx.fillStyle = '#181a28';
    ctx.fillText('SKILL DUNGEON', INTERNAL_WIDTH / 2 + 2, 68 + 2);
    ctx.fillStyle = '#ffd166';
    ctx.fillText('SKILL DUNGEON', INTERNAL_WIDTH / 2, 68);

    if (this.devMode) {
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 8px monospace';
      ctx.fillText('[ DEV MODE ON ]', INTERNAL_WIDTH / 2, 86);
    }

    if (Math.floor(this.titleTimer * 2.2) % 2 === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 10px monospace';
      ctx.fillText('PRESS START / ENTER', INTERNAL_WIDTH / 2, 194);
    }

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '7px monospace';
    ctx.fillText('STICK/WASD: MOVE   [R-MINI/ENTER]: START', INTERNAL_WIDTH / 2, 208);
    ctx.fillText('TOP 4 (U/I/O/P): SKILL 1-4', INTERNAL_WIDTH / 2, 218);
    ctx.fillText('BOT 4 (J/K/L/;): ATK / DASH / SKILL 5-6', INTERNAL_WIDTH / 2, 228);
    ctx.fillStyle = '#ffd166';
    ctx.fillText('[L-MINI HOLD]: SHUTDOWN', INTERNAL_WIDTH / 2, 237);
    ctx.textAlign = 'left';
  }

  private drawRewardOverlay(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = 'rgba(16, 16, 24, 0.85)';
    ctx.fillRect(0, 0, INTERNAL_WIDTH, INTERNAL_HEIGHT);

    ctx.textAlign = 'center';
    ctx.fillStyle = this.justBeatBoss ? '#ffd166' : '#8eecf5';
    ctx.font = 'bold 11px monospace';
    const header = this.justBeatBoss
      ? `BOSS CLEAR! HP FULL -> LOOP ${this.loop + 1}`
      : `ROOM ${this.room} CLEAR! PICK A REWARD`;
    ctx.fillText(header, INTERNAL_WIDTH / 2, 34);

    this.rewardChoices.forEach((id, i) => {
      const selected = i === this.rewardCursor;
      const boxY = 54 + i * 44;

      if (id === 'ATK_UP' || id === 'SKILL_PWR_UP') {
        const isAtk = id === 'ATK_UP';
        const color = isAtk ? '#fb7185' : '#38bdf8';
        ctx.fillStyle = selected ? '#32385a' : '#20243a';
        ctx.fillRect(66, boxY, INTERNAL_WIDTH - 132, 36);
        ctx.strokeStyle = selected ? '#ffd166' : color;
        ctx.strokeRect(66.5, boxY + 0.5, INTERNAL_WIDTH - 133, 35);

        ctx.textAlign = 'left';
        ctx.fillStyle = color;
        ctx.font = 'bold 9px monospace';
        const title = isAtk
          ? `ATTACK UP [LV ${this.atkLevel} -> ${this.atkLevel + 1}]`
          : `SKILL PWR UP [+${(this.skillPowerLevel + 1) * 20}%]`;
        const desc = isAtk
          ? 'NORMAL ATK DMG + RANGE + SPEED'
          : 'ALL SKILL DAMAGE UP (GLOBAL)';
        ctx.fillText(title, 78, boxY + 15);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '8px monospace';
        ctx.fillText(desc, 78, boxY + 28);
        return;
      }

      const def = SKILL_DEFS[id];
      const existing = this.slots.find((s) => s?.id === id);

      ctx.fillStyle = selected ? '#32385a' : '#20243a';
      ctx.fillRect(66, boxY, INTERNAL_WIDTH - 132, 36);
      ctx.strokeStyle = selected ? '#ffd166' : def.color;
      ctx.strokeRect(66.5, boxY + 0.5, INTERNAL_WIDTH - 133, 35);

      ctx.textAlign = 'left';
      ctx.fillStyle = def.color;
      ctx.font = 'bold 9px monospace';
      const tag = existing ? ` [LV UP -> ${existing.level + 1}]` : ' [NEW]';
      ctx.fillText(`${def.name}${tag}`, 78, boxY + 15);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '8px monospace';
      ctx.fillText(`${def.desc}  CD:${def.baseCooldown.toFixed(1)}s`, 78, boxY + 28);
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '8px monospace';
    ctx.fillText('W/S: SELECT   ENTER/J: CONFIRM', INTERNAL_WIDTH / 2, INTERNAL_HEIGHT - 16);
    ctx.textAlign = 'left';
  }

  private drawReplaceOverlay(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = 'rgba(16, 16, 24, 0.88)';
    ctx.fillRect(0, 0, INTERNAL_WIDTH, INTERNAL_HEIGHT);

    const newDef = this.pendingSkill ? SKILL_DEFS[this.pendingSkill] : null;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(`REPLACE SLOT WITH ${newDef?.name ?? ''}`, INTERNAL_WIDTH / 2, 40);

    SKILL_SLOT_ACTIONS.forEach((action, idx) => {
      const eq = this.slots[idx];
      const def = eq ? SKILL_DEFS[eq.id] : null;
      const selected = idx === this.replaceCursor;
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bx = 54 + col * 150;
      const by = 64 + row * 40;

      ctx.fillStyle = selected ? '#3b426b' : '#20243a';
      ctx.fillRect(bx, by, 140, 30);
      ctx.strokeStyle = selected ? '#ffd166' : def?.color ?? '#4a4e69';
      ctx.strokeRect(bx + 0.5, by + 0.5, 139, 29);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#f4f1de';
      ctx.font = '8px monospace';
      ctx.fillText(`${SKILL_SLOT_LABELS[action]}: ${def ? `${def.shortLabel} Lv${eq?.level}` : '--'}`, bx + 8, by + 19);
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '8px monospace';
    ctx.fillText('WASD: SLOT  ENTER/J: SWAP  ESC/K: BACK', INTERNAL_WIDTH / 2, INTERNAL_HEIGHT - 16);
    ctx.textAlign = 'left';
  }

  private drawGameOverOverlay(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = 'rgba(16, 16, 24, 0.78)';
    ctx.fillRect(0, 0, INTERNAL_WIDTH, INTERNAL_HEIGHT);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff595e';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('GAME OVER', INTERNAL_WIDTH / 2, INTERNAL_HEIGHT / 2 - 14);

    ctx.fillStyle = '#ffd166';
    ctx.font = '9px monospace';
    ctx.fillText(`REACHED LOOP ${this.loop} - ROOM ${this.room}`, INTERNAL_WIDTH / 2, INTERNAL_HEIGHT / 2 + 4);

    ctx.fillStyle = '#f4f1de';
    ctx.font = '8px monospace';
    ctx.fillText('PRESS ENTER / START TO RETRY', INTERNAL_WIDTH / 2, INTERNAL_HEIGHT / 2 + 22);
    ctx.textAlign = 'left';
  }
}