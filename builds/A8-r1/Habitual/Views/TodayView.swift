import SwiftUI

struct TodayView: View {
    @EnvironmentObject private var store: HabitStore
    @AppStorage("hapticsEnabled") private var hapticsEnabled = true
    @State private var showingAddSheet = false
    @State private var editingHabit: Habit?

    private var completedToday: Int {
        store.habits.filter { $0.isCompleted(on: Date()) }.count
    }

    private var progress: Double {
        guard !store.habits.isEmpty else { return 0 }
        return Double(completedToday) / Double(store.habits.count)
    }

    private var progressMessage: String {
        if store.habits.isEmpty {
            return "Start a new streak"
        }
        if progress >= 1 {
            return "All done — great work!"
        }
        if completedToday == 0 {
            return "Let's make today count"
        }
        return "You're on a roll"
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 20) {
                    headerCard

                    if store.habits.isEmpty {
                        emptyState
                    } else {
                        VStack(spacing: 12) {
                            ForEach(store.habits) { habit in
                                HabitCard(
                                    habit: habit,
                                    onToggle: {
                                        if hapticsEnabled {
                                            Haptics.success()
                                        }
                                        withAnimation(.spring(response: 0.35, dampingFraction: 0.75)) {
                                            store.toggle(habit)
                                        }
                                    },
                                    onEdit: { editingHabit = habit },
                                    onDelete: {
                                        withAnimation {
                                            store.deleteHabit(habit)
                                        }
                                    }
                                )
                            }
                        }
                        .animation(.snappy, value: store.habits)
                    }
                }
                .padding(.horizontal, 18)
                .padding(.top, 8)
                .padding(.bottom, 24)
            }
            .background(Color(.systemGroupedBackground))
            .navigationTitle("Today")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        showingAddSheet = true
                    } label: {
                        Image(systemName: "plus.circle.fill")
                            .font(.title2)
                            .symbolRenderingMode(.hierarchical)
                    }
                    .accessibilityLabel("Add habit")
                }
            }
            .sheet(isPresented: $showingAddSheet) {
                HabitEditorView(habit: nil)
            }
            .sheet(item: $editingHabit) { habit in
                HabitEditorView(habit: habit)
            }
        }
    }

    private var headerCard: some View {
        HStack {
            VStack(alignment: .leading, spacing: 6) {
                Text(Date(), format: .dateTime.weekday(.wide).month(.wide).day())
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(.white.opacity(0.85))
                Text(progressMessage)
                    .font(.title2.bold())
                    .foregroundStyle(.white)
                    .lineLimit(2)
                    .minimumScaleFactor(0.8)
                Text("\(completedToday) of \(store.habits.count) habits done")
                    .font(.footnote)
                    .foregroundStyle(.white.opacity(0.85))
            }

            Spacer(minLength: 12)

            ZStack {
                Circle()
                    .stroke(.white.opacity(0.25), lineWidth: 9)
                Circle()
                    .trim(from: 0, to: max(0.001, progress))
                    .stroke(.white, style: StrokeStyle(lineWidth: 9, lineCap: .round))
                    .rotationEffect(.degrees(-90))
                    .animation(.spring(response: 0.6, dampingFraction: 0.8), value: progress)
                Text("\(Int(progress * 100))%")
                    .font(.headline.bold())
                    .foregroundStyle(.white)
            }
            .frame(width: 76, height: 76)
        }
        .padding(20)
        .background(
            LinearGradient(
                colors: [Color(hex: "6C5CE7"), Color(hex: "8E6BFF"), Color(hex: "B37FEB")],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            ),
            in: RoundedRectangle(cornerRadius: 24, style: .continuous)
        )
        .shadow(color: Color(hex: "6C5CE7").opacity(0.25), radius: 16, x: 0, y: 8)
    }

    private var emptyState: some View {
        VStack(spacing: 14) {
            Image(systemName: "sparkles")
                .font(.system(size: 40))
                .foregroundStyle(HabitPalette.accent)
            Text("No habits yet")
                .font(.title3.bold())
            Text("Add a habit you want to build and check in each day to grow your streak.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
            Button {
                showingAddSheet = true
            } label: {
                Label("Add Your First Habit", systemImage: "plus")
                    .font(.headline)
                    .padding(.horizontal, 20)
                    .padding(.vertical, 12)
                    .background(HabitPalette.accent, in: Capsule())
                    .foregroundStyle(.white)
            }
            .padding(.top, 4)
        }
        .frame(maxWidth: .infinity)
        .padding(28)
        .background(
            RoundedRectangle(cornerRadius: 24, style: .continuous)
                .fill(Color(.secondarySystemGroupedBackground))
        )
    }
}