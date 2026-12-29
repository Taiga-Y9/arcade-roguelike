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
  // Pi Zero WH 向けに 30FPS 前後で安定させたい場合は下の2行のコメントを外す
  if (now - lastTime < 30) { requestAnimationFrame(loop); return; }

  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  const state = input.poll();
  game.update(dt, state);
  game.render(ctx!);

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);