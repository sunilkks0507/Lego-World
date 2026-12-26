# Snapton

A brick-building game for children aged 5 and up. It runs in the browser on phones, tablets, laptops and desktop computers.

- **Free build**: a completely empty platform and all 115 kinds of piece in 14 colours. No goals, tips or stars.
- **Copy a model**: a small finished model sits in the corner of an empty platform. Zoom in to turn it around with a drag, and get closer with the mouse wheel or a pinch. The "Needed" shelf holds every missing piece in its right size and colour, and the question mark shows what is different.
- **Guided builds**: 30 original models in three levels, easy, medium and difficult. Finishing 3 easy models opens medium, and 4 medium models opens difficult. The big ones are split into named parts, and a build carries on where you stopped. Pick the right piece, then tap where it glows. Finished models can be placed in your own world.
- **Turn and tip**: every piece can turn four ways and lie on any of its six sides, in the hand or after it is placed. Pieces on their side also hold on to walls.
- **Move, size, mirror**: drag one piece or a whole build somewhere else, make doors, windows, roofs, walls and more bigger or smaller, and build both sides at once.
- **My models**: keep a copy of anything you built and place it again with one tap.
- **Explore**: walk around inside your world as Nub. Jump, bounce, find gems, open doors and switch on lamps. Throw a ball at a wall and the pieces tumble, pile up and can be hit again. The magnet snaps everything back together.
- **Games**: knock down the tins with a small, big or bouncy ball, or drop marbles down a track you built.
- **Drive it**: while exploring, Nub can hop into anything with wheels, wings, a sail or a steering wheel, and drive, fly or sail it. Your build goes back where it was when you leave.
- **Build movie**: watch your build snap together again from the first piece to the last.
- **Animal friends**: a puppy, kitten, bunny, duckling or baby dino follows Nub, rides along in anything you drive, and dances when it gets a snack. It is never hungry or sad.
- **Surprise box**: opens three random pieces, for when nobody knows what to build.
- **Music tiles**: each colour is a note. Lay a path, walk along it, or play it back in a build movie.
- **Build together**: two children share one screen, each with their own half, camera, tray and undo.
- **Sticker book**: a sticker for every finished model, and a gold one for building it both guided and copied.
- **Weather**: rain, snow, a rainbow, fireworks and night, in any world.
- **My town**: a starter town to build on, with 12 gentle challenges. Stars unlock hats for Nub.
- **Visitors**: townsfolk come to My town with a wish, such as a red door, and move in when it comes true.
- **Worlds**: up to 8 saved worlds, on a meadow, a beach, snow or the moon, by day or night. A world can be saved as a file and opened on another device.

There are no adverts, accounts, chat or purchases, and the game sends nothing anywhere. Worlds are saved in the browser on the device. After the first visit it also opens without internet.

Snapton is an original game. It is not made by, or connected with, any toy company.

## Controls

| | Touch | Mouse and keyboard |
|---|---|---|
| Place a piece | Tap, or drag it out of the tray | Click, or arrow keys and Enter |
| Aim carefully | Press and hold, slide, let go | Move the mouse |
| Look around | Drag with one finger | Drag, or Q and E |
| Move and zoom | Two fingers | Right-drag and scroll wheel |
| Turn / tip over / colour / undo | Buttons | R / T / C / Ctrl+Z |
| Change a placed piece | Change button, tap the piece, then Turn, Tip or a size | S, click, then R, T, [ or ] |
| Move a placed piece or build | Move button, then drag | M, then drag |
| Size, mirror | Buttons | [ and ], I |
| Walk, jump, throw | On-screen stick and buttons | Arrow keys or WASD, Space, F |
| Hop in or out, fly up | Buttons | E, hold Space |
| Give a snack | Button | G |
| Lamp, marbles | Buttons | L, M |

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

- `src/core`: the rules, with no graphics. Pieces (`parts.ts`), the grid (`grid.ts`), models (`models.ts`, with the big ones in `bigmodels.ts`), levels (`levels.ts`), challenges (`ideas.ts`), visitors' wishes (`wishes.ts`), saves (`store.ts`) and world files (`backup.ts`).
- `src/render`: shapes, scenery, camera and Nub.
- `src/modes`: building (`build.ts`), copying a model (`copy.ts`), guided builds (`guide.ts`), exploring (`play.ts`), falling pieces and balls (`physics.ts`, which loads the Rapier engine in the background), knock-down games (`targets.ts`), driving (`drive.ts`, with its rules in `src/core/vehicle.ts`) the animal friend (`friend.ts`), the build movie (`movie.ts`) and building together (`together.ts`, with its screen in `src/ui-pair.ts`).

Free build, Copy a model and My town all place pieces through `BuildMode`, so a change there reaches all three.
- `src/ui.ts`, `src/input.ts`, `src/audio.ts`: screens, touch and mouse, and sound, which is all generated in code.

To add a piece, give it a line in `src/core/parts.ts` and a shape in `src/render/geometry.ts`. To add a model, list its pieces in `src/core/models.ts`. The tests check that it can be built from the ground up, by hand, with pieces from the tray.
