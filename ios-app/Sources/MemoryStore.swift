import Foundation

/// One line of a remembered chat.
struct MemoryEntry: Codable, Equatable {
    var role: String          // user, assistant, summary, note
    var time: String?         // ISO date, when known
    var text: String
    var tools: [String]?      // tools Claude used in that turn, when known
}

/// A JSON file in the memory folder (Documents/memory, also visible in the Files app under Win12 Manager).
struct MemoryFile: Identifiable, Equatable {
    var id: String { name }
    let name: String          // file name, e.g. 2026-12-23-windows-12-chat.json
    let title: String
    let source: String
    let date: Date
    let count: Int
    let bytes: Int
}

struct MemoryError: LocalizedError {
    let text: String
    init(_ text: String) { self.text = text }
    var errorDescription: String? { text }
}

/// Long-term memory: every chat that was compacted, plus any chat history files the person imports.
/// Claude searches and reads these with the memory_* tools.
enum MemoryStore {
    static let dir: URL = {
        let d = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("memory", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }()

    private struct Doc: Codable {
        var source: String?
        var title: String?
        var exported: String?
        var note: String?
        var messages: [MemoryEntry]
    }

    private static let iso: ISO8601DateFormatter = { let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime]; return f }()
    private static let dayFmt: DateFormatter = { let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.locale = Locale(identifier: "en_US_POSIX"); return f }()

    // MARK: Listing

