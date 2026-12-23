import SwiftUI

/// The lock screen, in the style of an Android PIN screen: a big clock, dots for the digits typed and a round
/// number pad. The code is checked against a hash in the Keychain.
struct LockView: View {
    @EnvironmentObject var state: AppState
    @EnvironmentObject var settings: AppSettings
    @State private var code = ""
    @State private var shake = 0
    @State private var wrong = false
    @State private var lockedUntil: Date = UserDefaults.standard.object(forKey: "lockUntil") as? Date ?? .distantPast
    @State private var now = Date()
    private let tick = Timer.publish(every: 1, on: .main, in: .common).autoconnect()
    private var waitSeconds: Int { max(0, Int(lockedUntil.timeIntervalSince(now).rounded(.up))) }

    private static let clock: DateFormatter = { let f = DateFormatter(); f.dateFormat = "h:mm"; return f }()
    private static let day: DateFormatter = { let f = DateFormatter(); f.dateFormat = "EEE, MMM d"; return f }()
    private let keys: [[String]] = [["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"], ["del", "0", "ok"]]

    var body: some View {
        ZStack {
            M3.background.ignoresSafeArea()
            GeometryReader { geo in
            // Shrinks on short screens, so nothing runs under the iPad's status bar or home bar.
            let fit = min(1, max(0.55, (geo.size.height - 16) / 640))
            VStack(spacing: 14) {
                Text(Self.clock.string(from: now))
                    .font(.system(size: 56, weight: .regular))
                    .foregroundColor(M3.primary)
                Text(Self.day.string(from: now))
                    .font(.system(size: 16, weight: .medium))
                    .foregroundColor(M3.onSurfaceVariant)
                HStack(spacing: 8) {
                    Image(systemName: "lock.fill").font(.system(size: 13, weight: .semibold))
                    Text("Enter your PIN").font(.system(size: 15, weight: .medium))
                }
                .foregroundColor(M3.onSurface)
                .padding(.top, 10)
                HStack(spacing: 14) {
                    ForEach(0..<max(4, code.count), id: \.self) { i in
                        Circle()
                            .fill(i < code.count ? M3.primary : Color.clear)
                            .frame(width: 14, height: 14)
                            .overlay(Circle().stroke(i < code.count ? M3.primary : M3.outline, lineWidth: 1.5))
                    }
                }
                .frame(height: 20)
                .modifier(Shake(times: CGFloat(shake)))
                Group {
                    if waitSeconds > 0 {
                        Text("Too many tries. Wait \(waitSeconds) s.").foregroundColor(M3.error)
                    } else if wrong {
                        Text("Wrong PIN. Try again.").foregroundColor(M3.error)
                    } else {
                        Text(" ")
                    }
                }
                .font(.system(size: 14, weight: .semibold))
                VStack(spacing: 12) {
                    ForEach(keys, id: \.self) { row in
                        HStack(spacing: 18) {
                            ForEach(row, id: \.self) { k in
                                Button { tap(k) } label: { keyLabel(k) }
                                    .buttonStyle(PinKeyStyle(accent: k == "ok", plain: k == "del"))
                                    .disabled(waitSeconds > 0 || (k == "ok" && code.count < 4))
                            }
                        }
                    }
                }
            }
            .padding(24)
            .scaleEffect(fit)
            .frame(width: geo.size.width, height: geo.size.height)
            }
        }
        .onReceive(tick) { t in now = t }
    }

    @ViewBuilder private func keyLabel(_ k: String) -> some View {
        if k == "del" { Image(systemName: "delete.left").font(.system(size: 22, weight: .regular)) }
        else if k == "ok" { Image(systemName: "arrow.right").font(.system(size: 22, weight: .semibold)) }
        else { Text(k).font(.system(size: 26, weight: .regular)) }
    }

    private func tap(_ k: String) {
        guard waitSeconds == 0 else { return }
        wrong = false
        switch k {
        case "del": if !code.isEmpty { code.removeLast() }
        case "ok": if settings.checkPasscode(code) { succeed() } else { fail() }
        default:
            guard code.count < 8 else { return }
            code += k
            if code.count >= 4 && settings.checkPasscode(code) { succeed() }
            else if code.count >= 8 { fail() }
        }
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

/// A round PIN pad key. Pressing it squares the circle off a little, the way Android's keys do.
struct PinKeyStyle: ButtonStyle {
    var accent = false
    var plain = false
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .foregroundColor(accent ? M3.onPrimary : M3.onSurface)
            .frame(width: 72, height: 72)
            .background(
                RoundedRectangle(cornerRadius: configuration.isPressed ? 22 : 36, style: .continuous)
                    .fill(accent ? M3.primary : (plain ? Color.clear : M3.surfaceContainerHigh))
            )
            .overlay(
                RoundedRectangle(cornerRadius: configuration.isPressed ? 22 : 36, style: .continuous)
                    .fill(Color.white.opacity(configuration.isPressed ? 0.12 : 0))
            )
            .opacity(enabled ? 1 : 0.4)
            .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
    }
}

struct Shake: GeometryEffect {
    var times: CGFloat
    var animatableData: CGFloat { get { times } set { times = newValue } }
    func effectValue(size: CGSize) -> ProjectionTransform {
        ProjectionTransform(CGAffineTransform(translationX: 10 * sin(times * .pi * 4), y: 0))
    }
}
