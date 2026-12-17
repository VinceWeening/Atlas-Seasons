import AppIntents
import SwiftUI
import WidgetKit

struct TodayWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "today", provider: FeedProvider()) { entry in
            TodayView(entry: entry)
                .containerBackground(Tone.ground, for: .widget)
                .widgetURL(.atlas("home"))
        }
        .configurationDisplayName("Vandaag")
        .description("Bekijk je volgende challenge en vink hem meteen af.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

private struct TodayView: View {
    @Environment(\.widgetFamily) private var family
    let entry: FeedEntry

    var body: some View {
        if let feed = entry.feed {
            switch family {
            case .systemSmall: NextCard(feed: feed)
            case .systemMedium:
                HStack(spacing: 16) {
                    NextCard(feed: feed).frame(maxWidth: .infinity)
                    ItemList(feed: feed, count: 3, skipNext: true).frame(maxWidth: .infinity)
                }
            default: LargeCard(feed: feed, stale: entry.problem != nil)
            }
        } else {
            EmptyCard(text: entry.problem ?? "Open Atlas om je dag op te halen.")
        }
    }
}

struct EmptyCard: View {
    let text: String

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Image(systemName: "wifi.exclamationmark").foregroundStyle(Tone.quiet).accessibilityHidden(true)
            Text("Geen gegevens").font(.headline).foregroundStyle(Tone.text)
            Text(text).font(.caption).foregroundStyle(Tone.quiet)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

/// Eén challenge: wat, wanneer en twee knoppen.
private struct NextCard: View {
    let feed: Feed

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if let item = feed.nextItem {
                HStack {
                    Image(systemName: Tone.symbol(item.skill)).foregroundStyle(Tone.skill(item.skill)).widgetAccentable().accessibilityHidden(true)
                    Spacer()
                    Text("+\(item.xp) XP").font(.caption.monospacedDigit()).foregroundStyle(Tone.quiet)
                }
                Text(item.label).font(.headline).foregroundStyle(Tone.text).lineLimit(2).minimumScaleFactor(0.85)
                Text(item.start.map { "Om \($0.clock)" } ?? "\(item.minutes) min").font(.caption).foregroundStyle(Tone.quiet)
                Spacer(minLength: 4)
                HStack(spacing: 8) {
                    Button(intent: CompleteChallenge(id: item.id)) {
                        Label("Klaar", systemImage: "checkmark").font(.subheadline.weight(.semibold)).frame(maxWidth: .infinity, minHeight: 32)
                    }
                    .buttonStyle(.plain)
                    .foregroundStyle(Tone.onAccent)
                    .background(Tone.accent, in: .capsule)
                    .accessibilityLabel("Vink \(item.label) af")
                    Button(intent: StartChallenge(id: item.id)) {
                        Image(systemName: "play.fill").font(.subheadline).frame(width: 36, height: 32)
                    }
                    .buttonStyle(.plain)
                    .foregroundStyle(Tone.text)
                    .background(Tone.text.opacity(0.1), in: .capsule)
                    .accessibilityLabel("Start \(item.label)")
                }
            } else {
                Image(systemName: "checkmark.circle.fill").font(.title2).foregroundStyle(Tone.good).widgetAccentable().accessibilityHidden(true)
                Text(feed.done > 0 ? "Klaar voor vandaag" : "Niets gepland").font(.headline).foregroundStyle(Tone.text)
                Spacer(minLength: 4)
                Text("\(feed.xp.grouped) XP vandaag").font(.caption.monospacedDigit()).foregroundStyle(Tone.quiet)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

private struct ItemList: View {
    let feed: Feed
    let count: Int
    var skipNext = false

    private var rows: [Feed.Item] { Array(feed.items.filter { !skipNext || $0.id != feed.next }.prefix(count)) }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("Challenges").font(.caption.weight(.semibold)).foregroundStyle(Tone.text)
                Spacer()
                Text("\(feed.done)/\(feed.total)").font(.caption.monospacedDigit()).foregroundStyle(Tone.quiet)
            }
            ForEach(rows) { item in
                Link(destination: .atlas("home")) {
                    HStack(spacing: 8) {
                        Image(systemName: item.isDone ? "checkmark.circle.fill" : item.isOpen ? "circle" : "minus.circle")
                            .foregroundStyle(item.isDone ? Tone.good : Tone.skill(item.skill)).widgetAccentable()
                        Text(item.label).font(.caption).foregroundStyle(item.isOpen ? Tone.text : Tone.quiet).lineLimit(1)
                    }
                }
                .accessibilityLabel("\(item.label), \(item.isDone ? "voltooid" : item.isOpen ? "open" : "overgeslagen")")
            }
            Spacer(minLength: 0)
        }
    }
}

private struct LargeCard: View {
    let feed: Feed
    let stale: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text("Level \(feed.level) · \(feed.rank)").font(.headline).foregroundStyle(Tone.text)
                    Spacer()
                    Text(stale ? "Van \(feed.updated.clock)" : "\(feed.into.grouped) / \(feed.need.grouped) XP").font(.caption.monospacedDigit()).foregroundStyle(Tone.quiet)
                }
                ProgressView(value: feed.progress).tint(Tone.accent).widgetAccentable()
            }
            NextCard(feed: feed).frame(height: 110)
            Divider()
            ItemList(feed: feed, count: 3, skipNext: true)
            HStack {
                Metric(name: "Body Battery", value: feed.health.bodyBattery.map(String.init))
                Metric(name: "Slaap", value: feed.health.sleepMinutes.map { "\($0 / 60) u \($0 % 60)" })
                Metric(name: "Stappen", value: feed.health.steps?.grouped)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

/// Gezondheid is privé. iOS verbergt deze getallen als je scherm vergrendeld is.
private struct Metric: View {
    let name: String
    let value: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(value ?? "Onbekend").font(.subheadline.weight(.semibold).monospacedDigit()).foregroundStyle(Tone.text).privacySensitive()
            Text(name).font(.caption2).foregroundStyle(Tone.quiet)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}
