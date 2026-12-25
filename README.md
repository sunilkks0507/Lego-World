# Snapton

A brick-building game for children aged 5 and up. It runs in the browser on phones, tablets, laptops and desktop computers.

- **Build**: snap 35 kinds of piece in 14 colours onto an island. Pieces always find a place to click on, so there are no error messages.
- **Guided builds**: 11 original models, from a duck to a castle tower. Pick the right piece, then tap where it glows. Finished models can be placed in your own world.
- **Explore**: walk around inside your world as Nub. Jump, bounce, find gems, and throw a ball at a wall. The magnet snaps everything back together.
- **Ideas and stars**: 12 gentle challenges. Stars unlock hats for Nub.
- **Worlds**: up to 8 saved worlds, on a meadow, a beach, snow or the moon, by day or night.

There are no adverts, accounts, chat or purchases, and the game sends nothing anywhere. Worlds are saved in the browser on the device. After the first visit it also opens without internet.

Snapton is an original game. It is not made by, or connected with, any toy company.

## Controls

| | Touch | Mouse and keyboard |
|---|---|---|
| Place a piece | Tap, or drag it out of the tray | Click, or arrow keys and Enter |
| Aim carefully | Press and hold, slide, let go | Move the mouse |
| Look around | Drag with one finger | Drag, or Q and E |
| Move and zoom | Two fingers | Right-drag and scroll wheel |
| Turn / colour / undo | Buttons | R / C / Ctrl+Z |
| Walk, jump, throw | On-screen stick and buttons | Arrow keys or WASD, Space, F |

## Run it

```sh
npm install
npm run dev        # play while you change things
npm test           # check the building rules, models and saves
npm run build      # make the website in dist/
```

`npm run build:single` packs the whole game into one HTML file, `dist-single/index.html`.

## Put it online

In the repository, open **Settings → Pages** and choose **GitHub Actions** as the source. Every push to `main` then publishes the game. To publish straight away, run the **Game** workflow from the Actions tab.

## Where things are

- `src/core`: the rules, with no graphics. Pieces (`parts.ts`), the grid (`grid.ts`), models (`models.ts`), challenges (`ideas.ts`), saves (`store.ts`).
- `src/render`: shapes, scenery, camera and Nub.
- `src/modes`: building, guided builds and exploring.
- `src/ui.ts`, `src/input.ts`, `src/audio.ts`: screens, touch and mouse, and sound, which is all generated in code.

To add a model, list its pieces in `src/core/models.ts`. The tests check that it can be built from the ground up.
