import Foundation
import SwiftUI
import WebKit
import JavaScriptCore

/// Everything the tabs share: commits, the chosen version, chat, bugs.
@MainActor
final class AppState: ObservableObject {
    let settings: AppSettings

    // Navigation
    @Published var tab = 0                       // 0 Windows 12, 1 Timeline, 2 Files, 3 Browser, 4 Settings
    let browser = BrowserModel()                 // the Browser tab's web view
    @Published var fileToOpen: FileTarget?       // set by chat steps / bugs: the Files tab opens it
    @Published var draftPrefill: String?         // text the chat box should start with ("About js/gta.js: ")

    // Timeline
    @Published var commits: [Commit] = []
    @Published var loadingCommits = false
    @Published var commitsError: String?
    @Published var moreAvailable = true
    private var page = 1

    // Version shown in tab 1 (nil = newest)
    @Published var selected: Commit?
    @Published var reloadToken = 0
    @Published var webLoading = false
    @Published var webError: String?

    // Chat
    @Published var chat: [ChatMessage] = []                // messages of the open chat
    @Published var conversations: [Conversation] = []      // every chat ever, newest first
    @Published var currentChatID: UUID?
    @Published var usageDays: [UsageDay] = []              // tokens and cost per day and model
    weak var win12WebView: WKWebView?                      // the Windows 12 tab's web view, for the page tools
    @Published var chatBusy = false
    @Published var pendingAttachments: [Attachment] = []   // files picked for the next question
    @Published var memory: String?                         // Claude's notes from the repo (MEMORY.md)
    @Published var memoryNote: String?
    @Published var unlocked = false                        // the lock code was typed this launch
    @Published var sidebarOpen = false                     // the Windows 12 side panel
    @Published var lastSave: String?                       // "Saved 1a2b3c4: fixed the dog menu"
    @Published var inspectMode = false { didSet { applyInspectMode() } }   // pencil: tap things in Windows 12
    @Published var inspectHit: InspectHit?                 // what was tapped in pencil mode
    @Published var memoryFiles: [MemoryFile] = []                  // the memory folder (Documents/memory)
    private var activeBug: UUID?                           // bug being fixed by the current chat run
    private var chatRun = 0                                // identity of the current chat task
    private var treeCache: [String: [TreeEntry]] = [:]     // full repo tree per commit sha
    private let work = Workspace()                         // Claude's unsaved edits (kept between chat runs)

    /// The whole file tree of a commit, fetched once per sha (the GitHub limit is 60 requests an hour).
    func fullTree(sha: String) async throws -> [TreeEntry] {
        if let t = treeCache[sha] { return t }
        let t = try await settings.github.tree(sha: sha)
        treeCache[sha] = t
        return t
    }
    private var memorySha: String?
    private var chatTask: Task<Void, Never>?
    private var index: CodeIndex?

    // Bugs
    @Published var bugs: [Bug] = [] { didSet { BugStore.save(bugs) } }
    @Published var findingBugs = false
    @Published var bugsNote: String?

    init(settings: AppSettings) {
        self.settings = settings
        bugs = BugStore.load()
        conversations = ChatStore.load()
        usageDays = UsageStore.load()
        if let first = conversations.first { currentChatID = first.id; chat = first.messages }
        refreshMemory()
        ClaudeAPI.onUsage = { [weak self] u, model in
            Task { @MainActor in self?.record(usage: u, model: model) }
        }
    }

    // MARK: - Chats

    /// Writes the open chat back into the list and saves everything.
    func persistChat() {
        if let id = currentChatID, let i = conversations.firstIndex(where: { $0.id == id }) {
            conversations[i].messages = Array(chat.suffix(600))
            conversations[i].updated = chat.last?.date ?? conversations[i].updated
            if conversations[i].title == "New chat" { conversations[i].title = Conversation.title(from: chat) }
        } else if !chat.isEmpty {
            let c = Conversation(title: Conversation.title(from: chat), created: chat.first?.date ?? Date(), updated: Date(), messages: chat)
            conversations.insert(c, at: 0)
            currentChatID = c.id
        }
        conversations.sort { $0.updated > $1.updated }
        ChatStore.save(conversations)
    }

    func newChat() {
        stopChat()
        persistChat()
        work.files = [:]
        chat = []
        currentChatID = nil
        index = nil
    }

    func openChat(_ id: UUID) {
        guard id != currentChatID, let c = conversations.first(where: { $0.id == id }) else { tab = 1; return }
        stopChat()
        persistChat()
        work.files = [:]
        chat = c.messages
        currentChatID = id
        tab = 1
    }

    func deleteChat(_ id: UUID) {
        if id == currentChatID { stopChat(); chat = []; currentChatID = nil }
        conversations.removeAll { $0.id == id }
        ChatStore.save(conversations)
    }

    func renameChat(_ id: UUID, to title: String) {
        guard let i = conversations.firstIndex(where: { $0.id == id }) else { return }
        let t = title.trimmingCharacters(in: .whitespaces)
        conversations[i].title = t.isEmpty ? Conversation.title(from: conversations[i].messages) : t
        ChatStore.save(conversations)
    }

    // MARK: - Usage

    func record(usage raw: Usage, model: String) {
        let u = raw.priced(for: model)
        let day = UsageStore.dayKey
        if let i = usageDays.firstIndex(where: { $0.day == day && $0.model == model }) {
            usageDays[i].usage = usageDays[i].usage + u
            usageDays[i].requests += 1
        } else {
            usageDays.append(UsageDay(day: day, model: model, usage: u, requests: 1))
        }
        UsageStore.save(usageDays)
    }

    func usage(since days: Int?) -> Usage {
        guard let days = days else { return usageDays.reduce(Usage.zero) { $0 + $1.usage } }
        let cutoff = Calendar.current.date(byAdding: .day, value: -(days - 1), to: Calendar.current.startOfDay(for: Date())) ?? Date()
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.locale = Locale(identifier: "en_US_POSIX")
        let from = f.string(from: cutoff)
        return usageDays.filter { $0.day >= from }.reduce(Usage.zero) { $0 + $1.usage }
    }
    var todayCost: Double { usage(since: 1).cost }

    /// Every attachment that was ever sent (for the Files tab) plus the ones waiting to be sent.
    var allAttachments: [Attachment] {
        UploadStore.all(referenced: pendingAttachments + chat.flatMap { $0.attachments })
    }

    func openFile(_ path: String, line: Int? = nil) {
        fileToOpen = FileTarget(path: path, line: line)
        tab = 2
    }

    func askAbout(_ path: String, line: Int? = nil) {
        draftPrefill = line.map { "About \(path) line \($0): " } ?? "About \(path): "
        tab = 1
    }

    var latest: Commit? { commits.first }
    var current: Commit? { selected ?? latest }
    var isNewest: Bool { selected == nil || selected?.sha == latest?.sha }
    var openBugCount: Int { bugs.filter { !$0.fixed }.count }

    // MARK: - Timeline

    func refreshCommits() async {
        guard !loadingCommits else { return }
        loadingCommits = true
        commitsError = nil
        do {
            let list = try await settings.github.commits(branch: settings.branch, page: 1)
            commits = list
            page = 1
            moreAvailable = list.count >= 40
            if let sel = selected, let fresh = list.first(where: { $0.sha == sel.sha }) { selected = fresh }
            await loadMemory()
        } catch {
            commitsError = error.localizedDescription
        }
        loadingCommits = false
    }

