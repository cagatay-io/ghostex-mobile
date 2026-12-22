import Foundation
import UserNotifications

/// The notification permission as the app's JavaScript contract names it.
enum GhostexPushPermission {
  /// "granted" also for provisional and ephemeral authorization: iOS delivers the app's notifications then.
  static func state(_ status: UNAuthorizationStatus) -> String {
    switch status {
    case .authorized, .provisional, .ephemeral: return "granted"
    case .denied: return "denied"
    case .notDetermined: return "undetermined"
    @unknown default: return "undetermined"
    }
  }
}

/// Apple's push service a device token belongs to. A development-signed build carries its provisioning profile
/// with `aps-environment` "development"; App Store and TestFlight builds carry none and use production.
enum GhostexPushEnvironment: String {
  case sandbox
  case production

  /// Reads the embedded profile: file I/O, so callers run it once, off the JavaScript thread, and keep the result.
  static func resolve() -> GhostexPushEnvironment {
    #if targetEnvironment(simulator)
    return .sandbox
    #else
    guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision") else {
      return .production
    }
    do {
      return environment(ofProfile: try Data(contentsOf: url))
    } catch {
      logUnreadable()
      return .production
    }
    #endif
  }

  /// The profile is a signed container around a property list; the list is read as it stands in it. One the app cannot
  /// read is not a development one it could prove, so it counts as production, and `unreadable` says so.
  static func environment(
    ofProfile profile: Data,
    unreadable: () -> Void = logUnreadable
  ) -> GhostexPushEnvironment {
    guard
      let start = profile.range(of: Data("<?xml".utf8)),
      let end = profile.range(of: Data("</plist>".utf8), in: start.lowerBound..<profile.endIndex)
    else {
      unreadable()
      return .production
    }
    let plist: Any
    do {
      plist = try PropertyListSerialization.propertyList(
        from: profile.subdata(in: start.lowerBound..<end.upperBound), format: nil
      )
    } catch {
      unreadable()
      return .production
    }
    guard
      let entitlements = (plist as? [String: Any])?["Entitlements"] as? [String: Any]
    else {
      unreadable()
      return .production
    }
    return entitlements["aps-environment"] as? String == "development" ? .sandbox : .production
  }

  private static func logUnreadable() {
    NSLog("GhostexPush: the provisioning profile could not be read; notifications use Apple's production service")
  }
}
