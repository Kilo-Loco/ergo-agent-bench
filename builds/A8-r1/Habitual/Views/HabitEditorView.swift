import SwiftUI

struct HabitEditorView: View {
    @EnvironmentObject private var store: HabitStore
    @Environment(\.dismiss) private var dismiss

    let habit: Habit?

    @State private var name: String
    @State private var symbol: String
    @State private var colorHex: String
    @FocusState private var nameFocused: Bool

    init(habit: Habit?) {
        self.habit = habit
        _name = State(initialValue: habit?.name ?? "")
        _symbol = State(initialValue: habit?.symbol ?? HabitPalette.symbols[0])
        _colorHex = State(initialValue: habit?.colorHex ?? HabitPalette.colors[0].hex)
    }

    private var isEditing: Bool { habit != nil }
    private var tint: Color { Color(hex: colorHex) }
    private var canSave: Bool {
        !name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 24) {
                    preview
                    nameSection
                    symbolSection
                    colorSection
                }
                .padding(18)
            }
            .background(Color(.systemGroupedBackground))
            .navigationTitle(isEditing ? "Edit Habit" : "New Habit")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save", action: save)
                        .fontWeight(.semibold)
                        .disabled(!canSave)
                }
            }
        }
        .presentationDetents([.large])
    }

    private var preview: some View {
        HStack(spacing: 14) {
            ZStack {
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .fill(tint.opacity(0.16))
                Image(systemName: symbol)
                    .font(.system(size: 22, weight: .semibold))
                    .foregroundStyle(tint)
            }
            .frame(width: 52, height: 52)

            VStack(alignment: .leading, spacing: 5) {
                Text(name.trimmingCharacters(in: .whitespaces).isEmpty ? "Habit name" : name)
                    .font(.headline)
                    .foregroundStyle(name.isEmpty ? .secondary : .primary)
                    .lineLimit(1)
                Label("0 day streak", systemImage: "flame.fill")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.orange)
            }
            Spacer()
            Circle()
                .strokeBorder(tint.opacity(0.35), lineWidth: 2)
                .frame(width: 36, height: 36)
        }
        .padding(14)
        .background(
            RoundedRectangle(cornerRadius: 20, style: .continuous)
                .fill(Color(.secondarySystemGroupedBackground))
        )
    }

    private var nameSection: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Name")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.secondary)
            TextField("e.g. Morning Run", text: $name)
                .focused($nameFocused)
                .font(.body)
                .padding(14)
                .background(
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .fill(Color(.secondarySystemGroupedBackground))
                )
                .submitLabel(.done)
                .onSubmit { nameFocused = false }
        }
    }

    private var symbolSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Icon")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.secondary)
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 54), spacing: 12)], spacing: 12) {
                ForEach(HabitPalette.symbols, id: \.self) { option in
                    Button {
                        symbol = option
                        Haptics.light()
                    } label: {
                        Image(systemName: option)
                            .font(.system(size: 20, weight: .medium))
                            .foregroundStyle(symbol == option ? Color.white : Color.primary)
                            .frame(width: 52, height: 52)
                            .background(
                                symbol == option ? tint : Color(.tertiarySystemGroupedBackground),
                                in: RoundedRectangle(cornerRadius: 14, style: .continuous)
                            )
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }

    private var colorSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Color")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.secondary)
            HStack(spacing: 14) {
                ForEach(HabitPalette.colors, id: \.hex) { option in
                    Button {
                        colorHex = option.hex
                        Haptics.light()
                    } label: {
                        ZStack {
                            Circle()
                                .fill(Color(hex: option.hex))
                                .frame(width: 34, height: 34)
                            if colorHex == option.hex {
                                Circle()
                                    .strokeBorder(Color.primary.opacity(0.25), lineWidth: 2)
                                    .frame(width: 44, height: 44)
                                Image(systemName: "checkmark")
                                    .font(.system(size: 13, weight: .bold))
                                    .foregroundStyle(.white)
                            }
                        }
                        .frame(width: 44, height: 44)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(option.name)
                }
            }
            .frame(maxWidth: .infinity)
        }
    }

    private func save() {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        if var existing = habit {
            existing.name = trimmed
            existing.symbol = symbol
            existing.colorHex = colorHex
            store.updateHabit(existing)
        } else {
            store.addHabit(Habit(name: trimmed, symbol: symbol, colorHex: colorHex))
        }
        Haptics.success()
        dismiss()
    }
}