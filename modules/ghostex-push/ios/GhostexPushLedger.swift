import Foundation

/// The outcome of a background push as the app reports it; `GhostexPushCentre` maps it to UIKit's fetch result.
enum GhostexFetchResult: String {
  case newData
  case noData
  case failed
}

/// What waits for the app's JavaScript side, bound to the JavaScript context (the module instance) it was handed to:
/// taps that came before any context listened, pushes in front waiting for an answer, and background pushes waiting
/// for their outcome, each with its deadline.
///
/// - A context counts only while it is the attached one: events, answers and detaching from an older context after a
///   reload has attached a newer one change nothing.
/// - Detaching the attached context answers what it was asked and can no longer answer: a push in front shows as it
///   came, a background push it took fails. A background push no context took yet waits for the next one, within
///   its deadline. Taps that came before any context listened stay buffered for the next one.
/// - Every answer, deadline and detach settles each item once and cancels its deadline.
///
/// Callbacks run outside the lock. Kept free of UIKit and Expo so it is tested on its own.
final class GhostexPushLedger: @unchecked Sendable {
  private let deadlineQueue: DispatchQueue
  private let foregroundSeconds: TimeInterval
  private let backgroundSeconds: TimeInterval
  private let lock = NSLock()

  private weak var context: AnyObject?
  private var observed: Set<String> = []
  private var pendingTaps: [[String: Any]] = []
  private var foreground: [String: Waiter<Bool>] = [:]
  private var background: [String: Background] = [:]

  private struct Waiter<Answer> {
    let answer: (Answer) -> Void
    let deadline: DispatchWorkItem
  }

  private struct Background {
    let payload: [String: Any]
    let waiter: Waiter<GhostexFetchResult>
    /// Handed to the attached context; only that context can take one, so detaching it fails all taken ones.
    var taken: Bool
  }

  init(deadlineQueue: DispatchQueue, foregroundSeconds: TimeInterval, backgroundSeconds: TimeInterval) {
    self.deadlineQueue = deadlineQueue
    self.foregroundSeconds = foregroundSeconds
    self.backgroundSeconds = backgroundSeconds
  }

  private func locked<T>(_ body: () -> T) -> T {
    lock.lock()
    defer { lock.unlock() }
    return body()
  }

  // MARK: Context

  func attach(_ context: AnyObject) {
    locked {
      self.context = context
      observed.removeAll()
    }
  }

  /// Ends `context`'s part; nothing happens when another context is attached by now.
  func detach(_ context: AnyObject) {
    let (answers, failures) = locked { () -> ([Waiter<Bool>], [Waiter<GhostexFetchResult>]) in
      guard self.context === context else { return ([], []) }
      self.context = nil
      observed.removeAll()
      let answers = Array(foreground.values)
      foreground.removeAll()
      var failures: [Waiter<GhostexFetchResult>] = []
      for (id, entry) in background where entry.taken {
        failures.append(entry.waiter)
        background.removeValue(forKey: id)
      }
      return (answers, failures)
    }
    for waiter in answers { settle(waiter, false) }
    for waiter in failures { settle(waiter, .failed) }
  }

  func setObserved(_ event: String, _ on: Bool, by context: AnyObject) {
    locked {
      guard self.context === context else { return }
      if on { observed.insert(event) } else { observed.remove(event) }
    }
  }

  /// The attached context when `event` has a listener there.
  func listener(for event: String) -> AnyObject? {
    locked { observed.contains(event) ? context : nil }
  }

  // MARK: Taps

  /// The context to hand the tap to now, or nil when it is kept for the next context that takes the pending taps.
  func tap(_ tap: [String: Any], event: String) -> AnyObject? {
    locked {
      if observed.contains(event), let context { return context }
      pendingTaps.append(tap)
      return nil
    }
  }

  func takePendingTaps() -> [[String: Any]] {
    locked {
      defer { pendingTaps.removeAll() }
      return pendingTaps
    }
  }

  // MARK: In front

  /// Registers a question for the context listening to `event` and returns its id and that context; nil when no
  /// context listens (the caller answers at once). Unanswered in time, it is answered `false`.
  func askForeground(event: String, answer: @escaping (Bool) -> Void) -> (id: String, context: AnyObject)? {
    let id = UUID().uuidString
    let deadline = DispatchWorkItem { [weak self] in self?.answerForeground(id: id, taken: false) }
    let asked = locked { () -> AnyObject? in
      guard observed.contains(event), let context else { return nil }
      foreground[id] = Waiter(answer: answer, deadline: deadline)
      return context
    }
    guard let asked else { return nil }
    deadlineQueue.asyncAfter(deadline: .now() + foregroundSeconds, execute: deadline)
    return (id, asked)
  }

  /// Only the first answer for `id` counts.
  func answerForeground(id: String, taken: Bool) {
    if let waiter = locked({ foreground.removeValue(forKey: id) }) { settle(waiter, taken) }
  }

  // MARK: Background

  /// Registers a background push and returns its payload with its `id` and the context listening to `event`, if any,
  /// which takes it now. Without an outcome in time, it fails.
  func backgroundPush(
    _ payload: [String: Any],
    event: String,
    complete: @escaping (GhostexFetchResult) -> Void
  ) -> (payload: [String: Any], context: AnyObject?) {
    let id = UUID().uuidString
    var withId = payload
    withId["id"] = id
    let deadline = DispatchWorkItem { [weak self] in self?.completeBackground(id: id, result: .failed) }
    let taker = locked { () -> AnyObject? in
      let taker = observed.contains(event) ? context : nil
      background[id] = Background(
        payload: withId,
        waiter: Waiter(answer: complete, deadline: deadline),
        taken: taker != nil
      )
      return taker
    }
    deadlineQueue.asyncAfter(deadline: .now() + backgroundSeconds, execute: deadline)
    return (withId, taker)
  }

  /// The background pushes no context took yet, now taken by `context` (when it is the attached one).
  func takePendingBackground(by context: AnyObject) -> [[String: Any]] {
    locked {
      guard self.context === context else { return [] }
      var payloads: [[String: Any]] = []
      for (id, var entry) in background where !entry.taken {
        entry.taken = true
        background[id] = entry
        payloads.append(entry.payload)
      }
      return payloads
    }
  }

  /// Only the first outcome for `id` counts.
  func completeBackground(id: String, result: GhostexFetchResult) {
    if let entry = locked({ background.removeValue(forKey: id) }) { settle(entry.waiter, result) }
  }

  private func settle<Answer>(_ waiter: Waiter<Answer>, _ answer: Answer) {
    waiter.deadline.cancel()
    waiter.answer(answer)
  }
}