    func loadMoreCommits() async {
        guard !loadingCommits, moreAvailable else { return }
        loadingCommits = true
        do {
            let list = try await settings.github.commits(branch: settings.branch, page: page + 1)
            page += 1
            let known = Set(commits.map { $0.sha })
            commits.append(contentsOf: list.filter { !known.contains($0.sha) })
            moreAvailable = list.count >= 40
        } catch {
            commitsError = error.localizedDescription
        }
        loadingCommits = false
    }

    func open(_ commit: Commit) {
        selected = commit.sha == latest?.sha ? nil : commit
        tab = 0
    }

    func showNewest() {
        selected = nil
        tab = 0
    }

    func reloadWeb() { reloadToken += 1 }

    /// Wipes everything Windows 12 saved in the web view (accounts, setup, app data) and reloads.
    func resetWebData() {
        let types = WKWebsiteDataStore.allWebsiteDataTypes()
        WKWebsiteDataStore.default().removeData(ofTypes: types, modifiedSince: .distantPast) { [weak self] in
            self?.reloadWeb()
        }
    }

    /// Jump to the version before / after the one shown (older = +1 in the newest-first list).
    func stepVersion(_ delta: Int) {
        guard let cur = current, let i = commits.firstIndex(where: { $0.sha == cur.sha }) else { return }
        let j = i + delta
        guard commits.indices.contains(j) else { return }
        open(commits[j])
    }

    // MARK: - Chat

    private func codeIndex(for commit: Commit) -> CodeIndex {
        if let idx = index, idx.sha == commit.sha, idx.folder == settings.cleanFolder,
           idx.api.owner == settings.github.owner, idx.api.repo == settings.github.repo { return idx }
        let idx = CodeIndex(api: settings.github, sha: commit.sha, folder: settings.cleanFolder)
        index = idx
        return idx
    }

    /// Claude's notes live in the repo (ios-app/MEMORY.md), so they are updated together with the code.
    func loadMemory() async {
        guard let latest = latest, memorySha != latest.sha else { return }
        do {
            memory = try await settings.github.rawText(sha: latest.sha, path: AppSettings.memoryPath)
            memorySha = latest.sha
            memoryNote = nil
        } catch {
            memoryNote = "Couldn't load Claude's notes (\(AppSettings.memoryPath)): \(error.localizedDescription)"
        }
    }

    func clearChat() { newChat() }

    func stopChat() {
        chatTask?.cancel()
        chatTask = nil
        if chatBusy, let i = chat.lastIndex(where: { $0.streaming }) {
            chat[i].streaming = false
            if chat[i].text.isEmpty && chat[i].steps.isEmpty && chat[i].thinking.isEmpty { chat.remove(at: i) } else { chat[i].text += "\n\n(stopped)" }
        }
        chatBusy = false
        persistChat()
    }

    func addAttachment(_ a: Attachment) {
        // A chat history JSON goes into the memory folder instead, so Claude can search it any time.
        if a.name.lowercased().hasSuffix(".json"), let data = UploadStore.data(of: a) {
            Task { [weak self] in
                let result = await Task.detached(priority: .userInitiated) { MemoryStore.importJSON(data: data, suggestedName: a.name) }.value
                guard let self = self else { return }
                switch result {
                case .success(let f):
                    UploadStore.delete(a)
                    self.refreshMemory()
                    self.chat.append(ChatMessage(role: .note, text: "Saved to memory: \(f.name) (\(f.count) messages). Claude can search it with memory_search; it is also in Settings › Memory."))
                    self.persistChat()
                case .failure:
                    self.pendingAttachments.append(a)
                }
            }
            return
        }
        pendingAttachments.append(a)
    }

    func refreshMemory() {
        Task { [weak self] in
            let files = await Task.detached(priority: .utility) { MemoryStore.list() }.value
            self?.memoryFiles = files
        }
    }

    /// When a chat gets long, the older part is moved to a memory file and replaced by a short recap,
    /// so each request stays small and nothing is lost.
    func compactIfNeeded(replyID: UUID) async {
        let turns = chat.filter { $0.role == .user || $0.role == .assistant }
        let chars = turns.reduce(0) { $0 + $1.text.count + $1.thinking.count / 4 }
        guard turns.count > 44 || chars > 240_000 else { return }
        let keepFrom = max(0, chat.count - 12)
        let older = Array(chat[..<keepFrom])
        guard older.filter({ $0.role == .user || $0.role == .assistant }).count >= 6, settings.hasKey else { return }
        let title = conversations.first(where: { $0.id == currentChatID })?.title ?? Conversation.title(from: chat)
        var step = ChatStep(icon: "archivebox", title: "Compacting the chat: older messages go to memory")
        update(replyID) { $0.steps.append(step) }
        // The recap comes first; if it fails nothing is changed (it is tried again on the next question).
        let run = chatRun, chatID = currentChatID
        let earlier = older.filter { $0.role == .note && $0.text.hasPrefix("Memory recap:") }.map { $0.text }
        let api = ClaudeAPI(apiKey: settings.apiKey, model: "claude-sonnet-5-6")
        let text = older.filter { $0.role == .user || $0.role == .assistant }.map { "\($0.role.rawValue): \($0.text.prefix(3_000))" }.joined(separator: "\n\n")
        var prompt = "Write a recap of this chat for Claude to keep working from. Keep every decision, every thing that was built or changed (with file names), what the user likes and dislikes, open problems, and the user's way of talking. Under 800 words, plain text."
        if !earlier.isEmpty { prompt += "\n\nRecaps of even earlier parts, to fold in:\n" + earlier.joined(separator: "\n\n") }
        prompt += "\n\nThe chat:\n" + String(text.suffix(150_000))
        guard let s = try? await api.send(system: [], messages: [["role": "user", "content": prompt]], maxTokens: 2_500, effort: "low"),
              chatRun == run, currentChatID == chatID, !Task.isCancelled, chat.count > keepFrom else { return }
        guard let file = MemoryStore.archive(title: title, messages: older) else { return }
        refreshMemory()
        let recap = "Older part of this chat (\(file.count) messages) was moved to memory file \(file.name).\n\n" + s.trimmingCharacters(in: .whitespacesAndNewlines)
        let keep = Array(chat[keepFrom...])
        chat = [ChatMessage(role: .note, text: "Memory recap: " + recap)] + keep
        step.done = true
        update(replyID) { m in if let j = m.steps.firstIndex(where: { $0.id == step.id }) { m.steps[j].done = true } }
        persistChat()
    }
    func removeAttachment(_ a: Attachment) { pendingAttachments.removeAll { $0.id == a.id } }

    /// Tells the Windows 12 page whether taps should pick elements (pencil) or work normally (eye).
    func applyInspectMode() {
        guard let wv = win12WebView else { return }
        wv.evaluateJavaScript("window.__w12InspectSet && window.__w12InspectSet(\(inspectMode ? "true" : "false"));", completionHandler: nil)
    }

    /// Sends Claude off to fix a bug from the list: it edits the code, checks it and saves to GitHub.
    func fixBug(_ bug: Bug) { fixBugWithContext(bug, extra: nil) }

    /// Same, with extra context about where the bug is (the element tapped in pencil mode).
    func fixBugWithContext(_ bug: Bug, extra: String?) {
        guard !chatBusy else { return }
        guard settings.hasGitHubToken else {
            chat.append(ChatMessage(role: .error, text: "To let Claude save fixes, add a GitHub token in Settings first."))
            tab = 1
            return
        }
        guard isNewest else {
            chat.append(ChatMessage(role: .error, text: "An older version is being shown. Tap Newest first, then Fix it."))
            tab = 1
            return
        }
        let open = bugs.filter { !$0.fixed }
        let number = (open.firstIndex(where: { $0.id == bug.id }) ?? 0) + 1
        var q = "Fix bug \(number) from the bug list and save it to GitHub: "
        if !bug.file.isEmpty { q += bug.file + (bug.line > 0 ? " line \(bug.line)" : "") + ": " }
        q += bug.what
        if let extra = extra, !extra.isEmpty { q += "\n\nWhere it is on screen:\n" + extra }
        q += "\n\nRead the code around it first (search_code finds text and class names), make the smallest change that fixes it, run check_js on every JavaScript file you changed, then save_to_github with a short message. It gets checked off when the save works; if you find it was already fine, use mark_bug_fixed. Tell me what you changed in one or two sentences."
        tab = 1
        if sendChat(q) { activeBug = bug.id }
    }

