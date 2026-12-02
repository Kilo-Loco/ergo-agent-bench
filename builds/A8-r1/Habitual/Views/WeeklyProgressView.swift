import SwiftUI

struct WeeklyProgressView: View {
    @EnvironmentObject private var store: HabitStore
    @AppStorage("weekStartsMonday") private var weekStartsMonday = true
    @State private var weekOffset = 0

    private var calendar: Calendar { Calendar.current }

    private var currentWeekStart: Date {
        let today = calendar.startOfDay(for: Date())
        let weekday = calendar.component(.weekday, from: today)
        let firstWeekday = weekStartsMonday ? 2 : 1
        let delta = (weekday - firstWeekday + 7) % 7
        return calendar.date(byAdding: .day, value: -delta, to: today) ?? today
    }

    private var weekStart: Date {
        calendar.date(byAdding: .day, value: weekOffset * 7, to: currentWeekStart) ?? currentWeekStart
    }

    private var weekDates: [Date] {
        (0..<7).compactMap { calendar.date(byAdding: .day, value: $0, to: weekStart) }
    }

    private var weekEnd: Date { weekDates.last ?? weekStart }

    private var isCurrentWeek: Bool { weekOffset == 0 }

    private var weekdayInitials: [String] {
        weekStartsMonday
            ? ["M", "T", "W", "T", "F", "S", "S"]
            : ["S", "M", "T", "W", "T", "F", "S"]
    }

    private var totalCompleted: Int {
        store.habits.reduce(0) { $0 + $1.completions(in: weekDates) }
    }

    private var totalPossible: Int {
        store.habits.count * 7
    }

    private var weekProgress: Double {
        guard totalPossible > 0 else { return 0 }
        return Double(totalCompleted) / Double(totalPossible)
    }

