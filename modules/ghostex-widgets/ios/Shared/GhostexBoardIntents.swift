import AppIntents
import Foundation
import WidgetKit

// Approve/Deny and the pager of the widgets and the Live Activity: an answer names exactly the
// shown request, never leaves a locked phone, pauses on old data and approves a long command only after its last part.
//
// Compiled into the app (`GhostexWidgets` pod) and the widget extension: the extension needs the types for
// `Button(intent:)`; the answer and the Live Activity pager are `LiveActivityIntent`s, which iOS runs in the app's
// process, where the app's link to its computers is. The answer goes through `GhostexAnswerTransport`, which the app's
// module registers (`GhostexAnswerRelay`); the intent may start the app, so it waits a bounded time for the module.

/// The answer to one request, naming exactly the request id the card showed.
public struct GhostexAnswer: Hashable, Sendable {
  public enum Decision: String, Hashable, Sendable { case approve, deny }

  public let requestId: String
  public let machineId: String
  public let sessionId: String
  public let decision: Decision

  public init(requestId: String, machineId: String, sessionId: String, decision: Decision) {
    self.requestId = requestId
    self.machineId = machineId
    self.sessionId = sessionId
    self.decision = decision
  }
}

/// How an answer reaches the computer. The app's module registers `GhostexAnswerRelay`.
public protocol GhostexAnswerTransport: Sendable {
  func send(_ answer: GhostexAnswer) async throws
}

/// What became of a tap on Approve or Deny.
public enum GhostexAnswerOutcome: Equatable, Sendable {
  case sent
  /// The phone is locked: nothing is sent; the card shows the unlock hint.
  case locked
  /// The request is no longer in the app's data (answered elsewhere, or gone): nothing is sent.
  case gone
  /// The data is old: Approve/Deny pause.
  case stale
  /// The app's card does not answer it with exact buttons, or the app has no text for it.
  case notAnswerable
  /// Approve before the last part of a long command was shown.
  case unreadParts
  /// No transport is registered in this build.
  case transportUnavailable
  case failed(String)
}

/// The rules every answer passes before anything is sent, independent of where it was tapped.
public enum GhostexAnswerCore {
  /// `snapshot`: the app's current data; `part`/`parts`: which part of the command the card showed.
  public static func answer(
    _ answer: GhostexAnswer, part: Int, parts: Int, now: Date, unlocked: Bool, snapshot: GhostexBoardSnapshot?,
    transport: GhostexAnswerTransport?
  ) async -> GhostexAnswerOutcome {
    guard unlocked else { return .locked }
    guard
      let snapshot,
      let session = snapshot.approval(
        requestId: answer.requestId, machineId: answer.machineId, sessionId: answer.sessionId),
      let request = session.approval
    else { return .gone }
    guard now < snapshot.staleAt, !session.lastKnown, snapshot.staleComputers.isEmpty else { return .stale }
    guard request.offersButtons else { return .notAnswerable }
    if answer.decision == .approve && part + 1 < parts { return .unreadParts }
    guard let transport else { return .transportUnavailable }
    do {
      try await transport.send(answer)
      return .sent
    } catch {
      return .failed(String(describing: error))
    }
  }

  /// An answer intent's run: waits up to `within` for the app's module to register the lock reader and the transport
  /// (an intent may start the app, and the module comes up with it), then reads the lock state and the app's data and
  /// passes the rules of `answer`. Nothing registered in time: the answer is not sent.
  @MainActor
  public static func answerWhenReady(
    _ answer: GhostexAnswer, part: Int, parts: Int, now: () -> Date, snapshot: () -> GhostexBoardSnapshot?,
    within: UInt64 = GhostexAnswerEnvironment.coldStartWait,
    sleep: @Sendable (UInt64) async throws -> Void = { try await Task.sleep(nanoseconds: $0) }
  ) async -> GhostexAnswerOutcome {
    guard let environment = await GhostexAnswerEnvironment.ready(within: within, sleep: sleep) else {
      return .failed("the app did not register its answer path in time")
    }
    return await self.answer(
      answer, part: part, parts: parts, now: now(), unlocked: environment.isDeviceUnlocked(), snapshot: snapshot(),
      transport: environment.transport)
  }
}

/// What the app registers at start (`GhostexWidgetsModule`): whether the device is unlocked, and the transport once
/// there is one.
/// Without a lock reader every answer counts as locked; without a transport nothing is sent.
@MainActor
public enum GhostexAnswerEnvironment {
  public static var isDeviceUnlocked: (@MainActor () -> Bool)?
  public static var transport: GhostexAnswerTransport?

  /// How long an answer intent waits for the app's module. An intent that starts the app runs while the app comes
  /// up; iOS gives an App Intent about 30 s, and the answer itself may take up to `GhostexAnswerRelay.timeout` (20 s)
  /// after this wait.
  public static let coldStartWait: UInt64 = 5 * NSEC_PER_SEC
  /// How often the wait looks again.
  static let readyPoll: UInt64 = 100 * NSEC_PER_MSEC

  /// The lock reader and the transport once both are registered, looking every `readyPoll` for up to `within`; nil
  /// when they are not registered by then.
  public static func ready(
    within: UInt64, sleep: @Sendable (UInt64) async throws -> Void
  ) async -> (isDeviceUnlocked: @MainActor () -> Bool, transport: GhostexAnswerTransport)? {
    var waited: UInt64 = 0
    while true {
      if let isDeviceUnlocked, let transport { return (isDeviceUnlocked, transport) }
      guard waited < within else { return nil }
      do {
        try await sleep(readyPoll)
      } catch {
        return nil
      }
      waited += readyPoll
    }
  }
}

