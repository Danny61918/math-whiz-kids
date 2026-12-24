# Math Whiz Kids 數學小神童

A small math practice game for two kinds of players. Practice earns coins; progress is tracked per skill.

- **kinder** (about 5 years old): addition and subtraction within 5, 10 and 20, "make 10". English by default, big buttons, emoji objects as visual aid.
- **grade4** (about 10 years old): large-integer add/subtract (with carries/borrows), multiplication, division with remainder, times tables, word problems, order of operations, units, decimals and fractions. zh-TW by default.

Each player has their own mode, language, coins and skill statistics, saved in the browser (localStorage).

## Collectible cards and art

Practice earns stars, coins and pack tickets; packs hold one of 200 collectible cards (dinosaurs, cars, planes, ships and trains, space, rescue). Card faces are emoji placeholders until real art is added: put `public/cards/<cardId>.webp` files in place and they appear automatically. `npm run cards:prompts` writes `docs/card-prompts.csv` and `docs/card-prompts.json` (one image prompt per card), and `npm run cards:check` reports which cards still lack art. The `cards:*` scripts need Node >= 22.6 (TypeScript type stripping). Details in `public/cards/README.md`.

## Development

```bash
npm install
npm run dev     # start the dev server
npm run build   # type-check and build to dist/
npm run lint    # eslint
npm test        # vitest unit tests
npm run cards:prompts   # export card image prompts to docs/
npm run cards:check     # report which cards have art in public/cards/
```

Stack: Vite, React 19, TypeScript, Tailwind CSS 4, Zustand, Vitest.

## Deploy

Pushes to `main` run `.github/workflows/deploy.yml`: install, test, build, then publish `dist/` to GitHub Pages.

## Fluency engine (kinder)
Kindergarten mode tracks every one-digit addition/subtraction fact, adapts question selection to weak facts, fades the ten-frame aid as facts become fluent, and shows progress on a Number Chart. See `docs/v2-phase3-fluency-spec.md`.

## Spoken levels (kinder)
For children who cannot read yet: "Make ten" and "Story time" (`src/data/kinderPlay.ts`, `src/utils/kinderPlay.ts`, `KinderPlayScreen`). Every sentence is a recording in `public/voice` (Chinese or English, chosen on the practice screen) next to a short English sentence. After changing a sentence run `scripts/make_voice.py`; a test fails while a recording is missing or belongs to an older text.

## Building blocks and the 3D island
Coins buy building pieces (`src/data/blocks.ts`; every piece costs `BLOCK_PRICE`, about one practice session), which are placed on each player's own 3D island. Grid rules live in `src/utils/blockWorld.ts` (pure, tested), models and the three.js scene in `src/world3d/`. three.js is loaded only when the island opens. Plan for the next phases: `docs/roadmap.md`.
The child can walk around the island (`src/utils/walk.ts`), finish building missions that unlock scenery (`src/data/missions.ts`, `src/data/islands.ts`), switch to night and take a photo.
Finished missions also let pets move in (`src/data/pets.ts`, `src/utils/pets.ts`, `src/world3d/pets.ts`). One meal a day, paid with coins, keeps a pet awake and growing; without food it only naps, and nothing is ever lost.

## Grade 4 topics
- Word problems, one step at a time: `src/data/wordTemplates.ts`, `src/utils/wordProblem.ts`, `WordScreen`.
- Order of operations: `src/utils/orderOps.ts`, `OrderScreen` (tap the operator that comes first).
- Units, decimals, fractions, easy ways to calculate: `src/utils/units.ts`, `UnitScreen`. The tests recalculate every generated question independently.

## Parent page and backup
The parent page (from the player list) shows the week, frequent mistakes and one suggestion, and exports or imports a backup file (`src/utils/report.ts`, `src/utils/backup.ts`). Progress lives in one browser, so export it before changing devices.
