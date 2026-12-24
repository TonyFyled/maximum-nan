# MAXIMUM NAN

Her tea went cold. The universe will pay.

![MAXIMUM NAN](media/hero.jpg)

It's Tuesday, 3:02pm. Nan sits down with a cup of tea and it's cold. She gets on her rocket-powered mobility scooter to find out who did it. The trail runs from a garden gnome, to a clock tower with legs, to the Moon, to the Sun, to the Heat Death of the Universe. She beats up all of them.

Every time a boss goes down, Nan grows and the world shrinks around her. She starts at 5 ft 1. By the end she's bigger than everything.

**[Play it](https://maximum-nan.vercel.app)** · or download [`play/maximum-nan.html`](play/maximum-nan.html) and double-click it

**[Watch the trailer](media/maximum-nan-trailer-2k.mp4)** · 99 seconds, 2K, 60fps, with sound (89 MB)

| | | |
|---|---|---|
| ![Nan versus Gnomezilla](media/gnomezilla.jpg) | ![Central London](media/london.jpg) | ![The Moon](media/moon.jpg) |

## What's in it

- 5 stages, 5 bosses, 20 enemy types and up to 500 enemies on screen
- 8 weapons, including a teapot laser, heat-seeking cats, false teeth that bounce between enemies, and bingo called from orbit
- An OVERKILL form for every weapon at level 6
- A combo meter that climbs from TUTTING to NOT ANGRY, JUST DISAPPOINTED to MAXIMUM NAN
- An ultimate called Tea Time, where a colossal teapot in the sky pours a laser on everyone
- A second lap called Second Cup for anyone who finishes and wants more
- 56 voiced lines

The score is a plain 64-bit float. Damage scales with Nan, so by the last boss it really does overflow to `Infinity`, and the killing blow turns it into `NaN`. There's a test for it.

## Controls

| | Keyboard and mouse | Gamepad | Touch |
|---|---|---|---|
| Move | WASD or arrows | Left stick | Left thumb |
| Aim | Mouse, or leave it and Nan aims herself | Right stick | Automatic |
| Rocket boost | Space or click | A / RB | Boost button |
| Tea Time | E or right click | B / X / LB | Tea button |
| Pick an upgrade | 1, 2, 3 | D-pad and A | Tap |
| Pause | Esc | Start | Pause button |

Weapons fire on their own. Your job is to steer, boost through the crowd and pick upgrades.

## How it's made

The whole game is one 3 MB HTML file that works offline. It uses no image, model or music files. The characters, stages, explosions, soundtrack and sound effects are all generated in code. The only audio files are the voice lines, which come from an open-licence text-to-speech model ([details](assets/voice/README.md)). The pictures and video in `media` are for this page.

| Folder | What it does |
|---|---|
| `src/core` | Shared state, data tables and the script |
| `src/sim` | The game itself. Pure JavaScript, no graphics, fully deterministic |
| `src/render` | Toon shader, camera, Nan, enemies, bosses, stages, effects |
| `src/ui` | HUD, menus and lettering, drawn on one canvas |
| `src/audio` | Synthesised music and sound effects |
| `tools` | Build, screenshots, balance runs and the trailer renderer |

Because the sim is deterministic, the trailer is the real game with a bot playing, drawn one frame at a time at 60fps. The finished video is 2560×1440. It was made on a machine with no graphics card.

## Run it

```sh
npm install
npm run dev      # http://localhost:8080
npm run build    # writes dist/index.html
npm test
```

To rebuild the trailer you need ffmpeg, Playwright and an hour or two:

```sh
node tools/trailer.mjs                                          # every shot at 4K60
node tools/trailer.mjs --log                                    # the event timeline
node tools/audio-render.mjs capture/4k/timeline.json trailer.wav
node tools/trailer.mjs --mux trailer.wav
```

## Licence

MIT for the code. The voices were made with Kokoro-82M (Apache 2.0). Bangers and Bowlby One are under the SIL Open Font License, Luckiest Guy is Apache 2.0. three.js is MIT.

Built with [Claude Code](https://claude.com/claude-code).
