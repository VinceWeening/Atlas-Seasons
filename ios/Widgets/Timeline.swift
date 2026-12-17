import SwiftUI
import WidgetKit

struct FeedEntry: TimelineEntry {
    var date: Date
    var feed: Feed?
    var problem: String?
}

struct FeedProvider: TimelineProvider {
    func placeholder(in context: Context) -> FeedEntry { FeedEntry(date: .now, feed: .sample) }

    func getSnapshot(in context: Context, completion: @escaping (FeedEntry) -> Void) {
        let known = Atlas.cached.flatMap { $0.isCurrent(at: .now) ? $0 : nil }
        completion(FeedEntry(date: .now, feed: known ?? (context.isPreview ? .sample : nil)))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<FeedEntry>) -> Void) {
        Task {
            let now = Date.now
            do {
                let feed = try await Atlas.feed()
                // iOS beslist zelf wanneer een widget ververst. Een half uur is een verzoek, geen belofte.
                // Als een geplande challenge voorbij is, halen we meteen een nieuwe volgende op.
                var again = now.addingTimeInterval(30 * 60)
                if let end = feed.nextItem?.end, end > now { again = min(again, end) }
                completion(Timeline(entries: [FeedEntry(date: now, feed: feed)], policy: .after(max(again, now.addingTimeInterval(5 * 60)))))
            } catch {
                let old = Atlas.cached.flatMap { $0.isCurrent(at: now) ? $0 : nil }
                completion(Timeline(entries: [FeedEntry(date: now, feed: old, problem: error.localizedDescription)], policy: .after(now.addingTimeInterval(15 * 60))))
            }
        }
    }
}

extension URL {
    static func atlas(_ page: String) -> URL { URL(string: "atlasseasons://" + page)! }
}

@main
struct AtlasWidgets: WidgetBundle {
    var body: some Widget {
        TodayWidget()
        LevelWidget()
        ChallengeLive()
    }
}
