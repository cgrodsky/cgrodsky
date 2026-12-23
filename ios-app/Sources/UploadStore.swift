import Foundation
import UniformTypeIdentifiers
import UIKit

/// Files the person attaches in the chat. Copied into Documents/uploads so they survive relaunches.
enum UploadStore {
    static let dir: URL = {
        let d = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("uploads", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }()

    static let textExts: Set<String> = ["txt", "md", "markdown", "js", "mjs", "cjs", "ts", "tsx", "jsx", "json", "html", "htm", "css", "scss", "xml", "svg", "yml", "yaml", "toml", "ini", "cfg", "conf", "csv", "tsv", "log", "swift", "py", "rb", "java", "kt", "c", "h", "cpp", "hpp", "cs", "go", "rs", "php", "sh", "bash", "zsh", "bat", "ps1", "sql", "env", "gitignore", "plist", "mjs", "vue", "glsl", "wgsl"]
    static let imageExts: Set<String> = ["png", "jpg", "jpeg", "gif", "webp", "heic", "heif", "bmp", "tiff", "tif"]

    /// Copies a picked file (security-scoped URL from the file importer) into the uploads folder.
    static func importFile(from src: URL) -> Attachment? {
        let scoped = src.startAccessingSecurityScopedResource()
        defer { if scoped { src.stopAccessingSecurityScopedResource() } }
        guard let data = try? Data(contentsOf: src) else { return nil }
        return save(data: data, name: src.lastPathComponent)
    }

    /// Saves bytes under a unique name and classifies the file.
    static func save(data: Data, name rawName: String) -> Attachment? {
        var data = data
        var name = rawName.isEmpty ? "file" : rawName
        var ext = (name as NSString).pathExtension.lowercased()
        // HEIC photos from the camera roll become JPEG so Claude (and the viewer) can read them.
        if ["heic", "heif"].contains(ext), let img = UIImage(data: data), let jpg = img.jpegData(compressionQuality: 0.9) {
            data = jpg
            name = ((name as NSString).deletingPathExtension) + ".jpg"
            ext = "jpg"
        }
        let kind: Attachment.Kind
        if imageExts.contains(ext) { kind = .image }
        else if ext == "pdf" { kind = .pdf }
        else if textExts.contains(ext) || (looksLikeText(data) && data.count < 2_000_000) { kind = .text }
        else { kind = .other }
        let stored = String(UUID().uuidString.prefix(8)) + "-" + name.replacingOccurrences(of: "/", with: "_")
        let url = dir.appendingPathComponent(stored)
        do { try data.write(to: url, options: .atomic) } catch { return nil }
        return Attachment(name: name, stored: stored, kind: kind, bytes: data.count)
    }

    static func looksLikeText(_ data: Data) -> Bool {
        let head = data.prefix(4096)
        if head.isEmpty { return true }
        if head.contains(0) { return false }
        return String(data: head, encoding: .utf8) != nil
    }

    static func data(of a: Attachment) -> Data? { try? Data(contentsOf: a.url) }

    static func text(of a: Attachment) -> String? {
        guard let d = data(of: a) else { return nil }
        return String(data: d, encoding: .utf8) ?? String(data: d, encoding: .isoLatin1)
    }

    static func delete(_ a: Attachment) { try? FileManager.default.removeItem(at: a.url) }

    /// Everything in the uploads folder that is still referenced somewhere (for the Files tab).
    static func all(referenced: [Attachment]) -> [Attachment] {
        var seen = Set<String>()
        return referenced.filter { seen.insert($0.stored).inserted && FileManager.default.fileExists(atPath: $0.url.path) }
    }

    // MARK: - Content blocks for the Claude API

    /// Turns an attachment into Messages API content blocks. Images are downscaled, PDFs sent as documents,
    /// text inlined. Returns a text note for files Claude cannot read.
    static func blocks(for a: Attachment) -> [[String: Any]] {
        guard let data = data(of: a) else { return [["type": "text", "text": "(The file \(a.name) could not be read from the iPad.)"]] }
        switch a.kind {
        case .image:
            guard let img = UIImage(data: data) else { return [["type": "text", "text": "(\(a.name) is not an image Claude can read.)"]] }
            let maxSide: CGFloat = 1568
            var out = img
            let longest = max(img.size.width, img.size.height) * img.scale
            if longest > maxSide {
                let k = maxSide / longest
                let size = CGSize(width: img.size.width * img.scale * k, height: img.size.height * img.scale * k)
                let fmt = UIGraphicsImageRendererFormat(); fmt.scale = 1
                out = UIGraphicsImageRenderer(size: size, format: fmt).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
            }
            guard let jpg = out.jpegData(compressionQuality: 0.85) else { return [] }
            return [["type": "text", "text": "Attached image: \(a.name)"],
                    ["type": "image", "source": ["type": "base64", "media_type": "image/jpeg", "data": jpg.base64EncodedString()]]]
        case .pdf:
            guard data.count < 20_000_000 else { return [["type": "text", "text": "(\(a.name) is too big to send; PDFs must be under 20 MB.)"]] }
            return [["type": "text", "text": "Attached PDF: \(a.name)"],
                    ["type": "document", "source": ["type": "base64", "media_type": "application/pdf", "data": data.base64EncodedString()], "title": a.name]]
        case .text:
            var t = text(of: a) ?? ""
            let cap = 300_000
            if t.count > cap { t = String(t.prefix(cap)) + "\n…(cut off: the file is \(Fmt.bytes(a.bytes)), only the first part is shown)" }
            return [["type": "text", "text": "===== attached file: \(a.name) =====\n" + t + "\n===== end of \(a.name) ====="]]
        case .other:
            return [["type": "text", "text": "(The person attached \(a.name), \(Fmt.bytes(a.bytes)). It is a binary file type Claude cannot open, so only its name and size are known.)"]]
        }
    }
}

/// The chat, saved as JSON so it continues after the app is closed.
/// All chats, in Documents/chats.json. The old single chat.json is pulled in as the first chat.
enum ChatStore {
    static let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    static let url = docs.appendingPathComponent("chats.json")
    static let legacy = docs.appendingPathComponent("chat.json")

