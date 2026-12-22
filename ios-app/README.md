# Win12 Manager (iPad)

A SwiftUI iPad app for the Windows 12 project.

* **Windows 12 tab** – runs Windows 12 from any commit. Files are fetched from GitHub at that commit
  and served to the web view through the custom `win12://` URL scheme with the right content types.
  A chip at the top shows the loaded version (short hash, date, commit message); **Newest** jumps back
  to the latest commit.
* **Timeline tab** – commits of the branch (public GitHub API, no key), newest first. Tap one to open it.
  Under it: a chat with Claude that sends the relevant Windows 12 code with every question, and a bug
  list (add, mark fixed, delete, and **Find bugs** which asks Claude to check the code of the shown version).
* **Settings** – Claude API key (Keychain only), model name, GitHub owner/repo/branch/folder.

## Building

There is no Xcode project checked in; `project.yml` is an [XcodeGen](https://github.com/yonaskolb/XcodeGen) spec.
The GitHub Actions workflow `.github/workflows/ios-app.yml` runs on a macOS runner on every push that
touches `ios-app/`, builds an **unsigned** IPA and uploads it as the artifact `Win12Manager-ipa`.

On a Mac: `brew install xcodegen && cd ios-app && xcodegen generate && open Win12Manager.xcodeproj`.

## Installing the IPA

The IPA is unsigned, so it has to be signed with an Apple ID on install: AltStore / SideStore / Sideloadly.
