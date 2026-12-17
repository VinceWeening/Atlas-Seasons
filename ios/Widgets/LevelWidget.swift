import SwiftUI
import WidgetKit

struct LevelWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "level", provider: FeedProvider()) { entry in
            LevelView(entry: entry)
                .containerBackground(Tone.ground, for: .widget)
                .widgetURL(.atlas("season"))
        }
        .configurationDisplayName("Level")
        .description("Volg je level, XP en reeks.")
        .supportedFamilies([.systemSmall, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

private struct LevelView: View {
    @Environment(\.widgetFamily) private var family
    let entry: FeedEntry

    var body: some View {
        if let feed = entry.feed {
            switch family {
            case .accessoryCircular:
                Gauge(value: feed.progress) { Text("Level") } currentValueLabel: { Text("\(feed.level)") }
                    .gaugeStyle(.accessoryCircularCapacity)
                    .widgetAccentable()
                    .accessibilityLabel("Level \(feed.level), \(feed.into) van \(feed.need) XP")
            case .accessoryRectangular:
                VStack(alignment: .leading, spacing: 2) {
                    Text(feed.nextItem?.label ?? "Klaar voor vandaag").font(.headline).lineLimit(1).widgetAccentable()
                    Text(feed.nextItem.map { item in item.start.map { "Om \($0.clock)" } ?? "\(item.minutes) min · +\(item.xp) XP" } ?? "\(feed.xp) XP").lineLimit(1)
                    ProgressView(value: Double(feed.done), total: Double(max(feed.total, 1)))
                        .accessibilityLabel("\(feed.done) van \(feed.total) challenges")
                }
            case .accessoryInline:
                Label("Level \(feed.level) · \(feed.done)/\(feed.total)", systemImage: "flag.fill")
            default:
                VStack(spacing: 6) {
                    ZStack {
                        Circle().stroke(Tone.text.opacity(0.14), lineWidth: 8)
                        Circle().trim(from: 0, to: feed.progress).stroke(Tone.accent, style: StrokeStyle(lineWidth: 8, lineCap: .round))
                            .rotationEffect(.degrees(-90)).widgetAccentable()
                        VStack(spacing: 0) {
                            Text("\(feed.level)").font(.system(size: 34, weight: .semibold, design: .rounded)).foregroundStyle(Tone.text)
                            Text("level").font(.caption2).foregroundStyle(Tone.quiet)
                        }
                    }
                    .padding(4)
                    Text("\(feed.streak) dagen op rij").font(.caption).foregroundStyle(Tone.quiet).lineLimit(1).minimumScaleFactor(0.85)
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("Level \(feed.level), \(feed.into) van \(feed.need) XP, \(feed.streak) dagen op rij")
            }
        } else if family == .systemSmall {
            EmptyCard(text: entry.problem ?? "Open Atlas om je level op te halen.")
        } else {
            Image(systemName: "wifi.exclamationmark").accessibilityLabel("Atlas is niet bereikbaar")
        }
    }
}