    /// Returns false when the question was not accepted (busy, no key, no commit yet).
    @discardableResult
    func sendChat(_ raw: String) -> Bool {
        let question = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !question.isEmpty || !pendingAttachments.isEmpty, !chatBusy else { return false }
        activeBug = nil
        guard settings.hasKey else {
            chat.append(ChatMessage(role: .error, text: ClaudeError.noKey.localizedDescription))
            return false
        }
        guard let commit = current else {
            chat.append(ChatMessage(role: .error, text: "The commit list hasn't loaded yet, so there is no code to look at. Pull the timeline to refresh."))
            return false
        }
        let files = pendingAttachments
        pendingAttachments = []
        chat.append(ChatMessage(role: .user, text: question.isEmpty ? "(files attached)" : question, attachments: files))
        var reply = ChatMessage(role: .assistant, text: "", model: settings.model)
        reply.streaming = true
        chat.append(reply)
        let replyID = reply.id
        chatBusy = true
        chatRun += 1
        let run = chatRun
        chatTask = Task { [weak self] in
            guard let self = self else { return }
            do {
                await self.compactIfNeeded(replyID: replyID)
                try await self.runAgent(replyID: replyID, commit: commit)
            } catch is CancellationError {
            } catch {
                if let i = self.chat.firstIndex(where: { $0.id == replyID }) {
                    if self.chat[i].text.isEmpty && self.chat[i].steps.isEmpty && self.chat[i].thinking.isEmpty { self.chat.remove(at: i) } else { self.chat[i].streaming = false }
                }
                if !Task.isCancelled { self.chat.append(ChatMessage(role: .error, text: error.localizedDescription)) }
            }
            if let i = self.chat.firstIndex(where: { $0.id == replyID }) {
                self.chat[i].streaming = false
                for j in self.chat[i].steps.indices { self.chat[i].steps[j].done = true }
            }
            if self.chatRun == run {
                self.chatBusy = false
                self.chatTask = nil
            }
            self.persistChat()
        }
        return true
    }

    func update(_ id: UUID, _ change: (inout ChatMessage) -> Void) {
        guard let i = chat.firstIndex(where: { $0.id == id }) else { return }
        change(&chat[i])
    }

    /// The agent loop: stream an answer; when Claude calls tools, run them, send the results back, repeat.
    private func runAgent(replyID: UUID, commit: Commit) async throws {
        let claude = ClaudeAPI(apiKey: settings.apiKey, model: settings.model)
        let idx = codeIndex(for: commit)
        let files = try await idx.codeFiles()
        if memory == nil { await loadMemory() }
        let system = systemBlocks(files: files, commit: commit)
        var messages = historyMessages(excluding: replyID)
        let tools = Self.tools + Self.pageTools + [Self.drawTool, Self.agentTool]
        // Edits already saved in an earlier run belong to an older head; forget that overlay when the head moved.
        if work.head != latest?.sha { work.committed = [:]; work.head = latest?.sha }
        work.savedFrom = nil
        var rounds = 0
        var emptyRetries = 0
        var lastDrop: String? = nil
        while rounds < 40 {
            try Task.checkCancellation()
            var finished: (stop: String, content: [[String: Any]])?
            var calls: [(id: String, name: String, input: [String: Any])] = []
            var roundText = ""
            var dropped: Error?
            do {
                for try await ev in claude.stream(system: system, messages: messages, tools: tools, maxTokens: 16_000, effort: settings.effort) {
                    try Task.checkCancellation()
                    switch ev {
                    case .thinking(let t): update(replyID) { $0.thinking += t }
                    case .text(let t): roundText += t; update(replyID) { $0.text += t }
                    case .toolUse(let id, let name, let input): calls.append((id, name, input))
                    case .finished(let stop, let content): finished = (stop, content)
                    case .usage(let u, let served):
                        let priced = u.priced(for: served ?? settings.model)
                        update(replyID) { $0.usage = ($0.usage ?? .zero) + priced; if let s = served, s != $0.model { $0.model = s } }
                        record(usage: u, model: served ?? settings.model)
                    }
                }
            } catch is CancellationError { throw CancellationError() }
            catch let e as URLError { dropped = e }
            catch ClaudeError.network(let m) { dropped = ClaudeError.network(m) }
            // The network cut the reply off: try the same round again (nothing was added to the conversation).
            if let e = dropped {
                let why = (e as? ClaudeError).map { $0.localizedDescription } ?? e.localizedDescription
                lastDrop = why
                guard emptyRetries < 4 else { throw e }
                emptyRetries += 1
                let wait = [3, 6, 12, 20][min(emptyRetries - 1, 3)]
                var step = ChatStep(icon: "arrow.clockwise", title: "\(why.prefix(160)) — trying again in \(wait) s (\(emptyRetries) of 4)")
                step.done = true
                update(replyID) { $0.steps.append(step); if !roundText.isEmpty { $0.text = String($0.text.dropLast(roundText.count)) } }
                try await Task.sleep(nanoseconds: UInt64(wait) * 1_000_000_000)
                continue
            }
            guard let fin = finished else { throw ClaudeError.badOutput }
            // After a server-side fallback the first model's tool_use blocks are dropped; only run the ones still there.
            if fin.content.contains(where: { ($0["type"] as? String) == "fallback" }) {
                let echoed = Set(fin.content.compactMap { ($0["type"] as? String) == "tool_use" ? $0["id"] as? String : nil })
                calls = calls.filter { echoed.contains($0.id) }
            }
            // Nothing came back (the connection dropped, or Claude stopped after thinking): try once more by itself.
            if calls.isEmpty, roundText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty, fin.stop != "max_tokens", emptyRetries < 2 {
                emptyRetries += 1
                var step = ChatStep(icon: "arrow.clockwise", title: fin.stop.isEmpty ? "The connection dropped, trying again" : "Claude stopped early, asking it to continue")
                step.done = true
                update(replyID) { $0.steps.append(step) }
                if !fin.stop.isEmpty, !fin.content.isEmpty {
                    messages.append(["role": "assistant", "content": fin.content])
                    messages.append(["role": "user", "content": "You stopped without doing anything or writing anything. Please continue: do the task with the tools, then write your answer."])
                }
                continue
            }
            if fin.stop == "tool_use", !calls.isEmpty {
                messages.append(["role": "assistant", "content": fin.content])
                var results: [[String: Any]] = []
                for c in calls {
                    try Task.checkCancellation()
                    var step = Self.pageStep(for: c.name, input: c.input) ?? Self.step(for: c.name, input: c.input)
                    update(replyID) { $0.steps.append(step) }
                    let out: Any
                    if Self.pageToolNames.contains(c.name) { out = await runPageTool(name: c.name, input: c.input) }
                    else if c.name == "draw_picture" { out = await runDrawTool(input: c.input, replyID: replyID) }
                    else if c.name == "run_agent" { out = await runAgentTool(input: c.input, replyID: replyID) }
                    else { out = await runTool(name: c.name, input: c.input, idx: idx, files: files, work: work) }
                    step.done = true
                    update(replyID) { m in if let j = m.steps.firstIndex(where: { $0.id == step.id }) { m.steps[j].done = true } }
                    results.append(["type": "tool_result", "tool_use_id": c.id, "content": out])
                }
                messages.append(["role": "user", "content": results])
                // Text written before a tool call stays; the final answer continues under it.
                update(replyID) { if !$0.text.isEmpty && !$0.text.hasSuffix("\n\n") { $0.text += "\n\n" } }
                rounds += 1
                continue
            }
            if fin.stop == "max_tokens" { update(replyID) { $0.text += "\n\n(The answer was cut off because it got too long.)" } }
            rounds = -1
            break
        }
        if rounds >= 0 { update(replyID) { $0.text += "\n\n(Stopped after \(rounds) rounds of tool steps. Ask me to continue if there is more to do.)" } }
        update(replyID) { if $0.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { $0.text = lastDrop.map { "(No answer arrived, even after retrying. Last problem: \($0))" } ?? "(Claude finished without writing an answer, even after a retry. Try again, or pick a lower effort.)" } }
    }

