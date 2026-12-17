import ActivityKit
import AppIntents
import WidgetKit

/// Wat een Live-activiteit laat zien. Geen notitie of agendatitel: dit staat op je vergrendelde scherm.
struct ChallengeActivity: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var start: Date
        var end: Date
        var done: Bool
    }

    var id: String
    var label: String
    var skill: String
    var xp: Int
}

struct CompleteChallenge: LiveActivityIntent {
    static var title: LocalizedStringResource = "Vink challenge af"
    static var isDiscoverable: Bool = false

    @Parameter(title: "Challenge") var id: String

    init() {}
    init(id: String) { self.id = id }

    func perform() async throws -> some IntentResult {
        try await Atlas.complete(id)
        for activity in Activity<ChallengeActivity>.activities where activity.attributes.id == id {
            var state = activity.content.state
            state.done = true
            await activity.end(ActivityContent(state: state, staleDate: nil), dismissalPolicy: .after(.now + 15 * 60))
        }
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}

struct StartChallenge: LiveActivityIntent {
    static var title: LocalizedStringResource = "Start challenge"
    static var description = IntentDescription("Start je volgende challenge en toon de tijd op je toegangsscherm.")

    /// Leeg betekent: de volgende volgens Atlas.
    @Parameter(title: "Challenge") var id: String?

    init() {}
    init(id: String) { self.id = id }

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let feed: Feed
        if let fresh = try? await Atlas.feed() { feed = fresh } else if let old = Atlas.cached, old.isCurrent(at: .now) { feed = old } else { throw AtlasError.notRecognised }
        guard let item = feed.items.first(where: { $0.id == (id ?? feed.next) && $0.isOpen }) else {
            return .result(dialog: "Er staat nu niets klaar.")
        }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else {
            return .result(dialog: "Live-activiteiten staan uit in Instellingen.")
        }
        // Eén tegelijk. Dezelfde challenge opnieuw starten zet de klok niet terug.
        for activity in Activity<ChallengeActivity>.activities {
            if activity.attributes.id == item.id, activity.activityState == .active { return .result(dialog: "\(item.label) loopt al.") }
            await activity.end(nil, dismissalPolicy: .immediate)
        }
        let start = Date.now
        // Een Live-activiteit mag hooguit acht uur lopen.
        let end = start.addingTimeInterval(Double(min(max(item.minutes, 1), 480)) * 60)
        _ = try Activity.request(
            attributes: ChallengeActivity(id: item.id, label: item.label, skill: item.skill, xp: item.xp),
            content: ActivityContent(state: .init(start: start, end: end, done: false), staleDate: end))
        return .result(dialog: "\(item.label) is gestart.")
    }
}

struct StopChallenge: LiveActivityIntent {
    static var title: LocalizedStringResource = "Stop challenge"
    static var isDiscoverable: Bool = false

    init() {}

    func perform() async throws -> some IntentResult {
        for activity in Activity<ChallengeActivity>.activities { await activity.end(nil, dismissalPolicy: .immediate) }
        return .result()
    }
}

/// Vinkt de challenge af die Atlas nu voorstelt. Werkt vanuit Siri en Opdrachten, zonder de app te openen.
struct CompleteNextChallenge: AppIntent {
    static var title: LocalizedStringResource = "Vink volgende challenge af"
    static var description = IntentDescription("Rond de challenge af die Atlas nu voorstelt.")

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let feed = try await Atlas.feed()
        guard let id = feed.next, let item = feed.items.first(where: { $0.id == id && $0.isOpen }) else {
            return .result(dialog: "Er staat nu niets open.")
        }
        try await Atlas.complete(id)
        WidgetCenter.shared.reloadAllTimelines()
        return .result(dialog: "\(item.label) is voltooid. +\(item.xp) XP.")
    }
}

/// Je stand in één zin: level, rang en je reeks.
struct ShowLevel: AppIntent {
    static var title: LocalizedStringResource = "Mijn level in Atlas"
    static var description = IntentDescription("Hoor je level, rang en reeks.")

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let feed: Feed
        if let fresh = try? await Atlas.feed() { feed = fresh } else if let old = Atlas.cached { feed = old } else { throw AtlasError.notRecognised }
        let rest = feed.need - feed.into
        return .result(dialog: "Level \(feed.level), \(feed.rank). Nog \(rest) XP tot level \(feed.level + 1). \(feed.streak) dagen op rij.")
    }
}

/// De schermen die je vanuit Opdrachten kunt openen. De namen zijn de paginanamen van de web-app.
enum AtlasPage: String, AppEnum {
    case home, week, quest, season, chart, user

    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Scherm"
    static var caseDisplayRepresentations: [AtlasPage: DisplayRepresentation] = [
        .home: "Vandaag", .week: "Week", .quest: "Challenges", .season: "Seizoen", .chart: "Statistieken", .user: "Profiel",
    ]
}

/// Opent Atlas op een bepaald scherm. De app leest dit bij het openen, zie AtlasApp.
struct OpenAtlasPage: AppIntent {
    static var title: LocalizedStringResource = "Open Atlas op scherm"
    static var openAppWhenRun: Bool = true

    @Parameter(title: "Scherm", default: .home) var page: AtlasPage

    func perform() async throws -> some IntentResult {
        Atlas.store.set(page.rawValue, forKey: "open")
        return .result()
    }
}
