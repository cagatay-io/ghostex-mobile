import ExpoModulesCore
import UIKit
import UserNotifications

/// JavaScript's door to the app's notifications through Apple's push service (`src/GhostexPush.ts`); the state and
/// the delegate live in `GhostexPushCentre`. No notification categories or actions here.
public final class GhostexPushModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GhostexPush")

    Events(GhostexPushEvents.all)

    OnCreate {
      GhostexPushCentre.shared.attach(self)
    }

    OnDestroy {
      GhostexPushCentre.shared.detach()
    }

    // Which events have a JavaScript listener: an event without one is kept (taps, background pushes) or answered
    // natively (a push in front shows as it came).
    OnStartObserving(GhostexPushEvents.deviceToken) { Self.observe(GhostexPushEvents.deviceToken, true) }
    OnStopObserving(GhostexPushEvents.deviceToken) { Self.observe(GhostexPushEvents.deviceToken, false) }
    OnStartObserving(GhostexPushEvents.registrationFailed) { Self.observe(GhostexPushEvents.registrationFailed, true) }
    OnStopObserving(GhostexPushEvents.registrationFailed) { Self.observe(GhostexPushEvents.registrationFailed, false) }
    OnStartObserving(GhostexPushEvents.tap) { Self.observe(GhostexPushEvents.tap, true) }
    OnStopObserving(GhostexPushEvents.tap) { Self.observe(GhostexPushEvents.tap, false) }
    OnStartObserving(GhostexPushEvents.foregroundPush) { Self.observe(GhostexPushEvents.foregroundPush, true) }
    OnStopObserving(GhostexPushEvents.foregroundPush) { Self.observe(GhostexPushEvents.foregroundPush, false) }
    OnStartObserving(GhostexPushEvents.backgroundPush) { Self.observe(GhostexPushEvents.backgroundPush, true) }
    OnStopObserving(GhostexPushEvents.backgroundPush) { Self.observe(GhostexPushEvents.backgroundPush, false) }

    /// "granted" (also provisional and ephemeral), "denied" or "undetermined", without asking.
    AsyncFunction("permissionState") { () async -> String in
      await Self.permissionState()
    }

    /// Shows the system prompt when nobody answered yet, then returns the state.
    AsyncFunction("requestPermission") { () async throws -> String in
      do {
        // `providesAppNotificationSettings` keeps the app's own entry in iOS's notification settings.
        _ = try await UNUserNotificationCenter.current().requestAuthorization(
          options: [.alert, .sound, .providesAppNotificationSettings]
        )
      } catch {
        throw PushPermissionException()
      }
      return await Self.permissionState()
    }

    /// Asks iOS for the device token; it arrives as `onDeviceToken` (or `onRegistrationFailed`) and stays readable
    /// through `deviceToken`.
    AsyncFunction("registerForRemoteNotifications") {
      UIApplication.shared.registerForRemoteNotifications()
    }.runOnQueue(.main)

    /// The latest device token, hex, or null before iOS issued one.
    Function("deviceToken") { () -> String? in
      GhostexPushCentre.shared.deviceToken
    }

    /// Apple's service the token belongs to: "sandbox" for development-signed builds, else "production".
    Function("environment") { () -> String in
      GhostexPushEnvironment.current().rawValue
    }

    /// Whether this module, not another part of the app, receives the notification centre's calls.
    Function("ownsNotificationCentre") { () -> Bool in
      GhostexPushCentre.shared.ownsNotificationCentre
    }

    /// Posts a local notification now.
    AsyncFunction("post") { (request: PushPostRequest) async throws in
      let content = UNMutableNotificationContent()
      content.title = request.title
      content.body = request.body
      if request.sound { content.sound = .default }
      if let threadId = request.threadId { content.threadIdentifier = threadId }
      content.userInfo = ["data": request.data]
      do {
        try await UNUserNotificationCenter.current().add(
          UNNotificationRequest(identifier: request.identifier, content: content, trigger: nil)
        )
      } catch {
        throw PushNotPostedException()
      }
    }

    /// The taps that came before the app listened (the tap that launched it), each once.
    Function("takePendingTaps") { () -> [[String: Any]] in
      GhostexPushCentre.shared.takePendingTaps()
    }

    /// The app's answer to `onForegroundPush`: true when it takes the push (iOS shows nothing of it).
    Function("answerForegroundPush") { (id: String, taken: Bool) in
      GhostexPushCentre.shared.answerForegroundPush(id: id, taken: taken)
    }

    /// The background pushes still waiting for the app's answer.
    Function("pendingBackgroundPushes") { () -> [[String: Any]] in
      GhostexPushCentre.shared.pendingBackgroundPushes()
    }

    /// The app's answer to `onBackgroundPush`: "newData", "noData" or "failed".
    Function("completeBackgroundPush") { (id: String, result: String) in
      let fetchResult: UIBackgroundFetchResult
      switch result {
      case "newData": fetchResult = .newData
      case "noData": fetchResult = .noData
      default: fetchResult = .failed
      }
      GhostexPushCentre.shared.completeBackgroundPush(id: id, result: fetchResult)
    }
  }

  private static func observe(_ event: String, _ on: Bool) {
    GhostexPushCentre.shared.setObserved(event, on)
  }

  private static func permissionState() async -> String {
    switch await UNUserNotificationCenter.current().notificationSettings().authorizationStatus {
    case .authorized, .provisional, .ephemeral: return "granted"
    case .denied: return "denied"
    case .notDetermined: return "undetermined"
    @unknown default: return "undetermined"
    }
  }
}

/// A local notification as `src/notifications/notify.ts` builds it.
struct PushPostRequest: Record {
  @Field var identifier: String = ""
  @Field var title: String = ""
  @Field var body: String = ""
  @Field var sound: Bool = false
  @Field var threadId: String?
  /// The routing identifiers a tap needs; never shown.
  @Field var data: [String: Any] = [:]
}

/// Apple's push service a device token belongs to. A development-signed build carries its provisioning profile
/// with `aps-environment` "development"; App Store and TestFlight builds carry none and use production.
enum GhostexPushEnvironment: String {
  case sandbox
  case production

  static func current() -> GhostexPushEnvironment {
    #if targetEnvironment(simulator)
    return .sandbox
    #else
    guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision") else {
      return .production
    }
    do {
      return environment(ofProfile: try Data(contentsOf: url))
    } catch {
      // A profile the app cannot read is not a development one it could prove; App Store builds have none.
      return .production
    }
    #endif
  }

  /// The profile is a signed container around a property list; the list is read as it stands in it.
  static func environment(ofProfile profile: Data) -> GhostexPushEnvironment {
    guard
      let start = profile.range(of: Data("<?xml".utf8)),
      let end = profile.range(of: Data("</plist>".utf8), in: start.lowerBound..<profile.endIndex)
    else { return .production }
    let plist: Any
    do {
      plist = try PropertyListSerialization.propertyList(
        from: profile.subdata(in: start.lowerBound..<end.upperBound), format: nil
      )
    } catch {
      return .production
    }
    guard
      let entitlements = (plist as? [String: Any])?["Entitlements"] as? [String: Any]
    else { return .production }
    return entitlements["aps-environment"] as? String == "development" ? .sandbox : .production
  }
}

final class PushPermissionException: Exception, @unchecked Sendable {
  override var code: String { "E_PUSH_PERMISSION" }
  override var reason: String { "iOS did not answer the notification permission request" }
}

final class PushNotPostedException: Exception, @unchecked Sendable {
  override var code: String { "E_PUSH_NOT_POSTED" }
  override var reason: String { "iOS did not take the notification" }
}
