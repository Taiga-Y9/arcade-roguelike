import './style.css';
import { Game, INTERNAL_HEIGHT, INTERNAL_WIDTH } from './game';
import { InputManager } from './input';

const canvas = document.getElementById('game') as HTMLCanvasElement;
canvas.width = INTERNAL_WIDTH;
canvas.height = INTERNAL_HEIGHT;

const ctx = canvas.getContext('2d');
if (!ctx) {
  throw new Error('2D context の取得に失敗しました');
}

const input = new InputManager();
const game = new Game();

let lastTime = performance.now();

function loop(now: number): void {
  // タブ切り替え時などの極端なdt暴走を防ぐ（最大0.05秒）
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  const state = input.poll();
  game.update(dt, state);
  game.render(ctx!);

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);