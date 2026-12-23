import SwiftUI

/// The side panel over Windows 12: versions to skip through, quick ways to open the other tabs,
/// and a few management actions. Slides in from the left; a small handle shows when it is closed.
struct Win12Sidebar: View {
    @EnvironmentObject var state: AppState
    @State private var confirmReset = false

    var body: some View {
        ZStack(alignment: .leading) {
            if state.sidebarOpen {
                Color.black.opacity(0.25).ignoresSafeArea()
                    .onTapGesture { withAnimation(.easeInOut(duration: 0.22)) { state.sidebarOpen = false } }
                panel
                    .frame(width: 320)
                    .transition(.move(edge: .leading))
            } else {
                handle
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .animation(.easeInOut(duration: 0.22), value: state.sidebarOpen)
    }

    private var handle: some View {
        Button { state.sidebarOpen = true } label: {
            VStack(spacing: 6) {
                Image(systemName: "sidebar.left").font(.system(size: 15, weight: .semibold))
                if state.openBugCount > 0 {
                    Text("\(state.openBugCount)").font(.system(size: 11, weight: .bold))
                        .padding(.horizontal, 6).padding(.vertical, 2)
                        .background(Capsule().fill(M3.error)).foregroundColor(M3.onError)
                }
            }
            .foregroundColor(M3.onSurface)
            .padding(.vertical, 14).padding(.horizontal, 10)
            .padding(.leading, 6)
            .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(M3.surfaceContainerHigh.opacity(0.94)))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(M3.outlineVariant, lineWidth: 1))
            .shadow(color: .black.opacity(0.35), radius: 8, y: 3)
        }
        .buttonStyle(.plain)
        .offset(x: -6)
        .padding(.top, 70)
        .frame(maxHeight: .infinity, alignment: .top)
    }

