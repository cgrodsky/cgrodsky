import SwiftUI
import ImageIO
import PhotosUI
import UniformTypeIdentifiers

/// Tab 2: commit timeline on top (or on the left in landscape), Claude chat and bugs under it.
struct TimelineTab: View {
    @EnvironmentObject var state: AppState

    var body: some View {
        GeometryReader { geo in
            let wide = geo.size.width > geo.size.height && geo.size.width > 900
            if wide {
                HStack(spacing: 16) {
                    TimelineSection()
                        .frame(width: max(340, geo.size.width * 0.36))
                    VStack(spacing: 16) {
                        ChatSection()
                        BugsSection()
                            .frame(height: geo.size.height * 0.42)
                    }
                }
                .padding(16)
            } else {
                VStack(spacing: 16) {
                    TimelineSection()
                        .frame(height: geo.size.height * 0.34)
                    ChatSection()
                    BugsSection()
                        .frame(height: geo.size.height * 0.28)
                }
                .padding(16)
            }
        }
        .background(M3.background)
    }
}

// MARK: - Timeline

struct TimelineSection: View {
    @EnvironmentObject var state: AppState

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                SectionTitle(text: "Timeline")
                Spacer()
                if state.loadingCommits { ProgressView().tint(M3.primary) }
                Button { Task { await state.refreshCommits() } } label: { Image(systemName: "arrow.clockwise") }
                    .buttonStyle(M3IconButton(filled: true))
            }
            if let err = state.commitsError {
                Text(err)
                    .font(.system(size: 13))
                    .foregroundColor(M3.onErrorContainer)
                    .padding(12)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(M3.errorContainer))
            }
            ScrollView {
                LazyVStack(spacing: 10) {
                    ForEach(Array(state.commits.enumerated()), id: \.element.sha) { i, c in
                        CommitCard(commit: c, newest: i == 0, shown: state.current?.sha == c.sha)
                            .onTapGesture { state.open(c) }
                    }
                    if state.moreAvailable && !state.commits.isEmpty {
                        Button("Load older commits") { Task { await state.loadMoreCommits() } }
                            .buttonStyle(M3TextButton())
                            .padding(.vertical, 6)
                    }
                    if state.commits.isEmpty && !state.loadingCommits && state.commitsError == nil {
                        Text("No commits yet.").font(.system(size: 14)).foregroundColor(M3.onSurfaceVariant).padding()
                    }
                }
                .padding(.bottom, 8)
            }
            .refreshable { await state.refreshCommits() }
        }
        .m3Card(color: M3.surfaceContainerLow)
    }
}

struct CommitCard: View {
    let commit: Commit
    let newest: Bool
    let shown: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                Text(commit.shortSha)
                    .font(.system(size: 12, weight: .bold, design: .monospaced))
                    .foregroundColor(M3.onPrimaryContainer)
                    .padding(.horizontal, 8).padding(.vertical, 4)
                    .background(Capsule().fill(M3.primaryContainer))
                if newest {
                    Text("NEWEST").font(.system(size: 11, weight: .bold)).foregroundColor(M3.success)
                }
                Spacer()
                if shown {
                    Label("Showing", systemImage: "play.fill")
                        .font(.system(size: 11, weight: .bold))
                        .foregroundColor(M3.primary)
                }
            }
            Text(commit.title)
                .font(.system(size: 15, weight: .medium))
                .foregroundColor(M3.onSurface)
                .lineLimit(3)
                .fixedSize(horizontal: false, vertical: true)
            HStack(spacing: 6) {
                Text(Fmt.absolute.string(from: commit.date))
                Text("·")
                Text(Fmt.ago(commit.date))
                if !commit.author.isEmpty {
                    Text("·")
                    Text(commit.author).lineLimit(1)
                }
            }
            .font(.system(size: 12))
            .foregroundColor(M3.onSurfaceVariant)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .m3Card(color: shown ? M3.surfaceContainerHigh : M3.surfaceContainer, outline: shown ? M3.primary : nil)
        .contentShape(RoundedRectangle(cornerRadius: M3.cardRadius, style: .continuous))
    }
}

// MARK: - Chat

