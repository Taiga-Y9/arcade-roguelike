export type ActionName =
  | 'ATTACK'
  | 'DASH'
  | 'SKILL_1'
  | 'SKILL_2'
  | 'SKILL_3'
  | 'SKILL_4'
  | 'SKILL_5'
  | 'SKILL_6'
  | 'START'
  | 'MENU';

export interface InputState {
  moveX: number;
  moveY: number;
  held: Record<ActionName, boolean>;
  justPressed: Record<ActionName, boolean>;
  gamepadConnected: boolean;
  gamepadName: string;
}

const ALL_ACTIONS: ActionName[] = [
  'ATTACK',
  'DASH',
  'SKILL_1',
  'SKILL_2',
  'SKILL_3',
  'SKILL_4',
  'SKILL_5',
  'SKILL_6',
  'START',
  'MENU',
];

// PC用の仮想アケコン配置
// 下段4つ: J(通常), K(回避), L(スキル5), ;(スキル6)
// 上段4つ: U(スキル1), I(スキル2), O(スキル3), P(スキル4)
// 24mm2つ: Enter(START), Escape(MENU)
const KEY_MAP: Record<string, ActionName> = {
  KeyJ: 'ATTACK',
  KeyK: 'DASH',
  KeyU: 'SKILL_1',
  KeyI: 'SKILL_2',
  KeyO: 'SKILL_3',
  KeyP: 'SKILL_4',
  KeyL: 'SKILL_5',
  Semicolon: 'SKILL_6',
  Enter: 'START',
  Escape: 'MENU',
};

// アケコン到着後にボタン番号を確認してここを調整する
const GAMEPAD_BUTTON_MAP: Record<number, ActionName> = {
  0: 'ATTACK',
  1: 'DASH',
  2: 'SKILL_5',
  3: 'SKILL_6',
  4: 'SKILL_1',
  5: 'SKILL_2',
  6: 'SKILL_3',
  7: 'SKILL_4',
  8: 'MENU',
  9: 'START',
};

export class InputManager {
  private keys = new Set<string>();
  private prevHeld = this.createEmptyMap();

  constructor() {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => this.keys.clear());
  }

  private createEmptyMap(): Record<ActionName, boolean> {
    return Object.fromEntries(ALL_ACTIONS.map((a) => [a, false])) as Record<ActionName, boolean>;
  }

  public poll(): InputState {
    const held = this.createEmptyMap();
    let moveX = 0;
    let moveY = 0;

    // 1. キーボード入力
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY += 1;

    for (const [code, action] of Object.entries(KEY_MAP)) {
      if (this.keys.has(code)) held[action] = true;
    }

    // 2. Gamepad API入力（接続されている最初のコントローラー）
    const gamepads = navigator.getGamepads?.() ?? [];
    const pad = gamepads.find((g) => g !== null) ?? null;

    if (pad) {
      const deadzone = 0.25;
      const axX = pad.axes[0] ?? 0;
      const axY = pad.axes[1] ?? 0;

      if (Math.abs(axX) > deadzone) moveX += Math.sign(axX);
      if (Math.abs(axY) > deadzone) moveY += Math.sign(axY);

      // ハットスイッチ(D-pad)系ボタンを併用するアケコン基板向け
      if (pad.buttons[12]?.pressed) moveY -= 1;
      if (pad.buttons[13]?.pressed) moveY += 1;
      if (pad.buttons[14]?.pressed) moveX -= 1;
      if (pad.buttons[15]?.pressed) moveX += 1;

      for (const [indexStr, action] of Object.entries(GAMEPAD_BUTTON_MAP)) {
        const idx = Number(indexStr);
        if (pad.buttons[idx]?.pressed) {
          held[action] = true;
        }
      }
    }

    // 8方向移動の斜め速度を均一化
    moveX = Math.max(-1, Math.min(1, moveX));
    moveY = Math.max(-1, Math.min(1, moveY));
    const len = Math.hypot(moveX, moveY);
    if (len > 0) {
      moveX /= len;
      moveY /= len;
    }

    // 押された瞬間（justPressed）を計算
    const justPressed = this.createEmptyMap();
    for (const action of ALL_ACTIONS) {
      justPressed[action] = held[action] && !this.prevHeld[action];
      this.prevHeld[action] = held[action];
    }

    return {
      moveX,
      moveY,
      held,
      justPressed,
      gamepadConnected: pad !== null,
      gamepadName: pad?.id ?? 'Keyboard Mode',
    };
  }
}