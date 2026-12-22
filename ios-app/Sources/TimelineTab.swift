import SwiftUI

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
    @State private var draft = ""

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 10) {
                SectionTitle(text: "Ask Claude")
                if let c = state.current {
                    Text("about \(c.shortSha)")
                        .font(.system(size: 13, weight: .semibold, design: .monospaced))
                        .foregroundColor(M3.primary)
                }
                if !state.contextFiles.isEmpty {
                    M3Chip(text: "\(state.contextFiles.count) file\(state.contextFiles.count == 1 ? "" : "s") sent", icon: "doc.text")
                }
                Spacer()
                if !state.chat.isEmpty {
                    Button { state.clearChat() } label: { Image(systemName: "trash") }
                        .buttonStyle(M3IconButton())
                }
            }
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(spacing: 10) {
                        if state.chat.isEmpty {
                            Text("Claude gets the relevant Windows 12 code with every question, so ask things like \"why does the snack bar cider bottle float?\" or \"where is the bowling score counted?\".")
                                .font(.system(size: 14))
                                .foregroundColor(M3.onSurfaceVariant)
                                .padding(8)
                        }
                        ForEach(state.chat) { m in
                            ChatBubble(message: m).id(m.id)
                        }
                        if state.chatBusy {
                            HStack(spacing: 8) {
                                ProgressView().tint(M3.primary)
                                Text("Claude is reading the code…").font(.system(size: 13)).foregroundColor(M3.onSurfaceVariant)
                            }
                            .padding(8)
                            .id("busy")
                        }
                    }
                    .padding(.vertical, 4)
                }
                .onChange(of: state.chat.count) { _ in
                    withAnimation { proxy.scrollTo(state.chat.last?.id, anchor: .bottom) }
                }
                .onChange(of: state.chatBusy) { busy in
                    if busy { withAnimation { proxy.scrollTo("busy", anchor: .bottom) } }
                }
            }
            HStack(alignment: .bottom, spacing: 10) {
                M3TextField(label: "Question", text: $draft, placeholder: "Ask about the code…", onSubmit: send)
                Button { send() } label: { Image(systemName: "paperplane.fill") }
                    .buttonStyle(M3IconButton(filled: true))
                    .disabled(state.chatBusy || draft.trimmingCharacters(in: .whitespaces).isEmpty)
                    .opacity(state.chatBusy ? 0.5 : 1)
                    .padding(.bottom, 2)
            }
        }
        .m3Card(color: M3.surfaceContainerLow)
    }

    private func send() {
        guard !state.chatBusy else { return }
        if state.sendChat(draft) { draft = "" }
    }
}

struct ChatBubble: View {
    let message: ChatMessage

    private var isUser: Bool { message.role == .user }

    var body: some View {
        HStack {
            if isUser { Spacer(minLength: 60) }
            VStack(alignment: .leading, spacing: 4) {
                if message.role == .error {
                    Label("Problem", systemImage: "exclamationmark.triangle.fill")
                        .font(.system(size: 12, weight: .bold)).foregroundColor(M3.error)
                }
                Text(Self.render(message.text))
                    .font(.system(size: 15))
                    .foregroundColor(isUser ? M3.onPrimaryContainer : M3.onSurface)
                    .textSelection(.enabled)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .padding(.horizontal, 14).padding(.vertical, 10)
            .background(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .fill(isUser ? M3.primaryContainer : (message.role == .error ? M3.errorContainer.opacity(0.5) : M3.surfaceContainerHigh))
            )
            if !isUser { Spacer(minLength: 60) }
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