struct ChatSection: View {
    @EnvironmentObject var state: AppState
    @EnvironmentObject var settings: AppSettings
    @State private var draft = ""
    @State private var showMemoryInfo = false
    @State private var showUsage = false
    @State private var showChats = false
    @State private var importing = false
    @State private var photoItems: [PhotosPickerItem] = []
    @State private var pickNote: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            header
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(spacing: 10) {
                        if state.chat.isEmpty {
                            Text("This is Claude with its notes from building Windows 12 with you. Ask anything about the code, attach files with the paperclip, and watch it think and read files as it works.")
                                .font(.system(size: 14))
                                .foregroundColor(M3.onSurfaceVariant)
                                .padding(8)
                        }
                        ForEach(state.chat) { m in
                            ChatBubble(message: m).id(m.id)
                        }
                        Color.clear.frame(height: 1).id("end")
                    }
                    .padding(.vertical, 4)
                }
                .onChange(of: state.chat.count) { _ in withAnimation { proxy.scrollTo("end", anchor: .bottom) } }
                .onChange(of: state.chat.last?.text.count ?? 0) { _ in proxy.scrollTo("end", anchor: .bottom) }
                .onChange(of: state.chat.last?.steps.count ?? 0) { _ in proxy.scrollTo("end", anchor: .bottom) }
            }
            if !state.pendingAttachments.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(state.pendingAttachments) { a in
                            HStack(spacing: 6) {
                                Image(systemName: AttachmentIcon.name(a.kind)).font(.system(size: 12))
                                Text(a.name).font(.system(size: 12, weight: .semibold)).lineLimit(1)
                                Text(Fmt.bytes(a.bytes)).font(.system(size: 11)).foregroundColor(M3.onSurfaceVariant)
                                Button { state.removeAttachment(a) } label: { Image(systemName: "xmark.circle.fill").font(.system(size: 14)) }.buttonStyle(.plain)
                            }
                            .foregroundColor(M3.onSecondaryContainer)
                            .padding(.horizontal, 10).padding(.vertical, 6)
                            .background(Capsule().fill(M3.secondaryContainer))
                        }
                    }
                }
            }
            if let n = pickNote {
                Text(n).font(.system(size: 12)).foregroundColor(M3.error)
            }
            HStack(alignment: .bottom, spacing: 8) {
                Button { importing = true } label: { Image(systemName: "paperclip") }
                    .buttonStyle(M3IconButton())
                    .padding(.bottom, 2)
                PhotosPicker(selection: $photoItems, maxSelectionCount: 6, matching: .any(of: [.images, .screenshots])) {
                    Image(systemName: "photo").font(.system(size: 18, weight: .semibold)).foregroundColor(M3.primary).frame(width: 40, height: 40)
                        .background(Circle().fill(M3.surfaceContainerHigh))
                }
                .padding(.bottom, 2)
                M3TextField(label: "Ask Claude", text: $draft, placeholder: "Ask, or attach a file…", onSubmit: send)
                if state.chatBusy {
                    Button { state.stopChat() } label: { Image(systemName: "stop.fill") }
                        .buttonStyle(M3IconButton(filled: true))
                        .padding(.bottom, 2)
                } else {
                    Button { send() } label: { Image(systemName: "paperplane.fill") }
                        .buttonStyle(M3IconButton(filled: true))
                        .disabled(draft.trimmingCharacters(in: .whitespaces).isEmpty && state.pendingAttachments.isEmpty)
                        .padding(.bottom, 2)
                }
            }
        }
        .m3Card(color: M3.surfaceContainerLow)
        .fileImporter(isPresented: $importing, allowedContentTypes: [.item], allowsMultipleSelection: true) { result in
            switch result {
            case .success(let urls):
                var failed = 0
                for u in urls { if let a = UploadStore.importFile(from: u) { state.addAttachment(a) } else { failed += 1 } }
                pickNote = failed > 0 ? "\(failed) file\(failed == 1 ? "" : "s") couldn't be read." : nil
            case .failure(let e):
                pickNote = e.localizedDescription
            }
        }
        .onChange(of: photoItems) { items in
            guard !items.isEmpty else { return }
            Task {
                for (i, item) in items.enumerated() {
                    if let data = try? await item.loadTransferable(type: Data.self) {
                        let ext = item.supportedContentTypes.first?.preferredFilenameExtension ?? "jpg"
                        if let a = UploadStore.save(data: data, name: "photo-\(Int(Date().timeIntervalSince1970) % 100000)-\(i + 1).\(ext)") { state.addAttachment(a) }
                    }
                }
                photoItems = []
            }
        }
        .onChange(of: state.draftPrefill) { p in
            if let p = p { draft = p; state.draftPrefill = nil }
        }
        .onAppear {
            if let p = state.draftPrefill { draft = p; state.draftPrefill = nil }
        }
    }

    private var header: some View {
        HStack(spacing: 10) {
            SectionTitle(text: "Claude")
            Menu {
                ForEach(KnownModels.list, id: \.id) { m in
                    Button {
                        settings.model = m.id
                    } label: {
                        if settings.model == m.id { Label("\(m.name) · \(m.note)", systemImage: "checkmark") } else { Text("\(m.name) · \(m.note)") }
                    }
                }
                if !KnownModels.list.contains(where: { $0.id == settings.model }) {
                    Button { } label: { Label(settings.model, systemImage: "checkmark") }
                }
                Divider()
                Button { state.tab = 4 } label: { Label("Type another model ID…", systemImage: "gearshape") }
            } label: {
                HStack(spacing: 4) {
                    Image(systemName: "cpu").font(.system(size: 12, weight: .semibold))
                    Text(KnownModels.name(for: settings.model)).font(.system(size: 13, weight: .semibold)).lineLimit(1)
                    Image(systemName: "chevron.down").font(.system(size: 10, weight: .bold))
                }
                .foregroundColor(M3.onSecondaryContainer)
                .padding(.horizontal, 10).padding(.vertical, 6)
                .background(Capsule().fill(M3.secondaryContainer))
            }
            Menu {
                ForEach(Efforts.list, id: \.id) { e in
                    Button { settings.effort = e.id } label: {
                        if settings.effort == e.id { Label("\(e.name) · \(e.hint)", systemImage: "checkmark") } else { Text("\(e.name) · \(e.hint)") }
                    }
                }
            } label: {
                HStack(spacing: 4) {
                    Image(systemName: "gauge.with.dots.needle.33percent").font(.system(size: 12, weight: .semibold))
                    Text(Efforts.name(for: settings.effort)).font(.system(size: 13, weight: .semibold)).lineLimit(1)
                    Image(systemName: "chevron.down").font(.system(size: 10, weight: .bold))
                }
                .foregroundColor(M3.onSecondaryContainer)
                .padding(.horizontal, 10).padding(.vertical, 6)
                .background(Capsule().fill(M3.secondaryContainer))
            }
            Button { showUsage = true } label: {
                HStack(spacing: 4) {
                    Image(systemName: "chart.bar").font(.system(size: 12, weight: .semibold))
                    Text(Pricing.dollars(state.todayCost) + " today").font(.system(size: 13, weight: .semibold))
                }
                .foregroundColor(M3.onSurfaceVariant)
                .padding(.horizontal, 10).padding(.vertical, 6)
                .background(Capsule().stroke(M3.outlineVariant, lineWidth: 1))
            }
            .buttonStyle(.plain)
            .sheet(isPresented: $showUsage) { UsageView().environmentObject(state) }
            if let c = state.current {
                Text(c.shortSha)
                    .font(.system(size: 12, weight: .semibold, design: .monospaced))
                    .foregroundColor(M3.primary)
            }
            Button { showMemoryInfo.toggle() } label: {
                Image(systemName: state.memory == nil ? "brain" : "brain.head.profile")
                    .font(.system(size: 14))
                    .foregroundColor(state.memory == nil ? M3.outline : M3.success)
            }
            .buttonStyle(.plain)
            .popover(isPresented: $showMemoryInfo) {
                Text(state.memory == nil ? (state.memoryNote ?? "Claude's notes have not loaded yet.") : "Claude's notes from earlier sessions are loaded, so this Claude knows the project.")
                    .font(.system(size: 14)).foregroundColor(M3.onSurface).padding(16).frame(maxWidth: 320)
            }
            Spacer()
            Button { showChats = true } label: { Image(systemName: "list.bullet.rectangle") }
                .buttonStyle(M3IconButton())
                .sheet(isPresented: $showChats) { ChatListView().environmentObject(state) }
            Button { state.newChat() } label: { Image(systemName: "plus.bubble") }
                .buttonStyle(M3IconButton())
                .disabled(state.chat.isEmpty)
        }
    }

    private func send() {
        guard !state.chatBusy else { return }
        if state.sendChat(draft) { draft = ""; pickNote = nil }
    }
}

