import ExpoModulesCore
import UIKit
import UserNotifications

/// JavaScript's door to the app's notifications through Apple's push service (`src/GhostexPush.ts`); the state and
/// the delegate live in `GhostexPushCentre`. No notification categories or actions here.
///
/// Each instance is one JavaScript context. What it took and did not answer (a push in front, a background push) is
/// answered when it goes away or a reload attaches a newer instance, and a replaced instance no longer counts
/// (`GhostexPushLedger`).
public final class GhostexPushModule: Module {
  /// Reads the provisioning profile once, off the JavaScript thread.
  static let environmentQueue = DispatchQueue(label: "io.ghostex.push-environment", qos: .utility)
  /// How the profile is read; the module's bridge test replaces it before the first call to count the reads.
  static var readEnvironment: () -> GhostexPushEnvironment = GhostexPushEnvironment.resolve
  private static let environment = readEnvironment()

  private var ledger: GhostexPushLedger { GhostexPushCentre.shared.ledger }

  public func definition() -> ModuleDefinition {
    Name("GhostexPush")

    Events(GhostexPushEvents.all)

    OnCreate {
      self.ledger.attach(self)
    }

    OnDestroy {
      self.ledger.detach(self)
    }

    // Which events have a JavaScript listener: an event without one is kept (taps, background pushes) or answered
    // natively (a push in front shows as it came).
    OnStartObserving(GhostexPushEvents.deviceToken) { self.observe(GhostexPushEvents.deviceToken, true) }
    OnStopObserving(GhostexPushEvents.deviceToken) { self.observe(GhostexPushEvents.deviceToken, false) }
    OnStartObserving(GhostexPushEvents.registrationFailed) { self.observe(GhostexPushEvents.registrationFailed, true) }
    OnStopObserving(GhostexPushEvents.registrationFailed) { self.observe(GhostexPushEvents.registrationFailed, false) }
    OnStartObserving(GhostexPushEvents.tap) { self.observe(GhostexPushEvents.tap, true) }
    OnStopObserving(GhostexPushEvents.tap) { self.observe(GhostexPushEvents.tap, false) }
    OnStartObserving(GhostexPushEvents.foregroundPush) { self.observe(GhostexPushEvents.foregroundPush, true) }
    OnStopObserving(GhostexPushEvents.foregroundPush) { self.observe(GhostexPushEvents.foregroundPush, false) }
    OnStartObserving(GhostexPushEvents.backgroundPush) { self.observe(GhostexPushEvents.backgroundPush, true) }
    OnStopObserving(GhostexPushEvents.backgroundPush) { self.observe(GhostexPushEvents.backgroundPush, false) }

    /// "granted" (also provisional and ephemeral), "denied" or "undetermined", without asking.
    AsyncFunction("permissionState") { () async -> String in
      GhostexPushPermission.state(await UNUserNotificationCenter.current().notificationSettings().authorizationStatus)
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
      return GhostexPushPermission.state(await UNUserNotificationCenter.current().notificationSettings().authorizationStatus)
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

    /// Apple's service the token belongs to: "sandbox" for development-signed builds, else "production". The first
    /// call reads the embedded provisioning profile on a queue of its own; later calls get the kept result.
    AsyncFunction("environment") { () -> String in
      Self.environment.rawValue
    }.runOnQueue(Self.environmentQueue)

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

    /// The taps that came before the app listened (the tap that launched it), each once; empty for a context a
    /// reload has replaced.
    Function("takePendingTaps") { () -> [[String: Any]] in
      self.ledger.takePendingTaps(by: self)
    }

    /// The app's answer to `onForegroundPush`: true when it takes the push (iOS shows nothing of it).
    Function("answerForegroundPush") { (id: String, taken: Bool) in
      self.ledger.answerForeground(id: id, taken: taken, by: self)
    }

    /// The background pushes no JavaScript context took yet, now this one's to answer.
    Function("pendingBackgroundPushes") { () -> [[String: Any]] in
      self.ledger.takePendingBackground(by: self)
    }

    /// The app's answer to `onBackgroundPush`: "newData", "noData" or "failed".
    Function("completeBackgroundPush") { (id: String, result: String) in
      self.ledger.completeBackground(id: id, result: GhostexFetchResult(rawValue: result) ?? .failed, by: self)
    }
  }

  private func observe(_ event: String, _ on: Bool) {
    ledger.setObserved(event, on, by: self)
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

final class PushPermissionException: Exception, @unchecked Sendable {
  override var code: String { "E_PUSH_PERMISSION" }
  override var reason: String { "iOS did not answer the notification permission request" }
}

final class PushNotPostedException: Exception, @unchecked Sendable {
  override var code: String { "E_PUSH_NOT_POSTED" }
  override var reason: String { "iOS did not take the notification" }
}
