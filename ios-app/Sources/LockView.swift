import SwiftUI

/// Asks for the lock code when the app opens. The code is checked against a hash in the Keychain.
struct LockView: View {
    @EnvironmentObject var state: AppState
    @EnvironmentObject var settings: AppSettings
    @State private var code = ""
    @State private var shake = 0
    @State private var wrong = false
    @State private var lockedUntil: Date = UserDefaults.standard.object(forKey: "lockUntil") as? Date ?? .distantPast
    @State private var now = Date()
    @FocusState private var focused: Bool
    private let tick = Timer.publish(every: 1, on: .main, in: .common).autoconnect()
    private var waitSeconds: Int { max(0, Int(lockedUntil.timeIntervalSince(now).rounded(.up))) }

    var body: some View {
        ZStack {
            M3.background.ignoresSafeArea()
            VStack(spacing: 22) {
                Image(systemName: "lock.fill").font(.system(size: 44)).foregroundColor(M3.primary)
                Text("Win12 Manager").font(.system(size: 26, weight: .bold)).foregroundColor(M3.onSurface)
                Text("Type the lock code to open the app.").font(.system(size: 15)).foregroundColor(M3.onSurfaceVariant)
                HStack(spacing: 14) {
                    ForEach(0..<max(4, code.count), id: \.self) { i in
                        Circle()
                            .fill(i < code.count ? M3.primary : M3.surfaceContainerHighest)
                            .frame(width: 16, height: 16)
                            .overlay(Circle().stroke(M3.outlineVariant, lineWidth: 1))
                    }
                }
                .modifier(Shake(times: CGFloat(shake)))
                if waitSeconds > 0 {
                    Text("Too many tries. Wait \(waitSeconds) s.").font(.system(size: 14, weight: .semibold)).foregroundColor(M3.error)
                } else if wrong {
                    Text("That is not it. Try again.").font(.system(size: 14, weight: .semibold)).foregroundColor(M3.error)
                }
                // A hidden field drives the number pad; the dots above show progress.
                TextField("", text: $code)
                    .keyboardType(.numberPad)
                    .textContentType(.oneTimeCode)
                    .focused($focused)
                    .frame(width: 1, height: 1)
                    .opacity(0.02)
                    .onChange(of: code) { v in
                        wrong = false
                        guard waitSeconds == 0 else { if !v.isEmpty { code = "" }; return }
                        if v.count >= 4 && settings.checkPasscode(v) {
                            succeed()
                        } else if v.count >= 8 {
                            fail()
                        }
                    }
                Button("Open") {
                    if settings.checkPasscode(code) { succeed() } else { fail() }
                }
                .buttonStyle(M3FilledButton())
                .disabled(code.count < 4 || waitSeconds > 0)
                Button("Keyboard") { focused = true }.buttonStyle(M3TextButton())
            }
            .padding(40)
            .frame(maxWidth: 420)
            .m3Card(color: M3.surfaceContainer)
            .padding()
        }
        .onAppear { DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { focused = true } }
        .onReceive(tick) { t in now = t }
    }

    private func succeed() {
        UserDefaults.standard.set(0, forKey: "lockFails")
        UserDefaults.standard.removeObject(forKey: "lockUntil")
        state.unlocked = true
        code = ""
    }

    /// Five wrong tries start a wait that doubles each time after that: 30 s, 60 s, 2 min…
    private func fail() {
        wrong = true
        code = ""
        withAnimation(.default) { shake += 1 }
        let fails = UserDefaults.standard.integer(forKey: "lockFails") + 1
        UserDefaults.standard.set(fails, forKey: "lockFails")
        if fails >= 5 {
            let wait = min(3600.0, 30.0 * pow(2.0, Double(fails - 5)))
            lockedUntil = Date().addingTimeInterval(wait)
            UserDefaults.standard.set(lockedUntil, forKey: "lockUntil")
        }
    }
}

struct Shake: GeometryEffect {
    var times: CGFloat
    var animatableData: CGFloat { get { times } set { times = newValue } }
    func effectValue(size: CGSize) -> ProjectionTransform {
        ProjectionTransform(CGAffineTransform(translationX: 10 * sin(times * .pi * 4), y: 0))
    }
}
