# Win12 Manager (iPad)

A SwiftUI iPad app for the Windows 12 project.

* **Windows 12 tab** – runs Windows 12 from any commit. Files are fetched from GitHub at that commit
  and served to the web view through the custom `win12://` URL scheme with the right content types.
  A chip at the top shows the loaded version (short hash, date, commit message); **Newest** jumps back
  to the latest commit.
* **Timeline tab** – commits of the branch (public GitHub API, no key), newest first. Tap one to open it.
  Under it: a chat with Claude and a bug list (add, mark fixed, delete, and **Find bugs** which asks
  Claude to check the code of the shown version).
  * The chat streams. You see Claude's thinking summary and every tool call ("Reading js/gta.js lines
    1200 to 1400", "Searching for …") as it works; tap a step to open that file in the Files tab.
  * Claude reads the real code of the shown version with tools (`read_file`, `search_code`, `list_files`,
    `recent_commits`, `commit_changes`) instead of guessing.
  * `MEMORY.md` in this folder is Claude's notes from the Claude Code sessions; it is loaded with every
    chat so the app's Claude knows the project and carries on from there. The chat is saved on the iPad.
  * Attach any file with the paperclip (or photos with the photo button): images and PDFs are sent as-is,
    text and code files are inlined, other types are named. Uploads show up in the Files tab.
  * Switch the model from the menu in the chat header.
  * With a **GitHub token** (Settings), Claude can change the code itself: `edit_file`, `write_file`,
    `check_js` (a JavaScriptCore syntax check) and `save_to_github`, which makes one commit on the branch and
    bumps the `?v=` cache token in `index.html`. The app reloads the new version right away. Each bug in the
    list has a **Fix it** button that sends Claude to fix it and save.
* **Files tab** – every file of the shown version in a sidebar tree, plus your uploads, with a code viewer
  (line numbers, jump to line). **Ask Claude** starts a question about the file; **Bug** adds a bug for it.
* **Browser tab** – search the web (DuckDuckGo) or type an address; **Send to Claude** attaches the page's
  text and a screenshot to the chat. Claude can also drive the browser itself (`web_search`, `page_open`,
  `page_read`, `page_click`, `page_type`, `page_scroll`, `page_screenshot`, `page_run_js`) and the same tools
  work on the running Windows 12 simulation (`target: "windows12"`), while a strip shows what it is thinking.
* **Pictures** – `draw_picture` renders SVG that Claude writes into a PNG shown in the chat and kept in Files.
* **Chats** – every chat is saved. The list button in the chat header shows all of them with search, rename
  and delete; the plus button starts a new one. "Project history" opens Claude's notes (`MEMORY.md`).
* **Usage** – the chip in the chat header shows today's estimated cost; tap it for totals by day and model.
  Each reply shows its tokens and cost. The effort menu (Low … Max) sets how hard Claude thinks.
* **Bugs** – Claude can read the bug list (`list_bugs`), add to it, and check bugs off (`mark_bug_fixed`);
  a bug fixed through **Fix it** is checked off automatically when the save succeeds.
* **Eye / pencil switch** on the Windows 12 tab: eye uses Windows 12 normally; pencil makes a tap on any
  text or picture open a sheet to edit it (Claude changes the code and saves), ask Claude about it, report a
  bug or have Claude fix one right there.
* **Memory folder** (Settings › Memory, and `Win12 Manager › memory` in the Files app): chat history JSON files
  Claude searches with `memory_list` / `memory_search` / `memory_read`. Long chats are compacted: the older part
  is archived there and replaced by a recap. Attach a chat JSON in the chat, or import it in Settings.
* **Side panel** on the Windows 12 tab (handle at the left edge): skip back and forward through versions,
  jump to the newest, open chat / bugs / files / settings, reset the saved Windows 12 data, lock the app.
* **Lock code** – asked every time the app opens (starts as a code the owner chose; change it in Settings).
  The hash lives in the Keychain, never in the code.
* **Settings** – Claude API key and GitHub token (Keychain only), model name, GitHub owner/repo/branch/folder,
  lock code.

## Special agents

Claude in the chat has a `run_agent` tool. It starts one of your Claude Managed Agents, shows what the agent is
doing, and attaches the files it makes (pictures, sounds, 3D models) to the reply. Settings has a "Special agent"
card for the default agent ID and environment ID. To use another agent, ask for it by name, for example
"use the 3D agent to make a chair". Custom tools on an agent are answered by the app, which tells the agent to
do that step itself with code.

## Look

The app uses Material You. Settings has six colour sets to pick from, and the lock screen is a PIN pad.

## Building

There is no Xcode project checked in; `project.yml` is an [XcodeGen](https://github.com/yonaskolb/XcodeGen) spec.
The GitHub Actions workflow `.github/workflows/ios-app.yml` runs on a macOS runner on every push that
touches `ios-app/`, builds an **unsigned** IPA and uploads it as the artifact `Win12Manager-ipa`.

On a Mac: `brew install xcodegen && cd ios-app && xcodegen generate && open Win12Manager.xcodeproj`.

## Installing the IPA

The IPA is unsigned, so it has to be signed with an Apple ID on install: AltStore / SideStore / Sideloadly.
