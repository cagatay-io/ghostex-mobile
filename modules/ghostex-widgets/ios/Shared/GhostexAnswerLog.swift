import Foundation

/// What became of one tapped answer, as the Live Activity's content carries it (`GhostexActivityAnswer`, same keys). It
/// names the approval, never the command's text.
public struct GhostexAnswerEntry: Codable, Hashable, Sendable {
  public enum State: String, Codable, Hashable, Sendable {
    /// On its way; past `until` nobody learned what became of it.
    case sending
    /// The computer took it; the approval shows until the app's next data, or `until`.
    case sent
    case notSent
    /// Handed over, and no word from the computer: it may still count.
    case noReply
  }

  public var machineId: String
  public var sessionId: String
  public var requestId: String
  /// The answered command's `GhostexApprovalRequest.fingerprint`.
  public var command: String
  public var approve: Bool
  public var state: State
  /// When `sending` and `sent` end without a word, in seconds since 1970.
  public var until: Int

  public func isUnderWay(at now: Date) -> Bool {
    (state == .sending || state == .sent) && now.timeIntervalSince1970 < Double(until)
  }
}

/// The answers tapped on the widgets and the Live Activity since the app's process started. While one is under way for
/// an approval, no second one goes out for it: the shown content cannot tell, since a computer's push replaces it.
///
/// Every change is told to the app's Live Activity module, which writes it into the activity; the two pods do not know
/// each other, so it goes through `NotificationCenter`, as the pager's taps do.
@MainActor
public final class GhostexAnswerLog {
  /// Keep in step with `GhostexLiveActivityModule.swift`.
  public static let changed = Notification.Name("io.ghostex.liveActivity.answers")
  /// The module asks for the entries when it comes up: an answer that starts the app is logged before there is one.
  public static let asked = Notification.Name("io.ghostex.liveActivity.answersAsked")
  /// The entries as JSON (`[GhostexAnswerEntry]`).
  public static let entriesKey = "entries"

  /// Longer than an answer can take: `GhostexAnswerEnvironment.coldStartWait` and `GhostexAnswerRelay.timeout` (25 s).
  public static let limit: TimeInterval = 30

  public static let shared: GhostexAnswerLog = {
    let log = GhostexAnswerLog { entries in
      let text = String(decoding: try JSONEncoder().encode(entries), as: UTF8.self)
      NotificationCenter.default.post(name: changed, object: nil, userInfo: [entriesKey: text])
    }
    NotificationCenter.default.addObserver(forName: asked, object: nil, queue: nil) { _ in
      Task { @MainActor in log.publish() }
    }
    return log
  }()

  /// One tap; `card` is nil on a button an earlier version drew, which names no command and is not logged.
  public struct Tap {
    let card: GhostexCardKey?
    let number: Int
  }

  private var logged: [GhostexCardKey: (entry: GhostexAnswerEntry, tap: Int)] = [:]
  private var taps = 0
  private let tell: ([GhostexAnswerEntry]) throws -> Void

  public init(tell: @escaping ([GhostexAnswerEntry]) throws -> Void) {
    self.tell = tell
  }

  public var entries: [GhostexAnswerEntry] { logged.values.sorted { $0.tap < $1.tap }.map(\.entry) }

  /// Logs the tap as on its way; nil while an earlier answer to the same approval still is.
  public func begin(_ answer: GhostexAnswer, now: Date) -> Tap? {
    taps += 1
    guard let command = answer.command else { return Tap(card: nil, number: taps) }
    let card = GhostexCardKey(
      machineId: answer.machineId, sessionId: answer.sessionId, requestId: answer.requestId, command: command)
    if logged[card]?.entry.isUnderWay(at: now) == true { return nil }
    let entry = GhostexAnswerEntry(
      machineId: answer.machineId, sessionId: answer.sessionId, requestId: answer.requestId, command: command,
      approve: answer.decision == .approve, state: .sending,
      until: Int((now.timeIntervalSince1970 + Self.limit).rounded(.up)))
    logged[card] = (entry, taps)
    publish()
    return Tap(card: card, number: taps)
  }

  /// Logs what became of `tap`, unless a later tap took its place. `snapshot`: the app's data now. A request that asks
  /// another command now says there that the answer was not sent; one that is gone says nothing.
  public func settle(_ tap: Tap, _ outcome: GhostexAnswerOutcome, now: Date, snapshot: GhostexBoardSnapshot?) {
    guard let card = tap.card, let current = logged[card], current.tap == tap.number else { return }
    var entry = current.entry
    switch outcome {
    case .sent: entry.state = .sent
    case .noReply: entry.state = .noReply
    case .locked, .stale, .notAnswerable, .transportUnavailable, .failed: entry.state = .notSent
    case .gone, .changed, .underWay:
      logged[card] = nil
      let asked = snapshot?.approval(
        requestId: entry.requestId, machineId: entry.machineId, sessionId: entry.sessionId)?.approval?.fingerprint
      if outcome == .changed, let asked, asked != entry.command {
        var next = card
        next.command = asked
        if logged[next]?.entry.isUnderWay(at: now) != true {
          entry.command = asked
          entry.state = .notSent
          logged[next] = (entry, tap.number)
        }
      }
      publish()
      return
    }
    logged[card] = (entry, tap.number)
    publish()
  }

  /// Only what is shown hangs on it: a failure is logged and the answer goes out all the same.
  private func publish() {
    do {
      try tell(entries)
    } catch {
      NSLog("GhostexWidgets: the state of an answer could not be shown: %@", "\(error)")
    }
  }
}
