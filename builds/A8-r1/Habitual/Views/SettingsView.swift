import SwiftUI

struct SettingsView: View {
    @EnvironmentObject private var store: HabitStore
    @AppStorage("appearance") private var appearance = "system"
    @AppStorage("weekStartsMonday") private var weekStartsMonday = true
    @AppStorage("hapticsEnabled") private var hapticsEnabled = true
    @AppStorage("reminderEnabled") private var reminderEnabled = false
    @AppStorage("reminderHour") private var reminderHour = 20
    @AppStorage("reminderMinute") private var reminderMinute = 0
    @State private var showResetConfirmation = false

    private var reminderTime: Binding<Date> {
        Binding(
            get: {
                Calendar.current.date(
                    from: DateComponents(hour: reminderHour, minute: reminderMinute)
                ) ?? Date()
            },
            set: { newValue in
                let components = Calendar.current.dateComponents([.hour, .minute], from: newValue)
                reminderHour = components.hour ?? 20
                reminderMinute = components.minute ?? 0
                if reminderEnabled {
                    ReminderManager.schedule(hour: reminderHour, minute: reminderMinute)
                }
            }
        )
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Picker("Theme", selection: $appearance) {
                        Text("System").tag("system")
                        Text("Light").tag("light")
                        Text("Dark").tag("dark")
                    }
                    Toggle("Week Starts on Monday", isOn: $weekStartsMonday)
                } header: {
                    Text("Appearance")
                }

                Section {
                    Toggle("Daily Check-in Reminder", isOn: $reminderEnabled)
                    if reminderEnabled {
                        DatePicker(
                            "Reminder Time",
                            selection: reminderTime,
                            displayedComponents: .hourAndMinute
                        )
                    }
                } header: {
                    Text("Reminders")
                } footer: {
                    Text("A gentle nudge every evening to keep your streaks alive.")
                }

                Section("Feedback") {
                    Toggle("Haptic Feedback", isOn: $hapticsEnabled)
                }

                Section {
                    Button("Reset All Data", role: .destructive) {
                        showResetConfirmation = true
                    }
                } footer: {
                    Text("Deletes every habit and all check-in history. This cannot be undone.")
                }

                Section("About") {
                    LabeledContent("Version", value: "1.0")
                    LabeledContent("Habits", value: "\(store.habits.count)")
                    LabeledContent(
                        "Total Check-ins",
                        value: "\(store.habits.reduce(0) { $0 + $1.totalCheckIns })"
                    )
                }
            }
            .navigationTitle("Settings")
            .onChange(of: reminderEnabled) { _, enabled in
                if enabled {
                    Task {
                        let granted = await ReminderManager.requestAuthorization()
                        if granted {
                            ReminderManager.schedule(hour: reminderHour, minute: reminderMinute)
                        } else {
                            reminderEnabled = false
                        }
                    }
                } else {
                    ReminderManager.cancel()
                }
            }
            .alert("Reset All Data?", isPresented: $showResetConfirmation) {
                Button("Cancel", role: .cancel) {}
                Button("Reset", role: .destructive) {
                    store.resetAll()
                    Haptics.success()
                }
            } message: {
                Text("This will permanently delete all habits and check-ins.")
            }
        }
    }
}