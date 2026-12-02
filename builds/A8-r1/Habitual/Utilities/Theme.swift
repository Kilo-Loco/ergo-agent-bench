import SwiftUI
import UIKit

extension Color {
    init(hex: String) {
        let cleaned = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var value: UInt64 = 0
        Scanner(string: cleaned).scanHexInt64(&value)
        let red: Double
        let green: Double
        let blue: Double
        if cleaned.count == 6 {
            red = Double((value >> 16) & 0xFF) / 255
            green = Double((value >> 8) & 0xFF) / 255
            blue = Double(value & 0xFF) / 255
        } else {
            red = 0.45
            green = 0.45
            blue = 0.5
        }
        self.init(red: red, green: green, blue: blue)
    }
}

enum HabitPalette {
    static let accent = Color(hex: "6C5CE7")

    static let colors: [(name: String, hex: String)] = [
        ("Coral", "FF6B6B"),
        ("Teal", "2EC4B6"),
        ("Blue", "5B8DEF"),
        ("Violet", "8B5CF6"),
        ("Amber", "F4A261"),
        ("Pink", "EC4899"),
        ("Green", "22C55E"),
        ("Indigo", "6366F1")
    ]

    static let symbols: [String] = [
        "figure.run",
        "book.fill",
        "drop.fill",
        "brain.head.profile",
        "bed.double.fill",
        "leaf.fill",
        "dumbbell.fill",
        "cup.and.saucer.fill",
        "pencil",
        "music.note",
        "heart.fill",
        "sun.max.fill",
        "moon.fill",
        "bicycle",
        "figure.walk",
        "books.vertical.fill",
        "fork.knife",
        "pills.fill"
    ]
}

struct ProgressRing: View {
    var progress: Double
    var lineWidth: CGFloat = 10
    var tint: Color = HabitPalette.accent

    var body: some View {
        ZStack {
            Circle()
                .stroke(tint.opacity(0.15), lineWidth: lineWidth)
            Circle()
                .trim(from: 0, to: max(0.001, min(1, progress)))
                .stroke(tint, style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
                .rotationEffect(.degrees(-90))
                .animation(.spring(response: 0.6, dampingFraction: 0.8), value: progress)
        }
    }
}

enum Haptics {
    static func success() {
        let generator = UINotificationFeedbackGenerator()
        generator.notificationOccurred(.success)
    }

    static func light() {
        let generator = UIImpactFeedbackGenerator(style: .light)
        generator.impactOccurred()
    }
}