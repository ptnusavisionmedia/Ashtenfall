# Ashenfall — Oath of the Eclipse

A third-person dark fantasy duel built with Three.js and Web Audio. Face Vael, Warden of the Eclipse, through two phases in the Court of Dusk.

## Play offline

Open **[dist/Ashenfall.html](dist/Ashenfall.html)** in Edge or Chrome with WebGL 2 enabled. This single file includes the game, art, fonts and sound. Copy it to another computer to play offline. If you cloned the repository, follow [Development](#development) to generate the file.

Select **Begin Duel** and approach Vael. Your red bar shows health and your green bar shows stamina. Each attempt starts with three healing flasks. The game saves your settings and best clear time in the browser when local storage is available.

## Controls

| Action | Mouse and keyboard | Touch | Gamepad |
| --- | --- | --- | --- |
| Move | WASD | Drag on the left | Left stick |
| Sprint | Hold Shift while moving | Drag past the stick’s rim until it glows | Hold A or press the left stick while moving |
| Light attack | Left click or J | Sword | RB |
| Heavy attack | Middle click (press the mouse wheel) or K | Sword + | RT |
| Parry | Tap the right mouse button or F | Tap the shield | Tap LB |
| Block | Hold the right mouse button or F | Hold the shield | Hold LB |
| Dodge roll | Space | Curved arrow | B |
| Drink flask | R | Bottle | X |
| Toggle target lock | Q | Crosshair | Press the right stick |
| Rotate camera | Drag or use the arrow keys | Drag on the right | Right stick with target lock off |
| Pause | Esc | Pause icon | Menu |

Gamepad labels follow the Xbox layout. Use the D-pad or left stick to navigate the menu, A to select and B to go back. On touchscreens, the movement stick appears under your finger when you drag on the left.

## Reading the duel

- **Watch Vael’s feet and blade.** He can circle, close the gap or feint before committing to a strike. A raised blade can signal a delayed attack. Wait for the downswing before you parry. A sweep reaches each side at a different time.
- **Parry and counter.** Tap the right mouse button just before impact. After a perfect parry, use a light attack within 0.55 seconds to riposte. Follow with another light attack to continue the combo. Holding block costs stamina each time you take a hit.
- **Cancel a swing.** Press parry or roll during a light attack, heavy attack or riposte. Cancel before contact to give up the hit, or after contact to skip recovery and keep the damage. Canceling never refunds stamina. If you're holding block, release and press again to cancel.
- **Time your defense.** A roll costs 19 stamina and leaves you vulnerable for an instant at the start. If you press both buttons, you roll when you can afford it. With less than 19 stamina, you guard instead unless the bar is empty. Tapping guard during the 0.34-second parry cooldown still cancels a swing without opening another perfect parry window.
- **Leave room for a follow-up.** Vael can chain attacks. Save enough stamina for a second dodge or block. When his attacks slow down, use heavy strikes and parries to fill the gold bar under his health. Filling it staggers him and makes him vulnerable to extra damage.
- **Choose your roll.** With target lock on, A and D circle Vael. Pick a direction when you roll, or release movement to roll backward. You can queue a light attack or guard as your feet land.
- **Roll through fire.** At half health, Vael enters his second phase. Roll through the expanding wave as it reaches you. A block cannot stop it.

## Performance

Choose **Settings → Graphics quality → Low** and set the **FPS limit** to **30** to reduce power use. Low uses simpler shadows, fewer particles and a lower rendering resolution. Adaptive adjusts resolution during play. Adaptive and High use dynamic shadows, reflections and impact lighting on supported devices. Touchscreens default to 30 FPS.

## Development

Install Node.js and npm, then run these commands from the project folder.

```sh
npm ci
npm run dev
```

| Command | Purpose |
| --- | --- |
| `npm run build` | Create the web build in `dist/index.html` and the standalone offline game in `dist/Ashenfall.html` |
| `npm run preview` | Serve the web build locally |
| `npm test` | Run combat, movement, animation and controller tests without a GPU |
| `npm run test:browser` | Build the game and replay an offline duel in Edge using Playwright Core |

The browser test uses an installed copy of Edge. To use Chrome, set the `BROWSER` environment variable to `chrome`. If PowerShell blocks `npm.ps1`, use `npm.cmd` in place of `npm`.

[Combat](src/combat.js) handles the duel rules. [World](src/world.js) sets up the camera and rendering. The [knight](src/knight.js) and [Vael](src/warden.js) use procedural animation. The game generates stone, cloth, metal, [lighting](src/lighting.js) and [audio](src/audio.js) locally. See [Art notes](ART.md) for the menu illustration and its prompt.

The release includes license notices for Three.js and the Cinzel and EB Garamond fonts.
