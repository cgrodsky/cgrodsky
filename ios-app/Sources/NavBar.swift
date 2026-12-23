import SwiftUI

struct NavItem {
    let label: String
    let icon: String
    let activeIcon: String
}

/// Material 3 bottom navigation bar: 80pt tall, active item has a pill behind the icon.
struct MaterialNavBar: View {
    @Binding var selected: Int
    let items: [NavItem]
    var badges: [Int: Int] = [:]
    @Namespace private var pill

    var body: some View {
        HStack(spacing: 8) {
            ForEach(items.indices, id: \.self) { i in
                let active = i == selected
                Button {
                    withAnimation(.spring(response: 0.35, dampingFraction: 0.8)) { selected = i }
                } label: {
                    VStack(spacing: 4) {
                        ZStack {
                            if active {
                                Capsule()
                                    .fill(M3.secondaryContainer)
                                    .frame(width: 64, height: 32)
                                    .matchedGeometryEffect(id: "pill", in: pill)
                            }
                            Image(systemName: active ? items[i].activeIcon : items[i].icon)
                                .font(.system(size: 20, weight: active ? .semibold : .regular))
                                .foregroundColor(active ? M3.onSecondaryContainer : M3.onSurfaceVariant)
                            if let n = badges[i], n > 0 {
                                Text(n > 99 ? "99+" : String(n))
                                    .font(.system(size: 11, weight: .semibold))
                                    .foregroundColor(.white)
                                    .padding(.horizontal, 5)
                                    .frame(minWidth: 16, minHeight: 16)
                                    .background(Capsule().fill(Color(hex: 0xB3261E)))
                                    .offset(x: 18, y: -10)
                            }
                        }
                        .frame(height: 32)
                        Text(items[i].label)
                            .font(.system(size: 12, weight: active ? .bold : .medium))
                            .foregroundColor(active ? M3.onSurface : M3.onSurfaceVariant)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 12)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, 8)
        .frame(height: 80)
        .background(M3.surfaceContainer.ignoresSafeArea(edges: .bottom))
    }
}