enum AttachmentIcon {
    static func name(_ k: Attachment.Kind) -> String {
        switch k {
        case .image: return "photo"
        case .pdf: return "doc.richtext"
        case .text: return "doc.text"
        case .other: return "doc"
        }
    }
}

struct ChatBubble: View {
    @EnvironmentObject var state: AppState
    let message: ChatMessage
    @State private var showThinking = true

    private var isUser: Bool { message.role == .user }

    var body: some View {
        HStack {
            if isUser { Spacer(minLength: 60) }
            VStack(alignment: .leading, spacing: 8) {
                if message.role == .error {
                    Label("Problem", systemImage: "exclamationmark.triangle.fill")
                        .font(.system(size: 12, weight: .bold)).foregroundColor(M3.error)
                }
                if !message.attachments.isEmpty {
                    FlowChips(items: message.attachments.map { a in (a.id.uuidString, AttachmentIcon.name(a.kind), a.name) }) { id in
                        if let a = message.attachments.first(where: { $0.id.uuidString == id }) { state.openFile("upload:" + a.stored) }
                    }
                    ForEach(message.attachments.filter { $0.kind == .image }) { a in
                        AttachmentThumb(attachment: a) { state.openFile("upload:" + a.stored) }
                    }
                }
                if !message.thinking.isEmpty || (message.streaming && message.text.isEmpty) {
                    Button { withAnimation { showThinking.toggle() } } label: {
                        HStack(spacing: 6) {
                            if message.streaming && message.text.isEmpty { ProgressView().scaleEffect(0.7).tint(M3.primary) } else { Image(systemName: "brain").font(.system(size: 12)) }
                            Text(message.streaming && message.text.isEmpty ? "Thinking…" : "Thought about it")
                                .font(.system(size: 12, weight: .semibold))
                            if !message.thinking.isEmpty { Image(systemName: showThinking ? "chevron.up" : "chevron.down").font(.system(size: 10, weight: .bold)) }
                        }
                        .foregroundColor(M3.onSurfaceVariant)
                    }
                    .buttonStyle(.plain)
                    if (showThinking || message.streaming) && !message.thinking.isEmpty {
                        Text(message.thinking)
                            .font(.system(size: 13))
                            .foregroundColor(M3.onSurfaceVariant)
                            .italic()
                            .padding(10)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(M3.surfaceContainerLow))
                            .textSelection(.enabled)
                    }
                }
                if !message.steps.isEmpty {
                    VStack(alignment: .leading, spacing: 4) {
                        ForEach(message.steps) { s in
                            Button {
                                if let p = s.path { state.openFile(p, line: s.line) } else if let t = s.tab { state.tab = t }
                            } label: {
                                HStack(spacing: 8) {
                                    if s.done { Image(systemName: s.icon).font(.system(size: 12)).foregroundColor(M3.primary).frame(width: 16) }
                                    else { ProgressView().scaleEffect(0.6).tint(M3.primary).frame(width: 16, height: 16) }
                                    Text(s.title).font(.system(size: 13, design: .monospaced)).foregroundColor(s.path == nil && s.tab == nil ? M3.onSurfaceVariant : M3.primary).lineLimit(2)
                                    if s.path != nil || s.tab != nil { Image(systemName: "arrow.up.right.square").font(.system(size: 11)).foregroundColor(M3.outline) }
                                }
                            }
                            .buttonStyle(.plain)
                            .disabled(s.path == nil && s.tab == nil)
                        }
                    }
                    .padding(10)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(M3.surfaceContainerLow))
                }
                if !message.text.isEmpty {
                    Text(Self.render(message.text))
                        .font(.system(size: 15))
                        .foregroundColor(isUser ? M3.onPrimaryContainer : M3.onSurface)
                        .textSelection(.enabled)
                        .fixedSize(horizontal: false, vertical: true)
                }
                if message.streaming && !message.text.isEmpty {
                    HStack(spacing: 6) { ProgressView().scaleEffect(0.6).tint(M3.primary); Text("writing…").font(.system(size: 11)).foregroundColor(M3.onSurfaceVariant) }
                }
                if let m = message.model, message.role == .assistant, !message.streaming {
                    if let u = message.usage {
                        Text("\(Fmt.count(u.input + u.cacheRead + u.cacheWrite)) in · \(Fmt.count(u.output)) out · \(Pricing.dollars(u.cost))")
                            .font(.system(size: 11)).foregroundColor(M3.onSurfaceVariant)
                    }
                    Text(KnownModels.name(for: m)).font(.system(size: 10, weight: .semibold)).foregroundColor(M3.outline)
                }
            }
            .padding(.horizontal, 14).padding(.vertical, 10)
            .frame(maxWidth: isUser ? nil : .infinity, alignment: .leading)
            .background(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .fill(isUser ? M3.primaryContainer : (message.role == .error ? M3.errorContainer.opacity(0.5) : M3.surfaceContainerHigh))
            )
            if !isUser { Spacer(minLength: 20) }
        }
    }

    static func render(_ text: String) -> AttributedString {
        let cleaned = text.replacingOccurrences(of: "```", with: "")
        if let a = try? AttributedString(markdown: cleaned, options: AttributedString.MarkdownParsingOptions(interpretedSyntax: .inlineOnlyPreservingWhitespace)) {
            return a
        }
        return AttributedString(cleaned)
    }
}