    static func list() -> [MemoryFile] {
        let urls = (try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.fileSizeKey, .contentModificationDateKey])) ?? []
        return urls.filter { $0.pathExtension.lowercased() == "json" }.compactMap { info(of: $0) }.sorted { $0.date > $1.date }
    }

    private static func info(of url: URL) -> MemoryFile? {
        guard let data = try? Data(contentsOf: url), let doc = decode(data) else { return nil }
        let attrs = try? FileManager.default.attributesOfItem(atPath: url.path)
        let modified = attrs?[.modificationDate] as? Date ?? Date()
        let date = doc.exported.flatMap { iso.date(from: $0) } ?? doc.messages.last?.time.flatMap { iso.date(from: $0) } ?? modified
        return MemoryFile(name: url.lastPathComponent, title: doc.title ?? url.deletingPathExtension().lastPathComponent, source: doc.source ?? "import",
                          date: date, count: doc.messages.count, bytes: data.count)
    }

    static func entries(of name: String) -> (title: String, entries: [MemoryEntry])? {
        guard let data = try? Data(contentsOf: dir.appendingPathComponent(name)), let doc = decode(data) else { return nil }
        return (doc.title ?? name, doc.messages)
    }

    static func delete(_ name: String) { try? FileManager.default.removeItem(at: dir.appendingPathComponent(name)) }

    /// Accepts the app's own format ({title, messages:[{role,text}]}), a bare array of {role, text},
    /// Messages-API style [{role, content}] (content a string or text blocks), and the app's saved chats.
    private static func decode(_ data: Data) -> Doc? {
        if let d = try? JSONDecoder().decode(Doc.self, from: data) { return d }
        guard let any = try? JSONSerialization.jsonObject(with: data) else { return nil }
        var raw: [Any] = []
        var title: String?
        var source: String?
        if let arr = any as? [Any] { raw = arr }
        else if let obj = any as? [String: Any] {
            title = obj["title"] as? String
            source = obj["source"] as? String
            raw = (obj["messages"] as? [Any]) ?? (obj["chat"] as? [Any]) ?? (obj["conversation"] as? [Any]) ?? []
        }
        let msgs: [MemoryEntry] = raw.compactMap { item in
            guard let m = item as? [String: Any] else { return nil }
            let role = (m["role"] as? String ?? m["sender"] as? String ?? "user").lowercased()
            var text = m["text"] as? String ?? ""
            if text.isEmpty, let c = m["content"] as? String { text = c }
            if text.isEmpty, let blocks = m["content"] as? [[String: Any]] {
                text = blocks.compactMap { ($0["type"] as? String) == "text" ? $0["text"] as? String : nil }.joined(separator: "\n")
            }
            let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !t.isEmpty else { return nil }
            let tools = m["tools"] as? [String]
            var time = m["time"] as? String ?? m["timestamp"] as? String ?? m["date"] as? String
            if time == nil, let secs = m["date"] as? Double { time = iso.string(from: Date(timeIntervalSinceReferenceDate: secs)) }
            return MemoryEntry(role: role, time: time, text: t, tools: tools)
        }
        guard !msgs.isEmpty else { return nil }
        return Doc(source: source, title: title, exported: nil, note: nil, messages: msgs)
    }

    /// True when a JSON file looks like a chat history (used to offer importing an attachment).
    static func looksLikeChat(_ data: Data) -> Bool { (decode(data)?.messages.count ?? 0) >= 2 }

    // MARK: Writing

    /// Saves an imported file in the standard format. Returns the new memory file or an error message.
    static func importJSON(data: Data, suggestedName: String) -> Result<MemoryFile, MemoryError> {
        guard var doc = decode(data) else { return .failure(MemoryError("That file is not a chat history. It needs a list of messages with role and text.")) }
        if doc.source == nil { doc.source = "import" }
        if doc.title == nil { doc.title = (suggestedName as NSString).deletingPathExtension }
        if doc.exported == nil { doc.exported = iso.string(from: Date()) }
        let base = safeName((suggestedName as NSString).deletingPathExtension)
        return write(doc, base: base)
    }

    /// Archives older chat messages when a chat is compacted.
    static func archive(title: String, messages: [ChatMessage]) -> MemoryFile? {
        let entries: [MemoryEntry] = messages.compactMap { m in
            guard m.role == .user || m.role == .assistant else { return nil }
            var text = m.text
            if !m.attachments.isEmpty { text += "\n(files: " + m.attachments.map { $0.name }.joined(separator: ", ") + ")" }
            let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !t.isEmpty else { return nil }
            let tools = m.steps.map { $0.title }
            return MemoryEntry(role: m.role.rawValue, time: iso.string(from: m.date), text: t, tools: tools.isEmpty ? nil : tools)
        }
        guard !entries.isEmpty else { return nil }
        let doc = Doc(source: "win12-manager", title: title, exported: iso.string(from: Date()),
                      note: "Older part of a chat in Win12 Manager, moved here when the chat got long.", messages: entries)
        return try? write(doc, base: dayFmt.string(from: Date()) + "-" + safeName(title)).get()
    }

    private static func write(_ doc: Doc, base: String) -> Result<MemoryFile, MemoryError> {
        let enc = JSONEncoder()
        enc.outputFormatting = [.prettyPrinted, .sortedKeys]
        guard let data = try? enc.encode(doc) else { return .failure(MemoryError("Could not encode the file.")) }
        var name = base + ".json"
        var n = 2
        while FileManager.default.fileExists(atPath: dir.appendingPathComponent(name).path) { name = "\(base)-\(n).json"; n += 1 }
        let url = dir.appendingPathComponent(name)
        do { try data.write(to: url, options: .atomic) } catch { return .failure(MemoryError(error.localizedDescription)) }
        guard let f = info(of: url) else { return .failure(MemoryError("Saved, but the file could not be read back.")) }
        return .success(f)
    }

    private static func safeName(_ s: String) -> String {
        let cleaned = s.lowercased().replacingOccurrences(of: "[^a-z0-9]+", with: "-", options: .regularExpression)
            .trimmingCharacters(in: CharacterSet(charactersIn: "-"))
        return String(cleaned.prefix(50)).isEmpty ? "chat" : String(cleaned.prefix(50))
    }

    // MARK: For Claude

    /// Short list for the system prompt.
    static func summaryForPrompt() -> String {
        let files = list()
        guard !files.isEmpty else { return "" }
        let total = files.reduce(0) { $0 + $1.count }
        let lines = files.prefix(40).map { "- \($0.name): \u{201C}\($0.title)\u{201D}, \($0.count) messages, \(dayFmt.string(from: $0.date))" }
        return "Memory folder (\(files.count) files, \(total) messages of earlier chats; use memory_search and memory_read):\n" + lines.joined(separator: "\n")
    }

    struct Hit { let file: String; let index: Int; let role: String; let time: String?; let snippet: String }

    /// Case-insensitive search: every word of the query must appear in the message. Newest files first.
    static func search(_ query: String, limit: Int = 20, file only: String? = nil) -> [Hit] {
        let words = query.lowercased().split(whereSeparator: { $0.isWhitespace }).map(String.init).filter { !$0.isEmpty }
        guard !words.isEmpty else { return [] }
        var hits: [Hit] = []
        for f in list() where only == nil || f.name == only {
            guard let (_, entries) = entries(of: f.name) else { continue }
            for (i, e) in entries.enumerated() {
                let low = e.text.lowercased()
                guard words.allSatisfy({ low.contains($0) }) else { continue }
                hits.append(Hit(file: f.name, index: i, role: e.role, time: e.time, snippet: snippet(e.text, around: words[0])))
                if hits.count >= limit { return hits }
            }
        }
        return hits
    }

    private static func snippet(_ text: String, around word: String, radius: Int = 160) -> String {
        let low = text.lowercased()
        guard let r = low.range(of: word) else { return String(text.prefix(radius * 2)) }
        let start = text.index(r.lowerBound, offsetBy: -radius, limitedBy: text.startIndex) ?? text.startIndex
        let end = text.index(r.upperBound, offsetBy: radius, limitedBy: text.endIndex) ?? text.endIndex
        return (start > text.startIndex ? "…" : "") + text[start..<end].replacingOccurrences(of: "\n", with: " ") + (end < text.endIndex ? "…" : "")
    }

    /// Messages `start`..<start+count of a file, as text for Claude.
    static func read(_ name: String, start: Int, count: Int) -> String {
        guard let (title, entries) = entries(of: name) else { return "Error: no memory file called \(name). Use memory_list." }
        let a = max(0, min(start, entries.count)), b = min(entries.count, a + max(1, min(count, 80)))
        var out = "\(name) \u{201C}\(title)\u{201D}: messages \(a) to \(b - 1) of \(entries.count)\n"
        var budget = 60_000
        for i in a..<b {
            let e = entries[i]
            var line = "\n[\(i)] \(e.role)"
            if let t = e.time { line += " \(t.prefix(16))" }
            if let tools = e.tools, !tools.isEmpty { line += " (tools: \(tools.prefix(6).joined(separator: ", ")))" }
            line += ":\n" + (e.text.count > 4_000 ? String(e.text.prefix(4_000)) + "…" : e.text) + "\n"
            budget -= line.count
            if budget < 0 { out += "\n(stopped here: ask for the next part from \(i))"; break }
            out += line
        }
        return out
    }
}
