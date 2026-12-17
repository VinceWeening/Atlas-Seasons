import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

@main
struct AtlasApp: App {
    @Environment(\.scenePhase) private var phase
    @State private var address = Atlas.address
    @State private var page: String?

    var body: some Scene {
        WindowGroup {
            Group {
                if let address {
                    WebScreen(address: address, page: $page) { Atlas.address = nil; self.address = nil }
                } else {
                    SetupScreen { Atlas.address = $0; address = $0; WidgetCenter.shared.reloadAllTimelines() }
                }
            }
            // atlasseasons://quest opent Challenges.
            .onOpenURL { url in
                if url.scheme == "atlasseasons", let host = url.host(), host.allSatisfy({ $0.isASCII && $0.isLetter }) { page = host }
            }
        }
        .onChange(of: phase) { _, now in
            if now == .background { WidgetCenter.shared.reloadAllTimelines() }
            if now == .active {
                Task { await tidy() }
                // Een opdracht uit Siri of Opdrachten kan een scherm hebben gekozen.
                if let open = Atlas.store.string(forKey: "open") { Atlas.store.removeObject(forKey: "open"); page = open }
            }
        }
    }

    /// Een challenge waarvan de tijd al een uur voorbij is, hoeft niet op je toegangsscherm te blijven staan.
    private func tidy() async {
        for activity in Activity<ChallengeActivity>.activities where activity.content.state.end < .now - 3600 {
            await activity.end(nil, dismissalPolicy: .immediate)
        }
    }
}

struct AtlasShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: StartChallenge(), phrases: ["Start mijn challenge in \(.applicationName)", "Start \(.applicationName)"],
                    shortTitle: "Start challenge", systemImageName: "play.fill")
        AppShortcut(intent: CompleteNextChallenge(), phrases: ["Vink mijn challenge af in \(.applicationName)", "Klaar in \(.applicationName)"],
                    shortTitle: "Vink af", systemImageName: "checkmark.circle.fill")
        AppShortcut(intent: ShowLevel(), phrases: ["Wat is mijn level in \(.applicationName)", "Mijn stand in \(.applicationName)"],
                    shortTitle: "Mijn level", systemImageName: "chart.bar.fill")
        AppShortcut(intent: OpenAtlasPage(), phrases: ["Open \(\.$page) in \(.applicationName)"],
                    shortTitle: "Open scherm", systemImageName: "rectangle.portrait.on.rectangle.portrait")
    }
}

struct SetupScreen: View {
    var save: (URL) -> Void
    @State private var text = ""
    @State private var wrong = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("naam.jouwnetwerk.ts.net:13443", text: $text)
                        .keyboardType(.URL)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .onSubmit(submit)
                } header: {
                    Text("Adres van je Atlas")
                } footer: {
                    Text(wrong ? "Dit adres klopt niet. Gebruik het https-adres waarmee je Atlas in Safari opent."
                               : "Zet Tailscale aan op deze iPhone. Het adres blijft op dit toestel.")
                        .foregroundStyle(wrong ? Color.red : Color.secondary)
                }
                Button("Verbinden", action: submit).disabled(text.isEmpty)
            }
            .navigationTitle("Atlas Seasons")
        }
    }

    private func submit() {
        if let url = Atlas.clean(text) { save(url) } else { wrong = true }
    }
}