    /// Instructions, Claude's notes and the file list. The notes and the file list get cache breakpoints.
    private func systemBlocks(files: [TreeEntry], commit: Commit) -> [SystemBlock] {
        var blocks = [SystemBlock(text: ContextBuilder.instructions(settings: settings, commit: commit))]
        if let m = memory, !m.isEmpty {
            blocks.append(SystemBlock(text: "===== Your notes from earlier sessions (MEMORY.md) =====\n" + m, cached: true))
        }
        let mem = MemoryStore.summaryForPrompt()
        if !mem.isEmpty { blocks.append(SystemBlock(text: mem)) }
        let recaps = chat.filter { $0.role == .note && $0.text.hasPrefix("Memory recap:") }.map { $0.text }
        if !recaps.isEmpty { blocks.append(SystemBlock(text: "Earlier part of this chat, compacted (the full messages are in the memory file named below):\n" + recaps.joined(separator: "\n\n"))) }
        blocks.append(SystemBlock(text: "Code files in this version (use the tools to read them; paths are relative to the Windows 12 folder):\n" + ContextBuilder.fileList(files), cached: true))
        if !work.files.isEmpty {
            blocks.append(SystemBlock(text: "Unsaved edits are waiting in the workspace from earlier: " + work.files.keys.sorted().joined(separator: ", ") + ". read_file shows them. Save them with save_to_github when they are ready, or tell the user if they should be dropped."))
        }
        if commit.sha != latest?.sha {
            blocks.append(SystemBlock(text: "An OLDER version is being shown right now, so saving is disabled. If a change is wanted, ask the user to tap Newest first."))
        }
        return blocks
    }

    /// Earlier turns as API messages. Attachments are re-sent for the last few user turns only.
    private func historyMessages(excluding replyID: UUID) -> [[String: Any]] {
        let turns = chat.filter { ($0.role == .user || $0.role == .assistant) && $0.id != replyID }
        let recent = Array(turns.suffix(30))
        let userIdx = recent.indices.filter { recent[$0].role == .user }
        let withFiles = Set(userIdx.suffix(4))
        var out: [[String: Any]] = []
        let attachmentBudget = 18_000_000   // raw bytes; base64 adds a third, the API takes 32 MB per request
        var usedBytes = 0
        for (i, m) in recent.enumerated() {
            if m.role == .assistant {
                let t = m.text.trimmingCharacters(in: .whitespacesAndNewlines)
                if !t.isEmpty { out.append(["role": "assistant", "content": t]) }
                continue
            }
            var content: [[String: Any]] = []
            let size = m.attachments.reduce(0) { $0 + $1.bytes }
            if withFiles.contains(i), usedBytes + size <= attachmentBudget {
                usedBytes += size
                for a in m.attachments { content.append(contentsOf: UploadStore.blocks(for: a)) }
            } else if !m.attachments.isEmpty {
                content.append(["type": "text", "text": "(files attached earlier: " + m.attachments.map { $0.name }.joined(separator: ", ") + ")"])
            }
            content.append(["type": "text", "text": m.text])
            out.append(["role": "user", "content": content])
        }
        while let first = out.first, (first["role"] as? String) != "user" { out.removeFirst() }
        // Two turns of the same role in a row are merged (an assistant turn that was stopped, for example).
        var merged: [[String: Any]] = []
        for m in out {
            if let last = merged.last, (last["role"] as? String) == (m["role"] as? String) {
                let lc = last["content"], mc = m["content"]
                var blocks: [[String: Any]] = []
                for c in [lc, mc] {
                    if let s = c as? String { blocks.append(["type": "text", "text": s]) }
                    else if let b = c as? [[String: Any]] { blocks.append(contentsOf: b) }
                }
                merged[merged.count - 1]["content"] = blocks
            } else {
                merged.append(m)
            }
        }
        return merged
    }

    // MARK: - Tools Claude can use

    static let tools: [ClaudeTool] = [
        ClaudeTool(name: "read_file", description: "Read part of a file from the Windows 12 repo at the version being shown. Lines come back numbered. Read at most 300 lines per call; call again with other line numbers to see more.",
                   input: ["type": "object", "properties": ["path": ["type": "string", "description": "File path exactly as in the file list"], "start_line": ["type": "integer", "description": "First line (1-based), default 1"], "end_line": ["type": "integer", "description": "Last line, default start_line + 199"]], "required": ["path"]]),
        ClaudeTool(name: "search_code", description: "Search all code files (html/js/css) of the shown version for a word or phrase (case-insensitive). Returns up to 60 matching lines as path:line: text.",
                   input: ["type": "object", "properties": ["query": ["type": "string"], "path": ["type": "string", "description": "Only search this file (optional)"]], "required": ["query"]]),
        ClaudeTool(name: "list_files", description: "List files in the repo at the shown version, including assets, with sizes. Optional folder prefix to narrow it down.",
                   input: ["type": "object", "properties": ["folder": ["type": "string", "description": "Only list paths under this folder (optional)"]], "required": []]),
        ClaudeTool(name: "recent_commits", description: "The newest commits (versions) in the timeline: short sha, date and message.",
                   input: ["type": "object", "properties": ["count": ["type": "integer", "description": "How many, default 15, max 40"]], "required": []]),
        ClaudeTool(name: "commit_changes", description: "What one commit changed: the list of files and the diff (trimmed).",
                   input: ["type": "object", "properties": ["sha": ["type": "string", "description": "Full or short sha from recent_commits"]], "required": ["sha"]]),
        ClaudeTool(name: "edit_file", description: "Change a file: replace old_text with new_text. old_text must appear exactly once in the file (copy it exactly from read_file output, without the line-number prefixes; include a few surrounding lines to make it unique). The change is kept in a workspace until save_to_github.",
                   input: ["type": "object", "properties": ["path": ["type": "string"], "old_text": ["type": "string"], "new_text": ["type": "string"]], "required": ["path", "old_text", "new_text"]]),
        ClaudeTool(name: "write_file", description: "Create a new file or replace a small file completely. For existing big files use edit_file instead.",
                   input: ["type": "object", "properties": ["path": ["type": "string"], "content": ["type": "string"]], "required": ["path", "content"]]),
        ClaudeTool(name: "check_js", description: "Check a JavaScript file in the workspace for syntax errors (it is parsed, not run). Always run this on every .js file you changed before saving.",
                   input: ["type": "object", "properties": ["path": ["type": "string"]], "required": ["path"]]),
        ClaudeTool(name: "open_page", description: "Open a web page by URL and read its text (scripts, styles and tags removed, up to 40,000 characters). Use it to look at links from pages the user sent you, documentation, or a search like https://duckduckgo.com/html/?q=words.",
                   input: ["type": "object", "properties": ["url": ["type": "string"]], "required": ["url"]]),
        ClaudeTool(name: "list_bugs", description: "The bug list from the app: numbered open bugs (file, line, what is wrong) and the fixed ones.",
                   input: ["type": "object", "properties": [:], "required": []]),
        ClaudeTool(name: "mark_bug_fixed", description: "Check off a bug in the app's bug list after you fixed and saved it. Use the number from list_bugs or the Fix request.",
                   input: ["type": "object", "properties": ["number": ["type": "integer"]], "required": ["number"]]),
        ClaudeTool(name: "add_bug", description: "Add a bug you noticed to the app's bug list.",
                   input: ["type": "object", "properties": ["file": ["type": "string"], "line": ["type": "integer"], "what": ["type": "string"]], "required": ["what"]]),
        ClaudeTool(name: "memory_list", description: "The memory folder: JSON files of earlier chats (older parts of long chats, and chat histories the user imported, including the whole project chat from Claude Code). Each line: file name, title, message count, date.",
                   input: ["type": "object", "properties": [:], "required": []]),
        ClaudeTool(name: "memory_search", description: "Search every message in the memory folder. All words of the query must appear in a message. Returns file, message index, role and a snippet; read around a hit with memory_read. Use it whenever the user mentions something from before, asks what was decided, or says 'remember'.",
                   input: ["type": "object", "properties": ["query": ["type": "string"], "limit": ["type": "integer", "description": "max hits, default 20"], "file": ["type": "string", "description": "only this file (optional)"]], "required": ["query"]]),
        ClaudeTool(name: "memory_read", description: "Read messages of a memory file by index: start and count (up to 80). Oldest first.",
                   input: ["type": "object", "properties": ["file": ["type": "string"], "start": ["type": "integer"], "count": ["type": "integer"]], "required": ["file"]]),
        ClaudeTool(name: "save_to_github", description: "Commit every changed file in the workspace to the branch on GitHub in one commit. The cache version in index.html is bumped for you. The app then reloads Windows 12 with the new version and the website updates in about two minutes. Write a short, friendly commit message that says what changed.",
                   input: ["type": "object", "properties": ["message": ["type": "string"]], "required": ["message"]]),
    ]