/// Small wrapping row of tappable chips (attachments on a message).
struct FlowChips: View {
    let items: [(id: String, icon: String, text: String)]
    let onTap: (String) -> Void

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 6) {
                ForEach(items, id: \.id) { it in
                    Button { onTap(it.id) } label: {
                        HStack(spacing: 5) {
                            Image(systemName: it.icon).font(.system(size: 11))
                            Text(it.text).font(.system(size: 12, weight: .semibold)).lineLimit(1)
                        }
                        .foregroundColor(M3.onSurface)
                        .padding(.horizontal, 9).padding(.vertical, 5)
                        .background(Capsule().fill(M3.surfaceContainerHighest))
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }
}

// MARK: - Bugs

struct BugsSection: View {
    @EnvironmentObject var state: AppState
    @State private var filter = 0            // 0 open, 1 fixed, 2 all
    @State private var adding = false
    @State private var newFile = ""
    @State private var newLine = ""
    @State private var newWhat = ""

    private var shown: [Bug] {
        switch filter {
        case 0: return state.bugs.filter { !$0.fixed }
        case 1: return state.bugs.filter { $0.fixed }
        default: return state.bugs
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 10) {
                SectionTitle(text: "Bugs")
                Text("\(state.openBugCount) open")
                    .font(.system(size: 13, weight: .bold))
                    .foregroundColor(state.openBugCount == 0 ? M3.success : M3.onErrorContainer)
                    .padding(.horizontal, 10).padding(.vertical, 4)
                    .background(Capsule().fill(state.openBugCount == 0 ? M3.success.opacity(0.15) : M3.errorContainer))
                Spacer()
                HStack(spacing: 6) {
                    ForEach(Array(["Open", "Fixed", "All"].enumerated()), id: \.offset) { i, t in
                        M3Chip(text: t, selected: filter == i).onTapGesture { filter = i }
                    }
                }
                Button {
                    withAnimation { adding.toggle() }
                } label: { Label("Add", systemImage: "plus") }
                    .buttonStyle(M3TonalButton())
                Button {
                    state.findBugs()
                } label: {
                    HStack(spacing: 6) {
                        if state.findingBugs { ProgressView().tint(M3.onPrimary).scaleEffect(0.7) }
                        Label("Find bugs", systemImage: "ladybug")
                    }
                }
                .buttonStyle(M3FilledButton())
                .disabled(state.findingBugs)
            }
            if let note = state.bugsNote {
                Text(note).font(.system(size: 13)).foregroundColor(M3.onSurfaceVariant)
            }
            if adding {
                HStack(alignment: .bottom, spacing: 10) {
                    M3TextField(label: "File", text: $newFile, placeholder: "js/gta.js", code: true)
                    M3TextField(label: "Line", text: $newLine, placeholder: "123", keyboard: .numberPad).frame(width: 110)
                    M3TextField(label: "What is wrong", text: $newWhat, placeholder: "The car keeps driving after a crash")
                    Button("Save bug") {
                        let what = newWhat.trimmingCharacters(in: .whitespacesAndNewlines)
                        guard !what.isEmpty else { return }
                        state.addBug(file: newFile.trimmingCharacters(in: .whitespaces), line: Int(newLine.trimmingCharacters(in: .whitespaces)) ?? 0, what: what)
                        newFile = ""; newLine = ""; newWhat = ""
                        withAnimation { adding = false }
                    }
                    .buttonStyle(M3FilledButton())
                    .padding(.bottom, 2)
                }
                .padding(12)
                .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(M3.surfaceContainer))
            }
            ScrollView {
                LazyVStack(spacing: 10) {
                    if shown.isEmpty {
                        Text(filter == 0 ? "No open bugs. Nice." : "Nothing here.")
                            .font(.system(size: 14)).foregroundColor(M3.onSurfaceVariant).padding(8)
                    }
                    ForEach(shown) { bug in
                        BugCard(bug: bug)
                    }
                }
                .padding(.bottom, 8)
            }
        }
        .m3Card(color: M3.surfaceContainerLow)
    }
}

