# Battlegroundle

Five daily Hearthstone Battlegrounds games. New puzzles arrive at midnight, your time.

**Play it: https://cheeseydanish.github.io/Battlegroundle/**

| Game | What you do |
|---|---|
| **Minion** | Guess the minion. Each guess shows how its tribe, tier, stats and keywords compare. |
| **Ability** | Name the minion from its card text. |
| **Art** | Name the minion from a close-up that zooms out with every miss. |
| **Hero** | Name the hero from their hero power. |
| **Delve** | Seven timed questions. The less often people play your answer, the deeper you dig. |

Practice mode gives endless random puzzles and doesn't affect your streak.

## Duos Prep

**https://cheeseydanish.github.io/Battlegroundle/prep/**, or the small button on the game.

A page to keep open during a Duos game. Mark your lobby's tribes, then compare the heroes you're offered, see which comps fit with a guide to each, search every card, and plan a warband.

## Run it

It's a static page with no build step. Open `index.html`, or serve the folder:

```bash
python -m http.server 8000
```

## Files

Scripts load in this order, and each uses the ones before it: `data.js` (cards and the daily schedule, generated), `game.js` (rules and scoring), `delve.js` (Delve), `app.js` (the page). Progress and streaks are kept in the browser under `localStorage` keys starting with `bgDle.`. When you change a script or `style.css`, raise its `?v=` number in `index.html`.

The prep page is in `prep/`: `data.js` (generated), `logic.js` (rules), `prep.js` (the page) and `prep.css`. It also uses the game's `style.css` and `img/`, so raise `style.css?v=` in `prep/index.html` too. It saves under `bgPrep.` keys.

## Card updates

`.github/workflows/site.yml` refreshes the cards every day and publishes the site to the `gh-pages` branch, which GitHub Pages serves. It also publishes on every push to `main`. To do it by hand:

```bash
node tools/update-data.js
node tools/test.js
```

Puzzles up to tomorrow never change; later days adapt to the new pool. Play counts refresh when they are a week old. If a card is wrongly listed as in the pool, add its id to `NOT_IN_POOL` in `tools/update-data.js`.

The prep page has its own pair:

```bash
python tools/update-prep.py
node tools/test-prep.js
```

- **Comp guides** are written by hand in `tools/comp-guides.json`. The checks list any comp that doesn't have one.
- **Hero notes** (`carry` and `insta`) are edited in `prep/data.js` and kept between updates.

## Credits

A fan-made game, not affiliated with or endorsed by Blizzard Entertainment. Hearthstone, its card art and the game pictures in `img/` are © Blizzard Entertainment. Card data and images come from [HearthstoneJSON](https://hearthstonejson.com), and play counts, Duos stats and comps from [Firestone](https://www.firestoneapp.com). The prep page's card pool comes from [hsbg.cards](https://hsbg.cards).
