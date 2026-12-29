import UIKit
import Capacitor

/// The web view of the app, with Balisou's own native bridge registered.
class LooveBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(LooveNativePlugin())
    }
}