    private var bestCurrentStreak: Int {
        store.habits.map { $0.currentStreak() }.max() ?? 0
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 20) {
                    weekNavigator
                    summaryCard
                    chartCard
                    if !store.habits.isEmpty {
                        habitBreakdownCard
                    }
                }
                .padding(.horizontal, 18)
                .padding(.top, 8)
                .padding(.bottom, 24)
            }
            .background(Color(.systemGroupedBackground))
            .navigationTitle("Progress")
        }
    }

    private var weekNavigator: some View {
        HStack {
            Button {
                withAnimation(.snappy) { weekOffset -= 1 }
            } label: {
                Image(systemName: "chevron.left.circle.fill")
                    .font(.title2)
                    .symbolRenderingMode(.hierarchical)
                    .foregroundStyle(HabitPalette.accent)
            }
            .accessibilityLabel("Previous week")

            Spacer()

            VStack(spacing: 2) {
                Text(isCurrentWeek ? "This Week" : "Week in Review")
                    .font(.headline)
                Text("\(weekStart, format: .dateTime.month(.abbreviated).day()) – \(weekEnd, format: .dateTime.month(.abbreviated).day())")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }

            Spacer()

            Button {
                withAnimation(.snappy) { weekOffset += 1 }
            } label: {
                Image(systemName: "chevron.right.circle.fill")
                    .font(.title2)
                    .symbolRenderingMode(.hierarchical)
                    .foregroundStyle(isCurrentWeek ? Color.secondary.opacity(0.4) : HabitPalette.accent)
            }
            .disabled(isCurrentWeek)
            .accessibilityLabel("Next week")
        }
        .padding(.horizontal, 4)
    }

    private var summaryCard: some View {
        HStack(spacing: 20) {
            ZStack {
                ProgressRing(progress: weekProgress, lineWidth: 11)
                VStack(spacing: 0) {
                    Text("\(Int(weekProgress * 100))%")
                        .font(.title3.bold())
                    Text("done")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                }
            }
            .frame(width: 92, height: 92)

            VStack(alignment: .leading, spacing: 10) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("\(totalCompleted) of \(totalPossible)")
                        .font(.title3.bold())
                    Text("check-ins this week")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                Divider()
                HStack(spacing: 6) {
                    Image(systemName: "flame.fill")
                        .foregroundStyle(.orange)
                    Text("Best active streak: \(bestCurrentStreak) days")
                        .font(.caption.weight(.medium))
                        .foregroundStyle(.secondary)
                }
            }
            Spacer(minLength: 0)
        }
        .padding(18)
        .background(
            RoundedRectangle(cornerRadius: 22, style: .continuous)
                .fill(Color(.secondarySystemGroupedBackground))
        )
    }

    private var chartCard: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Daily completion")
                .font(.headline)

            HStack(alignment: .bottom, spacing: 8) {
                ForEach(Array(weekDates.enumerated()), id: \.offset) { index, date in
                    let fraction = dayFraction(for: date)
                    VStack(spacing: 6) {
                        ZStack(alignment: .bottom) {
                            RoundedRectangle(cornerRadius: 7, style: .continuous)
                                .fill(Color.primary.opacity(0.06))
                                .frame(height: 140)
                            RoundedRectangle(cornerRadius: 7, style: .continuous)
                                .fill(
                                    LinearGradient(
                                        colors: [barColor(for: date), barColor(for: date).opacity(0.6)],
                                        startPoint: .top,
                                        endPoint: .bottom
                                    )
                                )
                                .frame(height: max(6, 140 * fraction))
                        }
                        .frame(width: 26)

                        Text(weekdayInitials[index])
                            .font(.caption2.weight(isToday(date) ? .bold : .regular))
                            .foregroundStyle(isToday(date) ? HabitPalette.accent : .secondary)
                    }
                    .frame(maxWidth: .infinity)
                }
            }
        }
        .padding(18)
        .background(
            RoundedRectangle(cornerRadius: 22, style: .continuous)
                .fill(Color(.secondarySystemGroupedBackground))
        )
    }

    private var habitBreakdownCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Habit check-ins")
                .font(.headline)

            HStack(spacing: 0) {
                Color.clear.frame(width: 118, height: 1)
                ForEach(0..<7, id: \.self) { index in
                    Text(weekdayInitials[index])
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity)
                }
            }

            ForEach(store.habits) { habit in
                HStack(spacing: 0) {
                    HStack(spacing: 6) {
                        Image(systemName: habit.symbol)
                            .font(.caption)
                            .foregroundStyle(Color(hex: habit.colorHex))
                        Text(habit.name)
                            .font(.caption.weight(.medium))
                            .lineLimit(1)
                    }
                    .frame(width: 118, alignment: .leading)

                    ForEach(weekDates, id: \.self) { date in
                        ZStack {
                            Circle()
                                .fill(
                                    habit.isCompleted(on: date)
                                        ? Color(hex: habit.colorHex)
                                        : Color.primary.opacity(0.07)
                                )
                                .frame(width: 20, height: 20)
                            if habit.isCompleted(on: date) {
                                Image(systemName: "checkmark")
                                    .font(.system(size: 9, weight: .bold))
                                    .foregroundStyle(.white)
                            }
                        }
                        .frame(maxWidth: .infinity)
                    }
                }
            }
        }
        .padding(18)
        .background(
            RoundedRectangle(cornerRadius: 22, style: .continuous)
                .fill(Color(.secondarySystemGroupedBackground))
        )
    }

    private func dayFraction(for date: Date) -> Double {
        guard !store.habits.isEmpty else { return 0 }
        let completed = store.habits.filter { $0.isCompleted(on: date) }.count
        return Double(completed) / Double(store.habits.count)
    }

    private func isToday(_ date: Date) -> Bool {
        calendar.isDateInToday(date)
    }

    private func barColor(for date: Date) -> Color {
        if isToday(date) {
            return HabitPalette.accent
        }
        if date > Date() {
            return Color.secondary.opacity(0.35)
        }
        return HabitPalette.accent.opacity(0.75)
    }
}