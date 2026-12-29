import type { ActionName } from './input';

export type SkillId =
  | 'SHOCKWAVE'
  | 'SPIN_SLASH'
  | 'LASER'
  | 'THREE_WAY'
  | 'BOMB'
  | 'THUNDER_ZONE'
  | 'HOMING'
  | 'BARRIER';

export type RewardId = SkillId | 'ATK_UP' | 'SKILL_PWR_UP';

export type SkillSlotAction = Extract<
  ActionName,
  'SKILL_1' | 'SKILL_2' | 'SKILL_3' | 'SKILL_4' | 'SKILL_5' | 'SKILL_6'
>;

export const SKILL_SLOT_ACTIONS: SkillSlotAction[] = [
  'SKILL_1',
  'SKILL_2',
  'SKILL_3',
  'SKILL_4',
  'SKILL_5',
  'SKILL_6',
];

export const SKILL_SLOT_LABELS: Record<SkillSlotAction, string> = {
  SKILL_1: 'SK1(U)',
  SKILL_2: 'SK2(I)',
  SKILL_3: 'SK3(O)',
  SKILL_4: 'SK4(P)',
  SKILL_5: 'SK5(L)',
  SKILL_6: 'SK6(;)',
};

export interface SkillDef {
  id: SkillId;
  name: string;
  shortLabel: string;
  color: string;
  baseCooldown: number;
  desc: string;
}

export interface EquippedSkill {
  id: SkillId;
  level: number; // 1..3
  cooldown: number;
}

export const SKILL_DEFS: Record<SkillId, SkillDef> = {
  SHOCKWAVE: {
    id: 'SHOCKWAVE',
    name: 'SHOCKWAVE',
    shortLabel: 'WAVE',
    color: '#8eecf5',
    baseCooldown: 4.5,
    desc: 'ERASE BULLET + PUSH',
  },
  SPIN_SLASH: {
    id: 'SPIN_SLASH',
    name: 'SPIN SLASH',
    shortLabel: 'SPIN',
    color: '#ffd166',
    baseCooldown: 5.5,
    desc: 'HIGH DMG 360 SLASH',
  },
  LASER: {
    id: 'LASER',
    name: 'PIERCE BEAM',
    shortLabel: 'BEAM',
    color: '#ff9f1c',
    baseCooldown: 4.0,
    desc: 'STRAIGHT PIERCE',
  },
  THREE_WAY: {
    id: 'THREE_WAY',
    name: '3-WAY SHOT',
    shortLabel: '3WAY',
    color: '#a3e635',
    baseCooldown: 2.5,
    desc: 'SPREAD BULLETS',
  },
  BOMB: {
    id: 'BOMB',
    name: 'TIME BOMB',
    shortLabel: 'BOMB',
    color: '#ff595e',
    baseCooldown: 5.0,
    desc: 'DELAY EXPLOSION',
  },
  THUNDER_ZONE: {
    id: 'THUNDER_ZONE',
    name: 'THUNDER ZONE',
    shortLabel: 'ZAP',
    color: '#c084fc',
    baseCooldown: 6.0,
    desc: 'DOT AREA FIELD',
  },
  HOMING: {
    id: 'HOMING',
    name: 'HOMING ORB',
    shortLabel: 'HOME',
    color: '#60a5fa',
    baseCooldown: 3.0,
    desc: 'AUTO TARGET',
  },
  BARRIER: {
    id: 'BARRIER',
    name: 'BARRIER',
    shortLabel: 'SHLD',
    color: '#f8fafc',
    baseCooldown: 10.0,
    desc: 'GUARD FRONT ARC',
  },
};

export const ALL_SKILL_IDS: SkillId[] = Object.keys(SKILL_DEFS) as SkillId[];

export function getSkillCooldown(id: SkillId, level: number): number {
  const base = SKILL_DEFS[id].baseCooldown;
  return Math.max(1.2, base * (1 - (level - 1) * 0.14));
}

export function pickRandomRewards(
  count: number,
  maxLevelIds: Set<SkillId>,
  allowSkillPwrUp: boolean
): RewardId[] {
  const pool: RewardId[] = ALL_SKILL_IDS.filter((id) => !maxLevelIds.has(id));
  pool.push('ATK_UP');
  if (allowSkillPwrUp) {
    pool.push('SKILL_PWR_UP');
  }

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}