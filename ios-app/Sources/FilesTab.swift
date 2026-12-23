import SwiftUI
import UIKit

/// Tab 3: a sidebar with every file of the shown version (plus your uploads) and a code viewer.
struct FilesTab: View {
    @EnvironmentObject var state: AppState
    @EnvironmentObject var settings: AppSettings
    @State private var entries: [TreeEntry] = []
    @State private var loadedSha: String?
    @State private var loading = false
    @State private var error: String?
    @State private var search = ""
    @State private var expanded: Set<String> = ["js", "css"]
    @State private var target: FileTarget?

    var body: some View {
        GeometryReader { geo in
            let wide = geo.size.width > 700
            Group {
                if wide {
                    HStack(spacing: 12) {
                        sidebar.frame(width: max(260, min(360, geo.size.width * 0.3)))
                        FileViewer(target: target)
                    }
                } else {
                    VStack(spacing: 12) {
                        sidebar.frame(height: geo.size.height * 0.4)
                        FileViewer(target: target)
                    }
                }
            }
            .padding(12)
        }
        .background(M3.background)
        .task(id: state.current?.sha) { await load() }
        .onAppear {
            if let t = state.fileToOpen { target = t; state.fileToOpen = nil; reveal(t.path) }
        }
        .onChange(of: state.fileToOpen) { t in
            if let t = t { target = t; state.fileToOpen = nil; reveal(t.path) }
        }
    }

    private var sidebar: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                SectionTitle(text: "Files")
                if let c = state.current {
                    Text(c.shortSha).font(.system(size: 12, weight: .semibold, design: .monospaced)).foregroundColor(M3.primary)
                }
                Spacer()
                if loading { ProgressView().tint(M3.primary) }
                Button { Task { loadedSha = nil; await load() } } label: { Image(systemName: "arrow.clockwise") }.buttonStyle(M3IconButton())
            }
            M3TextField(label: "Search", text: $search, placeholder: "Find a file…", code: true)
            if let e = error {
                Text(e).font(.system(size: 12)).foregroundColor(M3.onErrorContainer)
            }
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 2) {
                    if search.trimmingCharacters(in: .whitespaces).isEmpty {
                        TreeRows(nodes: tree, depth: 0, expanded: $expanded, selected: target?.path) { path in target = FileTarget(path: path, line: nil) }
                    } else {
                        let q = search.lowercased()
                        ForEach(entries.filter { $0.path.lowercased().contains(q) }.prefix(200), id: \.path) { e in
                            FileRow(name: e.path, icon: FileKind.icon(for: e.path), size: e.size, depth: 0, selected: target?.path == e.path) { target = FileTarget(path: e.path, line: nil) }
                        }
                    }
                    if !state.memoryFiles.isEmpty {
                        Text("MEMORY").font(.system(size: 11, weight: .bold)).foregroundColor(M3.onSurfaceVariant).padding(.top, 12).padding(.bottom, 4)
                        ForEach(state.memoryFiles) { f in
                            FileRow(name: f.name, icon: "brain", size: f.bytes, depth: 0, selected: target?.path == "memory:" + f.name) { target = FileTarget(path: "memory:" + f.name, line: nil) }
                        }
                    }
                    let uploads = state.allAttachments
                    if !uploads.isEmpty {
                        Text("YOUR UPLOADS").font(.system(size: 11, weight: .bold)).foregroundColor(M3.onSurfaceVariant).padding(.top, 12).padding(.bottom, 4)
                        ForEach(uploads) { a in
                            FileRow(name: a.name, icon: AttachmentIcon.name(a.kind), size: a.bytes, depth: 0, selected: target?.path == "upload:" + a.stored) { target = FileTarget(path: "upload:" + a.stored, line: nil) }
                        }
                    }
                }
                .padding(.bottom, 8)
            }
        }
        .m3Card(color: M3.surfaceContainerLow)
    }

    private var tree: [FileNode] { FileNode.build(entries) }

    private func reveal(_ path: String) {
        var p = ""
        for part in path.split(separator: "/").dropLast() { p = p.isEmpty ? String(part) : p + "/" + part; expanded.insert(p) }
    }

    private func load() async {
        guard let c = state.current, loadedSha != c.sha else { return }
        loading = true
        error = nil
        defer { loading = false }
        do {
            let all = try await state.fullTree(sha: c.sha)
            let folder = settings.cleanFolder
            let prefix = folder.isEmpty ? "" : folder + "/"
            entries = all.filter { $0.path.hasPrefix(prefix) }.map { TreeEntry(path: String($0.path.dropFirst(prefix.count)), type: $0.type, size: $0.size) }.sorted { $0.path < $1.path }
            loadedSha = c.sha
        } catch is CancellationError {
        } catch {
            if (error as? URLError)?.code != .cancelled { self.error = error.localizedDescription }
        }
    }
}

