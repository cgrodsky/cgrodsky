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
    @State private var token = ""
    @State private var showToken = false
    @State private var agentID = ""
    @State private var agentEnv = ""
    @State private var oldCode = ""
    @State private var newCode = ""
    @State private var codeNote: String?
    @State private var saved = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                SectionTitle(text: "Settings")

                VStack(alignment: .leading, spacing: 14) {
                    Text("Material You colours").font(.system(size: 16, weight: .semibold)).foregroundColor(M3.primary)
                    Text("Pick a colour set, like choosing wallpaper colours on Android. The whole app changes with it.")
                        .font(.system(size: 13)).foregroundColor(M3.onSurfaceVariant)
                    HStack(spacing: 14) {
                        ForEach(M3Palette.all) { p in
                            Button { settings.palette = p.id } label: { PaletteSwatch(palette: p, selected: settings.palette == p.id) }
                                .buttonStyle(.plain)
                                .accessibilityLabel(p.name)
                        }
                    }
                    Text(M3Palette.named(settings.palette).name).font(.system(size: 13, weight: .semibold)).foregroundColor(M3.onSurface)
                }
                .m3Card()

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
                    Text("Default: \(AppSettings.defaultModel). Use a Claude 4.6 or newer model ID (claude-opus-5-6, claude-sonnet-5-6, claude-haiku-5-5…). The chat header has quick switches for the model and the effort (how hard it thinks). Find bugs always uses high.")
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
                    HStack(alignment: .bottom, spacing: 10) {
                        M3TextField(label: "GitHub token (lets Claude save changes)", text: $token, placeholder: "github_pat_…", secure: !showToken, code: true)
                        Button { showToken.toggle() } label: { Image(systemName: showToken ? "eye.slash" : "eye") }
                            .buttonStyle(M3IconButton(filled: true))
                            .padding(.bottom, 2)
                    }
                    Text("With a token, Claude can fix bugs and build things right from the chat: it edits the code, checks it and commits to the branch. Make one on github.com: Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate. Pick only this repo and give it Contents: Read and write. The token stays in this iPad's Keychain.")
                        .font(.system(size: 13)).foregroundColor(M3.onSurfaceVariant)
                }
                .m3Card()

                VStack(alignment: .leading, spacing: 14) {
                    Text("Special agent").font(.system(size: 16, weight: .semibold)).foregroundColor(M3.primary)
                    Text("A Managed Agent made in the Claude Console (platform.claude.com › Managed Agents). It runs on Anthropic's servers with its own tools, so it can do things the chat cannot, like making pictures and sounds. Claude in the chat hands it tasks with run_agent and the files it makes land in the Files tab. It uses the same API key.")
                        .font(.system(size: 13)).foregroundColor(M3.onSurfaceVariant)
                    M3TextField(label: "Agent ID", text: $agentID, placeholder: "agent_…", code: true)
                    M3TextField(label: "Environment ID", text: $agentEnv, placeholder: "env_…", code: true)
                }
                .m3Card()

                MemoryCard()

                VStack(alignment: .leading, spacing: 14) {
                    Text("Lock code").font(.system(size: 16, weight: .semibold)).foregroundColor(M3.primary)
                    Text("The app asks for this code every time it opens, so nobody else can change Windows 12 from your iPad.")
                        .font(.system(size: 13)).foregroundColor(M3.onSurfaceVariant)
                    HStack(spacing: 12) {
                        M3TextField(label: "Current code", text: $oldCode, placeholder: "", secure: true, code: true, keyboard: .numberPad)
                        M3TextField(label: "New code", text: $newCode, placeholder: "4 to 8 digits", secure: true, code: true, keyboard: .numberPad)
                        Button("Change code") { changeCode() }.buttonStyle(M3TonalButton())
                    }
                    if let n = codeNote {
                        Text(n).font(.system(size: 13, weight: .semibold)).foregroundColor(n.hasPrefix("Changed") ? M3.success : M3.error)
                    }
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
            .id(settings.palette)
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
        token = settings.githubToken
        agentID = settings.agentID
        agentEnv = settings.agentEnvironmentID
        saved = false
    }

    private func changeCode() {
        let new = newCode.trimmingCharacters(in: .whitespaces)
        guard settings.checkPasscode(oldCode) else { codeNote = "The current code is wrong."; return }
        guard (4...8).contains(new.count), new.allSatisfy({ $0.isNumber }) else { codeNote = "The new code needs 4 to 8 digits."; return }
        settings.setPasscode(new)
        oldCode = ""; newCode = ""
        codeNote = "Changed. The app will ask for the new code next time."
    }

    private func save() {
        let changedRepo = owner != settings.owner || repo != settings.repo || branch != settings.branch || folder != settings.folder
        settings.owner = owner.trimmingCharacters(in: .whitespaces).isEmpty ? AppSettings.defaultOwner : owner.trimmingCharacters(in: .whitespaces)
        settings.repo = repo.trimmingCharacters(in: .whitespaces).isEmpty ? AppSettings.defaultRepo : repo.trimmingCharacters(in: .whitespaces)
        settings.branch = branch.trimmingCharacters(in: .whitespaces).isEmpty ? AppSettings.defaultBranch : branch.trimmingCharacters(in: .whitespaces)
        settings.folder = folder
        settings.model = model.trimmingCharacters(in: .whitespaces).isEmpty ? AppSettings.defaultModel : model.trimmingCharacters(in: .whitespaces)
        settings.apiKey = key.trimmingCharacters(in: .whitespacesAndNewlines)
        settings.githubToken = token.trimmingCharacters(in: .whitespacesAndNewlines)
        settings.agentID = agentID.trimmingCharacters(in: .whitespacesAndNewlines)
        settings.agentEnvironmentID = agentEnv.trimmingCharacters(in: .whitespacesAndNewlines)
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
        agentID = AppSettings.defaultAgentID
        agentEnv = AppSettings.defaultAgentEnvironmentID
    }
}