    static func step(for name: String, input: [String: Any]) -> ChatStep {
        switch name {
        case "read_file":
            let path = input["path"] as? String ?? "?"
            let a = (input["start_line"] as? Int) ?? 1, b = (input["end_line"] as? Int) ?? (a + 199)
            return ChatStep(icon: "doc.text", title: "Reading \(path) lines \(a) to \(b)", path: path, line: a)
        case "search_code":
            return ChatStep(icon: "magnifyingglass", title: "Searching for \u{201C}\(input["query"] as? String ?? "")\u{201D}" + ((input["path"] as? String).map { " in \($0)" } ?? ""), path: input["path"] as? String)
        case "list_files": return ChatStep(icon: "folder", title: "Listing files" + ((input["folder"] as? String).map { " in \($0)" } ?? ""))
        case "recent_commits": return ChatStep(icon: "clock.arrow.circlepath", title: "Looking at recent versions")
        case "commit_changes": return ChatStep(icon: "plus.forwardslash.minus", title: "Reading the changes in \(String((input["sha"] as? String ?? "").prefix(7)))")
        case "edit_file":
            let path = input["path"] as? String ?? "?"
            return ChatStep(icon: "pencil", title: "Editing \(path)", path: path)
        case "write_file":
            let path = input["path"] as? String ?? "?"
            return ChatStep(icon: "square.and.pencil", title: "Writing \(path)", path: path)
        case "check_js":
            let path = input["path"] as? String ?? "?"
            return ChatStep(icon: "checkmark.shield", title: "Checking \(path) for errors", path: path)
        case "save_to_github": return ChatStep(icon: "icloud.and.arrow.up", title: "Saving to GitHub: \(input["message"] as? String ?? "")")
        case "list_bugs": return ChatStep(icon: "ladybug", title: "Looking at the bug list")
        case "mark_bug_fixed": return ChatStep(icon: "checkmark.circle", title: "Checking off bug \(input["number"] as? Int ?? 0)")
        case "add_bug": return ChatStep(icon: "ladybug", title: "Adding a bug: \((input["what"] as? String ?? "").prefix(50))")
        case "memory_list": return ChatStep(icon: "brain", title: "Looking at the memory folder")
        case "memory_search": return ChatStep(icon: "brain", title: "Remembering: \((input["query"] as? String ?? "").prefix(60))")
        case "memory_read": return ChatStep(icon: "brain", title: "Reading memory \((input["file"] as? String ?? "").prefix(50)) from \(input["start"] as? Int ?? 0)")
        case "open_page": return ChatStep(icon: "safari", title: "Opening \((input["url"] as? String ?? "").prefix(80))")
        case "run_agent": return ChatStep(icon: "sparkles", title: "Asking the special agent: \((input["task"] as? String ?? "").prefix(70))")
        default: return ChatStep(icon: "wrench", title: name)
        }
    }

