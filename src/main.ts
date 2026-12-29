import './style.css';
import { Game, INTERNAL_HEIGHT, INTERNAL_WIDTH } from './game';
import { InputManager } from './input';

const canvas = document.getElementById('game') as HTMLCanvasElement;
canvas.width = INTERNAL_WIDTH;
canvas.height = INTERNAL_HEIGHT;

// alpha: false で透過合成の負荷を削減
const ctx = canvas.getContext('2d', { alpha: false });
if (!ctx) {
  throw new Error('2D context の取得に失敗しました');
}

const input = new InputManager();
const game = new Game();

let lastTime = performance.now();

function loop(now: number): void {
  // 50ms (=最大20FPS) 未満ならスキップしてCPUに余力を持たせる
  if (now - lastTime < 50) {
    requestAnimationFrame(loop);
    return;
  }

  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  const state = input.poll();
  game.update(dt, state);
  game.render(ctx!);

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);