/// A folder or file in the sidebar tree.
final class FileNode: Identifiable {
    let name: String
    let path: String
    let size: Int?
    var children: [FileNode] = []
    var isFolder: Bool { !children.isEmpty || size == nil }
    var id: String { path }

    init(name: String, path: String, size: Int?) { self.name = name; self.path = path; self.size = size }

    static func build(_ entries: [TreeEntry]) -> [FileNode] {
        let root = FileNode(name: "", path: "", size: nil)
        var folders: [String: FileNode] = ["": root]
        for e in entries {
            let parts = e.path.split(separator: "/").map(String.init)
            var parent = root
            var cur = ""
            for (i, part) in parts.enumerated() {
                cur = cur.isEmpty ? part : cur + "/" + part
                if i == parts.count - 1 {
                    parent.children.append(FileNode(name: part, path: cur, size: e.size ?? 0))
                } else if let f = folders[cur] {
                    parent = f
                } else {
                    let f = FileNode(name: part, path: cur, size: nil)
                    folders[cur] = f
                    parent.children.append(f)
                    parent = f
                }
            }
        }
        func sortAll(_ n: FileNode) {
            n.children.sort { a, b in a.isFolder != b.isFolder ? a.isFolder : a.name.lowercased() < b.name.lowercased() }
            n.children.forEach(sortAll)
        }
        sortAll(root)
        return root.children
    }
}

struct TreeRows: View {
    let nodes: [FileNode]
    let depth: Int
    @Binding var expanded: Set<String>
    let selected: String?
    let onPick: (String) -> Void

    var body: some View {
        ForEach(nodes) { n in
            if n.isFolder {
                FileRow(name: n.name, icon: expanded.contains(n.path) ? "folder.fill" : "folder", size: nil, depth: depth, selected: false, chevron: expanded.contains(n.path) ? "chevron.down" : "chevron.right") {
                    if expanded.contains(n.path) { expanded.remove(n.path) } else { expanded.insert(n.path) }
                }
                if expanded.contains(n.path) {
                    TreeRows(nodes: n.children, depth: depth + 1, expanded: $expanded, selected: selected, onPick: onPick)
                }
            } else {
                FileRow(name: n.name, icon: FileKind.icon(for: n.path), size: n.size, depth: depth, selected: selected == n.path) { onPick(n.path) }
            }
        }
    }
}

struct FileRow: View {
    let name: String
    let icon: String
    let size: Int?
    let depth: Int
    let selected: Bool
    var chevron: String? = nil
    let onTap: () -> Void