/// One colour set shown the way Android's theme picker shows it: a circle with the main tone on top and two tones below.
struct PaletteSwatch: View {
    let palette: M3Palette
    let selected: Bool
    var body: some View {
        ZStack {
            Circle().fill(Color(hex: palette.high)).frame(width: 64, height: 64)
            VStack(spacing: 0) {
                Rectangle().fill(Color(hex: palette.primary)).frame(height: 24)
                HStack(spacing: 0) {
                    Rectangle().fill(Color(hex: palette.secondaryContainer))
                    Rectangle().fill(Color(hex: palette.tertiary))
                }
                .frame(height: 24)
            }
            .frame(width: 48, height: 48)
            .clipShape(Circle())
            if selected {
                Circle().fill(Color(hex: palette.onPrimary)).frame(width: 24, height: 24)
                Image(systemName: "checkmark").font(.system(size: 12, weight: .bold)).foregroundColor(Color(hex: palette.primary))
            }
        }
        .overlay(Circle().stroke(selected ? Color(hex: palette.primary) : Color.clear, lineWidth: 3).frame(width: 70, height: 70))
        .frame(width: 72, height: 72)
    }
}

/// The memory folder: imported chat histories and archived chats. Also reachable in the Files app.
struct MemoryCard: View {
    @EnvironmentObject var state: AppState
    @State private var importing = false
    @State private var note: String?
    @State private var deleting: MemoryFile?

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text("Memory").font(.system(size: 16, weight: .semibold)).foregroundColor(M3.primary)
                Spacer()
                Button { importing = true } label: { Label("Import chat JSON", systemImage: "square.and.arrow.down") }.buttonStyle(M3TonalButton())
            }
            Text("Chat history files Claude can search and read with memory_search and memory_read. When a chat gets long, its older part is moved here and replaced by a recap, so nothing is lost. The folder is Win12 Manager › memory in the Files app: you can drop JSON files there too.")
                .font(.system(size: 13)).foregroundColor(M3.onSurfaceVariant)
            if state.memoryFiles.isEmpty {
                Text("Nothing here yet.").font(.system(size: 13)).foregroundColor(M3.outline)
            }
            ForEach(state.memoryFiles) { f in
                HStack(spacing: 10) {
                    Image(systemName: "brain").foregroundColor(M3.primary)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(f.title).font(.system(size: 14, weight: .semibold)).foregroundColor(M3.onSurface).lineLimit(1)
                        Text("\(f.name) · \(f.count) messages · \(Fmt.bytes(f.bytes)) · \(Fmt.absolute.string(from: f.date))").font(.system(size: 11)).foregroundColor(M3.onSurfaceVariant).lineLimit(1)
                    }
                    Spacer()
                    Button { state.openFile("memory:" + f.name) } label: { Image(systemName: "doc.text.magnifyingglass") }.buttonStyle(M3IconButton())
                    Button { deleting = f } label: { Image(systemName: "trash") }.buttonStyle(M3IconButton())
                }
                .padding(.vertical, 4)
            }
            if let n = note { Text(n).font(.system(size: 13)).foregroundColor(M3.error) }
        }
        .m3Card()
        .onAppear { state.refreshMemory() }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.json, .plainText, .item], allowsMultipleSelection: true) { result in
            switch result {
            case .success(let urls):
                var ok = 0
                for u in urls {
                    let scoped = u.startAccessingSecurityScopedResource()
                    defer { if scoped { u.stopAccessingSecurityScopedResource() } }
                    guard let data = try? Data(contentsOf: u) else { note = "Could not read \(u.lastPathComponent)."; continue }
                    switch MemoryStore.importJSON(data: data, suggestedName: u.lastPathComponent) {
                    case .success: ok += 1
                    case .failure(let why): note = "\(u.lastPathComponent): \(why.text)"
                    }
                }
                if ok > 0 { note = "Imported \(ok) file\(ok == 1 ? "" : "s")." }
                state.refreshMemory()
            case .failure(let e): note = e.localizedDescription
            }
        }
        .alert("Delete this memory file?", isPresented: Binding(get: { deleting != nil }, set: { if !$0 { deleting = nil } })) {
            Button("Delete", role: .destructive) { if let f = deleting { MemoryStore.delete(f.name); state.refreshMemory() }; deleting = nil }
            Button("Cancel", role: .cancel) { deleting = nil }
        } message: { Text(deleting?.name ?? "") }
    }
}
