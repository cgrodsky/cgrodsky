import SwiftUI

/// One Material You colour set: the tones Android derives from a wallpaper colour (dark scheme).
struct M3Palette: Identifiable, Equatable {
    let id: String
    let name: String
    let background, surface, low, container, high, highest: UInt32
    let primary, onPrimary, primaryContainer, onPrimaryContainer: UInt32
    let secondaryContainer, onSecondaryContainer, tertiary: UInt32
    let outline, outlineVariant, onSurface, onSurfaceVariant: UInt32

    static let all: [M3Palette] = [
        M3Palette(id: "purple", name: "Lavender",
                  background: 0x0F0D13, surface: 0x141218, low: 0x1B1920, container: 0x201D26, high: 0x2A2731, highest: 0x35323C,
                  primary: 0xD0BCFF, onPrimary: 0x381E72, primaryContainer: 0x4F378B, onPrimaryContainer: 0xEADDFF,
                  secondaryContainer: 0x4A4458, onSecondaryContainer: 0xE8DEF8, tertiary: 0xEFB8C8,
                  outline: 0x938F99, outlineVariant: 0x49454F, onSurface: 0xE6E1E5, onSurfaceVariant: 0xCAC4D0),
        M3Palette(id: "blue", name: "Pixel blue",
                  background: 0x0D0F14, surface: 0x111318, low: 0x191C20, container: 0x1D2024, high: 0x282A2F, highest: 0x33353A,
                  primary: 0xA8C7FA, onPrimary: 0x062E6F, primaryContainer: 0x0842A0, onPrimaryContainer: 0xD3E3FD,
                  secondaryContainer: 0x394457, onSecondaryContainer: 0xD7E3F7, tertiary: 0xD7BDE4,
                  outline: 0x8D9199, outlineVariant: 0x43474E, onSurface: 0xE2E2E9, onSurfaceVariant: 0xC3C6CF),
        M3Palette(id: "green", name: "Android green",
                  background: 0x0C0F0B, surface: 0x10140F, low: 0x181D17, container: 0x1C211B, high: 0x272B25, highest: 0x313630,
                  primary: 0x9DD49F, onPrimary: 0x003913, primaryContainer: 0x1F5128, onPrimaryContainer: 0xB9F0B9,
                  secondaryContainer: 0x3A4B39, onSecondaryContainer: 0xD5E8CF, tertiary: 0xA1CED5,
                  outline: 0x8C9388, outlineVariant: 0x424940, onSurface: 0xE0E4DB, onSurfaceVariant: 0xC2C9BD),
        M3Palette(id: "orange", name: "Sunset",
                  background: 0x120E0A, surface: 0x19120C, low: 0x221A14, container: 0x261E18, high: 0x312822, highest: 0x3D332C,
                  primary: 0xFFB77C, onPrimary: 0x4C2700, primaryContainer: 0x6C3A07, onPrimaryContainer: 0xFFDCC2,
                  secondaryContainer: 0x57432F, onSecondaryContainer: 0xF7DEC8, tertiary: 0xC6CA95,
                  outline: 0x9D8E81, outlineVariant: 0x51443A, onSurface: 0xF0DFD4, onSurfaceVariant: 0xD6C3B5),
        M3Palette(id: "pink", name: "Rose",
                  background: 0x130D0F, surface: 0x191113, low: 0x22191B, container: 0x261D1F, high: 0x31282A, highest: 0x3C3234,
                  primary: 0xFFB1C8, onPrimary: 0x5E1133, primaryContainer: 0x7B2949, onPrimaryContainer: 0xFFD9E2,
                  secondaryContainer: 0x5A3F48, onSecondaryContainer: 0xFFD9E2, tertiary: 0xEFBD94,
                  outline: 0x9E8C90, outlineVariant: 0x514347, onSurface: 0xF0DEE0, onSurfaceVariant: 0xD6C2C5),
        M3Palette(id: "teal", name: "Teal",
                  background: 0x0B0F0F, surface: 0x0E1514, low: 0x161D1C, container: 0x1A2120, high: 0x252B2A, highest: 0x2F3635,
                  primary: 0x80D5D1, onPrimary: 0x003735, primaryContainer: 0x00504D, onPrimaryContainer: 0x9CF1ED,
                  secondaryContainer: 0x324B49, onSecondaryContainer: 0xCCE8E5, tertiary: 0xAFC9E7,
                  outline: 0x899392, outlineVariant: 0x3F4948, onSurface: 0xDDE4E2, onSurfaceVariant: 0xBEC9C7),
    ]

    static func named(_ id: String?) -> M3Palette { all.first(where: { $0.id == id }) ?? all[0] }
}

/// Material You (Material 3) dark theme. The colours come from the chosen colour set, like Android's dynamic colour.
enum M3 {
    static var palette = M3Palette.named(UserDefaults.standard.string(forKey: "palette"))

    static var background: Color { Color(hex: palette.background) }
    static var surface: Color { Color(hex: palette.surface) }
    static var surfaceContainerLow: Color { Color(hex: palette.low) }
    static var surfaceContainer: Color { Color(hex: palette.container) }
    static var surfaceContainerHigh: Color { Color(hex: palette.high) }
    static var surfaceContainerHighest: Color { Color(hex: palette.highest) }
    static var primary: Color { Color(hex: palette.primary) }
    static var onPrimary: Color { Color(hex: palette.onPrimary) }
    static var primaryContainer: Color { Color(hex: palette.primaryContainer) }
    static var onPrimaryContainer: Color { Color(hex: palette.onPrimaryContainer) }
    static var secondaryContainer: Color { Color(hex: palette.secondaryContainer) }
    static var onSecondaryContainer: Color { Color(hex: palette.onSecondaryContainer) }
    static var tertiary: Color { Color(hex: palette.tertiary) }
    static var outline: Color { Color(hex: palette.outline) }
    static var outlineVariant: Color { Color(hex: palette.outlineVariant) }
    static var onSurface: Color { Color(hex: palette.onSurface) }
    static var onSurfaceVariant: Color { Color(hex: palette.onSurfaceVariant) }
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
            .overlay(Capsule().fill(Color.white.opacity(configuration.isPressed ? 0.22 : 0)))
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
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
            .overlay(Capsule().fill(Color.white.opacity(configuration.isPressed ? 0.14 : 0)))
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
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
            .background(Capsule().fill(M3.primary.opacity(configuration.isPressed ? 0.14 : 0)))
            .overlay(Capsule().stroke(M3.outline, lineWidth: 1))
            .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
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
            .overlay(Circle().fill(M3.onSurface.opacity(configuration.isPressed ? 0.14 : 0)))
            .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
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