    var body: some View {
        Button(action: onTap) {
            HStack(spacing: 6) {
                if let c = chevron { Image(systemName: c).font(.system(size: 10, weight: .bold)).foregroundColor(M3.outline).frame(width: 12) }
                Image(systemName: icon).font(.system(size: 13)).foregroundColor(selected ? M3.onPrimaryContainer : M3.primary).frame(width: 18)
                Text(name).font(.system(size: 13, design: .monospaced)).foregroundColor(selected ? M3.onPrimaryContainer : M3.onSurface).lineLimit(1).truncationMode(.middle)
                Spacer(minLength: 4)
                if let s = size { Text(Fmt.bytes(s)).font(.system(size: 11)).foregroundColor(M3.outline) }
            }
            .padding(.vertical, 6).padding(.trailing, 8)
            .padding(.leading, CGFloat(8 + depth * 14))
            .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(selected ? M3.primaryContainer : Color.clear))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

enum FileKind {
    static let imageExts: Set<String> = ["png", "jpg", "jpeg", "gif", "webp", "ico", "bmp", "avif", "svg"]
    static func icon(for path: String) -> String {
        switch (path as NSString).pathExtension.lowercased() {
        case "js", "mjs": return "curlybraces"
        case "html", "htm": return "chevron.left.forwardslash.chevron.right"
        case "css": return "paintbrush"
        case "json", "yml", "yaml": return "list.bullet.rectangle"
        case "md", "txt": return "doc.text"
        case "png", "jpg", "jpeg", "gif", "webp", "ico", "bmp", "avif", "svg": return "photo"
        case "glb", "gltf": return "cube"
        case "mp3", "wav", "ogg", "m4a": return "waveform"
        case "mp4", "webm": return "film"
        case "swift": return "swift"
        case "pdf": return "doc.richtext"
        default: return "doc"
        }
    }
    static func isImage(_ path: String) -> Bool { imageExts.contains((path as NSString).pathExtension.lowercased()) }
}

// MARK: - Viewer

struct FileViewer: View {
    @EnvironmentObject var state: AppState
    @EnvironmentObject var settings: AppSettings
    let target: FileTarget?
    @State private var text: String?
    @State private var image: UIImage?
    @State private var note: String?
    @State private var loading = false
    @State private var loadedKey: String?
    @State private var bytes = 0

    private var isUpload: Bool { target?.path.hasPrefix("upload:") ?? false }
    private var isMemory: Bool { target?.path.hasPrefix("memory:") ?? false }
    private var title: String {
        guard let t = target else { return "" }
        if isUpload { return state.allAttachments.first { "upload:" + $0.stored == t.path }?.name ?? "upload" }
        if isMemory { return String(t.path.dropFirst(7)) }
        return t.path
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                Image(systemName: target == nil ? "doc" : FileKind.icon(for: title))
                    .foregroundColor(M3.primary)
                Text(target == nil ? "Pick a file" : title)
                    .font(.system(size: 15, weight: .semibold, design: .monospaced))
                    .foregroundColor(M3.onSurface)
                    .lineLimit(1).truncationMode(.middle)
                if bytes > 0 { Text(Fmt.bytes(bytes)).font(.system(size: 12)).foregroundColor(M3.onSurfaceVariant) }
                if let t = text { Text("\(t.components(separatedBy: "\n").count) lines").font(.system(size: 12)).foregroundColor(M3.onSurfaceVariant) }
                Spacer()
                if loading { ProgressView().tint(M3.primary) }
                if let t = target, !isUpload, !isMemory {
                    Button { state.askAbout(t.path, line: t.line) } label: { Label("Ask Claude", systemImage: "bubble.left.and.bubble.right") }
                        .buttonStyle(M3TonalButton())
                    Button { state.addBug(file: t.path, line: t.line ?? 1, what: "Something is wrong here"); state.tab = 1 } label: { Label("Bug", systemImage: "ladybug") }
                        .buttonStyle(M3OutlinedButton())
                }
            }
            Group {
                if target == nil {
                    VStack(spacing: 10) {
                        Image(systemName: "doc.text.magnifyingglass").font(.system(size: 40)).foregroundColor(M3.outline)
                        Text("Pick a file on the left to read its code. Steps in the chat and bug cards open files here too.")
                            .font(.system(size: 14)).foregroundColor(M3.onSurfaceVariant).multilineTextAlignment(.center)
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                } else if let img = image {
                    ScrollView([.horizontal, .vertical]) {
                        Image(uiImage: img).resizable().scaledToFit().frame(maxWidth: 900)
                            .background(Image(systemName: "checkerboard.rectangle").resizable().opacity(0.05))
                    }
                } else if let t = text {
                    CodeTextView(text: t, highlightLine: target?.line)
                        .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(M3.surface))
                        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                } else if let n = note {
                    Text(n).font(.system(size: 14)).foregroundColor(M3.onSurfaceVariant).frame(maxWidth: .infinity, maxHeight: .infinity)
                } else {
                    ProgressView().tint(M3.primary).frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .m3Card(color: M3.surfaceContainerLow)
        .task(id: (target?.path ?? "") + "@" + (state.current?.sha ?? "")) { await load() }
    }

    private func load() async {
        guard let t = target else { text = nil; image = nil; note = nil; bytes = 0; return }
        let key = t.path + "@" + (state.current?.sha ?? "")
        guard key != loadedKey else { return }
        loading = true
        text = nil; image = nil; note = nil; bytes = 0
        defer { loading = false }
        if isUpload {
            guard let a = state.allAttachments.first(where: { "upload:" + $0.stored == t.path }), let data = UploadStore.data(of: a) else { note = "This upload is gone."; return }
            bytes = data.count
            show(data: data, name: a.name)
            loadedKey = key
            return
        }
        if isMemory {
            let name = String(t.path.dropFirst(7))
            guard let (ttl, entries) = MemoryStore.entries(of: name) else { note = "This memory file is gone."; return }
            var s = "\(ttl)\n\(entries.count) messages\n"
            var total = 0
            for (i, e) in entries.enumerated() {
                let piece = "\n── [\(i)] \(e.role)\(e.time.map { " · " + String($0.prefix(16)) } ?? "") ──\n\(e.text)\n"
                s += piece
                total += piece.utf8.count
                if total > 600_000 { s += "\n(stopped here at message \(i) of \(entries.count): the file is very long. Ask Claude to memory_read the rest.)"; break }
            }
            bytes = s.utf8.count
            text = s
            loadedKey = key
            return
        }
        guard let c = state.current else { note = "No version loaded yet."; return }
        let folder = settings.cleanFolder
        let full = folder.isEmpty ? t.path : folder + "/" + t.path
        do {
            let (data, _) = try await settings.github.raw(sha: c.sha, path: full)
            bytes = data.count
            show(data: data, name: t.path)
            loadedKey = key
        } catch {
            note = error.localizedDescription
        }
    }

    private func show(data: Data, name: String) {
        if FileKind.isImage(name), let img = UIImage(data: data) { image = img; return }
        if data.count > 3_000_000 { note = "This file is \(Fmt.bytes(data.count)); too big to show here."; return }
        if let s = String(data: data, encoding: .utf8) ?? (UploadStore.looksLikeText(data) ? String(data: data, encoding: .isoLatin1) : nil) {
            text = s
        } else {
            note = "This is a binary file (\(Fmt.bytes(data.count))). Nothing to read here."
        }
    }
}

/// A fast read-only code view: UITextView with line numbers, monospaced, horizontal scrolling off (wraps).
struct CodeTextView: UIViewRepresentable {
    let text: String
    let highlightLine: Int?

    func makeUIView(context: Context) -> UITextView {
        let tv = UITextView()
        tv.isEditable = false
        tv.isSelectable = true
        tv.backgroundColor = .clear
        tv.textContainerInset = UIEdgeInsets(top: 12, left: 8, bottom: 12, right: 8)
        tv.alwaysBounceVertical = true
        tv.indicatorStyle = .white
        return tv
    }

    func updateUIView(_ tv: UITextView, context: Context) {
        let key = "\(text.hashValue)-\(highlightLine ?? 0)"
        guard context.coordinator.key != key else { return }
        context.coordinator.key = key
        let lines = text.components(separatedBy: "\n")
        let width = String(lines.count).count
        let font = UIFont.monospacedSystemFont(ofSize: 12.5, weight: .regular)
        let numAttrs: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: UIColor(white: 1, alpha: 0.35)]
        let codeAttrs: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: UIColor(red: 0.90, green: 0.88, blue: 0.90, alpha: 1)]
        let out = NSMutableAttributedString()
        var highlightRange: NSRange?
        for (i, line) in lines.enumerated() {
            let num = String(repeating: " ", count: max(0, width - String(i + 1).count)) + String(i + 1) + "  "
            let start = out.length
            out.append(NSAttributedString(string: num, attributes: numAttrs))
            out.append(NSAttributedString(string: line + "\n", attributes: codeAttrs))
            if let h = highlightLine, h == i + 1 {
                let r = NSRange(location: start, length: out.length - start)
                out.addAttribute(.backgroundColor, value: UIColor(red: 0.82, green: 0.74, blue: 1.0, alpha: 0.22), range: r)
                highlightRange = r
            }
        }
        tv.attributedText = out
        if let r = highlightRange {
            DispatchQueue.main.async {
                tv.layoutManager.ensureLayout(for: tv.textContainer)
                tv.scrollRangeToVisible(r)
                // Put the line near the top instead of the bottom edge.
                let rect = tv.layoutManager.boundingRect(forGlyphRange: tv.layoutManager.glyphRange(forCharacterRange: r, actualCharacterRange: nil), in: tv.textContainer)
                let maxY = max(0, tv.contentSize.height - tv.bounds.height + tv.adjustedContentInset.bottom)
                let y = min(maxY, max(0, rect.minY + tv.textContainerInset.top - 80))
                tv.setContentOffset(CGPoint(x: 0, y: y), animated: false)
            }
        } else {
            tv.setContentOffset(.zero, animated: false)
        }
    }

    func makeCoordinator() -> Coordinator { Coordinator() }
    final class Coordinator { var key = "" }
}
