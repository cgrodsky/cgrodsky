import Foundation

struct Commit: Identifiable, Hashable, Codable {
    let sha: String
    let message: String
    let date: Date
    let author: String

    var id: String { sha }
    var shortSha: String { String(sha.prefix(7)) }
    /// First line of the commit message.
    var title: String {
        message.split(separator: "\n", maxSplits: 1, omittingEmptySubsequences: true).first.map(String.init) ?? message
    }
}

struct Bug: Identifiable, Codable, Equatable {
    var id: UUID = UUID()
    var file: String
    var line: Int
    var what: String
    var fixed: Bool = false
    var created: Date = Date()
    var foundBy: String = "you"      // "you" or "claude"
    var commit: String? = nil        // short sha the bug was found in
}

/// A file the person attached to a chat message. The bytes live in Documents/uploads/<stored>.
struct Attachment: Identifiable, Codable, Equatable, Hashable {
    enum Kind: String, Codable { case image, pdf, text, other }
    var id: UUID = UUID()
    var name: String
    var stored: String
    var kind: Kind
    var bytes: Int

    var url: URL { UploadStore.dir.appendingPathComponent(stored) }
}

/// One thing Claude did while answering: a tool call, shown live as a step.
struct ChatStep: Identifiable, Codable, Equatable {
    var id: UUID = UUID()
    var icon: String          // SF Symbol name
    var title: String
    var path: String? = nil   // file to open when tapped
    var line: Int? = nil
    var done: Bool = false
    var tab: Int? = nil       // or a tab to jump to (0 = Windows 12, 3 = Browser)
}

/// Tokens used by one request (or a sum of them) and the estimated cost in dollars.
struct Usage: Codable, Equatable {
    var input = 0
    var output = 0
    var cacheRead = 0
    var cacheWrite = 0
    var cost = 0.0            // estimated dollars, from the price table below
    static let zero = Usage()
    static func + (a: Usage, b: Usage) -> Usage {
        Usage(input: a.input + b.input, output: a.output + b.output, cacheRead: a.cacheRead + b.cacheRead, cacheWrite: a.cacheWrite + b.cacheWrite, cost: a.cost + b.cost)
    }
    var totalTokens: Int { input + output + cacheRead + cacheWrite }
    /// Fills in `cost` from the model's prices. Numbers are estimates; the Anthropic Console has the real bill.
    func priced(for model: String) -> Usage {
        let p = Pricing.prices(for: model)
        var u = self
        u.cost = (Double(input) * p.input + Double(output) * p.output + Double(cacheRead) * p.cacheRead + Double(cacheWrite) * p.cacheWrite) / 1_000_000
        return u
    }
}

/// Dollars per million tokens (input, output, cache read, cache write) per model family.
enum Pricing {
    struct Price { let input: Double; let output: Double; let cacheRead: Double; let cacheWrite: Double }
    static func prices(for model: String) -> Price {
        let m = model.lowercased()
        if m.contains("fable-5-1") || m.contains("mythos-5-1") || m.contains("fable-5") && !m.contains("5-2") { return Price(input: 10, output: 50, cacheRead: 1, cacheWrite: 12.5) }
        if m.contains("fable") || m.contains("mythos") { return Price(input: 8, output: 40, cacheRead: 0.2, cacheWrite: 10) }
        if m.contains("opus-5-6") || m.contains("opus-5-5") { return Price(input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5) }
        if m.contains("opus") { return Price(input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25) }
        if m.contains("sonnet-5-6") || m.contains("sonnet-5-5") { return Price(input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5) }
        if m.contains("sonnet-4") { return Price(input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75) }
        if m.contains("sonnet") { return Price(input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5) }
        if m.contains("haiku-5") { return Price(input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125) }
        if m.contains("haiku") { return Price(input: 1, output: 5, cacheRead: 0.1, cacheWrite: 1.25) }
        return Price(input: 4, output: 20, cacheRead: 0.4, cacheWrite: 5)
    }
    static func dollars(_ d: Double) -> String {
        if d < 0.01 && d > 0 { return "<$0.01" }
        return String(format: "$%.2f", d)
    }
}

/// One saved chat. The app keeps all of them.
struct Conversation: Identifiable, Codable, Equatable {
    var id: UUID = UUID()
    var title: String = "New chat"
    var created: Date = Date()
    var updated: Date = Date()
    var messages: [ChatMessage] = []
}

/// A day of usage, for the totals in the Usage screen.
struct UsageDay: Codable, Equatable {
    var day: String            // "2026-12-23"
    var model: String
    var usage: Usage
    var requests: Int
}

enum Efforts {
    static let list: [(id: String, name: String, hint: String)] = [
        ("low", "Low", "Fast and cheap: quick questions"),
        ("medium", "Medium", "Good for most things"),
        ("high", "High", "Thinks harder: tricky bugs"),
        ("xhigh", "Extra high", "Big builds, careful work"),
        ("max", "Max", "Slowest, costs the most"),
    ]
    static func name(for id: String) -> String { list.first { $0.id == id }?.name ?? id }
}

struct ChatMessage: Identifiable, Codable, Equatable {
    enum Role: String, Codable { case user, assistant, error, note }
    var id: UUID = UUID()
    var role: Role
    var text: String
    var thinking: String = ""
    var steps: [ChatStep] = []
    var attachments: [Attachment] = []
    var model: String? = nil
    var streaming: Bool = false
    var date: Date = Date()
    var usage: Usage? = nil   // tokens and estimated cost of the whole reply (all rounds)
}

enum Fmt {
    /// 1234 -> "1.2k", 1_234_567 -> "1.2M"
    static func count(_ n: Int) -> String {
        if n >= 1_000_000 { return String(format: "%.1fM", Double(n) / 1_000_000) }
        if n >= 1_000 { return String(format: "%.1fk", Double(n) / 1_000) }
        return "\(n)"
    }
    static let absolute: DateFormatter = {
        let f = DateFormatter()
        f.dateFormat = "MMM d, yyyy · h:mm a"
        return f
    }()
    static let short: DateFormatter = {
        let f = DateFormatter()
        f.dateFormat = "MMM d, h:mm a"
        return f
    }()
    static let relative: RelativeDateTimeFormatter = {
        let f = RelativeDateTimeFormatter()
        f.unitsStyle = .short
        return f
    }()
    static func ago(_ d: Date) -> String { relative.localizedString(for: d, relativeTo: Date()) }
    static func bytes(_ n: Int) -> String {
        if n < 1024 { return "\(n) B" }
        if n < 1024 * 1024 { return "\(n / 1024) KB" }
        return String(format: "%.1f MB", Double(n) / 1_048_576)
    }
}

/// Known models for the picker in the chat header. Any other ID can still be typed in Settings.
enum KnownModels {
    static let list: [(id: String, name: String, note: String)] = [
        ("claude-opus-5-6", "Opus 5.6", "Best all-round (default)"),
        ("claude-sonnet-5-6", "Sonnet 5.6", "Fast and cheaper"),
        ("claude-haiku-5-5", "Haiku 5.5", "Fastest, cheapest"),
        ("claude-fable-5-2", "Fable 5.2", "Most capable, costs more"),
        ("claude-opus-5-5", "Opus 5.5", "Previous Opus"),
    ]
    static func name(for id: String) -> String { list.first { $0.id == id }?.name ?? id }
}
