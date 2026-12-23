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
}

enum Fmt {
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
