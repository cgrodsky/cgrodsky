import SwiftUI

/// All saved chats: search, open, rename, delete, start a new one.
struct ChatListView: View {
    @EnvironmentObject var state: AppState
    @EnvironmentObject var settings: AppSettings
    @Environment(\.dismiss) private var dismiss
    @State private var search = ""
    @State private var renaming: Conversation?
    @State private var newTitle = ""
    @State private var deleting: Conversation?

    private var shown: [Conversation] {
        let q = search.trimmingCharacters(in: .whitespaces).lowercased()
        if q.isEmpty { return state.conversations }
        return state.conversations.filter { c in
            c.title.lowercased().contains(q) || c.messages.contains { $0.text.lowercased().contains(q) }
        }
    }

    var body: some View {
        NavigationView {
            VStack(spacing: 12) {
                HStack(spacing: 10) {
                    M3TextField(label: "Search all chats", text: $search, placeholder: "words from any chat…")
                    Button { state.newChat(); dismiss() } label: { Label("New chat", systemImage: "plus.bubble") }.buttonStyle(M3FilledButton())
                }
                .padding(.horizontal, 16)
                HStack {
                    Text("\(state.conversations.count) chats · \(state.conversations.reduce(0) { $0 + $1.messages.count }) messages")
                        .font(.system(size: 12)).foregroundColor(M3.onSurfaceVariant)
                    Spacer()
                    if settings.cleanFolder.isEmpty {
                        Button { state.openFile(AppSettings.memoryPath); dismiss() } label: { Label("Project history (Claude's notes)", systemImage: "book") }
                            .buttonStyle(M3TextButton())
                    }
                }
                .padding(.horizontal, 16)
                List {
                    ForEach(shown) { c in
                        Button { state.openChat(c.id); dismiss() } label: {
                            HStack(alignment: .top, spacing: 12) {
                                Image(systemName: c.id == state.currentChatID ? "bubble.left.fill" : "bubble.left")
                                    .foregroundColor(c.id == state.currentChatID ? M3.primary : M3.outline).padding(.top, 3)
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(c.title).font(.system(size: 15, weight: .semibold)).foregroundColor(M3.onSurface).lineLimit(2)
                                    if let last = c.messages.last(where: { $0.role == .assistant && !$0.text.isEmpty }) {
                                        Text(last.text).font(.system(size: 13)).foregroundColor(M3.onSurfaceVariant).lineLimit(2)
                                    }
                                    HStack(spacing: 8) {
                                        Text(Fmt.absolute.string(from: c.updated))
                                        Text("·")
                                        Text("\(c.messages.count) messages")
                                        let cost = c.messages.compactMap { $0.usage?.cost }.reduce(0, +)
                                        if cost > 0 { Text("·"); Text(Pricing.dollars(cost)) }
                                    }
                                    .font(.system(size: 11)).foregroundColor(M3.outline)
                                }
                                Spacer()
                            }
                            .padding(.vertical, 4)
                        }
                        .listRowBackground(c.id == state.currentChatID ? M3.surfaceContainerHigh : M3.surfaceContainerLow)
                        .swipeActions(edge: .trailing, allowsFullSwipe: false) {
                            Button(role: .destructive) { deleting = c } label: { Label("Delete", systemImage: "trash") }
                            Button { renaming = c; newTitle = c.title } label: { Label("Rename", systemImage: "pencil") }.tint(M3.primaryContainer)
                        }
                    }
                    if shown.isEmpty {
                        Text(search.isEmpty ? "No chats yet. Ask Claude something on the Timeline tab." : "Nothing matches \u{201C}\(search)\u{201D}.")
                            .font(.system(size: 14)).foregroundColor(M3.onSurfaceVariant)
                            .listRowBackground(Color.clear)
                    }
                }
                .listStyle(.plain)
                .scrollContentBackground(.hidden)
            }
            .padding(.top, 12)
            .background(M3.background.ignoresSafeArea())
            .navigationTitle("Chats")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .navigationBarTrailing) { Button("Done") { dismiss() } } }
            .alert("Rename chat", isPresented: Binding(get: { renaming != nil }, set: { if !$0 { renaming = nil } })) {
                TextField("Title", text: $newTitle)
                Button("Save") { if let c = renaming { state.renameChat(c.id, to: newTitle) }; renaming = nil }
                Button("Cancel", role: .cancel) { renaming = nil }
            }
            .alert("Delete this chat?", isPresented: Binding(get: { deleting != nil }, set: { if !$0 { deleting = nil } })) {
                Button("Delete", role: .destructive) { if let c = deleting { state.deleteChat(c.id) }; deleting = nil }
                Button("Cancel", role: .cancel) { deleting = nil }
            } message: {
                Text("\u{201C}\(deleting?.title ?? "")\u{201D} and its \(deleting?.messages.count ?? 0) messages go away for good.")
            }
        }
        .navigationViewStyle(.stack)
        .preferredColorScheme(.dark)
    }
}

