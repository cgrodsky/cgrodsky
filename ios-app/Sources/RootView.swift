import SwiftUI

struct RootView: View {
    @EnvironmentObject var state: AppState

    private let items = [
        NavItem(label: "Windows 12", icon: "desktopcomputer", activeIcon: "desktopcomputer"),
        NavItem(label: "Timeline", icon: "clock.arrow.circlepath", activeIcon: "clock.arrow.circlepath"),
        NavItem(label: "Files", icon: "folder", activeIcon: "folder.fill"),
        NavItem(label: "Settings", icon: "gearshape", activeIcon: "gearshape.fill"),
    ]

    var body: some View {
        VStack(spacing: 0) {
            ZStack {
                // The web view stays alive while other tabs are shown, so Windows 12 keeps its state.
                WindowsTab()
                    .opacity(state.tab == 0 ? 1 : 0)
                    .allowsHitTesting(state.tab == 0)
                if state.tab == 1 {
                    TimelineTab()
                        .transition(.opacity)
                } else if state.tab == 2 {
                    FilesTab()
                        .transition(.opacity)
                } else if state.tab == 3 {
                    SettingsView()
                        .transition(.opacity)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            MaterialNavBar(selected: $state.tab, items: items, badges: [1: state.openBugCount])
        }
        .background(M3.background.ignoresSafeArea())
        .task {
            if state.commits.isEmpty { await state.refreshCommits() }
        }
    }
}
