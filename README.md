# Snapton

A brick-building game for children aged 5 and up. It runs in the browser on phones, tablets, laptops and desktop computers.

- **Free build**: a completely empty platform and all 98 kinds of piece in 14 colours. No goals, tips or stars.
- **Copy a model**: a small finished model sits in the corner of an empty platform. Zoom in to turn it around and look closely, then zoom out and carry on building.
- **Guided builds**: 15 original models, from a duck to an airplane. Pick the right piece, then tap where it glows. Finished models can be placed in your own world.
- **Explore**: walk around inside your world as Nub. Jump, bounce, find gems, and throw a ball at a wall. The magnet snaps everything back together.
- **Drive it**: while exploring, Nub can hop into anything with wheels, wings, a sail or a steering wheel, and drive, fly or sail it. Your build goes back where it was when you leave.
- **Build movie**: watch your build snap together again from the first piece to the last.
- **Weather**: rain, snow, a rainbow, fireworks and night, in any world.
- **My town**: a starter town to build on, with 12 gentle challenges. Stars unlock hats for Nub.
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
| Hop in or out, fly up | Buttons | E, hold Space |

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
- `src/modes`: building (`build.ts`), copying a model (`copy.ts`), guided builds (`guide.ts`) exploring (`play.ts`), driving (`drive.ts`, with its rules in `src/core/vehicle.ts`) and the build movie (`movie.ts`).

Free build, Copy a model and My town all place pieces through `BuildMode`, so a change there reaches all three.
- `src/ui.ts`, `src/input.ts`, `src/audio.ts`: screens, touch and mouse, and sound, which is all generated in code.

To add a piece, give it a line in `src/core/parts.ts` and a shape in `src/render/geometry.ts`. To add a model, list its pieces in `src/core/models.ts`. The tests check that it can be built from the ground up.
