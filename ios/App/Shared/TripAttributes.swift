import Foundation
#if canImport(ActivityKit)
import ActivityKit

/// A trip followed live on the lock screen and in the Dynamic Island ("Nina rentre · 12 min").
/// Shared by the app (to start / watch it) and the widget extension (to draw it).
/// The server sends the same field names in its pushes (attributes-type "TripAttributes").
@available(iOS 16.1, *)
public struct TripAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        public var name: String
        public var dest: String
        public var etaAt: Double      // seconds since 1970, 0 when unknown
        public var distM: Double      // metres left, -1 when unknown
        public var status: String     // moving | lost | arrived | stopped
        public var updatedAt: Double

        public init(name: String, dest: String, etaAt: Double, distM: Double, status: String, updatedAt: Double) {
            self.name = name; self.dest = dest; self.etaAt = etaAt; self.distM = distM; self.status = status; self.updatedAt = updatedAt
        }
    }

    public var tripId: String
    public var who: String
    public var dest: String

    public init(tripId: String, who: String, dest: String) {
        self.tripId = tripId; self.who = who; self.dest = dest
    }
}
#endif
