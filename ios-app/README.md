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
* **Files tab** – every file of the shown version in a sidebar tree, plus your uploads, with a code viewer
  (line numbers, jump to line). **Ask Claude** starts a question about the file; **Bug** adds a bug for it.
* **Settings** – Claude API key (Keychain only), model name, GitHub owner/repo/branch/folder.

## Building

There is no Xcode project checked in; `project.yml` is an [XcodeGen](https://github.com/yonaskolb/XcodeGen) spec.
The GitHub Actions workflow `.github/workflows/ios-app.yml` runs on a macOS runner on every push that
touches `ios-app/`, builds an **unsigned** IPA and uploads it as the artifact `Win12Manager-ipa`.

On a Mac: `brew install xcodegen && cd ios-app && xcodegen generate && open Win12Manager.xcodeproj`.

## Installing the IPA

The IPA is unsigned, so it has to be signed with an Apple ID on install: AltStore / SideStore / Sideloadly.
