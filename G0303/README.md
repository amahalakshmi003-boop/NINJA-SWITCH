# G0303 — NINJA SWITCH

Single-screen 2D action game built with HTML5 `<canvas>` and vanilla JavaScript.

## Level 1 Verification Log

> **Environment Note:** Automated browser/DevTools execution (`chrome_devtools` MCP) is unavailable in this environment; the sequence below documents the exact implemented state transitions and expected observed results from `index.html`, `style.css`, and `game.js`.

| Step | Input | Observed / Expected Result |
| :--- | :--- | :--- |
| **1. Fresh Load & Start** | Open `G0303/index.html` and click **START MISSION** (`#start-btn`) | Start overlay hides; `state = "playing"`; HUD shows `HP: 100`, `STANCE: KATANA (MELEE)`, `GOAL: 0/2`, `WAVE: 1`, `TIME: 0.0s`, `SCORE: 0`. First hint banner displays: `"STEP 1: Hit Iron Ronin with KATANA (Left-Click)"`. Step 2 **Volt Tengu** is dimmed (`state: "inactive"`). |
| **2. Incorrect Action** | Press `Q` (switch to `SHURIKEN (RANGED)`) and `Left-Click` / `J` at **Iron Ronin** | Shuriken hits Iron Ronin (`r: 20`) and is deflected: yellow sparks spawn, floating text `"BLOCKED! USE MELEE"` appears, and Iron Ronin takes `0` damage. |
| **3. Restart (`R` / `RETRY`)** | Press `R` or click **RETRY** (`#retry-btn`) | `startGame()` → `resetGame()` restores `player` to `(140, 270)` in `KATANA (MELEE)` stance, `GOAL: 0/2`, `TIME: 0.0s`, `SCORE: 0`, Step 1 Iron Ronin `"active"` at `(430, 270)`, and Step 2 Volt Tengu `"inactive"` at `(780, 270)`. |
| **4. Complete Winning Sequence** | Move within `94px` (`reach 74 + r 20`) of Iron Ronin, press `J` / `Left-Click` to defeat it; then press `Q` / `Right-Click` to switch to `SHURIKEN (RANGED)` and shoot **Volt Tengu** | Defeating Iron Ronin awards `+120` score, updates `GOAL: 1/2`, activates Volt Tengu, and updates hint to `"STEP 2: Press Q for SHURIKEN & shoot Volt Tengu"`. Defeating Volt Tengu awards `+130` score (`SCORE: 250`), updates `GOAL: 2/2`, clears `hintText`, freezes `TIME`, and shows `LEVEL 1 COMPLETE — DOJO MASTERED`. |

## Controls
- `WASD` / `Arrow Keys`: Move
- `J` / `Enter` / `Left-Click`: Attack
- `Q` / `Tab` / `Right-Click`: Switch Stance (Katana ↔ Shuriken)
- `Space`: Dash
- `R` / `RETRY`: Clean Reset
