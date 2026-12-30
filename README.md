# Arcade Roguelike

ブラウザで遊べる、見下ろし型のアクションローグライクです。PCのキーボードのほか、**自作アーケードコントローラーとRaspberry Piをつないだ実機**でも遊べます。

![ゲーム画面]<img width="957" height="577" alt="スクリーンショット 2026-12-30 123709" src="https://github.com/user-attachments/assets/18317b9b-022b-4440-9841-79b8887e4451" />

<img width="962" height="570" alt="スクリーンショット 2026-12-30 123722" src="https://github.com/user-attachments/assets/7b988417-f9e8-43c1-bfcb-eb5dfd50bdd3" />

## ゲーム内容

- 1ループは7部屋で、7部屋目はボス戦（2種類のボスがループごとに交互に登場）
- 部屋をクリアすると、3つの報酬から1つを選んで強化
- スキルは8種類。最大6枠に装備でき、同じスキルを選ぶとレベルアップ（最大Lv3）
- ダッシュには無敵時間があり、敵の攻撃やボス部屋のマグマ床を抜けられる
- ボスを倒すとHPが全回復し、敵が強くなった次のループへ

| スキル | 効果 |
| --- | --- |
| SHOCKWAVE | 敵弾を消して敵を押し返す |
| SPIN SLASH | 周囲360度の高威力斬撃 |
| PIERCE BEAM | 直線の貫通ビーム |
| 3-WAY SHOT | 3方向に弾を発射 |
| TIME BOMB | 時間差で爆発 |
| THUNDER ZONE | 継続ダメージを与えるエリアを設置 |
| HOMING ORB | 敵を自動追尾する弾 |
| BARRIER | 正面からの攻撃を防ぐ（レベルで範囲が拡大） |

## 操作方法

| 操作 | キーボード / アケコン |
| --- | --- |
| 移動 | WASD・矢印キー / レバー |
| 通常攻撃・決定 | J |
| ダッシュ・戻る | K |
| スキル1〜4 | U / I / O / P（上段4ボタン） |
| スキル5・6 | L / ; （下段の右2ボタン） |
| スタート・決定 | Enter（右の小ボタン） |
| メニュー（スキル入れ替えのキャンセル） | Esc |

ブラウザが認識するゲームパッドにも、Gamepad APIで対応しています。

## PCで遊ぶ

Node.js（20.19以上、または22.12以上）が必要です。

```bash
git clone https://github.com/Taiga-Y9/arcade-roguelike.git
cd arcade-roguelike
npm install
npm run dev
```

表示されたURLをブラウザで開いてください。

## 使用技術

TypeScript / Vite / Canvas 2D API（ゲームエンジン不使用）

---

## 自作アーケード実機

![実機の写真]<img width="3000" height="2250" alt="無題267_20261230123550" src="https://github.com/user-attachments/assets/12429659-a8b7-473b-829b-8b3c92728b4e" />

### 構成

| 項目 | 内容 |
| --- | --- |
| ボード | Raspberry Pi Zero WH（シングルコアCPU、メモリ約427MiB） |
| 表示 | Xorg + openbox（`rc.xml`で全画面化） + surf（WebKitベースの軽量ブラウザ） |
| 配信 | ローカルHTTPサーバー（`/home/pi/skill-dungeon/`）をsystemdで自動起動 |
| 操作 | レバー + メイン8ボタン + ユーティリティ用の小ボタン |
| 入力変換 | `joy2key.py`（evdev + UInput）でUSBコントローラー入力を仮想キーボード入力に変換（systemdで自動起動） |

![配線の様子]<img width="4032" height="3024" alt="IMG_9031" src="https://github.com/user-attachments/assets/89745e4c-3166-4a28-b81f-f21012851747" />

### デプロイ

`dist/`はGit管理外のため、PCでビルドしてラズパイへ転送します。

```bash
npm run build
scp -r dist/* pi@<ラズパイのアドレス>:/home/pi/skill-dungeon/
```

## 苦労した点

### 1. 実機で動作が重い

内部解像度を400×240に抑え、スプライトと背景をオフスクリーンCanvasにキャッシュしていても、実機では動作に少しラグがありました。そこで次の軽量化を行いました。

- `getContext('2d', { alpha: false })`で透過合成の負荷を削減
- 敵の通常弾の描画を`arc()`から`fillRect()`のドット円に変更
- `/boot/firmware/config.txt`に`hdmi_group=2`と`hdmi_mode=4`を設定し、HDMI出力を640×480に変更

それでも改善しなかったため`top`で調査すると、メモリには余裕がある（空き約265MiB、スワップ未使用）一方、CPUのアイドル率は0.0%でした。`WebKitWebProcess`（30%）、`surf`（25%）、`Xorg`（10%）だけで65%以上を占めていました。

このことから、主なボトルネックはゲームのコードよりも、**シングルコアCPUでのWebKitのソフトウェア描画と画面の拡大転送**だと判断しました。

### 2. 修正が実機に反映されない

`scp`は上書きコピーなので、ビルドのたびに名前が変わる古いJSファイル（`index-*.js`）が`assets/`に残っていました。さらにsurfがキャッシュされた古いJSを読み続け、操作説明や軽量化の修正が反映されませんでした。

古いJSを削除し、openboxの`autostart`に書いた起動URLへクエリ（`?v=2`）を付けることで解決しました。

## 現状と今後の課題

自動起動、全画面表示、アケコン操作に合わせたタイトル画面まで完成しています。実機の描画速度は今後の課題です。