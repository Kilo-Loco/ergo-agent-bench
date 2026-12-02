import SwiftUI

@main
struct HabitualApp: App {
    @StateObject private var store = HabitStore()
    @AppStorage("appearance") private var appearance = "system"

    private var preferredScheme: ColorScheme? {
        switch appearance {
        case "light": return .light
        case "dark": return .dark
        default: return nil
        }
    }

    var body: some Scene {
        WindowGroup {
            RootTabView()
                .environmentObject(store)
                .tint(HabitPalette.accent)
                .preferredColorScheme(preferredScheme)
        }
    }
}