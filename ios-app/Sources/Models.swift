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

struct ChatMessage: Identifiable, Equatable {
    enum Role { case user, assistant, error, note }
    let id = UUID()
    let role: Role
    let text: String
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
}