    private var panel: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Image(systemName: "desktopcomputer").foregroundColor(M3.primary)
                Text("Windows 12").font(.system(size: 18, weight: .bold)).foregroundColor(M3.onSurface)
                Spacer()
                Button { state.sidebarOpen = false } label: { Image(systemName: "sidebar.left") }.buttonStyle(M3IconButton())
            }

            // Version stepper
            VStack(alignment: .leading, spacing: 8) {
                Text("VERSION").font(.system(size: 11, weight: .bold)).foregroundColor(M3.onSurfaceVariant)
                HStack(spacing: 8) {
                    Button { state.stepVersion(1) } label: { Image(systemName: "backward.fill") }
                        .buttonStyle(M3IconButton(filled: true)).disabled(!canStep(1))
                    VStack(alignment: .leading, spacing: 2) {
                        if let c = state.current {
                            Text(c.title).font(.system(size: 13, weight: .semibold)).foregroundColor(M3.onSurface).lineLimit(2)
                            Text("\(c.shortSha) · \(Fmt.short.string(from: c.date))").font(.system(size: 11, design: .monospaced)).foregroundColor(M3.onSurfaceVariant)
                        } else {
                            Text("Loading…").font(.system(size: 13)).foregroundColor(M3.onSurfaceVariant)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    Button { state.stepVersion(-1) } label: { Image(systemName: "forward.fill") }
                        .buttonStyle(M3IconButton(filled: true)).disabled(!canStep(-1))
                }
                HStack(spacing: 8) {
                    if !state.isNewest { Button("Newest") { state.showNewest() }.buttonStyle(M3FilledButton()) }
                    Button { state.reloadWeb() } label: { Label("Reload", systemImage: "arrow.clockwise") }.buttonStyle(M3TonalButton())
                    if state.webLoading { ProgressView().tint(M3.primary).scaleEffect(0.8) }
                }
            }
            .m3Card(color: M3.surfaceContainerLow)

            // Quick actions
            VStack(alignment: .leading, spacing: 6) {
                Text("OPEN").font(.system(size: 11, weight: .bold)).foregroundColor(M3.onSurfaceVariant)
                SideAction(icon: "bubble.left.and.bubble.right.fill", title: "Chat with Claude", detail: state.chatBusy ? "Working…" : "Ask, build, fix") { go(1) }
                SideAction(icon: "ladybug.fill", title: "Bugs", detail: state.openBugCount == 0 ? "None open" : "\(state.openBugCount) open", badge: state.openBugCount) { go(1) }
                SideAction(icon: "folder.fill", title: "Files and code", detail: "Browse the shown version") { go(2) }
                SideAction(icon: "clock.arrow.circlepath", title: "Timeline", detail: "\(state.commits.count) versions") { go(1) }
                SideAction(icon: "safari.fill", title: "Browser", detail: "Search the web, send pages to Claude") { go(3) }
                SideAction(icon: "gearshape.fill", title: "Settings", detail: "Keys, model, lock code") { go(4) }
            }

            // Recent versions
            VStack(alignment: .leading, spacing: 6) {
                Text("RECENT VERSIONS").font(.system(size: 11, weight: .bold)).foregroundColor(M3.onSurfaceVariant)
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 2) {
                        ForEach(state.commits.prefix(40)) { c in
                            Button { state.open(c) } label: {
                                HStack(spacing: 8) {
                                    Circle().fill(c.sha == state.current?.sha ? M3.primary : M3.outlineVariant).frame(width: 8, height: 8)
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text(c.title).font(.system(size: 12, weight: c.sha == state.current?.sha ? .bold : .regular)).foregroundColor(M3.onSurface).lineLimit(1)
                                        Text(Fmt.ago(c.date)).font(.system(size: 10)).foregroundColor(M3.onSurfaceVariant)
                                    }
                                    Spacer()
                                }
                                .padding(.vertical, 5).padding(.horizontal, 6)
                                .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(c.sha == state.current?.sha ? M3.primaryContainer.opacity(0.5) : .clear))
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }
            .frame(maxHeight: .infinity)

            // Manage
            VStack(alignment: .leading, spacing: 6) {
                Text("MANAGE").font(.system(size: 11, weight: .bold)).foregroundColor(M3.onSurfaceVariant)
                if let s = state.lastSave {
                    Label(s, systemImage: "checkmark.icloud").font(.system(size: 12)).foregroundColor(M3.success).lineLimit(2)
                }
                Button(role: .destructive) { confirmReset = true } label: { Label("Reset Windows 12 data", systemImage: "trash") }
                    .buttonStyle(M3TextButton(color: M3.error))
                Button { state.unlocked = false; state.sidebarOpen = false } label: { Label("Lock the app", systemImage: "lock.fill") }
                    .buttonStyle(M3TextButton())
            }
        }
        .padding(16)
        .frame(maxHeight: .infinity, alignment: .top)
        .background(M3.surfaceContainer.ignoresSafeArea())
        .overlay(Rectangle().fill(M3.outlineVariant).frame(width: 1), alignment: .trailing)
        .alert("Reset Windows 12?", isPresented: $confirmReset) {
            Button("Reset", role: .destructive) { state.resetWebData() }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("This clears what Windows 12 saved on this iPad (setup, accounts, app data) and starts it fresh. The code on GitHub is not touched.")
        }
    }

    private func canStep(_ delta: Int) -> Bool {
        guard let cur = state.current, let i = state.commits.firstIndex(where: { $0.sha == cur.sha }) else { return false }
        return state.commits.indices.contains(i + delta)
    }

    private func go(_ tab: Int) {
        state.sidebarOpen = false
        state.tab = tab
    }
}

struct SideAction: View {
    let icon: String
    let title: String
    let detail: String
    var badge: Int = 0
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image(systemName: icon).font(.system(size: 16)).foregroundColor(M3.primary).frame(width: 24)
                VStack(alignment: .leading, spacing: 1) {
                    Text(title).font(.system(size: 14, weight: .semibold)).foregroundColor(M3.onSurface)
                    Text(detail).font(.system(size: 11)).foregroundColor(M3.onSurfaceVariant)
                }
                Spacer()
                if badge > 0 {
                    Text("\(badge)").font(.system(size: 11, weight: .bold)).foregroundColor(M3.onError)
                        .padding(.horizontal, 7).padding(.vertical, 2).background(Capsule().fill(M3.error))
                }
                Image(systemName: "chevron.right").font(.system(size: 11, weight: .bold)).foregroundColor(M3.outline)
            }
            .padding(.vertical, 8).padding(.horizontal, 10)
            .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(M3.surfaceContainerHigh))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}