    private func runTool(name: String, input: [String: Any], idx: CodeIndex, files: [TreeEntry], work: Workspace) async -> String {
        /// Current text of a file: the workspace copy if it was edited, else the shown version.
        func current(_ path: String) async throws -> String {
            if let t = work.files[path] { return t }
            if let t = work.committed[path] { return t }
            return try await idx.text(of: path)
        }
        do {
            switch name {
            case "read_file":
                guard let path = input["path"] as? String else { return "Error: path is required." }
                let text = try await current(path)
                let lines = text.components(separatedBy: "\n")
                let a = max(1, (input["start_line"] as? Int) ?? 1)
                guard a <= lines.count else { return "The file has only \(lines.count) lines." }
                var b = min(lines.count, max(a, (input["end_line"] as? Int) ?? (a + 199)))
                if b - a >= 300 { b = a + 299 }
                b = min(b, lines.count)
                var out = "\(path): lines \(a)-\(b) of \(lines.count)\n" + CodeIndex.numbered(Array(lines[(a - 1)..<b]), from: a - 1)
                if out.count > 60_000 { out = String(out.prefix(60_000)) + "\n…(cut: ask for fewer lines)" }
                return out
            case "search_code":
                guard let q = input["query"] as? String, !q.isEmpty else { return "Error: query is required." }
                let only = input["path"] as? String
                let needle = q.lowercased()
                var hits: [String] = []
                var searched = 0
                for f in files where only == nil || f.path == only {
                    guard let text = try? await current(f.path) else { continue }
                    searched += 1
                    for (i, line) in text.components(separatedBy: "\n").enumerated() where line.lowercased().contains(needle) {
                        let t = line.trimmingCharacters(in: .whitespaces)
                        hits.append("\(f.path):\(i + 1): " + (t.count > 160 ? String(t.prefix(160)) + "…" : t))
                        if hits.count >= 60 { break }
                    }
                    if hits.count >= 60 { break }
                }
                if hits.isEmpty { return "No matches for \"\(q)\" in \(searched) files." }
                return "\(hits.count) match\(hits.count == 1 ? "" : "es")\(hits.count >= 60 ? " (first 60)" : ""):\n" + hits.joined(separator: "\n")
            case "list_files":
                let all = try await fullTree(sha: idx.sha)
                let folder = settings.cleanFolder
                let prefix = folder.isEmpty ? "" : folder + "/"
                let sub = (input["folder"] as? String ?? "").trimmingCharacters(in: CharacterSet(charactersIn: "/ "))
                var rows: [String] = []
                for e in all where e.path.hasPrefix(prefix) {
                    let rel = String(e.path.dropFirst(prefix.count))
                    if !sub.isEmpty && !rel.hasPrefix(sub + "/") && rel != sub { continue }
                    rows.append("\(rel) (\(Fmt.bytes(e.size ?? 0)))")
                }
                let shown = rows.prefix(400)
                return "\(rows.count) files\(rows.count > 400 ? ", first 400 shown; pass a folder to narrow it" : ""):\n" + shown.joined(separator: "\n")
            case "recent_commits":
                let n = min(40, max(1, (input["count"] as? Int) ?? 15))
                return commits.prefix(n).map { "\($0.shortSha)  \(Fmt.absolute.string(from: $0.date))  \($0.title)" }.joined(separator: "\n")
            case "commit_changes":
                guard let short = input["sha"] as? String else { return "Error: sha is required." }
                let sha = commits.first { $0.sha.hasPrefix(short) }?.sha ?? short
                let d = try await settings.github.commitDetail(sha: sha)
                var out = "Commit \(String(sha.prefix(7)))\n"
                var used = 0
                for f in d.files ?? [] {
                    out += "\n--- \(f.filename) (\(f.status))\n"
                    if let p = f.patch, used < 40_000 { let chunk = String(p.prefix(12_000)); out += chunk + (p.count > 12_000 ? "\n…(diff trimmed)\n" : "\n"); used += chunk.count }
                }
                return out
            case "edit_file":
                guard let path = input["path"] as? String, let old = input["old_text"] as? String, let new = input["new_text"] as? String else { return "Error: path, old_text and new_text are required." }
                guard !old.isEmpty else { return "Error: old_text is empty. To add to a file, include a line that is already there in old_text and repeat it in new_text." }
                let text = try await current(path)
                let n = text.components(separatedBy: old).count - 1
                if n == 0 {
                    // Second chance: the model often loses or adds trailing spaces.
                    let trimmedOld = old.trimmingCharacters(in: .whitespacesAndNewlines)
                    let m = trimmedOld.isEmpty ? 0 : text.components(separatedBy: trimmedOld).count - 1
                    if m == 1 {
                        work.files[path] = text.replacingOccurrences(of: trimmedOld, with: new.trimmingCharacters(in: .whitespacesAndNewlines))
                        return "Edited \(path) (matched after trimming spaces). Run check_js on it if it is JavaScript."
                    }
                    return "Error: old_text was not found in \(path). Read the lines again and copy them exactly (no line-number prefixes)."
                }
                if n > 1 { return "Error: old_text appears \(n) times in \(path). Include more surrounding lines so it matches only once." }
                work.files[path] = text.replacingOccurrences(of: old, with: new)
                let line = (text.components(separatedBy: old).first ?? "").components(separatedBy: "\n").count
                return "Edited \(path) at line \(line). Changes are in the workspace (\(work.files.count) file\(work.files.count == 1 ? "" : "s") changed). Run check_js on changed .js files, then save_to_github."
            case "write_file":
                guard let path = input["path"] as? String, let content = input["content"] as? String else { return "Error: path and content are required." }
                guard !path.hasPrefix("/"), !path.contains(".."), !path.isEmpty else { return "Error: bad path." }
                work.files[path] = content
                return "Wrote \(path) (\(content.components(separatedBy: "\n").count) lines) to the workspace."
            case "check_js":
                guard let path = input["path"] as? String else { return "Error: path is required." }
                let text = try await current(path)
                return Workspace.checkJS(text, name: path)
            case "list_bugs":
                if bugs.isEmpty { return "The bug list is empty." }
                var out = "Open bugs:\n"
                var n = 0
                for b in bugs where !b.fixed { n += 1; out += "\(n). \(b.file.isEmpty ? "(no file)" : b.file)\(b.line > 0 ? " line \(b.line)" : ""): \(b.what)\n" }
                if n == 0 { out += "(none)\n" }
                let fixed = bugs.filter { $0.fixed }
                if !fixed.isEmpty { out += "\nFixed: " + fixed.prefix(20).map { $0.what }.joined(separator: "; ") }
                return out
            case "mark_bug_fixed":
                guard let n = input["number"] as? Int else { return "Error: number is required." }
                let open = bugs.filter { !$0.fixed }
                guard n >= 1, n <= open.count else { return "Error: there is no open bug \(n). Call list_bugs." }
                if let i = bugs.firstIndex(where: { $0.id == open[n - 1].id }) { bugs[i].fixed = true }
                if activeBug == open[n - 1].id { activeBug = nil }
                return "Checked off: \(open[n - 1].what)"
            case "memory_list":
                let files = await Task.detached(priority: .userInitiated) { MemoryStore.list() }.value
                if files.isEmpty { return "The memory folder is empty. Chats are archived here when they get long, and the user can import chat history JSON files." }
                return files.map { "\($0.name): \u{201C}\($0.title)\u{201D}, \($0.count) messages, \(Fmt.absolute.string(from: $0.date)), from \($0.source)" }.joined(separator: "\n")
            case "memory_search":
                guard let q = input["query"] as? String, !q.trimmingCharacters(in: .whitespaces).isEmpty else { return "Error: query is required." }
                let limit = max(1, min(input["limit"] as? Int ?? 20, 60)), only = input["file"] as? String
                let hits = await Task.detached(priority: .userInitiated) { MemoryStore.search(q, limit: limit, file: only) }.value
                if hits.isEmpty { return "No message in memory contains all of: \(q). Try fewer or different words." }
                return hits.map { "\($0.file) [\($0.index)] \($0.role)\($0.time.map { " " + String($0.prefix(10)) } ?? ""): \($0.snippet)" }.joined(separator: "\n")
            case "memory_read":
                guard let f = input["file"] as? String, !f.isEmpty else { return "Error: file is required." }
                let start = input["start"] as? Int ?? 0, count = input["count"] as? Int ?? 30
                return await Task.detached(priority: .userInitiated) { MemoryStore.read(f, start: start, count: count) }.value
            case "add_bug":
                guard let what = input["what"] as? String, !what.isEmpty else { return "Error: what is required." }
                var b = Bug(file: input["file"] as? String ?? "", line: input["line"] as? Int ?? 0, what: what, commit: self.current?.shortSha)
                b.foundBy = "claude"
                bugs.insert(b, at: 0)
                return "Added to the bug list."
            case "open_page":
                guard let raw = input["url"] as? String, let u = URL(string: raw.trimmingCharacters(in: .whitespaces)), let scheme = u.scheme?.lowercased(), scheme == "https" || scheme == "http", u.host != nil else { return "Error: a full http(s) URL is required." }
                var r = URLRequest(url: u, timeoutInterval: 30)
                r.setValue("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1", forHTTPHeaderField: "User-Agent")
                r.setValue("text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5", forHTTPHeaderField: "Accept")
                let (data, resp) = try await URLSession.shared.data(for: r)
                let http = resp as? HTTPURLResponse
                guard let code = http?.statusCode, (200..<400).contains(code) else { return "Error: the page answered with status \(http?.statusCode ?? 0)." }
                let mime = http?.mimeType ?? ""
                if mime.contains("image") || mime.contains("pdf") || mime.contains("octet") { return "That is a \(mime) file, not a web page (\(Fmt.bytes(data.count)))." }
                let raw2 = String(data: data.prefix(3_000_000), encoding: .utf8) ?? String(data: data.prefix(3_000_000), encoding: .isoLatin1) ?? ""
                let text = Workspace.htmlToText(raw2)
                let title = raw2.range(of: #"<title[^>]*>([\s\S]*?)</title>"#, options: [.regularExpression, .caseInsensitive]).map { String(raw2[$0]).replacingOccurrences(of: #"</?title[^>]*>"#, with: "", options: [.regularExpression, .caseInsensitive]) } ?? ""
                var out = "Page: \(u.absoluteString)\nTitle: \(title.trimmingCharacters(in: .whitespacesAndNewlines))\n\n" + text
                if out.count > 40_000 { out = String(out.prefix(40_000)) + "\n…(cut at 40,000 characters)" }
                return out
            case "save_to_github":
                guard settings.hasGitHubToken else { return "Error: there is no GitHub token in Settings, so nothing can be saved. Ask the user to add one." }
                guard !work.files.isEmpty else { return "Error: nothing has been changed yet. Use edit_file or write_file first." }
                guard idx.sha == work.head || idx.sha == latest?.sha || idx.sha == work.savedFrom else { return "Error: an older version is being shown, so saving would wipe out newer changes. Ask the user to tap Newest, then try again." }
                let message = (input["message"] as? String ?? "Update from the Win12 Manager app").trimmingCharacters(in: .whitespacesAndNewlines)
                // Refuse to save JavaScript that does not parse.
                for (p, t) in work.files where p.hasSuffix(".js") || p.hasSuffix(".mjs") {
                    let r = Workspace.checkJS(t, name: p)
                    if r.hasPrefix("Syntax error") { return "Error: \(p) has a problem, fix it first: \(r)" }
                }
                for (p, t) in work.files where Workspace.looksSecret(t) {
                    return "Error: \(p) looks like it contains a key or token. Secrets are never saved to the repo."
                }
                // Bump the cache token in index.html unless it was changed by hand.
                var files = work.files
                if let html = try? await current("index.html"), let bumped = Workspace.bumpVersion(in: html), bumped.html != html {
                    files["index.html"] = bumped.html
                }
                let folder = settings.cleanFolder
                var full: [String: String] = [:]
                for (p, t) in files { full[folder.isEmpty ? p : folder + "/" + p] = t }
                let branch = settings.branch.trimmingCharacters(in: .whitespaces).isEmpty ? AppSettings.defaultBranch : settings.branch.trimmingCharacters(in: .whitespaces)
                let sha = try await settings.github.commit(branch: branch, files: full, message: message + "\n\nMade with Claude in the Win12 Manager app.", expectedHead: work.head)
                let changed = files.keys.sorted()
                work.committed.merge(files) { _, new in new }
                work.files = [:]
                work.head = sha
                work.savedFrom = idx.sha
                lastSave = "Saved \(String(sha.prefix(7))): \(message)"
                if let b = activeBug, let i = bugs.firstIndex(where: { $0.id == b }) { bugs[i].fixed = true }
                activeBug = nil
                await refreshCommits()
                return "Saved as commit \(String(sha.prefix(7))) on \(branch). Files: \(changed.joined(separator: ", ")). The app is reloading Windows 12 with this version; the website updates in about two minutes."
            default:
                return "Error: unknown tool \(name)."
            }
        } catch {
            return "Error: \(error.localizedDescription)"
        }
    }

    /// Asks Claude (briefly) which files are worth reading for a question (used by Find bugs).
    private func pickFiles(claude: ClaudeAPI, files: [TreeEntry], question: String) async throws -> [String] {
        let schema: [String: Any] = [
            "type": "object",
            "properties": ["files": ["type": "array", "items": ["type": "string"]]],
            "required": ["files"],
            "additionalProperties": false,
        ]
        let prompt = "Here are the code files of a browser-based Windows 12 simulation:\n\n" + ContextBuilder.fileList(files) +
            "\n\nQuestion from the user: \"\(question)\"\n\nWhich files (at most 6, exact paths from the list) should be read to answer it? " +
            "Pick the most likely ones; skip index.html."
        let text = try await claude.send(system: [SystemBlock(text: "You pick files. Answer with JSON only.")],
                                         messages: [["role": "user", "content": prompt]],
                                         maxTokens: 4_000, effort: "low", schema: schema)
        guard let data = text.data(using: .utf8),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let list = obj["files"] as? [String] else { return [] }
        return Array(list.prefix(6))
    }

    // MARK: - Bugs

    func addBug(file: String, line: Int, what: String) {
        bugs.insert(Bug(file: file, line: line, what: what, commit: current?.shortSha), at: 0)
    }

    func toggleFixed(_ bug: Bug) {
        guard let i = bugs.firstIndex(where: { $0.id == bug.id }) else { return }
        bugs[i].fixed.toggle()
    }

    func delete(_ bug: Bug) {
        bugs.removeAll { $0.id == bug.id }
    }

    /// Asks Claude to check the code of the shown version and adds what it finds.
    func findBugs() {
        guard !findingBugs else { return }
        guard settings.hasKey else { bugsNote = ClaudeError.noKey.localizedDescription; return }
        guard let commit = current else { bugsNote = "The commit list hasn't loaded yet."; return }
        findingBugs = true
        bugsNote = "Claude is reading the code of \(commit.shortSha)…"
        Task {
            do {
                let found = try await runBugCheck(commit: commit)
                var added = 0
                for b in found {
                    let dup = bugs.contains { $0.file == b.file && $0.line == b.line && $0.what == b.what }
                    if !dup { bugs.insert(b, at: 0); added += 1 }
                }
                bugsNote = found.isEmpty ? "Claude found no bugs in the changed code of \(commit.shortSha)."
                    : "Claude found \(found.count) bug\(found.count == 1 ? "" : "s") (\(added) new)."
            } catch {
                bugsNote = error.localizedDescription
            }
            findingBugs = false
        }
    }

    private func runBugCheck(commit: Commit) async throws -> [Bug] {
        let claude = ClaudeAPI(apiKey: settings.apiKey, model: settings.model)
        let idx = codeIndex(for: commit)
        let files = try await idx.codeFiles()
        let detail = try await settings.github.commitDetail(sha: commit.sha)
        let folder = settings.cleanFolder
        let prefix = folder.isEmpty ? "" : folder + "/"

        // The code files this commit changed, with the line ranges of the changes.
        var targets: [(path: String, ranges: [ClosedRange<Int>])] = []
        for f in detail.files ?? [] where f.status != "removed" && f.filename.hasPrefix(prefix) {
            let rel = String(f.filename.dropFirst(prefix.count))
            guard files.contains(where: { $0.path == rel }) else { continue }
            targets.append((rel, Self.hunkRanges(f.patch ?? "")))
        }
        var checked = "the code this version changed"
        if targets.isEmpty {
            checked = "the main files"
            let picked = (try? await pickFiles(claude: claude, files: files, question: "Which files most likely contain bugs? Prefer the main scripts.")) ?? []
            targets = picked.filter { p in files.contains { $0.path == p } }.map { (path: $0, ranges: [ClosedRange<Int>]()) }
            if targets.isEmpty, let first = files.first(where: { $0.path.hasSuffix(".js") }) { targets = [(first.path, [])] }
        }

        var snippets: [CodeSnippet] = []
        var used = 0
        for t in targets.prefix(12) {
            let room = ContextBuilder.totalLimit - used
            guard room > 4_000 else { break }
            if let s = try? await idx.snippet(for: t.path, keywords: [], focusLines: t.ranges, limit: min(ContextBuilder.fileLimit, room)) {
                snippets.append(s)
                used += s.text.count
            }
        }
        guard !snippets.isEmpty else { throw GitHubError.notFound("code files of \(commit.shortSha)") }

        var code = ""
        for s in snippets { code += "\n\n===== \(s.path)\(s.partial ? " (parts)" : "") =====\n" + s.text }
        let system = [SystemBlock(text: ContextBuilder.instructions(settings: settings, commit: commit)),
                      SystemBlock(text: code, cached: true)]
        let schema: [String: Any] = [
            "type": "object",
            "properties": [
                "bugs": [
                    "type": "array",
                    "items": [
                        "type": "object",
                        "properties": [
                            "file": ["type": "string"],
                            "line": ["type": "integer"],
                            "what": ["type": "string"],
                        ],
                        "required": ["file", "line", "what"],
                        "additionalProperties": false,
                    ],
                ],
            ],
            "required": ["bugs"],
            "additionalProperties": false,
        ]
        let ask = "Check \(checked) above for real bugs: things that throw, wrong logic, typos in names, missing " +
            "null checks that will fail, broken event handling. Skip style nits and guesses. List at most 12, most " +
            "important first. For each one give the file path exactly as shown, the line number from the \"N|\" prefix, " +
            "and one short plain sentence saying what is wrong."
        let text = try await claude.send(system: system, messages: [["role": "user", "content": ask]],
                                         maxTokens: 16_000, effort: "high", schema: schema)
        guard let data = text.data(using: .utf8),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let list = obj["bugs"] as? [[String: Any]] else { throw ClaudeError.badOutput }
        return list.compactMap { b in
            guard let file = b["file"] as? String, let what = b["what"] as? String else { return nil }
            let line = (b["line"] as? Int) ?? Int((b["line"] as? Double) ?? 0)
            return Bug(file: file, line: line, what: what, foundBy: "claude", commit: commit.shortSha)
        }
    }

    /// Line ranges (in the new file) from the "@@ -a,b +c,d @@" headers of a unified diff.
    static func hunkRanges(_ patch: String) -> [ClosedRange<Int>] {
        var out: [ClosedRange<Int>] = []
        for line in patch.split(separator: "\n") where line.hasPrefix("@@") {
            guard let plus = line.range(of: "+") else { continue }
            let rest = line[plus.upperBound...]
            let spec = rest.split(separator: " ").first.map(String.init) ?? ""
            let parts = spec.split(separator: ",").map { Int($0) ?? 0 }
            guard let start = parts.first, start > 0 else { continue }
            let count = parts.count > 1 ? max(parts[1], 1) : 1
            out.append((start - 1)...(start - 1 + count - 1))
        }
        return out
    }
}

struct FileTarget: Equatable {
    let path: String
    let line: Int?
}

/// Bugs are saved as JSON in the app's Documents folder.
enum BugStore {
    private static var url: URL {
        let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first ?? FileManager.default.temporaryDirectory
        return dir.appendingPathComponent("bugs.json")
    }

