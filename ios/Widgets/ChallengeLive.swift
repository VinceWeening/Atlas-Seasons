import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

/// De klok loopt op je iPhone zelf. Er is dus geen pushserver en geen Apple-sleutel voor nodig.
struct ChallengeLive: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: ChallengeActivity.self) { context in
            LockScreen(context: context)
                .padding(16)
                .activityBackgroundTint(Tone.ground)
                .activitySystemActionForegroundColor(Tone.text)
                .widgetURL(.atlas("home"))
        } dynamicIsland: { context in
            let tone = Tone.skill(context.attributes.skill)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Image(systemName: Tone.symbol(context.attributes.skill)).font(.title2).foregroundStyle(tone).padding(.leading, 4).accessibilityHidden(true)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Remaining(context: context).font(.title2.monospacedDigit()).foregroundStyle(tone).frame(maxWidth: 80, alignment: .trailing)
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(context.attributes.label).font(.headline).lineLimit(1)
                }
                DynamicIslandExpandedRegion(.bottom) { Actions(context: context, tone: tone) }
            } compactLeading: {
                Image(systemName: Tone.symbol(context.attributes.skill)).foregroundStyle(tone).accessibilityLabel(context.attributes.label)
            } compactTrailing: {
                // Een ring past ook als het eiland smal is, zoals liggend.
                Ring(context: context, tone: tone)
            } minimal: {
                Ring(context: context, tone: tone)
            }
            .keylineTint(tone)
            .widgetURL(.atlas("home"))
        }
    }
}

private typealias Context = ActivityViewContext<ChallengeActivity>

private struct Ring: View {
    let context: Context
    let tone: Color

    var body: some View {
        if context.state.done || context.isStale {
            Image(systemName: context.state.done ? "checkmark" : "bell.fill").foregroundStyle(tone)
                .accessibilityLabel(context.state.done ? "Voltooid" : "Tijd voorbij")
        } else {
            ProgressView(timerInterval: context.state.start...context.state.end, countsDown: true) { EmptyView() } currentValueLabel: { EmptyView() }
                .progressViewStyle(.circular).tint(tone).frame(width: 22, height: 22)
                .accessibilityLabel("Resterende tijd")
        }
    }
}

private struct Remaining: View {
    let context: Context

    var body: some View {
        if context.state.done {
            Text("+\(context.attributes.xp) XP")
        } else if context.isStale {
            Text("0:00")
        } else {
            Text(timerInterval: context.state.start...context.state.end, countsDown: true).multilineTextAlignment(.trailing)
        }
    }
}

private struct Actions: View {
    let context: Context
    let tone: Color

    var body: some View {
        if context.state.done {
            Label("Voltooid", systemImage: "checkmark.circle.fill").font(.subheadline).foregroundStyle(tone)
        } else {
            HStack(spacing: 10) {
                Button(intent: CompleteChallenge(id: context.attributes.id)) {
                    Label("Klaar", systemImage: "checkmark").font(.subheadline.weight(.semibold)).frame(maxWidth: .infinity, minHeight: 40)
                }
                .buttonStyle(.plain).background(tone.opacity(0.28), in: .capsule)
                .accessibilityLabel("Vink \(context.attributes.label) af")
                Button(intent: StopChallenge()) {
                    Text("Stop").font(.subheadline).frame(width: 84).frame(minHeight: 40)
                }
                .buttonStyle(.plain).background(Color.primary.opacity(0.12), in: .capsule)
            }
        }
    }
}

private struct LockScreen: View {
    let context: Context

    var body: some View {
        let tone = Tone.skill(context.attributes.skill)
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 12) {
                Image(systemName: Tone.symbol(context.attributes.skill)).font(.title3).foregroundStyle(tone).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(context.attributes.label).font(.headline).lineLimit(1)
                    Text(context.state.done ? "Voltooid" : context.isStale ? "Tijd voorbij. Gelukt?" : "Tot \(context.state.end.clock) · +\(context.attributes.xp) XP")
                        .font(.subheadline).foregroundStyle(Tone.quiet)
                }
                Spacer()
                Remaining(context: context).font(.title2.weight(.semibold).monospacedDigit()).foregroundStyle(tone).frame(maxWidth: 96, alignment: .trailing)
            }
            if !context.state.done { Actions(context: context, tone: tone) }
        }
        .foregroundStyle(Tone.text)
    }
}
