// Win12 Manager — an iPad app for the Windows 12 project.
// Tab 1 runs Windows 12 from any commit, tab 2 is the timeline / Claude chat / bug list,
// tab 3 is settings. Only Apple frameworks are used (SwiftUI, WebKit, Security).
import SwiftUI

@main
struct Win12ManagerApp: App {
    @StateObject private var settings: AppSettings
    @StateObject private var state: AppState

    init() {
        // Files of a commit never change, so cache them hard: old versions load fast the second time.
        URLCache.shared = URLCache(memoryCapacity: 64 << 20, diskCapacity: 1 << 30)
        let s = AppSettings()
        _settings = StateObject(wrappedValue: s)
        _state = StateObject(wrappedValue: AppState(settings: s))
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(settings)
                .environmentObject(state)
                .preferredColorScheme(.dark)
        }
    }
}
