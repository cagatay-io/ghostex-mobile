import Foundation

/// The app's `GhostexAnswerTransport`: hands each answer to the app's JavaScript (`src/notifications/answerTransport.ts`,
/// through the module's `onAnswer` event) under a fresh id and waits for JavaScript to say whether gxserver took it
/// (`settle`). An answer counts as sent only on that word; a refusal, no word within `timeout`, or the module going away
/// (`close`) throws. Each wait ends exactly once, whichever comes first, and leaves no timer behind.
///
/// Compiled into the app only (the `GhostexWidgets` pod); the widget extension's file list (`plugins/withWidgets.js`)
/// leaves it out, since only the app's module creates one.
public actor GhostexAnswerRelay: GhostexAnswerTransport {
  public enum Failure: GhostexAnswerFailure, Equatable {
    /// JavaScript reported that the answer was not sent, with its reason (`NotSentReason` in `answerTransport.ts`).
    case notSent(String)
    /// No word from JavaScript in time.
    case timedOut
    /// The module went away while the answer waited.
    case closed
    /// The module had gone away before the answer was handed over.
    case notHandedOver

    public var outcome: GhostexAnswerOutcome {
      switch self {
      case .timedOut, .closed, .notSent("noReply"): return .noReply
      case .notSent("changed"): return .changed
      case .notSent, .notHandedOver: return .failed(String(describing: self))
      }
    }
  }

  /// Longer than the JavaScript side's wait for the chat's card and gxserver's reply (18 s), so its word comes first,
  /// and within iOS's limit for an App Intent (about 30 s) together with `GhostexAnswerEnvironment.coldStartWait`.
  public static let timeout: UInt64 = 20 * NSEC_PER_SEC

  private let emit: @Sendable (String, GhostexAnswer, String) async -> Void
  private let sleep: @Sendable (UInt64) async throws -> Void
  private let timeout: UInt64
  private var waiting: [String: (continuation: CheckedContinuation<Void, Error>, timer: Task<Void, Never>)] = [:]
  private var closed = false

  /// `emit` hands the id, the answer and the command it is for to JavaScript; `sleep` is the clock the timeout runs on.
  public init(
    timeout: UInt64 = GhostexAnswerRelay.timeout,
    sleep: @escaping @Sendable (UInt64) async throws -> Void = { try await Task.sleep(nanoseconds: $0) },
    emit: @escaping @Sendable (String, GhostexAnswer, String) async -> Void
  ) {
    self.timeout = timeout
    self.sleep = sleep
    self.emit = emit
  }

  /// The answers handed over and not yet settled.
  public var pendingCount: Int { waiting.count }

  public func send(_ answer: GhostexAnswer, command: String) async throws {
    if closed { throw Failure.notHandedOver }
    let id = UUID().uuidString
    try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
      let timer = Task { [weak self, sleep, timeout] in
        do {
          try await sleep(timeout)
        } catch {
          return
        }
        await self?.finish(id, .failure(Failure.timedOut))
      }
      waiting[id] = (continuation, timer)
      Task { [emit] in await emit(id, answer, command) }
    }
  }

  /// JavaScript's word on the answer `id`: sent, or not with its reason. A word for an answer no longer waiting is
  /// ignored.
  public func settle(id: String, sent: Bool, reason: String?) {
    finish(id, sent ? .success(()) : .failure(Failure.notSent(reason ?? "")))
  }

  /// Ends every waiting answer as not sent and takes no more; for the module's destroy.
  public func close() {
    closed = true
    for id in Array(waiting.keys) { finish(id, .failure(Failure.closed)) }
  }

  private func finish(_ id: String, _ result: Result<Void, Error>) {
    guard let entry = waiting.removeValue(forKey: id) else { return }
    entry.timer.cancel()
    entry.continuation.resume(with: result)
  }
}
