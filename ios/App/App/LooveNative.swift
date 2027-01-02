import Foundation
import UIKit
import Capacitor
import AuthenticationServices
import LocalAuthentication
#if canImport(ActivityKit)
import ActivityKit
#endif

/// Balisou's own native bridge: « Continuer avec Apple », and the trips followed live on the lock screen.
/// The JS side is client/src/native.js (registerPlugin('LooveNative')).
@objc(LooveNativePlugin)
public class LooveNativePlugin: CAPPlugin, CAPBridgedPlugin, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    public let identifier = "LooveNativePlugin"
    public let jsName = "LooveNative"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "env", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "biometryAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "biometry", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "signInWithApple", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "liveSupported", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "watchLiveActivities", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startTrip", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "endTrip", returnType: CAPPluginReturnPromise),
    ]

    private var appleCall: CAPPluginCall?

    /// Tells the web side when a screenshot is taken (to warn the sender of a « vue unique »).
    override public func load() {
        NotificationCenter.default.addObserver(forName: UIApplication.userDidTakeScreenshotNotification, object: nil, queue: .main) { [weak self] _ in
            self?.notifyListeners("screenshot", data: [:])
        }
    }
    private var watching = false
    private let defaults = UserDefaults.standard

    /// Debug builds (run from Xcode) use Apple's sandbox notification servers; TestFlight / App Store use production.
    @objc func env(_ call: CAPPluginCall) {
        call.resolve(["sandbox": LooveNativePlugin.sandbox])
    }

    // ---------- the session: the native side posts the live-trip tokens itself, even when the app was woken in the background
    @objc func setSession(_ call: CAPPluginCall) {
        defaults.set(call.getString("token"), forKey: "loove.jwt")
        defaults.set(call.getString("base") ?? "https://loove.onrender.com", forKey: "loove.base")
        call.resolve()
    }

    private func post(_ path: String, _ body: [String: Any]) {
        guard let jwt = defaults.string(forKey: "loove.jwt"), !jwt.isEmpty,
              let base = defaults.string(forKey: "loove.base"), let url = URL(string: base + path) else { return }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("Bearer \(jwt)", forHTTPHeaderField: "Authorization")
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        URLSession.shared.dataTask(with: req).resume()
    }

    private static var sandbox: Bool {
        #if DEBUG
        return true
        #else
        return false
        #endif
    }

    // ---------- Face ID / Touch ID, for the app lock
    @objc func biometryAvailable(_ call: CAPPluginCall) {
        var err: NSError?
        let ctx = LAContext()
        let ok = ctx.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &err)
        call.resolve(["available": ok, "kind": ctx.biometryType == .faceID ? "faceid" : ctx.biometryType == .touchID ? "touchid" : "none"])
    }

    @objc func biometry(_ call: CAPPluginCall) {
        let ctx = LAContext()
        ctx.localizedFallbackTitle = "Code Balisou"
        ctx.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: call.getString("reason") ?? "Déverrouiller Balisou") { ok, _ in
            call.resolve(["ok": ok])
        }
    }

    // ---------- Sign in with Apple
    @objc func signInWithApple(_ call: CAPPluginCall) {
        appleCall = call
        let req = ASAuthorizationAppleIDProvider().createRequest()
        req.requestedScopes = [.fullName, .email]
        let ctl = ASAuthorizationController(authorizationRequests: [req])
        ctl.delegate = self
        ctl.presentationContextProvider = self
        DispatchQueue.main.async { ctl.performRequests() }
    }

    public func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        return bridge?.webView?.window ?? ASPresentationAnchor()
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard let cred = authorization.credential as? ASAuthorizationAppleIDCredential,
              let data = cred.identityToken, let token = String(data: data, encoding: .utf8) else {
            appleCall?.reject("Connexion Apple impossible"); appleCall = nil; return
        }
        let name = [cred.fullName?.givenName, cred.fullName?.familyName].compactMap { $0 }.joined(separator: " ")
        // the one-time code: only used to cut the link with Apple when the account is deleted
        let code = cred.authorizationCode.flatMap { String(data: $0, encoding: .utf8) } ?? ""
        appleCall?.resolve(["identityToken": token, "authorizationCode": code, "name": name, "email": cred.email ?? ""])
        appleCall = nil
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        let cancelled = (error as? ASAuthorizationError)?.code == .canceled
        appleCall?.reject(cancelled ? "cancelled" : error.localizedDescription, cancelled ? "CANCELLED" : "FAILED")
        appleCall = nil
    }

    // ---------- Live Activities (iOS 16.1+; started by a push from iOS 17.2)
    @objc func liveSupported(_ call: CAPPluginCall) {
        #if canImport(ActivityKit)
        if #available(iOS 16.1, *) {
            call.resolve(["supported": ActivityAuthorizationInfo().areActivitiesEnabled, "pushToStart": isPushToStartAvailable()])
            return
        }
        #endif
        call.resolve(["supported": false, "pushToStart": false])
    }

    private func isPushToStartAvailable() -> Bool {
        if #available(iOS 17.2, *) { return true }
        return false
    }

    /// Sends to the server: the token that lets it start a trip on this lock screen, and each live trip's token.
    @objc func watchLiveActivities(_ call: CAPPluginCall) {
        call.resolve()
        #if canImport(ActivityKit)
        guard #available(iOS 16.2, *), !watching else { return }
        watching = true
        if #available(iOS 17.2, *) {
            Task {
                for await data in Activity<TripAttributes>.pushToStartTokenUpdates {
                    let hex = data.map { String(format: "%02x", $0) }.joined()
                    self.notifyListeners("startToken", data: ["token": hex, "sandbox": LooveNativePlugin.sandbox])
                }
            }
        }
        Task {
            for activity in Activity<TripAttributes>.activities { self.follow(activity) }
            for await activity in Activity<TripAttributes>.activityUpdates { self.follow(activity) }
        }
        #endif
    }

    #if canImport(ActivityKit)
    @available(iOS 16.2, *)
    private func follow(_ activity: Activity<TripAttributes>) {
        Task {
            for await data in activity.pushTokenUpdates {
                let hex = data.map { String(format: "%02x", $0) }.joined()
                self.post("/api/trips/\(activity.attributes.tripId)/live", ["token": hex, "sandbox": LooveNativePlugin.sandbox])
            }
        }
    }
    #endif

    /// Starts the trip on this lock screen from the app (when the push to start isn't available: iOS 16.2 → 17.1).
    @objc func startTrip(_ call: CAPPluginCall) {
        #if canImport(ActivityKit)
        guard #available(iOS 16.2, *) else { call.resolve(["started": false]); return }
        guard let tripId = call.getString("tripId"), let who = call.getString("who") else { call.reject("tripId manquant"); return }
        if Activity<TripAttributes>.activities.contains(where: { $0.attributes.tripId == tripId }) { call.resolve(["started": true]); return }
        let dest = call.getString("dest") ?? ""
        let state = TripAttributes.ContentState(name: who, dest: dest, etaAt: call.getDouble("etaAt") ?? 0, distM: call.getDouble("distM") ?? -1,
                                                status: "moving", updatedAt: Date().timeIntervalSince1970)
        do {
            let activity = try Activity.request(attributes: TripAttributes(tripId: tripId, who: who, dest: dest),
                                                content: .init(state: state, staleDate: Date().addingTimeInterval(15 * 60)), pushType: .token)
            follow(activity)
            call.resolve(["started": true])
        } catch {
            call.resolve(["started": false, "error": error.localizedDescription])
        }
        #else
        call.resolve(["started": false])
        #endif
    }

    @objc func endTrip(_ call: CAPPluginCall) {
        #if canImport(ActivityKit)
        guard #available(iOS 16.2, *) else { call.resolve(); return }
        let tripId = call.getString("tripId")
        Task {
            for a in Activity<TripAttributes>.activities where tripId == nil || a.attributes.tripId == tripId {
                await a.end(nil, dismissalPolicy: .default)
            }
            call.resolve()
        }
        #else
        call.resolve()
        #endif
    }
}
