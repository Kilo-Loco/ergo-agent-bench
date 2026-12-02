import Foundation

final class HabitStore: ObservableObject {
    @Published private(set) var habits: [Habit] = []

    private let fileURL: URL
    private let seededKey = "Habitual.hasSeededSampleData"

    init() {
        let fileManager = FileManager.default
        let supportDirectory = (try? fileManager.url(
            for: .applicationSupportDirectory,
            in: .userDomainMask,
            appropriateFor: nil,
            create: true
        )) ?? fileManager.temporaryDirectory
        try? fileManager.createDirectory(at: supportDirectory, withIntermediateDirectories: true)
        fileURL = supportDirectory.appendingPathComponent("habits.json")
        load()
    }

    func load() {
        if let data = try? Data(contentsOf: fileURL),
           let decoded = try? JSONDecoder().decode([Habit].self, from: data) {
            habits = decoded
        } else if !UserDefaults.standard.bool(forKey: seededKey) {
            habits = Self.sampleHabits()
            UserDefaults.standard.set(true, forKey: seededKey)
            save()
        }
    }

    func save() {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        guard let data = try? encoder.encode(habits) else { return }
        try? data.write(to: fileURL, options: [.atomic])
    }

    func toggle(_ habit: Habit, on date: Date = Date()) {
        guard let index = habits.firstIndex(where: { $0.id == habit.id }) else { return }
        let key = Habit.dayKey(for: date)
        if habits[index].completedDays.contains(key) {
            habits[index].completedDays.remove(key)
        } else {
            habits[index].completedDays.insert(key)
        }
        save()
    }

    func addHabit(_ habit: Habit) {
        habits.append(habit)
        save()
    }

    func updateHabit(_ habit: Habit) {
        guard let index = habits.firstIndex(where: { $0.id == habit.id }) else { return }
        habits[index] = habit
        save()
    }

    func deleteHabit(_ habit: Habit) {
        habits.removeAll { $0.id == habit.id }
        save()
    }

    func resetAll() {
        habits = []
        save()
    }

    static func sampleHabits() -> [Habit] {
        let calendar = Calendar.current
        let today = calendar.startOfDay(for: Date())

        func daysAgo(_ count: Int) -> Date {
            calendar.date(byAdding: .day, value: -count, to: today) ?? today
        }

        func keys(_ days: [Int]) -> Set<String> {
            Set(days.map { Habit.dayKey(for: daysAgo($0)) })
        }

        return [
            Habit(
                name: "Morning Run",
                symbol: "figure.run",
                colorHex: "FF6B6B",
                completedDays: keys([0, 1, 2, 4, 5, 6, 8, 9, 12, 13, 14, 15, 20])
            ),
            Habit(
                name: "Read 20 Pages",
                symbol: "book.fill",
                colorHex: "2EC4B6",
                completedDays: keys([1, 2, 3, 5, 7, 8, 9, 10, 14, 15, 21])
            ),
            Habit(
                name: "Drink Water",
                symbol: "drop.fill",
                colorHex: "5B8DEF",
                completedDays: keys([0, 1, 3, 4, 5, 6, 7, 11, 12, 13, 18])
            ),
            Habit(
                name: "Meditate",
                symbol: "brain.head.profile",
                colorHex: "8B5CF6",
                completedDays: keys([2, 3, 4, 6, 7, 10, 13, 17])
            )
        ]
    }
}