/// Tokens and estimated cost: today, this week, this month, all time, and per model.
struct UsageView: View {
    @EnvironmentObject var state: AppState
    @Environment(\.dismiss) private var dismiss

    private var byModel: [(model: String, usage: Usage, requests: Int)] {
        var d: [String: (Usage, Int)] = [:]
        for u in state.usageDays { let cur = d[u.model] ?? (.zero, 0); d[u.model] = (cur.0 + u.usage, cur.1 + u.requests) }
        return d.map { ($0.key, $0.value.0, $0.value.1) }.sorted { $0.1.cost > $1.1.cost }
    }

    private var recentDays: [(day: String, usage: Usage)] {
        var d: [String: Usage] = [:]
        for u in state.usageDays { d[u.day] = (d[u.day] ?? .zero) + u.usage }
        return d.map { ($0.key, $0.value) }.sorted { $0.0 > $1.0 }.prefix(14).map { $0 }
    }

    var body: some View {
        NavigationView {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    HStack(spacing: 12) {
                        totalCard("Today", state.usage(since: 1))
                        totalCard("7 days", state.usage(since: 7))
                        totalCard("30 days", state.usage(since: 30))
                        totalCard("All time", state.usage(since: nil))
                    }
                    Text("These are estimates from the public price list, counted on this iPad only. The exact bill is in the Anthropic Console under Usage.")
                        .font(.system(size: 12)).foregroundColor(M3.onSurfaceVariant)

                    SectionTitle(text: "By model")
                    VStack(spacing: 0) {
                        if byModel.isEmpty { Text("Nothing yet.").font(.system(size: 14)).foregroundColor(M3.onSurfaceVariant).padding() }
                        ForEach(byModel, id: \.model) { row in
                            HStack {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(KnownModels.name(for: row.model)).font(.system(size: 14, weight: .semibold)).foregroundColor(M3.onSurface)
                                    Text("\(row.requests) requests · \(Fmt.count(row.usage.input + row.usage.cacheRead + row.usage.cacheWrite)) in · \(Fmt.count(row.usage.output)) out · \(Fmt.count(row.usage.cacheRead)) from cache")
                                        .font(.system(size: 11)).foregroundColor(M3.onSurfaceVariant)
                                }
                                Spacer()
                                Text(Pricing.dollars(row.usage.cost)).font(.system(size: 15, weight: .bold, design: .monospaced)).foregroundColor(M3.primary)
                            }
                            .padding(.horizontal, 14).padding(.vertical, 10)
                            Divider().overlay(M3.outlineVariant)
                        }
                    }
                    .m3Card(color: M3.surfaceContainerLow)

                    SectionTitle(text: "By day")
                    VStack(spacing: 0) {
                        if recentDays.isEmpty { Text("Nothing yet.").font(.system(size: 14)).foregroundColor(M3.onSurfaceVariant).padding() }
                        ForEach(recentDays, id: \.day) { row in
                            HStack {
                                Text(row.day).font(.system(size: 13, design: .monospaced)).foregroundColor(M3.onSurface)
                                Spacer()
                                Text("\(Fmt.count(row.usage.totalTokens)) tokens").font(.system(size: 12)).foregroundColor(M3.onSurfaceVariant)
                                Text(Pricing.dollars(row.usage.cost)).font(.system(size: 14, weight: .semibold, design: .monospaced)).foregroundColor(M3.primary).frame(width: 70, alignment: .trailing)
                            }
                            .padding(.horizontal, 14).padding(.vertical, 8)
                            Divider().overlay(M3.outlineVariant)
                        }
                    }
                    .m3Card(color: M3.surfaceContainerLow)

                    Text("Tips to spend less: pick Low or Medium effort for simple questions, use Haiku or Sonnet for small things, and start a new chat when the topic changes (long chats send more tokens each time).")
                        .font(.system(size: 12)).foregroundColor(M3.onSurfaceVariant)
                }
                .padding(16)
            }
            .background(M3.background.ignoresSafeArea())
            .navigationTitle("Usage")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .navigationBarTrailing) { Button("Done") { dismiss() } } }
        }
        .navigationViewStyle(.stack)
        .preferredColorScheme(.dark)
    }

    private func totalCard(_ label: String, _ u: Usage) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label.uppercased()).font(.system(size: 11, weight: .bold)).foregroundColor(M3.onSurfaceVariant)
            Text(Pricing.dollars(u.cost)).font(.system(size: 22, weight: .bold, design: .monospaced)).foregroundColor(M3.primary)
            Text("\(Fmt.count(u.totalTokens)) tokens").font(.system(size: 11)).foregroundColor(M3.onSurfaceVariant)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .m3Card(color: M3.surfaceContainer)
    }
}
