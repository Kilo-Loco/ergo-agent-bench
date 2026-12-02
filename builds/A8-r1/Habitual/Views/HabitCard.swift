import SwiftUI

struct HabitCard: View {
    let habit: Habit
    let onToggle: () -> Void
    let onEdit: () -> Void
    let onDelete: () -> Void

    private var tint: Color { Color(hex: habit.colorHex) }
    private var isDoneToday: Bool { habit.isCompleted(on: Date()) }

    var body: some View {
        HStack(spacing: 14) {
            ZStack {
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .fill(tint.opacity(0.16))
                Image(systemName: habit.symbol)
                    .font(.system(size: 22, weight: .semibold))
                    .foregroundStyle(tint)
            }
            .frame(width: 52, height: 52)

            VStack(alignment: .leading, spacing: 5) {
                Text(habit.name)
                    .font(.headline)
                    .foregroundStyle(.primary)
                    .lineLimit(1)
                HStack(spacing: 10) {
                    Label("\(habit.currentStreak())", systemImage: "flame.fill")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.orange)
                    Text("\(habit.totalCheckIns) check-ins")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }

            Spacer(minLength: 8)

            Button(action: onToggle) {
                ZStack {
                    Circle()
                        .fill(isDoneToday ? tint : Color.clear)
                        .frame(width: 36, height: 36)
                    Circle()
                        .strokeBorder(isDoneToday ? tint : tint.opacity(0.35), lineWidth: 2)
                        .frame(width: 36, height: 36)
                    if isDoneToday {
                        Image(systemName: "checkmark")
                            .font(.system(size: 16, weight: .bold))
                            .foregroundStyle(.white)
                            .transition(.scale.combined(with: .opacity))
                    }
                }
                .animation(.spring(response: 0.35, dampingFraction: 0.7), value: isDoneToday)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(isDoneToday ? "Mark \(habit.name) incomplete" : "Mark \(habit.name) complete")
        }
        .padding(14)
        .background(
            RoundedRectangle(cornerRadius: 20, style: .continuous)
                .fill(Color(.secondarySystemGroupedBackground))
        )
        .overlay(
            RoundedRectangle(cornerRadius: 20, style: .continuous)
                .strokeBorder(Color.primary.opacity(0.05), lineWidth: 1)
        )
        .contextMenu {
            Button(action: onEdit) {
                Label("Edit Habit", systemImage: "pencil")
            }
            Button(role: .destructive, action: onDelete) {
                Label("Delete Habit", systemImage: "trash")
            }
        }
    }
}