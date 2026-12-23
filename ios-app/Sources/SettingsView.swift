import SwiftUI

struct SettingsView: View {
    @EnvironmentObject var settings: AppSettings
    @EnvironmentObject var state: AppState

    @State private var owner = ""
    @State private var repo = ""
    @State private var branch = ""
    @State private var folder = ""
    @State private var model = ""
    @State private var key = ""
    @State private var showKey = false
    @State private var saved = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                SectionTitle(text: "Settings")

                VStack(alignment: .leading, spacing: 14) {
                    Text("Claude").font(.system(size: 16, weight: .semibold)).foregroundColor(M3.primary)
                    HStack(alignment: .bottom, spacing: 10) {
                        M3TextField(label: "API key", text: $key, placeholder: "sk-ant-…", secure: !showKey, code: true)
                        Button { showKey.toggle() } label: { Image(systemName: showKey ? "eye.slash" : "eye") }
                            .buttonStyle(M3IconButton(filled: true))
                            .padding(.bottom, 2)
                    }
                    Text("The key is kept only in this iPad's Keychain. It is never put in the code or the repo.")
                        .font(.system(size: 13)).foregroundColor(M3.onSurfaceVariant)
                    M3TextField(label: "Model", text: $model, placeholder: AppSettings.defaultModel, code: true)
                    Text("Default: \(AppSettings.defaultModel). Use a Claude 4.6 or newer model ID (claude-opus-5-6, claude-sonnet-5-6, claude-haiku-5-5…). The chat header has a quick switch for the common ones. Chat uses medium effort, Find bugs uses high.")
                        .font(.system(size: 13)).foregroundColor(M3.onSurfaceVariant)
                    Text("Claude's notes: \(AppSettings.memoryPath) in the repo is loaded with every chat, so the app's Claude knows the project. Edit that file to change what it remembers.")
                        .font(.system(size: 13)).foregroundColor(M3.onSurfaceVariant)
                }
                .m3Card()

                VStack(alignment: .leading, spacing: 14) {
                    Text("GitHub").font(.system(size: 16, weight: .semibold)).foregroundColor(M3.primary)
                    HStack(spacing: 12) {
                        M3TextField(label: "Owner", text: $owner, placeholder: AppSettings.defaultOwner, code: true)
                        M3TextField(label: "Repo", text: $repo, placeholder: AppSettings.defaultRepo, code: true)
                    }
                    M3TextField(label: "Branch", text: $branch, placeholder: AppSettings.defaultBranch, code: true)
                    M3TextField(label: "Windows 12 folder in the repo (blank = the root)", text: $folder, placeholder: "", code: true)
                    Text("The timeline and the versions come from the public GitHub API, no key needed (60 requests an hour).")
                        .font(.system(size: 13)).foregroundColor(M3.onSurfaceVariant)
                }
                .m3Card()

                HStack(spacing: 12) {
                    Button("Save") { save() }.buttonStyle(M3FilledButton())
                    Button("Reset to defaults") { reset() }.buttonStyle(M3OutlinedButton())
                    if saved {
                        Label("Saved", systemImage: "checkmark.circle.fill")
                            .font(.system(size: 14, weight: .semibold)).foregroundColor(M3.success)
                    }
                    Spacer()
                }

                VStack(alignment: .leading, spacing: 8) {
                    Text("About").font(.system(size: 16, weight: .semibold)).foregroundColor(M3.primary)
                    Text("Win12 Manager 1.0. Windows 12 tab: runs the site from any commit (files are fetched from GitHub at that commit and served to the web view). Timeline tab: commits, Claude chat and the bug list.")
                        .font(.system(size: 13)).foregroundColor(M3.onSurfaceVariant)
                }
                .m3Card(color: M3.surfaceContainerLow)
            }
            .padding(20)
            .frame(maxWidth: 720, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(M3.background)
        .onAppear(perform: load)
    }

    private func load() {
        owner = settings.owner
        repo = settings.repo
        branch = settings.branch
        folder = settings.folder
        model = settings.model
        key = settings.apiKey
        saved = false
    }

    private func save() {
        let changedRepo = owner != settings.owner || repo != settings.repo || branch != settings.branch || folder != settings.folder
        settings.owner = owner.trimmingCharacters(in: .whitespaces).isEmpty ? AppSettings.defaultOwner : owner.trimmingCharacters(in: .whitespaces)
        settings.repo = repo.trimmingCharacters(in: .whitespaces).isEmpty ? AppSettings.defaultRepo : repo.trimmingCharacters(in: .whitespaces)
        settings.branch = branch.trimmingCharacters(in: .whitespaces).isEmpty ? AppSettings.defaultBranch : branch.trimmingCharacters(in: .whitespaces)
        settings.folder = folder
        settings.model = model.trimmingCharacters(in: .whitespaces).isEmpty ? AppSettings.defaultModel : model.trimmingCharacters(in: .whitespaces)
        settings.apiKey = key.trimmingCharacters(in: .whitespacesAndNewlines)
        load()
        saved = true
        if changedRepo {
            state.selected = nil
            state.clearChat()
            state.reloadWeb()
            Task { await state.refreshCommits() }
        }
    }

    private func reset() {
        owner = AppSettings.defaultOwner
        repo = AppSettings.defaultRepo
        branch = AppSettings.defaultBranch
        folder = AppSettings.defaultFolder
        model = AppSettings.defaultModel
    }
}
