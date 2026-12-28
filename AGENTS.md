# Architecture rules

- One codebase: the Expo app in `expo/` is both the Android app and the browser version (its web export, published to GitHub Pages by `.github/workflows/pages.yml`). Why: the iPhone version must import the same links without a second app to maintain.
- No backend, no accounts: all data lives in one AsyncStorage blob managed by `expo/lib/store.ts`. Why: the owner will self-host on GitHub Pages and wants nothing tied to Lovable Cloud.
- Sharing is link-based: payloads are deflated JSON in the URL fragment (`#d=`), built and parsed only in `expo/lib/share/codec.ts`, merged only in `expo/lib/share/merge.ts` (pure, covered by `codec.test.ts`). Plans match by `shareId`, client workouts dedupe by session id. Why: no server may see the data, and re-sent links must never duplicate.
- The link base address has one default in `expo/lib/config.ts` and a user override in Settings. Why: it must be easy to point at the owner's GitHub Pages site.
- UI strings sit at the call site as `L("italiano", "english")` from `expo/lib/i18n.ts`. Why: two languages only, and both stay in view when copy changes.
- Charts and the muscle map are drawn with `react-native-svg`, not Skia. Why: the web export must stay a plain static site.
- Browser-only code (address bar, clipboard, home-screen tags) lives in `*.web.ts` twins under `expo/lib/share/`.
- A routine is a `Plan` with `routine: true` and exactly one day; the calendar is `AppState.schedule` (local date key → `Slot`: a routine, a plan day, or a free workout), resolved only by `resolveSlot()` and `plannedFor()` in `expo/lib/stats.ts`. Why: routines reuse the plan editor, picker and share links without a second data shape, and Home and the calendar must agree on what a day holds.
- A plan written for a client is a `Plan` with `clientId`; the person's own screens (Home, Training, calendar, start) read plans only through `myPlans` in `expo/lib/store.ts`, and a client added by name is linked to the sender of a report only by `clientFor()` in `expo/lib/share/merge.ts`. Why: a trainer's client plans must never show up as their own workouts, and a client must not appear twice.
- The PT tab is one entry in `expo/lib/tabs.ts` flagged `pt`, shown by both tab layouts only while `settings.ptOn` is on. Why: most people are not trainers and should not see it.
