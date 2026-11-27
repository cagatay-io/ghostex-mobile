import ExpoModulesCore
import UIKit
import UserNotifications

/// The app's side of notifications through Apple's push service, without Expo's push service: the device token and
/// its push environment, local notifications, the presentation of a notification while the app is in front, taps
/// (also the one that launched the app) and pushes iOS hands to the app in the background.
///
/// It takes the notification centre only when no other part of the app holds it: at launch it becomes the
/// `UNUserNotificationCenter` delegate only when the delegate is still free. While `expo-notifications` is installed,
/// its app delegate subscriber sets its own delegate when it is created, before any launch callback runs, so this
/// centre stays out: it neither presents, nor routes taps, nor holds a background push open, and a background push
/// completes at once for this centre. Two delegates would each see half of the calls.
///
/// Every callback reaches the JavaScript side through `GhostexPushModule`. What comes before the JavaScript side
/// listens is kept: taps until it takes them, background pushes until it takes them or their time runs out.
///
/// iOS calls the delegates on the main thread and the module's functions run on the JavaScript thread, so the state
/// is guarded by one lock, and no completion handler or event is called while it is held.
final class GhostexPushCentre: @unchecked Sendable {
  static let shared = GhostexPushCentre()

  /// How long a push in front waits for the app's answer before iOS shows it as it came.
  static let foregroundAnswerSeconds: TimeInterval = 3
  /// iOS ends a background run after about 30 seconds; the app's own handler gives up after 25.
  static let backgroundRunSeconds: TimeInterval = 28

  private let lock = NSLock()
  private let delegate = GhostexNotificationDelegate()
  /// Whether this centre is the notification centre's delegate (decided once, at launch).
  private var owns = false
  /// The latest device token iOS issued, hex; nil until one came.
  private var token: String?
  /// The module that forwards events to JavaScript; nil while no JavaScript runtime holds it.
  private weak var module: GhostexPushModule?
  /// Events that have a JavaScript listener now (`OnStartObserving` / `OnStopObserving`).
  private var observed: Set<String> = []
  private var pendingTaps: [[String: Any]] = []
  private var pendingBackground: [String: BackgroundPush] = [:]
  private var foregroundWaiters: [String: (UNNotificationPresentationOptions) -> Void] = [:]

  private struct BackgroundPush {
    let payload: [String: Any]
    let complete: (UIBackgroundFetchResult) -> Void
  }

  private func locked<T>(_ body: () -> T) -> T {
    lock.lock()
    defer { lock.unlock() }
    return body()
  }

  var ownsNotificationCentre: Bool { locked { owns } }
  var deviceToken: String? { locked { token } }

  /// Becomes the notification centre's delegate when no one holds it yet; at launch, on the main thread.
  func adoptNotificationCentreIfFree() {
    let center = UNUserNotificationCenter.current()
    let free = center.delegate == nil
    if free { center.delegate = delegate }
    locked { owns = free }
  }

  // MARK: The module

  func attach(_ module: GhostexPushModule) {
    locked { self.module = module }
  }

  /// The JavaScript side went away (a reload): pushes waiting in front are shown as they came.
  func detach() {
    let waiting = locked { () -> [String: (UNNotificationPresentationOptions) -> Void] in
      module = nil
      observed.removeAll()
      defer { foregroundWaiters.removeAll() }
      return foregroundWaiters
    }
    for answer in waiting.values { answer(GhostexPushRouting.presentationOptions(remote: true, taken: false)) }
  }

  func setObserved(_ event: String, _ on: Bool) {
    locked {
      if on { observed.insert(event) } else { observed.remove(event) }
    }
  }

  /// The module, when `event` has a listener.
  private func listener(for event: String) -> GhostexPushModule? {
    locked { observed.contains(event) ? module : nil }
  }

  // MARK: Device token

  func didRegister(deviceToken data: Data) {
    let hex = data.map { String(format: "%02x", $0) }.joined()
    locked { token = hex }
    listener(for: GhostexPushEvents.deviceToken)?.sendEvent(GhostexPushEvents.deviceToken, ["token": hex])
  }

  func didFailToRegister() {
    // iOS's own error text stays out of the app: it can name the network or the device.
    listener(for: GhostexPushEvents.registrationFailed)?.sendEvent(GhostexPushEvents.registrationFailed, [:])
  }

  // MARK: Taps

  /// A tap on a notification (not on one of its actions): its routing data goes to the app, or waits for it.
  func didTap(identifier: String, userInfo: [AnyHashable: Any]) {
    let tap: [String: Any] = ["identifier": identifier, "data": GhostexPushRouting.routingData(userInfo) ?? NSNull()]
    let module = locked { () -> GhostexPushModule? in
      if observed.contains(GhostexPushEvents.tap), let module { return module }
      pendingTaps.append(tap)
      return nil
    }
    module?.sendEvent(GhostexPushEvents.tap, tap)
  }

  /// The taps that came before the app listened (a cold start), oldest first; each is handed out once.
  func takePendingTaps() -> [[String: Any]] {
    locked {
      defer { pendingTaps.removeAll() }
      return pendingTaps
    }
  }

  // MARK: In front

  /// What iOS shows of a notification while the app is in front. A notification the app posted itself shows: the app
  /// decided to post it. A push goes to the app, which takes it (nothing shows) or leaves it to iOS; without an
  /// answer in time, or without a listener, it shows as it came.
  func presentation(for notification: UNNotification, answer: @escaping (UNNotificationPresentationOptions) -> Void) {
    let remote = notification.request.trigger is UNPushNotificationTrigger
    guard remote, let module = listener(for: GhostexPushEvents.foregroundPush) else {
      answer(GhostexPushRouting.presentationOptions(remote: remote, taken: false))
      return
    }
    let id = UUID().uuidString
    locked { foregroundWaiters[id] = answer }
    module.sendEvent(GhostexPushEvents.foregroundPush, [
      "id": id,
      "data": GhostexPushRouting.routingData(notification.request.content.userInfo) ?? NSNull(),
    ])
    DispatchQueue.main.asyncAfter(deadline: .now() + Self.foregroundAnswerSeconds) { [weak self] in
      self?.answerForegroundPush(id: id, taken: false)
    }
  }

