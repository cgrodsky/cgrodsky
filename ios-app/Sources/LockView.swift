import SwiftUI

/// Asks for the lock code when the app opens. The code is checked against a hash in the Keychain.
struct LockView: View {
    @EnvironmentObject var state: AppState
    @EnvironmentObject var settings: AppSettings
    @State private var code = ""
    @State private var shake = 0
    @State private var wrong = false
    @FocusState private var focused: Bool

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
                if wrong {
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
                        if v.count >= 4 && settings.checkPasscode(v) {
                            state.unlocked = true
                            code = ""
                        } else if v.count >= 8 {
                            fail()
                        }
                    }
                Button("Open") {
                    if settings.checkPasscode(code) { state.unlocked = true; code = "" } else { fail() }
                }
                .buttonStyle(M3FilledButton())
                .disabled(code.count < 4)
                Button("Keyboard") { focused = true }.buttonStyle(M3TextButton())
            }
            .padding(40)
            .frame(maxWidth: 420)
            .m3Card(color: M3.surfaceContainer)
            .padding()
        }
        .onAppear { DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { focused = true } }
    }

    private func fail() {
        wrong = true
        code = ""
        withAnimation(.default) { shake += 1 }
    }
}

struct Shake: GeometryEffect {
    var times: CGFloat
    var animatableData: CGFloat { get { times } set { times = newValue } }
    func effectValue(size: CGSize) -> ProjectionTransform {
        ProjectionTransform(CGAffineTransform(translationX: 10 * sin(times * .pi * 4), y: 0))
    }
}
