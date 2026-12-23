import SwiftUI

struct RootView: View {
    @EnvironmentObject var state: AppState
    @EnvironmentObject var settings: AppSettings

    private let items = [
        NavItem(label: "Windows 12", icon: "desktopcomputer", activeIcon: "desktopcomputer"),
        NavItem(label: "Timeline", icon: "clock.arrow.circlepath", activeIcon: "clock.arrow.circlepath"),
        NavItem(label: "Files", icon: "folder", activeIcon: "folder.fill"),
        NavItem(label: "Browser", icon: "safari", activeIcon: "safari.fill"),
        NavItem(label: "Settings", icon: "gearshape", activeIcon: "gearshape.fill"),
    ]

    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        ZStack {
            main
            if !state.unlocked {
                LockView().transition(.opacity).zIndex(10)
            }
        }
        .animation(.easeInOut(duration: 0.2), value: state.unlocked)
        .onChange(of: scenePhase) { phase in
            // Lock again when the app has been put away.
            if phase == .background { state.unlocked = false; state.sidebarOpen = false }
        }
    }

    private var main: some View {
        VStack(spacing: 0) {
            ZStack {
                // The web view stays alive while other tabs are shown, so Windows 12 keeps its state.
                WindowsTab()
                    .opacity(state.tab == 0 ? 1 : 0)
                    .allowsHitTesting(state.tab == 0)
                // The browser stays alive too, so the page is still there when you come back.
                BrowserTab(model: state.browser)
                    .id(settings.palette)
                    .opacity(state.tab == 3 ? 1 : 0)
                    .allowsHitTesting(state.tab == 3)
                if state.tab == 1 {
                    TimelineTab()
                        .transition(.opacity)
                } else if state.tab == 2 {
                    FilesTab()
                        .transition(.opacity)
                } else if state.tab == 4 {
                    SettingsView()
                        .transition(.opacity)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            MaterialNavBar(selected: $state.tab, items: items, badges: [1: state.openBugCount])
                .id(settings.palette)
        }
        .background(M3.background.ignoresSafeArea())
        .task {
            if state.commits.isEmpty { await state.refreshCommits() }
        }
    }
}
