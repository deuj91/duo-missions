import ActivityKit
import WidgetKit
import SwiftUI

/// The trip of someone you follow, on the lock screen and in the Dynamic Island:
/// « Nina rentre 🏠 · 12 min · 4,2 km », then « Nina est bien arrivée ✓ ».
@available(iOS 16.2, *)
struct TripLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: TripAttributes.self) { context in
            LockScreenTrip(state: context.state)
                .activityBackgroundTint(Color(red: 0.06, green: 0.03, blue: 0.16).opacity(0.92))
                .activitySystemActionForegroundColor(.white)
                .widgetURL(URL(string: "balisou://trip/\(context.attributes.tripId)"))
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Label { Text(context.state.name).font(.headline) } icon: { Text(icon(context.state)) }
                        .foregroundColor(.white)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    EtaText(state: context.state).font(.title3.weight(.bold)).foregroundColor(Theme.pink)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(line(context.state)).font(.subheadline).foregroundColor(.white.opacity(0.85))
                        TripProgress(state: context.state)
                    }
                }
            } compactLeading: {
                Text(icon(context.state))
            } compactTrailing: {
                EtaText(state: context.state, short: true).font(.caption.weight(.bold)).foregroundColor(Theme.pink)
            } minimal: {
                Text(icon(context.state))
            }
            .widgetURL(URL(string: "balisou://trip/\(context.attributes.tripId)"))
            .keylineTint(Theme.pink)
        }
    }
}

enum Theme {
    static let pink = Color(red: 1.0, green: 0.24, blue: 0.55)
    static let violet = Color(red: 0.49, green: 0.30, blue: 1.0)
}

@available(iOS 16.2, *)
private func icon(_ s: TripAttributes.ContentState) -> String {
    switch s.status {
    case "arrived": return "✅"
    case "lost": return "⚠️"
    case "stopped": return "⏹️"
    default: return s.dest == "Maison" ? "🏠" : "🚗"
    }
}

@available(iOS 16.2, *)
private func line(_ s: TripAttributes.ContentState) -> String {
    switch s.status {
    case "arrived": return "\(s.name) est bien arrivé·e \(s.dest == "Maison" ? "à la maison" : "à \(s.dest)")"
    case "lost": return "Position de \(s.name) perdue : son téléphone ne répond plus"
    case "stopped": return "\(s.name) a arrêté son trajet"
    default:
        let to = s.dest == "Maison" ? "rentre à la maison" : "va à \(s.dest)"
        return s.distM >= 0 ? "\(s.name) \(to) · \(km(s.distM))" : "\(s.name) \(to)"
    }
}

private func km(_ m: Double) -> String {
    m < 1000 ? "\(Int(m.rounded())) m" : String(format: "%.1f km", m / 1000).replacingOccurrences(of: ".", with: ",")
}

@available(iOS 16.2, *)
struct EtaText: View {
    let state: TripAttributes.ContentState
    var short = false
    var body: some View {
        if state.status == "arrived" {
            Text(short ? "✓" : "Arrivé·e")
        } else if state.etaAt > 0 && state.status == "moving" {
            // counts down by itself between two updates
            Text(timerInterval: Date()...max(Date(), Date(timeIntervalSince1970: state.etaAt)), countsDown: true, showsHours: false)
                .monospacedDigit()
                .frame(maxWidth: short ? 44 : 80)
        } else {
            Text("—")
        }
    }
}

@available(iOS 16.2, *)
struct TripProgress: View {
    let state: TripAttributes.ContentState
    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(Color.white.opacity(0.15))
                Capsule().fill(LinearGradient(colors: [Theme.pink, Theme.violet], startPoint: .leading, endPoint: .trailing))
                    .frame(width: max(10, g.size.width * fraction))
            }
        }
        .frame(height: 6)
    }
    private var fraction: CGFloat {
        if state.status == "arrived" { return 1 }
        guard state.distM >= 0 else { return 0.08 }
        // closer = fuller (10 km or more: nearly empty)
        return CGFloat(max(0.08, min(0.97, 1 - state.distM / 10_000)))
    }
}

@available(iOS 16.2, *)
struct LockScreenTrip: View {
    let state: TripAttributes.ContentState
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                Text("BALISOU").font(.caption.weight(.heavy)).foregroundColor(Theme.pink).kerning(2)
                Spacer()
                EtaText(state: state).font(.title2.weight(.bold)).foregroundColor(.white)
            }
            Text("\(icon(state)) \(line(state))").font(.headline).foregroundColor(.white).lineLimit(2)
            TripProgress(state: state)
        }
        .padding(16)
    }
}