  /// The app's answer for a push in front; only the first answer for it counts.
  func answerForegroundPush(id: String, taken: Bool) {
    let answer = locked { foregroundWaiters.removeValue(forKey: id) }
    answer?(GhostexPushRouting.presentationOptions(remote: true, taken: taken))
  }

  // MARK: Background

  /// A push with content-available. Not this centre's while another holds the notification centre: it completes at
  /// once, so it never delays the other's answer to iOS. Otherwise the app takes it now or when its JavaScript is
  /// up (a launch in the background); unanswered in time, iOS hears that the run failed.
  func backgroundPush(userInfo: [AnyHashable: Any], complete: @escaping (UIBackgroundFetchResult) -> Void) {
    let id = UUID().uuidString
    var payload = GhostexPushRouting.jsonObject(userInfo)
    payload["id"] = id
    let entry = BackgroundPush(payload: payload, complete: complete)
    let (owned, module) = locked { () -> (Bool, GhostexPushModule?) in
      guard owns else { return (false, nil) }
      pendingBackground[id] = entry
      return (true, observed.contains(GhostexPushEvents.backgroundPush) ? self.module : nil)
    }
    guard owned else {
      complete(.noData)
      return
    }
    module?.sendEvent(GhostexPushEvents.backgroundPush, payload)
    DispatchQueue.main.asyncAfter(deadline: .now() + Self.backgroundRunSeconds) { [weak self] in
      self?.completeBackgroundPush(id: id, result: .failed)
    }
  }

  /// The background pushes the app has not answered yet, for a JavaScript side that starts listening late.
  func pendingBackgroundPushes() -> [[String: Any]] {
    locked { pendingBackground.values.map(\.payload) }
  }

  /// The app's answer for a background push; only the first answer for it counts.
  func completeBackgroundPush(id: String, result: UIBackgroundFetchResult) {
    let entry = locked { pendingBackground.removeValue(forKey: id) }
    entry?.complete(result)
  }
}

/// The names of the events the module sends; declared in `GhostexPushModule`'s `Events` and typed in
/// `src/GhostexPush.ts`.
enum GhostexPushEvents {
  static let deviceToken = "onDeviceToken"
  static let registrationFailed = "onRegistrationFailed"
  static let tap = "onTap"
  static let foregroundPush = "onForegroundPush"
  static let backgroundPush = "onBackgroundPush"
  static let all = [deviceToken, registrationFailed, tap, foregroundPush, backgroundPush]
}

/// What a notification carries for its tap, read the same way for the app's own notifications and for pushes.
enum GhostexPushRouting {
  /// The routing identifiers under `data`: the app's own notifications carry them there, and so does a relay push,
  /// in the clear next to its encrypted text. The notification service extension changes only the title and body,
  /// so a tap routes whether or not it ran.
  static func routingData(_ userInfo: [AnyHashable: Any]) -> [String: Any]? {
    guard let data = userInfo["data"] as? [AnyHashable: Any] else { return nil }
    let routing = jsonObject(data)
    return routing.isEmpty ? nil : routing
  }

  /// The JSON-representable part of a dictionary with string keys: what can cross to JavaScript.
  static func jsonObject(_ dictionary: [AnyHashable: Any]) -> [String: Any] {
    var result: [String: Any] = [:]
    for (key, value) in dictionary {
      guard let key = key as? String, JSONSerialization.isValidJSONObject(["value": value]) else { continue }
      result[key] = value
    }
    return result
  }

  /// In front: the app's own notification shows as a banner and in the list, with its sound when it has one; a push
  /// the app took shows nothing; a push it did not take shows as it came.
  static func presentationOptions(remote: Bool, taken: Bool) -> UNNotificationPresentationOptions {
    if remote && taken { return [] }
    return [.banner, .list, .sound]
  }
}

/// The notification centre's delegate, set only by `adoptNotificationCentreIfFree`.
final class GhostexNotificationDelegate: NSObject, UNUserNotificationCenterDelegate {
  func userNotificationCenter(
    _ center: UNUserNotificationCenter,
    willPresent notification: UNNotification,
    withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
  ) {
    GhostexPushCentre.shared.presentation(for: notification, answer: completionHandler)
  }

  func userNotificationCenter(
    _ center: UNUserNotificationCenter,
    didReceive response: UNNotificationResponse,
    withCompletionHandler completionHandler: @escaping () -> Void
  ) {
    if response.actionIdentifier == UNNotificationDefaultActionIdentifier {
      let request = response.notification.request
      GhostexPushCentre.shared.didTap(identifier: request.identifier, userInfo: request.content.userInfo)
    }
    completionHandler()
  }
}

/// The app delegate's push callbacks, forwarded by Expo; a subscriber of its own beside the crash reports' one.
public class GhostexPushAppDelegate: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    GhostexPushCentre.shared.adoptNotificationCentreIfFree()
    return true
  }

  public func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
    GhostexPushCentre.shared.didRegister(deviceToken: deviceToken)
  }

  public func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
    GhostexPushCentre.shared.didFailToRegister()
  }

  public func application(
    _ application: UIApplication,
    didReceiveRemoteNotification userInfo: [AnyHashable: Any],
    fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void
  ) {
    GhostexPushCentre.shared.backgroundPush(userInfo: userInfo, complete: completionHandler)
  }
}
