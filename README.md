# Andrew's Stardew Almanac

A polished, dark seasonal companion for Stardew Valley. The almanac brings daily planning, reference guides, and collection tracking into one focused interface.

## Open the almanac

Open `index.html` directly in a browser, or serve the folder with a static web server.

For installable offline use, serve it over HTTPS or from `localhost`. Browser security rules do not allow service workers on a `file://` page.

## Features

- Minimal scroll-to-enter introduction
- Home page with horizontal navigation and current-day overview
- Complete fixed-event and birthday calendar, with save-specific event guidance
- Full villager reference with comprehensive Stardew Valley 1.6.15 personal loves, likes, universal gift rules, and character-specific exceptions
- Complete Stardew Valley 1.6.15 fish tracker with location-specific season rules and Magic Bait behavior
- Standard Community Center tracking plus a setup wizard for the exact bundles in a remixed save
- Seasonal and special-crop profitability planner with regrowth, multi-season crops, growth boosts, paddy irrigation, seed limits, quality, professions, and Keg/Jar options
- Collection checklists for shipped items, fish, artifacts, minerals, cooking, achievements, Letters, Secret Notes, Journal Scraps, and Stardrops
- A unified **Still needed today** list for events, birthdays, available uncaught fish, and active bundles
- Progression-aware recommendations for the Community Center, Desert, Sewers, Ginger Island, Greenhouse, and Movie Theater
- Global search across villagers, gifts, fish, bundles, crops, calendar entries, and collections (`/` or `Ctrl+K`)
- Multiple on-device farm profiles with separate progress, settings, remixed bundles, and planner data
- Pinned goals that build a personal farm plan on Home
- Private, in-browser Stardew save import for confirmed shipping, fishing, museum, cooking, achievement, note, friendship, and completed-room progress
- Bookmarkable pages, browser Back/Forward navigation, protected local storage where supported, and portable import/export backups
- Installable offline web app support with an in-app update notification
- Responsive desktop and mobile layouts
- Integrated retro-modern brand system with seasonal wayfinding, restrained motion, and reduced-motion support

## Progress saving

Publishing the site does not create accounts or cloud synchronization. Selected dates and tracked progress are saved only in the current browser. They remain available after closing and reopening the site unless that browser's stored site data is cleared. Use **Export backup** on Home to keep a portable copy or move progress to another device.

The **Read Stardew save** feature parses the selected XML file entirely in the browser. It does not upload or retain the source file. Import is intentionally conservative: unknown or modded IDs are ignored, existing manual progress is preserved, and completed Community Center rooms are recorded without guessing which optional items were donated.

## Data baseline

The current reference baseline is Stardew Valley PC 1.6.15, reviewed in July 2026. Factual data is checked against the Stardew Valley Wiki; object IDs are generated from unpacked 1.6.15 data published by the Stardew IDs project. Console versions may display a `1.6.15.x` patch number.

## Validate and build

With Node.js available:

```text
npm run validate
npm run build
```

The validation pass checks fixed collection counts, duplicate entries, bundle requirements, fish condition completeness, save-ID coverage, achievement IDs, page IDs, local assets, the manifest, and stylesheet structure. The build output is written to `dist/`.

## Brand assets

The complete Version 2.1 visual identity package is stored in `brand/`. It includes the updated 11-page brand guide, the detailed illustrated farmhouse identity, optimized app-icon crops, scalable legacy files, the social card, design tokens, local fonts, and license files.