    static func load() -> [Conversation] {
        if let d = try? Data(contentsOf: url), var list = try? JSONDecoder().decode([Conversation].self, from: d) {
            for i in list.indices { for j in list[i].messages.indices { list[i].messages[j].streaming = false } }
            return list.sorted { $0.updated > $1.updated }
        }
        if let d = try? Data(contentsOf: legacy), var old = try? JSONDecoder().decode([ChatMessage].self, from: d), !old.isEmpty {
            for i in old.indices { old[i].streaming = false }
            let c = Conversation(title: Conversation.title(from: old), created: old.first?.date ?? Date(), updated: old.last?.date ?? Date(), messages: old)
            save([c])
            try? FileManager.default.removeItem(at: legacy)
            return [c]
        }
        return []
    }

    static func save(_ list: [Conversation]) {
        guard let d = try? JSONEncoder().encode(list) else { return }
        try? d.write(to: url, options: .atomic)
    }
}

extension Conversation {
    static func title(from messages: [ChatMessage]) -> String {
        guard let first = messages.first(where: { $0.role == .user && !$0.text.isEmpty && $0.text != "(files attached)" }) else { return "New chat" }
        let t = first.text.replacingOccurrences(of: "\n", with: " ").trimmingCharacters(in: .whitespaces)
        return t.count > 60 ? String(t.prefix(57)) + "…" : t
    }
}

/// Usage totals per day and model, in UserDefaults.
enum UsageStore {
    static let key = "usageDays"
    static func load() -> [UsageDay] {
        guard let d = UserDefaults.standard.data(forKey: key), let list = try? JSONDecoder().decode([UsageDay].self, from: d) else { return [] }
        return list
    }
    static func save(_ list: [UsageDay]) {
        if let d = try? JSONEncoder().encode(list.suffix(2000).map { $0 }) { UserDefaults.standard.set(d, forKey: key) }
    }
    static var dayKey: String {
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.locale = Locale(identifier: "en_US_POSIX")
        return f.string(from: Date())
    }
}