    static func load() -> [Bug] {
        guard let data = try? Data(contentsOf: url) else { return [] }
        let d = JSONDecoder()
        d.dateDecodingStrategy = .iso8601
        return (try? d.decode([Bug].self, from: data)) ?? []
    }

    static func save(_ bugs: [Bug]) {
        let e = JSONEncoder()
        e.dateEncodingStrategy = .iso8601
        e.outputFormatting = .prettyPrinted
        if let data = try? e.encode(bugs) {
            try? data.write(to: url, options: .atomic)
        }
    }
}


/// The files Claude changed during one chat run, before they are saved to GitHub.
final class Workspace {
    var files: [String: String] = [:]        // edited, not saved yet
    var committed: [String: String] = [:]    // saved in this session, newer than the shown version's text
    var head: String?                        // branch head the edits are based on
    var savedFrom: String?                   // the shown version a save was made from in this run (a second save is fine)

    /// Parses JavaScript with JavaScriptCore (without running it) and reports the first syntax error.
    static func checkJS(_ source: String, name: String) -> String {
        // Module files (import / export) cannot be parsed as a function body: say so instead of calling it an error.
        if name.hasSuffix(".mjs") || source.range(of: #"(?m)^\s*(import|export)\s"#, options: .regularExpression) != nil {
            return "\(name) is an ES module, which this checker cannot parse; not checked."
        }
        guard let ctx = JSContext() else { return "Could not start the JavaScript checker." }
        var problem: String?
        ctx.exceptionHandler = { _, ex in problem = ex?.toString() }
        ctx.setObject(source, forKeyedSubscript: "__src" as NSString)
        // new Function parses the whole file as a function body; `return` at top level is the only difference,
        // and these files never use it. A parse error throws a SyntaxError with the line number.
        ctx.evaluateScript("try { new Function(__src); __ok = true; } catch (e) { __err = (e && e.name ? e.name + ': ' : '') + (e && e.message ? e.message : String(e)) + (e && e.line ? ' (line ' + (e.line - 2) + ')' : ''); }")
        if let err = ctx.objectForKeyedSubscript("__err"), !err.isUndefined, let s = err.toString(), !s.isEmpty {
            return "Syntax error in \(name): \(s)"
        }
        if let p = problem { return "Syntax error in \(name): \(p)" }
        return "\(name) parses fine (no syntax errors)."
    }

