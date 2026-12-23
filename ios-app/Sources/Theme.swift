import SwiftUI

/// Material You (Material 3) dark theme: near-black background, purple accent.
enum M3 {
    static let background = Color(hex: 0x0F0D13)
    static let surface = Color(hex: 0x141218)
    static let surfaceContainerLow = Color(hex: 0x1B1920)
    static let surfaceContainer = Color(hex: 0x201D26)
    static let surfaceContainerHigh = Color(hex: 0x2A2731)
    static let surfaceContainerHighest = Color(hex: 0x35323C)
    static let primary = Color(hex: 0xD0BCFF)
    static let onPrimary = Color(hex: 0x381E72)
    static let primaryContainer = Color(hex: 0x4F378B)
    static let onPrimaryContainer = Color(hex: 0xEADDFF)
    static let secondaryContainer = Color(hex: 0x4A4458)
    static let onSecondaryContainer = Color(hex: 0xE8DEF8)
    static let tertiary = Color(hex: 0xEFB8C8)
    static let outline = Color(hex: 0x938F99)
    static let outlineVariant = Color(hex: 0x49454F)
    static let onSurface = Color(hex: 0xE6E1E5)
    static let onSurfaceVariant = Color(hex: 0xCAC4D0)
    static let error = Color(hex: 0xF2B8B5)
    static let errorContainer = Color(hex: 0x8C1D18)
    static let onError = Color(hex: 0x601410)
    static let onErrorContainer = Color(hex: 0xF9DEDC)
    static let success = Color(hex: 0xA6E3A1)

    static let cardRadius: CGFloat = 24
    static let fieldRadius: CGFloat = 12
}

extension Color {
    init(hex: UInt32) {
        self.init(.sRGB,
                  red: Double((hex >> 16) & 0xFF) / 255,
                  green: Double((hex >> 8) & 0xFF) / 255,
                  blue: Double(hex & 0xFF) / 255,
                  opacity: 1)
    }
}

// MARK: - Buttons

/// Filled button: purple pill with dark text.
struct M3FilledButton: ButtonStyle {
    var color: Color = M3.primary
    var textColor: Color = M3.onPrimary
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 14, weight: .semibold))
            .foregroundColor(textColor)
            .padding(.horizontal, 22)
            .frame(minHeight: 40)
            .background(Capsule().fill(color))
            .opacity(configuration.isPressed ? 0.75 : 1)
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
    }
}

/// Tonal button: muted purple pill.
struct M3TonalButton: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 14, weight: .semibold))
            .foregroundColor(M3.onSecondaryContainer)
            .padding(.horizontal, 20)
            .frame(minHeight: 40)
            .background(Capsule().fill(M3.secondaryContainer))
            .opacity(configuration.isPressed ? 0.75 : 1)
            .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
    }
}

/// Outlined button: thin outline pill.
struct M3OutlinedButton: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 14, weight: .semibold))
            .foregroundColor(M3.primary)
            .padding(.horizontal, 20)
            .frame(minHeight: 40)
            .overlay(Capsule().stroke(M3.outline, lineWidth: 1))
            .opacity(configuration.isPressed ? 0.6 : 1)
            .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
    }
}

/// Text button: just purple text.
struct M3TextButton: ButtonStyle {
    var color: Color = M3.primary
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 14, weight: .semibold))
            .foregroundColor(color)
            .padding(.horizontal, 12)
            .frame(minHeight: 40)
            .background(Capsule().fill(color.opacity(configuration.isPressed ? 0.12 : 0)))
    }
}

/// Round icon button (tonal).
struct M3IconButton: ButtonStyle {
    var filled = false
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 18, weight: .medium))
            .foregroundColor(filled ? M3.onSecondaryContainer : M3.onSurfaceVariant)
            .frame(width: 40, height: 40)
            .background(Circle().fill(filled ? M3.secondaryContainer : Color.clear))
            .opacity(configuration.isPressed ? 0.6 : 1)
    }
}

// MARK: - Cards and chips

struct M3Card: ViewModifier {
    var color: Color = M3.surfaceContainer
    var outline: Color? = nil
    func body(content: Content) -> some View {
        content
            .padding(16)
            .background(RoundedRectangle(cornerRadius: M3.cardRadius, style: .continuous).fill(color))
            .overlay(
                RoundedRectangle(cornerRadius: M3.cardRadius, style: .continuous)
                    .stroke(outline ?? Color.clear, lineWidth: outline == nil ? 0 : 2)
            )
    }
}

extension View {
    func m3Card(color: Color = M3.surfaceContainer, outline: Color? = nil) -> some View {
        modifier(M3Card(color: color, outline: outline))
    }
}

struct M3Chip: View {
    let text: String
    var icon: String? = nil
    var selected = false
    var body: some View {
        HStack(spacing: 6) {
            if let icon = icon { Image(systemName: icon).font(.system(size: 12, weight: .semibold)) }
            Text(text).font(.system(size: 12, weight: .semibold))
        }
        .foregroundColor(selected ? M3.onSecondaryContainer : M3.onSurfaceVariant)
        .padding(.horizontal, 12)
        .frame(height: 30)
        .background(
            RoundedRectangle(cornerRadius: 8, style: .continuous)
                .fill(selected ? M3.secondaryContainer : Color.clear)
        )
        .overlay(
            RoundedRectangle(cornerRadius: 8, style: .continuous)
                .stroke(selected ? Color.clear : M3.outlineVariant, lineWidth: 1)
        )
    }
}

// MARK: - Text fields

/// Material outlined text field: label above, 1pt outline that turns purple when focused.
struct M3TextField: View {
    let label: String
    @Binding var text: String
    var placeholder: String = ""
    var secure = false
    var code = false                      // true: no autocorrect / capitalization (keys, paths, names)
    var keyboard: UIKeyboardType = .default
    var onSubmit: (() -> Void)? = nil
    @FocusState private var focused: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label)
                .font(.system(size: 12, weight: .medium))
                .foregroundColor(focused ? M3.primary : M3.onSurfaceVariant)
            Group {
                if secure {
                    SecureField(placeholder, text: $text)
                } else {
                    TextField(placeholder, text: $text)
                }
            }
            .textFieldStyle(.plain)
            .font(.system(size: 16))
            .foregroundColor(M3.onSurface)
            .keyboardType(keyboard)
            .textInputAutocapitalization(code ? .never : .sentences)
            .autocorrectionDisabled(code)
            .focused($focused)
            .onSubmit { onSubmit?() }
            .padding(.horizontal, 14)
            .padding(.vertical, 12)
            .background(RoundedRectangle(cornerRadius: M3.fieldRadius, style: .continuous).fill(M3.surfaceContainerLow))
            .overlay(
                RoundedRectangle(cornerRadius: M3.fieldRadius, style: .continuous)
                    .stroke(focused ? M3.primary : M3.outline, lineWidth: focused ? 2 : 1)
            )
        }
    }
}

struct SectionTitle: View {
    let text: String
    var body: some View {
        Text(text)
            .font(.system(size: 22, weight: .semibold))
            .foregroundColor(M3.onSurface)
    }
}
