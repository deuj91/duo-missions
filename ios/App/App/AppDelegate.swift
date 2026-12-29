import UIKit
import UserNotifications
import Capacitor

class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        registerNotificationActions()
        return true
    }

    func application(
        _ application: UIApplication,
        configurationForConnecting connectingSceneSession: UISceneSession,
        options: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: nil, sessionRole: connectingSceneSession.role)
        configuration.delegateClass = SceneDelegate.self
        return configuration
    }

    /// The buttons under Balisou's notifications, on the iPhone and mirrored on the Apple Watch.
    /// The server sets aps.category (server/apns.js); client/src/native.js acts on the button tapped.
    private func registerNotificationActions() {
        let open: UNNotificationActionOptions = [.foreground]
        let cats: [UNNotificationCategory] = [
            UNNotificationCategory(identifier: "LOOVE_THINK", actions: [UNNotificationAction(identifier: "THINK_BACK", title: "Renvoyer 💓", options: open)], intentIdentifiers: []),
            UNNotificationCategory(identifier: "LOOVE_HOME", actions: [UNNotificationAction(identifier: "GO_HOME", title: "Oui, je rentre 🏠", options: open)], intentIdentifiers: []),
            UNNotificationCategory(identifier: "LOOVE_MISSION", actions: [UNNotificationAction(identifier: "OPEN", title: "Voir la mission", options: open)], intentIdentifiers: []),
            UNNotificationCategory(identifier: "LOOVE_VALIDATE", actions: [UNNotificationAction(identifier: "VALIDATE", title: "Valider ✓", options: [.foreground, .authenticationRequired])], intentIdentifiers: []),
            UNNotificationCategory(identifier: "LOOVE_MESSAGE", actions: [UNNotificationAction(identifier: "REPLY_HEART", title: "Répondre ❤️", options: open)], intentIdentifiers: []),
        ]
        UNUserNotificationCenter.current().setNotificationCategories(Set(cats))
    }

    // notifications: hand the APNs token to the push plugin (@capacitor/push-notifications)
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }

    func application(
        _ application: UIApplication,
        supportedInterfaceOrientationsFor window: UIWindow?
    ) -> UIInterfaceOrientationMask {
        ApplicationDelegateProxy.shared.application(application, supportedInterfaceOrientationsFor: window)
    }
}
