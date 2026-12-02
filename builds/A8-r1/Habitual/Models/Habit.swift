import Foundation

struct Habit: Identifiable, Codable, Hashable {
    var id: UUID = UUID()
    var name: String
    var symbol: String
    var colorHex: String
    var createdAt: Date = Date()
    var completedDays: Set<String> = []

    static func dayKey(for date: Date) -> String {
        let comps = Calendar.current.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", comps.year ?? 0, comps.month ?? 0, comps.day ?? 0)
    }

    static func date(fromDayKey key: String) -> Date? {
        let parts = key.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        var comps = DateComponents()
        comps.year = parts[0]
        comps.month = parts[1]
        comps.day = parts[2]
        return Calendar.current.date(from: comps)
    }

    func isCompleted(on date: Date) -> Bool {
        completedDays.contains(Self.dayKey(for: date))
    }

    var totalCheckIns: Int { completedDays.count }

    func currentStreak(asOf date: Date = Date()) -> Int {
        let calendar = Calendar.current
        var cursor = calendar.startOfDay(for: date)
        if !isCompleted(on: cursor) {
            guard let yesterday = calendar.date(byAdding: .day, value: -1, to: cursor),
                  isCompleted(on: yesterday) else {
                return 0
            }
            cursor = yesterday
        }
        var streak = 0
        while isCompleted(on: cursor) {
            streak += 1
            guard let previous = calendar.date(byAdding: .day, value: -1, to: cursor) else {
                break
            }
            cursor = previous
        }
        return streak
    }

    func bestStreak() -> Int {
        let dates = completedDays.compactMap(Self.date(fromDayKey:)).sorted()
        guard !dates.isEmpty else { return 0 }
        let calendar = Calendar.current
        var best = 1
        var run = 1
        for pair in zip(dates, dates.dropFirst()) {
            let start = calendar.startOfDay(for: pair.0)
            let end = calendar.startOfDay(for: pair.1)
            let diff = calendar.dateComponents([.day], from: start, to: end).day ?? 0
            run = diff == 1 ? run + 1 : 1
            best = max(best, run)
        }
        return best
    }

    func completions(in dates: [Date]) -> Int {
        dates.reduce(0) { $0 + (isCompleted(on: $1) ? 1 : 0) }
    }
}