struct BugCard: View {
    @EnvironmentObject var state: AppState
    let bug: Bug

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Button { state.toggleFixed(bug) } label: {
                Image(systemName: bug.fixed ? "checkmark.circle.fill" : "circle")
                    .font(.system(size: 24))
                    .foregroundColor(bug.fixed ? M3.success : M3.outline)
            }
            .buttonStyle(.plain)
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 8) {
                    Text(bug.file.isEmpty ? "(no file)" : bug.file)
                        .onTapGesture { if !bug.file.isEmpty { state.openFile(bug.file, line: bug.line > 0 ? bug.line : nil) } }
                        .font(.system(size: 13, weight: .semibold, design: .monospaced))
                        .foregroundColor(M3.primary)
                        .lineLimit(1)
                    if bug.line > 0 {
                        Text("line \(bug.line)")
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundColor(M3.onSecondaryContainer)
                            .padding(.horizontal, 8).padding(.vertical, 3)
                            .background(Capsule().fill(M3.secondaryContainer))
                    }
                    Spacer()
                    Text(bug.foundBy == "claude" ? "Claude" : "You")
                        .font(.system(size: 11, weight: .bold))
                        .foregroundColor(M3.onSurfaceVariant)
                    if let c = bug.commit {
                        Text(c).font(.system(size: 11, design: .monospaced)).foregroundColor(M3.onSurfaceVariant)
                    }
                }
                Text(bug.what)
                    .font(.system(size: 15))
                    .foregroundColor(bug.fixed ? M3.onSurfaceVariant : M3.onSurface)
                    .strikethrough(bug.fixed, color: M3.onSurfaceVariant)
                    .fixedSize(horizontal: false, vertical: true)
                HStack(spacing: 8) {
                    if !bug.fixed {
                        Button { state.fixBug(bug) } label: { Label("Fix it", systemImage: "wand.and.stars") }
                            .buttonStyle(M3TonalButton())
                            .disabled(state.chatBusy)
                    }
                    Button(bug.fixed ? "Mark not fixed" : "Mark fixed") { state.toggleFixed(bug) }
                        .buttonStyle(M3TextButton())
                    Button("Delete") { state.delete(bug) }
                        .buttonStyle(M3TextButton(color: M3.error))
                    Spacer()
                    Text(Fmt.ago(bug.created)).font(.system(size: 12)).foregroundColor(M3.onSurfaceVariant)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .m3Card(color: bug.fixed ? M3.surfaceContainerLow : M3.surfaceContainer)
        .opacity(bug.fixed ? 0.8 : 1)
    }
}


/// A picture in a chat bubble, decoded once (downsampled) and cached, so streaming re-renders stay cheap.
struct AttachmentThumb: View {
    let attachment: Attachment
    let onTap: () -> Void
    @State private var image: UIImage?
    static let cache = NSCache<NSString, UIImage>()

    var body: some View {
        Group {
            if let img = image {
                Button(action: onTap) {
                    Image(uiImage: img).resizable().scaledToFit()
                        .frame(maxWidth: 420, maxHeight: 300)
                        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(M3.outlineVariant, lineWidth: 1))
                }
                .buttonStyle(.plain)
            }
        }
        .task(id: attachment.stored) {
            let key = attachment.stored as NSString
            if let c = Self.cache.object(forKey: key) { image = c; return }
            let url = attachment.url
            let img: UIImage? = await Task.detached(priority: .utility) {
                guard let src = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
                let opts: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceThumbnailMaxPixelSize: 840, kCGImageSourceCreateThumbnailWithTransform: true]
                guard let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary) else { return nil }
                return UIImage(cgImage: cg)
            }.value
            if let i = img { Self.cache.setObject(i, forKey: key); image = i }
        }
    }
}