    /// Finds the "?v=261215a" cache token in index.html and moves it on one step: a→b, z→za, 9→9a.
    static func bumpVersion(in html: String) -> (html: String, old: String, new: String)? {
        guard let r = html.range(of: #"\?v=([0-9a-z]+)"#, options: .regularExpression) else { return nil }
        let old = String(html[r].dropFirst(3))
        var new = old
        if let last = old.last, let v = last.asciiValue, v >= 97, v < 122 {
            new = String(old.dropLast()) + String(UnicodeScalar(v + 1))
        } else {
            new = old + "a"
        }
        return (html.replacingOccurrences(of: "?v=" + old, with: "?v=" + new), old, new)
    }

    /// Turns HTML into readable text: scripts and styles dropped, tags removed, entities decoded, blank lines squeezed.
    static func htmlToText(_ html: String) -> String {
        var s = html
        for pat in [#"<script[\s\S]*?</script>"#, #"<style[\s\S]*?</style>"#, #"<noscript[\s\S]*?</noscript>"#, #"<!--[\s\S]*?-->"#] {
            s = s.replacingOccurrences(of: pat, with: " ", options: [.regularExpression, .caseInsensitive])
        }
        s = s.replacingOccurrences(of: #"<br\s*/?>|</p>|</div>|</li>|</tr>|</h[1-6]>|</section>|</article>|</header>|</footer>"#, with: "\n", options: [.regularExpression, .caseInsensitive])
        s = s.replacingOccurrences(of: #"<[^>]+>"#, with: " ", options: .regularExpression)
        let entities: [(String, String)] = [("&nbsp;", " "), ("&amp;", "&"), ("&lt;", "<"), ("&gt;", ">"), ("&quot;", "\""), ("&#39;", "'"), ("&apos;", "'"), ("&mdash;", "-"), ("&ndash;", "-"), ("&hellip;", "…"), ("&copy;", "©")]
        for (a, b) in entities { s = s.replacingOccurrences(of: a, with: b) }
        s = s.replacingOccurrences(of: #"&#(\d+);"#, with: " ", options: .regularExpression)
        s = s.replacingOccurrences(of: #"[ \t\r\f\v]+"#, with: " ", options: .regularExpression)
        s = s.replacingOccurrences(of: #"\n\s*\n(\s*\n)+"#, with: "\n\n", options: .regularExpression)
        return s.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// A rough check that a file does not carry an API key or token.
    static func looksSecret(_ text: String) -> Bool {
        if text.range(of: #"sk-ant-[A-Za-z0-9_\-]{20,}"#, options: .regularExpression) != nil { return true }
        if text.range(of: #"gh[pousr]_[A-Za-z0-9]{30,}"#, options: .regularExpression) != nil { return true }
        if text.range(of: #"github_pat_[A-Za-z0-9_]{40,}"#, options: .regularExpression) != nil { return true }
        return false
    }
}