/// The page each widget size shows, kept in the App Group (a file, like the snapshot) so a tap on ‹ or › survives the
/// widget's reload. Keyed by widget family; the Live Activity keeps its page in its content state instead.
public enum GhostexPagerStore {
  static let fileName = "widget-pager.json"

  private static func url() -> URL? {
    GhostexWidgetStore.snapshotURL()?.deletingLastPathComponent().appendingPathComponent(fileName, isDirectory: false)
  }

  public static func page(for family: String) -> Int {
    guard let url = url() else { return 0 }
    return max(0, stored(at: url)[family] ?? 0)
  }

  public static func set(_ page: Int, for family: String) throws {
    guard let url = url() else { throw GhostexIntentError.noAppGroup }
    var pages = stored(at: url)
    pages[family] = max(0, page)
    try JSONEncoder().encode(pages).write(to: url, options: .atomic)
  }

  /// The pages kept per family; none before the first tap wrote the file. A file that cannot be read or decoded also
  /// counts as none (every widget shows page 1 and the next tap writes the file anew), with a line in the log.
  private static func stored(at url: URL) -> [String: Int] {
    guard FileManager.default.fileExists(atPath: url.path) else { return [:] }
    do {
      return try JSONDecoder().decode([String: Int].self, from: Data(contentsOf: url))
    } catch {
      NSLog("GhostexWidgets: the widget pager file could not be read, page 1 is shown: %@", "\(error)")
      return [:]
    }
  }
}

public enum GhostexIntentError: Error, CustomLocalizedStringResourceConvertible {
  case noAppGroup
  case notSent(GhostexAnswerOutcome)

  public var localizedStringResource: LocalizedStringResource {
    switch self {
    case .noAppGroup: return "The widgets' shared storage is not available."
    case .notSent(.locked): return "Unlock your iPhone to answer."
    case .notSent(.gone): return "This request was already answered or is gone."
    case .notSent(.stale): return "Approvals are paused until Ghostex has current data."
    case .notSent(.notAnswerable): return "Answer this request in Ghostex."
    case .notSent(.unreadParts): return "Read the whole command before approving."
    case .notSent(.transportUnavailable): return "Answering from here is not available in this build."
    case .notSent: return "The answer did not reach the computer."
    }
  }
}

/// The Live Activity's pager: posted to the app's Live Activity module, which keeps the page in the content state of
/// exactly the activity the tapped view draws.
public enum GhostexActivityPaging {
  /// Keep in step with `GhostexLiveActivityModule.swift`.
  public static let notification = Notification.Name("io.ghostex.liveActivity.page")
  public static let pageKey = "page"
  public static let activityKey = "activityID"
}

@available(iOS 17.0, *)
public struct GhostexWidgetPageIntent: AppIntent {
  public static let title: LocalizedStringResource = "Show page"
  public static let isDiscoverable = false

  @Parameter(title: "Widget size") public var family: String
  @Parameter(title: "Page") public var page: Int

  public init() {}

  public init(family: String, page: Int) {
    self.family = family
    self.page = page
  }

  public func perform() async throws -> some IntentResult {
    try GhostexPagerStore.set(page, for: family)
    return .result()
  }
}

// `LiveActivityIntent` exists only on iOS; the rules above also build on macOS, where the answer path's tests run.
#if os(iOS)
@available(iOS 17.0, *)
public struct GhostexActivityPageIntent: LiveActivityIntent {
  public static let title: LocalizedStringResource = "Show page"
  public static let isDiscoverable = false

  @Parameter(title: "Activity") public var activityID: String
  @Parameter(title: "Page") public var page: Int

  public init() {}

  public init(activityID: String, page: Int) {
    self.activityID = activityID
    self.page = page
  }

  public func perform() async throws -> some IntentResult {
    NotificationCenter.default.post(
      name: GhostexActivityPaging.notification, object: nil,
      userInfo: [GhostexActivityPaging.activityKey: activityID, GhostexActivityPaging.pageKey: page])
    return .result()
  }
}

@available(iOS 17.0, *)
public struct GhostexAnswerIntent: LiveActivityIntent {
  public static let title: LocalizedStringResource = "Answer request"
  public static let isDiscoverable = false
  /// iOS asks to unlock before it runs the intent; the lock check in `GhostexAnswerCore` holds regardless.
  public static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

  @Parameter(title: "Request") public var requestId: String
  @Parameter(title: "Computer") public var machineId: String
  @Parameter(title: "Session") public var sessionId: String
  @Parameter(title: "Approve") public var approve: Bool
  @Parameter(title: "Part shown") public var part: Int
  @Parameter(title: "Parts") public var parts: Int

  public init() {}

  public init(request: GhostexApprovalRequest, session: GhostexBoardSession, approve: Bool, part: Int, parts: Int) {
    requestId = request.requestId
    machineId = session.machineId
    sessionId = session.sessionId
    self.approve = approve
    self.part = part
    self.parts = parts
  }

  public func perform() async throws -> some IntentResult {
    let outcome = await GhostexAnswerCore.answerWhenReady(
      GhostexAnswer(requestId: requestId, machineId: machineId, sessionId: sessionId, decision: approve ? .approve : .deny),
      part: part, parts: parts, now: Date.init,
      snapshot: {
        guard let url = GhostexWidgetStore.snapshotURL(), let data = FileManager.default.contents(atPath: url.path) else {
          return nil
        }
        return GhostexBoardSnapshot.read(data)
      })
    guard outcome == .sent else { throw GhostexIntentError.notSent(outcome) }
    WidgetCenter.shared.reloadTimelines(ofKind: GhostexWidgetStore.kind)
    return .result()
  }
}
#endif
