import SwiftUI
import Capacitor
import HealthKit

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        TempoBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// Adds Tempo's own native code to Capacitor.
class TempoBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(TempoHealthPlugin())
    }
}

/// Apple Health: saves each finished Tempo workout, and reads workouts other apps saved
/// (Nike Run Club, Strava, Apple Watch…) so Tempo can plan around them. Only workouts are asked for.
@objc(TempoHealthPlugin)
public class TempoHealthPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TempoHealthPlugin"
    public let jsName = "TempoHealth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "connect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveWorkout", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "recentWorkouts", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "today", returnType: CAPPluginReturnPromise)
    ]

    private let store = HKHealthStore()
    private let workouts = HKObjectType.workoutType()
    private let steps = HKQuantityType(.stepCount)

    // Apple never tells apps whether reading was allowed, only writing.
    private func result() -> [String: Any] {
        let ok = store.authorizationStatus(for: workouts) == .sharingAuthorized
        return ["available": true, "write": ok, "read": ok]
    }

    @objc func status(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else { return call.resolve(["available": false]) }
        call.resolve(result())
    }

    @objc func connect(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else { return call.resolve(["available": false]) }
        store.requestAuthorization(toShare: [workouts], read: [workouts, steps]) { _, error in
            DispatchQueue.main.async {
                if let error = error { return call.reject(error.localizedDescription) }
                call.resolve(self.result())
            }
        }
    }

    @objc func saveWorkout(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else { return call.reject("Apple Health isn’t available") }
        let start = Date(timeIntervalSince1970: (call.getDouble("start") ?? 0) / 1000)
        var end = Date(timeIntervalSince1970: (call.getDouble("end") ?? 0) / 1000)
        if end <= start { end = start.addingTimeInterval(60) }
        let config = HKWorkoutConfiguration()
        switch call.getString("type") {
        case "running": config.activityType = .running
        case "mobility": config.activityType = .flexibility
        default: config.activityType = .traditionalStrengthTraining
        }
        let builder = HKWorkoutBuilder(healthStore: store, configuration: config, device: .local())
        var meta: [String: Any] = [HKMetadataKeyExternalUUID: "tempo-" + (call.getString("id") ?? "")]
        if let title = call.getString("title") { meta[HKMetadataKeyWorkoutBrandName] = title }
        builder.beginCollection(withStart: start) { ok, error in
            guard ok else { return call.reject(error?.localizedDescription ?? "Couldn’t save to Apple Health") }
            builder.addMetadata(meta) { _, _ in
                builder.endCollection(withEnd: end) { ok, error in
                    guard ok else { return call.reject(error?.localizedDescription ?? "Couldn’t save to Apple Health") }
                    builder.finishWorkout { _, error in
                        if let error = error { call.reject(error.localizedDescription) } else { call.resolve() }
                    }
                }
            }
        }
    }

    @objc func recentWorkouts(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else { return call.resolve(["workouts": []]) }
        let days = Double(min(max(call.getInt("days") ?? 14, 1), 30))
        let since = Date().addingTimeInterval(-days * 86400)
        let query = HKSampleQuery(
            sampleType: workouts,
            predicate: HKQuery.predicateForSamples(withStart: since, end: nil),
            limit: 60,
            sortDescriptors: [NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: false)]
        ) { _, samples, _ in
            let mine = Bundle.main.bundleIdentifier ?? ""
            let list: [[String: Any]] = (samples as? [HKWorkout] ?? []).compactMap { w in
                let source = w.sourceRevision.source
                if source.bundleIdentifier == mine { return nil }
                return [
                    "start": w.startDate.timeIntervalSince1970 * 1000,
                    "end": w.endDate.timeIntervalSince1970 * 1000,
                    "minutes": w.duration / 60,
                    "type": Self.kind(w.workoutActivityType),
                    "source": source.name
                ]
            }
            DispatchQueue.main.async { call.resolve(["workouts": list]) }
        }
        store.execute(query)
    }

    /// Steps so far today, from iPhone and Apple Watch together.
    @objc func today(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else { return call.resolve([:]) }
        let start = Calendar.current.startOfDay(for: Date())
        let query = HKStatisticsQuery(quantityType: steps, quantitySamplePredicate: HKQuery.predicateForSamples(withStart: start, end: Date()), options: .cumulativeSum) { _, stats, _ in
            let n = stats?.sumQuantity()?.doubleValue(for: .count())
            DispatchQueue.main.async { call.resolve(n.map { ["steps": $0] } ?? [:]) }
        }
        store.execute(query)
    }

    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let settings = URL(string: UIApplication.openSettingsURLString)!
            if let health = URL(string: "x-apple-health://") {
                UIApplication.shared.open(health) { ok in if !ok { UIApplication.shared.open(settings) } }
            } else {
                UIApplication.shared.open(settings)
            }
            call.resolve()
        }
    }

    private static func kind(_ t: HKWorkoutActivityType) -> String {
        switch t {
        case .running: return "running"
        case .walking: return "walking"
        case .hiking: return "hiking"
        case .cycling: return "cycling"
        case .swimming: return "swimming"
        case .traditionalStrengthTraining, .functionalStrengthTraining: return "strength"
        case .yoga, .flexibility, .pilates: return "mobility"
        default: return "workout"
        }
    }
}
