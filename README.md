# Schede in Movimento

A clean, offline workout log for Android and the browser. No account, no server: everything you log stays on your device.

## What it does

- **Plans and routines**: build multi-day plans or single reusable routines, with circuits, and different reps, weight or time for each set when needed.
- **Workouts**: run a workout from a plan, a routine or freely, with an optional rest timer.
- **Plans with AI**: copy a ready-made request into any AI, paste its answer back, check the plan and save it. The app itself contacts no AI.
- **Exercise library**: over 700 exercises, strength, cardio and stretching; pick them by muscle on a body map, by equipment or by typing; add your own, with equipment, secondary muscles, and sets, reps, minutes and weight to start from.
- **Exercise pictures**: the start and end pose of the built-in exercises, alternating.
- **Calendar**: assign a workout to any day.
- **Progress**: totals, muscle map, balance between muscle groups, estimated maxes, body measurements, progress photos and history.
- **Personal trainer mode**: write plans for clients and share them as a link; clients send their workouts back the same way.
- **Plans on paper**: turn any plan into a PDF manual to print or send, with pictures, pages to write the weights on, and a code that opens the same plan in the app.
- **Backup**: save everything to one file and restore it on another device.
- **Moving from another app**: import the CSV export of Hevy, Strong, FitNotes, or any table with date, exercise, weight and reps.
- Italian and English.

## Privacy

Your data lives only on your device. Shared plans and workout reports travel inside the link itself, in the part after the `#`, which is never sent to a server. A backup is a file you keep wherever you choose.

## How it is built

One [Expo](https://expo.dev) app in `expo/` is both the Android app and the browser version. The browser version is a static site, published to GitHub Pages by `.github/workflows/pages.yml` on every push to `main`. On iPhone, open the site in Safari and add it to the Home Screen.

## Development

```sh
cd expo
bun install
bun run start   # development server
bun test        # tests
bun run lint
```

`bun install` also downloads the exercise pictures into `expo/assets/exercises/`. They are not in this repository because their license does not allow it.

## Credits

[Exercise data by RepDB (repdb.co)](https://repdb.co)

Built with [Lovable](https://lovable.dev).
