import SwiftUI

/// Tab 1: Windows 12 filling the screen under the status bar, with a small chip that says which version is loaded.
struct WindowsTab: View {
    @EnvironmentObject var state: AppState
    @EnvironmentObject var settings: AppSettings
    @State private var chipHidden = false

    var body: some View {
        ZStack(alignment: .top) {
            if let commit = state.current {
                // Windows 12 starts below the iPad status bar, so the clock and battery never sit on top of it.
                Win12WebView(sha: commit.sha, reloadToken: state.reloadToken)
                    .ignoresSafeArea(edges: .horizontal)
            } else {
                waiting
            }
            if state.current != nil {
                VersionChip(hidden: $chipHidden)
                    .id(settings.palette)
                    .padding(.top, 6)
            }
            Win12Sidebar().id(settings.palette)
            if state.inspectMode {
                VStack {
                    Spacer()
                    HStack(spacing: 8) {
                        Image(systemName: "hand.tap.fill").foregroundColor(M3.primary)
                        Text("Pencil mode: tap any text or picture in Windows 12 to edit it, ask about it, or report a bug.")
                            .font(.system(size: 13)).foregroundColor(M3.onSurface)
                    }
                    .padding(.horizontal, 14).padding(.vertical, 8)
                    .background(Capsule().fill(M3.surfaceContainerHigh.opacity(0.95)))
                    .overlay(Capsule().stroke(M3.primary.opacity(0.5), lineWidth: 1))
                    .padding(.bottom, 14)
                }
                .allowsHitTesting(false)
            }
            if state.chatBusy, let m = state.chat.last(where: { $0.role == .assistant }), m.steps.last?.tab == 0 {
                VStack {
                    Spacer()
                    Button { state.tab = 1 } label: {
                        HStack(alignment: .top, spacing: 10) {
                            ProgressView().tint(M3.primary).scaleEffect(0.8).padding(.top, 2)
                            VStack(alignment: .leading, spacing: 3) {
                                Text(m.steps.last?.title ?? "Claude is working…").font(.system(size: 13, weight: .semibold)).foregroundColor(M3.onSurface).lineLimit(1)
                                let th = m.thinking.trimmingCharacters(in: .whitespacesAndNewlines)
                                if !th.isEmpty { Text(String(th.suffix(220))).font(.system(size: 12)).italic().foregroundColor(M3.onSurfaceVariant).lineLimit(3) }
                            }
                            Spacer()
                            Image(systemName: "bubble.left.and.bubble.right").foregroundColor(M3.primary)
                        }
                        .padding(12)
                        .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(M3.surfaceContainerHigh.opacity(0.96)))
                        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(M3.outlineVariant, lineWidth: 1))
                    }
                    .buttonStyle(.plain)
                    .padding(12)
                }
            }
        }
        .background(Color.black)
        .sheet(item: $state.inspectHit) { hit in
            InspectSheet(hit: hit)
                .environmentObject(state)
                .environmentObject(settings)
                .presentationDetents([.medium, .large])
        }
    }

    private var waiting: some View {
        VStack(spacing: 14) {
            if let err = state.commitsError {
                Image(systemName: "wifi.exclamationmark").font(.system(size: 40)).foregroundColor(M3.error)
                Text(err).font(.system(size: 15)).foregroundColor(M3.onSurfaceVariant).multilineTextAlignment(.center)
                Button("Try again") { Task { await state.refreshCommits() } }.buttonStyle(M3FilledButton())
            } else {
                ProgressView().tint(M3.primary)
                Text("Finding the newest version of Windows 12…").font(.system(size: 15)).foregroundColor(M3.onSurfaceVariant)
            }
        }
        .padding(40)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(M3.background)
    }
}

/// "v · 1a2b3c4 · Dec 20, 8:20 PM · Snack bar polish…"  [Newest] [reload] [hide]
struct VersionChip: View {
    @EnvironmentObject var state: AppState
    @Binding var hidden: Bool

    var body: some View {
        HStack(spacing: 8) {
            if hidden {
                Toggle("", isOn: $state.inspectMode).toggleStyle(M3SwitchStyle()).labelsHidden()
                Button { withAnimation { hidden = false } } label: {
                    Image(systemName: "chevron.down")
                }
                .buttonStyle(M3IconButton(filled: true))
            } else if let c = state.current {
                HStack(spacing: 8) {
                    Image(systemName: state.isNewest ? "sparkles" : "clock.arrow.circlepath")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundColor(state.isNewest ? M3.success : M3.tertiary)
                    Text(state.isNewest ? "NEWEST" : "OLD VERSION")
                        .font(.system(size: 11, weight: .bold))
                        .foregroundColor(state.isNewest ? M3.success : M3.tertiary)
                    Text(c.shortSha)
                        .font(.system(size: 13, weight: .semibold, design: .monospaced))
                        .foregroundColor(M3.primary)
                    Text(Fmt.short.string(from: c.date))
                        .font(.system(size: 13))
                        .foregroundColor(M3.onSurfaceVariant)
                    Text(c.title)
                        .font(.system(size: 13))
                        .foregroundColor(M3.onSurface)
                        .lineLimit(1)
                        .frame(maxWidth: 360, alignment: .leading)
                        .layoutPriority(-1)
                    if state.webLoading {
                        ProgressView().tint(M3.primary).scaleEffect(0.7)
                    }
                }
                .padding(.leading, 14)
                if !state.isNewest {
                    Button("Newest") { state.showNewest() }
                        .buttonStyle(M3FilledButton())
                }
                Toggle("", isOn: $state.inspectMode).toggleStyle(M3SwitchStyle()).labelsHidden()
                    .help("Eye: use Windows 12. Pencil: tap things to edit, ask or report")
                Button { state.reloadWeb() } label: { Image(systemName: "arrow.clockwise") }
                    .buttonStyle(M3IconButton())
                Button { withAnimation { hidden = true } } label: { Image(systemName: "chevron.up") }
                    .buttonStyle(M3IconButton())
                    .padding(.trailing, 4)
            }
        }
        .padding(4)
        .background(Capsule().fill(M3.surfaceContainerHigh.opacity(0.94)))
        .overlay(Capsule().stroke(M3.outlineVariant, lineWidth: 1))
        .shadow(color: .black.opacity(0.4), radius: 10, y: 4)
        .padding(.horizontal, 12)
        .animation(.easeInOut(duration: 0.2), value: state.webLoading)
    }
}
