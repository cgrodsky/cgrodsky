import Foundation
import SwiftUI

/// Everything the tabs share: commits, the chosen version, chat, bugs.
@MainActor
final class AppState: ObservableObject {
    let settings: AppSettings

    // Navigation
    @Published var tab = 0                       // 0 Windows 12, 1 Timeline, 2 Settings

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
    @Published var chat: [ChatMessage] = []
    @Published var chatBusy = false
    @Published var contextFiles: [String] = []   // files Claude has been given in this chat
    private var contextSnippets: [CodeSnippet] = []
    private var contextSha: String?
    private var index: CodeIndex?

    // Bugs
    @Published var bugs: [Bug] = [] { didSet { BugStore.save(bugs) } }
    @Published var findingBugs = false
    @Published var bugsNote: String?

    init(settings: AppSettings) {
        self.settings = settings
        bugs = BugStore.load()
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

    // MARK: - Chat

    private func codeIndex(for commit: Commit) -> CodeIndex {
        if let idx = index, idx.sha == commit.sha, idx.folder == settings.cleanFolder,
           idx.api.owner == settings.github.owner, idx.api.repo == settings.github.repo { return idx }
        let idx = CodeIndex(api: settings.github, sha: commit.sha, folder: settings.cleanFolder)
        index = idx
        return idx
    }

    func clearChat() {
        chat = []
        contextSnippets = []
        contextFiles = []
        contextSha = nil
        index = nil
    }

    /// Returns false when the question was not accepted (busy, no key, no commit yet).
    @discardableResult
    func sendChat(_ raw: String) -> Bool {
        let question = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !question.isEmpty, !chatBusy else { return false }
        guard settings.hasKey else {
            chat.append(ChatMessage(role: .error, text: ClaudeError.noKey.localizedDescription))
            return false
        }
        guard let commit = current else {
            chat.append(ChatMessage(role: .error, text: "The commit list hasn't loaded yet, so there is no code to send. Pull the timeline to refresh."))
            return false
        }
        chat.append(ChatMessage(role: .user, text: question))
        chatBusy = true
        Task {
            do {
                let reply = try await answer(question: question, commit: commit)
                chat.append(ChatMessage(role: .assistant, text: reply))
            } catch {
                chat.append(ChatMessage(role: .error, text: error.localizedDescription))
            }
            chatBusy = false
        }
        return true
    }

    private func answer(question: String, commit: Commit) async throws -> String {
        let claude = ClaudeAPI(apiKey: settings.apiKey, model: settings.model)
        let idx = codeIndex(for: commit)
        if contextSha != commit.sha {
            // A different version: start the code context over (the chat text stays).
            contextSnippets = []
            contextFiles = []
            contextSha = commit.sha
        }
        let files = try await idx.codeFiles()
        let keywords = ContextBuilder.keywords(in: question)

        // 1. Files whose names match the question, 2. index.html, 3. if that is thin, ask Claude which files to read.
        var wanted: [String] = ContextBuilder.filenameMatches(files, keywords: keywords).map { $0.path }
        if files.contains(where: { $0.path == "index.html" }) && !wanted.contains("index.html") { wanted.append("index.html") }
        if wanted.count < 3 {
            let picked = (try? await pickFiles(claude: claude, files: files, question: question)) ?? []
            for p in picked where !wanted.contains(p) && files.contains(where: { $0.path == p }) { wanted.append(p) }
        }
        var used = contextSnippets.reduce(0) { $0 + $1.text.count }
        for path in wanted.prefix(ContextBuilder.maxFiles + 2) where !contextSnippets.contains(where: { $0.path == path }) {
            guard contextSnippets.count < ContextBuilder.maxFiles + 2 else { break }
            let room = ContextBuilder.totalLimit - used
            guard room > 4_000 else { break }
            if let snip = try? await idx.snippet(for: path, keywords: keywords, limit: min(ContextBuilder.fileLimit, room)) {
                contextSnippets.append(snip)
                used += snip.text.count
            }
        }
        contextFiles = contextSnippets.map { $0.path }

        let system = systemBlocks(files: files, commit: commit)
        let turns: [[String: Any]] = chat.compactMap { m in
            switch m.role {
            case .user: return ["role": "user", "content": m.text]
            case .assistant: return ["role": "assistant", "content": m.text]
            default: return nil
            }
        }
        var messages = Array(turns.suffix(24))
        // The conversation must start with a user turn.
        while let first = messages.first, (first["role"] as? String) != "user" { messages.removeFirst() }
        // The last entry is the question that was just added to `chat`.
        if (messages.last?["role"] as? String) != "user" {
            messages.append(["role": "user", "content": question])
        }
        return try await claude.send(system: system, messages: messages, maxTokens: 8_000, effort: "medium")
    }

    /// One block per file, cache breakpoint on the last one: a follow-up question that adds a file
    /// still finds the earlier files in the prompt cache.
    private func systemBlocks(files: [TreeEntry], commit: Commit) -> [SystemBlock] {
        var blocks = [SystemBlock(text: ContextBuilder.instructions(settings: settings, commit: commit)),
                      SystemBlock(text: "All code files in this version:\n" + ContextBuilder.fileList(files))]
        for s in contextSnippets {
            blocks.append(SystemBlock(text: "===== \(s.path)\(s.partial ? " (parts)" : "") =====\n" + s.text))
        }
        blocks[blocks.count - 1].cached = true
        return blocks
    }

    /// Asks Claude (briefly) which files are worth reading for a question.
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
