import Foundation

/// Het antwoord van GET /v1/widget.
struct Feed: Codable, Sendable {
    struct Health: Codable, Sendable {
        var bodyBattery: Int?
        var sleepMinutes: Int?
        var steps: Int?
    }

    struct Item: Codable, Sendable, Identifiable {
        var id: String
        var label: String
        var skill: String
        var xp: Int
        var minutes: Int
        var state: String
        var start: Date?
        var end: Date?

        var isDone: Bool { state == "done" }
        var isOpen: Bool { state == "open" || state == "planned" }
    }

    var format: Int
    var day: String
    var updated: Date
    var level: Int
    var into: Int
    var need: Int
    var rank: String
    var streak: Int
    var season: String
    var xp: Int
    var done: Int
    var total: Int
    var health: Health
    var next: String?
    var items: [Item]

    var nextItem: Item? { items.first { $0.id == next } }
    var progress: Double { need > 0 ? min(1, max(0, Double(into) / Double(need))) : 0 }

    /// Een oude dag hoort niet op het beginscherm van vandaag.
    func isCurrent(at date: Date) -> Bool { day == Self.dayName(date) }

    static func dayName(_ date: Date) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Europe/Amsterdam") ?? .current
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }

    static func decode(_ data: Data) throws -> Feed {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .custom { decoder in
            let container = try decoder.singleValueContainer()
            let text = try container.decode(String.self)
            let formatter = ISO8601DateFormatter()
            formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            guard let date = formatter.date(from: text) else {
                throw DecodingError.dataCorruptedError(in: container, debugDescription: "Onbekende tijd")
            }
            return date
        }
        return try decoder.decode(Feed.self, from: data)
    }
}

extension Feed {
    /// Voorbeeld voor de widgetkiezer. Alles is verzonnen.
    static var sample: Feed {
        let now = Date()
        return Feed(
            format: 1, day: dayName(now), updated: now, level: 8, into: 570, need: 1000, rank: "Brons", streak: 35,
            season: "Season 0", xp: 85, done: 1, total: 4,
            health: Health(bodyBattery: 82, sleepMinutes: 455, steps: 6840), next: "lezen",
            items: [
                Item(id: "lezen", label: "20 minuten lezen", skill: "Knowledge", xp: 25, minutes: 20, state: "planned",
                     start: now.addingTimeInterval(1800), end: now.addingTimeInterval(3000)),
                Item(id: "stappen", label: "10.000 stappen", skill: "Endurance", xp: 25, minutes: 60, state: "open"),
                Item(id: "vrienden", label: "Iets doen met vrienden", skill: "Social", xp: 60, minutes: 120, state: "open"),
                Item(id: "project", label: "30 minuten aan een project", skill: "Engineering", xp: 60, minutes: 30, state: "done")
            ])
    }
}
