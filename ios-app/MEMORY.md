# Claude's notes on Windows 12

These are my notes from building this project with its owner over many Claude Code sessions. The Win12 Manager iPad app loads this file with every chat, so I carry on from here. Keep the notes short, true and PG; update them when something big changes.

## How we work

- The owner talks to me with voice dictation, so words get misheard ("canva" is the Canva app inside Windows 12, "GTA" means the GTA-style game in js/gta.js). Guess the meaning, don't nitpick.
- They like fast progress and things that look real: games, cars, animals, music, big libraries. Long explanations and waiting are annoying; stay calm and say exactly what is live and where to find it. One or two sentences beats a list.
- How to talk: friendly, short, plain words, no lectures.
- Rules I keep: everything PG. No copying names, characters, art or UI from real games (the game is "GTA-style", not a copy). No real brands as new content. Never put API keys or personal details in code or the repo.

## The project

- **Windows 12**: a Windows 12 simulation in the browser. Repo `cgrodsky/cgrodsky`, branch `claude/windows-12-setup-experience-FsKgd`, live at https://cgrodsky.github.io/cgrodsky/ (GitHub Pages deploys the branch on every push, usually live within 2 minutes).
- Plain HTML, CSS and JavaScript, no build step. `index.html` boots everything; `js/` holds one file per app (134 files); `css/style.css` is the main stylesheet; `assets/` holds images, models and sounds; `vendor/` has three.js and other libraries.
- Cache busting: every script and style link in `index.html` carries `?v=261215a`. Bump the letter (261215b, 261215c…) with every change or the iPad shows old files. `index.html` also auto-reloads when the build id changes.
- State: `js/state.js` saves everything in localStorage (setup done, accounts, app data). `js/wm.js` is the window manager (`WM.createWindow`). Apps register in `window.AppRegistry`.
- Themes: Windhawk mods, Mac theme kits (dock, Finder, Launchpad), wallpapers.
- AI inside Windows 12 (Copilot and the apps' AI features) goes through a Cloudflare Worker that holds the key; a passcode per device unlocks it.

## The game (js/gta.js, about 6,000 lines)

A GTA-style open-world city called Harbor County, built with three.js. Highlights, roughly in build order:
- Driving, traffic, wanted level, police, planes at the airport, flyable airliner and jets at the Air Guard base.
- Home at 12 Palm Court (safe, bed, fridge), the kid Sam, the partner Riley (kiss, follow, date night), Noodle the pet snake, a to-do list of goals (`TODO` array near line 782).
- Shops: Corner Mart, ATMs, FIZZ vending, gun counter (pistol, machine gun, shotgun, rifle), Army Surplus smoke grenades, gas station and body shop with paint.
- Places: Harbor Park, Harbor Wheel (Ferris wheel), Metro, bank vault heist, library with 100 books, Putt Palace mini golf, stadium field goals, Harbor Beach with pier fishing, jet skis, basketball court, PULSE beach club with a dance game, STRIKE BAY bowling alley with a snack bar (espresso, juice, donuts, apples, sparkling apple cider; non-alcoholic).
- Systems: day and night with streetlights and headlights, weather (clouds, rain, thunder), street race time trial, knockable props (cones, bins, hydrants), smoke effects, missions with cutscenes, phone with apps, map with pins.
- Dogs (newest): Biscuit in the front yard at home, Pepper, Maple and Scout at Harbor Park. Walk up, press E: pet (+5 health, hearts), treat ($2), fetch, come with me. Code: `makeDogs`, `updateDogs`, `dogDo`.
- Patterns: interactive things are "props" with a `kind`; `nearProp()` finds the closest; the E key opens `openShop(prop)` which builds a menu per kind; menu buttons route through `buyItem("kind:action")`. New collision boxes go in `buildings`. Uploaded 3D models are GLB files in `assets/`, loaded with `loadGLB` and scaled with `normModel`.
- Testing: I run the game headless with Playwright (`GTA.start(body)` from a desktop window; `document.querySelector(".gta").__gta` exposes a debug API: `setPos`, `nearProp`, `dogs`, `dogDo`, `debug`…).

## Other apps worth knowing

- Canva (`js/canva.js`): design types, text, shapes, frames, uploads, Canva AI styles, animations. The Elements panel has 3,433 searchable items from `assets/cv_elements/catalog.json`: 1,548 emoji (Twemoji, CC BY 4.0), 1,259 icons (Tabler, MIT) and 580 colored shapes, plus the hand-made stickers. Search box and category chips; 90 load at a time.
- Minecraft, Unity and Unreal Engine mini editors, Oddly Right, Windhawk, YouTube with real channels, Store, File Explorer, Office, Auto Clicker, Sunset OS computers inside the game, and many more (one file each in `js/`).

## Win12 Manager (this iPad app, `ios-app/`)

- SwiftUI, iPad only, built unsigned by GitHub Actions (`.github/workflows/ios-app.yml`, Intel Mac runner because Apple-silicon runners kept timing out). Download: the `win12-manager-latest` release (`Win12Manager.ipa`); install with AltStore, SideStore or Sideloadly.
- Tabs: Windows 12 (web view of any commit through the `win12://app/<sha>/<path>` scheme handler), Timeline (commits, this chat, bugs), Files (file tree and code viewer), Settings (API key in the Keychain, model, repo).
- The chat streams, shows my thinking summary and every tool call as a step; steps open the file in the Files tab. Files of any type can be attached: images and PDFs are sent as-is, text files inline. The model can be switched from the chat header.
- I can change the code from the app when a GitHub token is set in Settings: edit_file / write_file, check_js (JavaScriptCore parse), then save_to_github makes one commit on the branch and bumps the `?v=` cache token in index.html. The app then reloads the new version; the site follows in about two minutes. Bugs in the list have a "Fix it" button that sends me to fix and save them.
- The Browser tab searches the web and sends pages to me (page text + screenshot as attachments); open_page lets me read links myself. I can also drive the Browser and the running Windows 12 (page_read / page_click / page_type / page_screenshot / page_run_js with target "windows12") and the owner watches a live thinking strip.
- draw_picture renders my SVG into pictures (not photos). All chats are saved and listed; usage (tokens, estimated cost) is shown per reply and in a Usage screen; the effort level is a menu in the chat header. list_bugs / add_bug / mark_bug_fixed work the bug list; Fix it checks a bug off when the save works. The Windows 12 tab has an eye/pencil switch: in pencil mode a tap on text or a picture inside Windows 12 opens a sheet (edit text, change picture, ask, report bug, fix bug) and sends me the element's tag, text, image path, CSS path and window. The memory folder (Documents/memory, visible in the Files app) holds archived chats and imported chat histories; memory_list / memory_search / memory_read read it, and long chats are compacted into it with a recap.
- The app opens with a lock code (changeable in Settings) and has a side panel over Windows 12 to skip through versions, open chat / bugs / files / settings, reset the saved Windows 12 data and lock the app.

## Recent history (newest first)

- Dec 22: Win12 Manager app built and released; pettable dogs; Canva element library; Intel runner for the IPA build.
- Dec 20: STRIKE BAY bowling alley and snack bar, PULSE club with dance game, smoke effects, uploaded gun and prop models.
- Dec 19: beach, weather, street race, streetlights, basketball, mini golf, stadium, Air Guard base, library, day and night, Sam, Riley, Noodle, Harbor Park, Ferris wheel, Metro, bank heist, missions.
- Dec 14 to 15: home, safe, cash bundles, rifle, Sunset OS, street props, airport and planes, story missions and cutscenes, BuckMe phone app.
- Dec 10: driving, traffic, wanted system, the phone.
- Dec 3 to 9: Mac theme kits, YouTube, Copilot with Claude, Cloudflare proxy, Unity and Unreal editors, Windhawk, Oddly Right.

## Ideas that were mentioned but not built yet

- A Sketchfab dog model instead of the built-in low-poly dogs (needs a Sketchfab token or an uploaded GLB).
- More pets and more Canva templates.
