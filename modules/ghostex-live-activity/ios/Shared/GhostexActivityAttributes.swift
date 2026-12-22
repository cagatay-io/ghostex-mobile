import ActivityKit
import Foundation

/// The one Ghostex Live Activity. This file is compiled into the app (the Expo
/// module that starts and updates the activity) and into the widget extension (the views); ActivityKit matches
/// the two by this type.
///
/// The content state carries per row the agent, the project, the state, when that state began and the session's
/// identifiers, and no prompt, reply or title text.
/// The app builds it in `src/notifications/contentState.ts`; this side decodes it, fits it into ActivityKit's
/// 4 KB and renders it.
public struct GhostexActivityAttributes: ActivityAttributes {
  public typealias ContentState = GhostexActivityContent

  public init() {}
}

public struct GhostexActivityCounts: Codable, Hashable, Sendable {
  public var working: Int
  public var waiting: Int

  public init(working: Int, waiting: Int) {
    self.working = working
    self.waiting = waiting
  }
}

/// The session a row opens; identifiers only, never a name.
public struct GhostexActivityTarget: Codable, Hashable, Sendable {
  public var machineId: String
  public var sessionId: String

  public init(machineId: String, sessionId: String) {
    self.machineId = machineId
    self.sessionId = sessionId
  }

  /// Unreserved URL characters (RFC 3986); everything else in an id is percent-encoded, so `&`, `#`, `=`, `+`
  /// or `%` inside an id cannot change which session the link names.
  private static let unreserved = CharacterSet(
    charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")

  /// `ghostex://session?machineId=…&sessionId=…`, parsed by the app's `src/app/deepLinkHandler.ts`. None for a
  /// row of a computer the phone is not paired with (pushed by the computer it is connected to, with no id for
  /// it): a tap opens the app.
  public var deepLink: URL? {
    guard
      !machineId.isEmpty, !sessionId.isEmpty,
      let machine = machineId.addingPercentEncoding(withAllowedCharacters: Self.unreserved),
      let session = sessionId.addingPercentEncoding(withAllowedCharacters: Self.unreserved)
    else { return nil }
    return URL(string: "ghostex://session?machineId=\(machine)&sessionId=\(session)")
  }
}

public enum GhostexAgentState: String, Codable, Hashable, Sendable {
  case working
  case waiting
  case finished
}

public struct GhostexActivityRow: Codable, Hashable, Sendable {
  public var target: GhostexActivityTarget
  public var agentName: String
  /// Resolved artwork identity and RGB tint from the app's registry; never resolved from the display name here.
  public var agentIcon: String
  public var agentTint: UInt32
  public var project: String
  public var state: GhostexAgentState
  /// Working: when the current stint began (`workingStartedAt`); finished: when the stint that ended began
  /// (`attention.workingStartedAt`; the row shows `finishedAt` − `startedAt`); waiting: since the agent waits
  /// (`attention.enteredAt`). Required, so every row has its time.
  public var startedAt: Date
  /// When the turn ended. A row that has one but reads as another state than finished (its last message needs the user,
  /// or it failed) is in that state since then.
  public var finishedAt: Date?
  public var expiresAt: Date?
  /// True on a waiting row with a pending question: it says "has a question".
  public var hasQuestion: Bool?
  /// The computer the session runs on, by its name, only while the activity shows more than one computer.
  public var computer: String?
  /// The approved set's state (`approval`, `question`, `error`, `finished`, `waiting`, `working`), beside the three-valued `state`
  /// an older build decodes. Kept as text: a value this build does not know falls back to `state`, never fails the
  /// whole content.
  public var status: String?
  /// The request of an approval row, from the app's own approval data only; a computer's push never carries it.
  public var approval: GhostexActivityApproval?
  /// The row's computer has old data while another computer is current: shown at full contrast with "last known".
  public var lastKnown: Bool?
  /// The app's card for this approval offers only Terminal view, from the app's own approval data only; a computer's
  /// push never carries it.
  public var answerInTerminal: Bool?

  public init(
    target: GhostexActivityTarget, agentName: String, agentIcon: String, agentTint: UInt32,
    project: String, state: GhostexAgentState,
    startedAt: Date, finishedAt: Date? = nil, expiresAt: Date? = nil, hasQuestion: Bool? = nil,
    computer: String? = nil, status: String? = nil, approval: GhostexActivityApproval? = nil, lastKnown: Bool? = nil,
    answerInTerminal: Bool? = nil
  ) {
    self.target = target
    self.agentName = agentName
    self.agentIcon = agentIcon
    self.agentTint = agentTint
    self.project = project
    self.state = state
    self.startedAt = startedAt
    self.finishedAt = finishedAt
    self.expiresAt = expiresAt
    self.hasQuestion = hasQuestion
    self.computer = computer
    self.status = status
    self.approval = approval
    self.lastKnown = lastKnown
    self.answerInTerminal = answerInTerminal
  }

  private enum CodingKeys: String, CodingKey {
    case target, agentName, agentIcon, agentTint, project, state, startedAt, finishedAt, expiresAt, hasQuestion
    case computer, status, approval, lastKnown, answerInTerminal
  }

  public init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    target = try container.decode(GhostexActivityTarget.self, forKey: .target)
    agentName = try container.decode(String.self, forKey: .agentName)
    agentIcon = try container.decode(String.self, forKey: .agentIcon)
    agentTint = try container.decode(UInt32.self, forKey: .agentTint)
    project = try container.decode(String.self, forKey: .project)
    state = try container.decode(GhostexAgentState.self, forKey: .state)
    startedAt = try ActivityTime.decode(container, .startedAt)
    finishedAt = try ActivityTime.decodeIfPresent(container, .finishedAt)
    expiresAt = try ActivityTime.decodeIfPresent(container, .expiresAt)
    hasQuestion = try container.decodeIfPresent(Bool.self, forKey: .hasQuestion)
    computer = try container.decodeIfPresent(String.self, forKey: .computer).flatMap { $0.isEmpty ? nil : $0 }
    status = try container.decodeIfPresent(String.self, forKey: .status)
    approval = try container.decodeIfPresent(GhostexActivityApproval.self, forKey: .approval)
    lastKnown = try container.decodeIfPresent(Bool.self, forKey: .lastKnown)
    answerInTerminal = try container.decodeIfPresent(Bool.self, forKey: .answerInTerminal)
  }

  public func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(target, forKey: .target)
    try container.encode(agentName, forKey: .agentName)
    try container.encode(agentIcon, forKey: .agentIcon)
    try container.encode(agentTint, forKey: .agentTint)
    try container.encode(project, forKey: .project)
    try container.encode(state, forKey: .state)
    try container.encode(ActivityTime.text(startedAt), forKey: .startedAt)
    try container.encodeIfPresent(finishedAt.map(ActivityTime.text), forKey: .finishedAt)
    try container.encodeIfPresent(expiresAt.map(ActivityTime.text), forKey: .expiresAt)
    try container.encodeIfPresent(hasQuestion, forKey: .hasQuestion)
    try container.encodeIfPresent(computer, forKey: .computer)
    try container.encodeIfPresent(status, forKey: .status)
    try container.encodeIfPresent(approval, forKey: .approval)
    try container.encodeIfPresent(lastKnown, forKey: .lastKnown)
    try container.encodeIfPresent(answerInTerminal, forKey: .answerInTerminal)
  }

  /// Whether the row says "has a question" instead of "waiting".
  public var asksQuestion: Bool { state == .waiting && hasQuestion == true }

  /// A question row opens its question card through the app's existing `view=question` session link.
  public var deepLink: URL? {
    guard let session = target.deepLink else { return nil }
    guard asksQuestion else { return session }
    return URL(string: session.absoluteString + "&view=question")
  }
}

public struct GhostexActivityContent: Codable, Hashable, Sendable {
  /// The data time: when the oldest summary behind this content was read from its computer.
  public var updatedAt: Date
  /// Every working and waiting agent, also those without a row (finished excluded).
  public var counts: GhostexActivityCounts
  /// The rows: up to 24 from the app, in the set's order. A computer pushes its first four in `agents` and the next up
  /// to 20 in `moreAgents`, in upstream main's order; both are read here as one list, and the board sorts what it shows
  /// by the set (`GhostexBoard.ordered`).
  public var agents: [GhostexActivityRow]
  /// Agents that are not shown as a row. A computer's `moreCount` also counts its `moreAgents` rows (for phones that do
  /// not read them), so the decoder takes those out again.
  public var moreCount: Int
  /// Per state of the approved set (`approval`, `question`, `error`, `finished`, `waiting`, `working`), beside `counts`, which an
  /// older build reads. Absent from a computer that does not send it: then `counts` alone is shown.
  public var statusCounts: [String: Int]?
  /// The computers whose data is old while others are current: the footer names them.
  public var staleComputers: [GhostexActivityStaleComputer]?
  /// Where the pager stands; absent shows the first page. The app keeps it across its own updates only while nothing
  /// but times changed (`GhostexActivityWrites.content(_:keepingPlaceOf:)`); a computer's push carries none, and the
  /// `page` number an earlier version wrote is not read.
  public var place: GhostexActivityPlace?

  public init(
    updatedAt: Date, counts: GhostexActivityCounts, agents: [GhostexActivityRow], moreCount: Int,
    statusCounts: [String: Int]? = nil, staleComputers: [GhostexActivityStaleComputer]? = nil,
    place: GhostexActivityPlace? = nil
  ) {
    self.updatedAt = updatedAt
    self.counts = counts
    self.agents = agents
    self.moreCount = moreCount
    self.statusCounts = statusCounts
    self.staleComputers = staleComputers
    self.place = place
  }

  private enum CodingKeys: String, CodingKey {
    case updatedAt, counts, agents, moreAgents, moreCount, hiddenCount, statusCounts, staleComputers, place
  }

  /// Reads a computer's `moreAgents` (the rows after its first four) after `agents`, and hides only the candidates
  /// without any row: `hiddenCount`, which a computer sends where `moreAgents` holds rows its `moreCount` does not count,
  /// else `moreCount` minus those rows, never below 0. Without the keys everything reads as before. Writing puts every
  /// row into `agents` with the hidden count, the form the app's own content has.
  public init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    updatedAt = try ActivityTime.decode(container, .updatedAt)
    counts = try container.decode(GhostexActivityCounts.self, forKey: .counts)
    let more = try container.decodeIfPresent([GhostexActivityRow].self, forKey: .moreAgents) ?? []
    agents = try container.decode([GhostexActivityRow].self, forKey: .agents) + more
    let hidden = try container.decodeIfPresent(Int.self, forKey: .hiddenCount)
    moreCount = max(0, try hidden ?? (container.decodeIfPresent(Int.self, forKey: .moreCount) ?? 0) - more.count)
    statusCounts = try container.decodeIfPresent([String: Int].self, forKey: .statusCounts)
    staleComputers = try container.decodeIfPresent([GhostexActivityStaleComputer].self, forKey: .staleComputers)
    place = try container.decodeIfPresent(GhostexActivityPlace.self, forKey: .place)
  }

  public func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(ActivityTime.text(updatedAt), forKey: .updatedAt)
    try container.encode(counts, forKey: .counts)
    try container.encode(agents, forKey: .agents)
    try container.encode(moreCount, forKey: .moreCount)
    try container.encodeIfPresent(statusCounts, forKey: .statusCounts)
    try container.encodeIfPresent(staleComputers, forKey: .staleComputers)
    try container.encodeIfPresent(place, forKey: .place)
  }

  /// No agent works or waits: both counts are 0. Not "no rows": an approval wait is counted without a row, so
  /// rows can be missing while an agent waits.
  public var noAgentWorkingOrWaiting: Bool {
    counts.working == 0 && counts.waiting == 0
  }

  /// ActivityKit's limit for the static attributes plus the content state, in bytes (platform, 4 KB).
  public static let byteBudget = 4096

  /// The size ActivityKit's limit applies to: attributes plus content state, each encoded as JSON with the
  /// default strategies the content state is documented with, so escaping is counted.
  public static func encodedSize<Attributes: Encodable>(_ content: Self, with attributes: Attributes) throws -> Int {
    let encoder = JSONEncoder()
    return try encoder.encode(attributes).count + encoder.encode(content).count
  }

  /// This content within `budget`: rows are dropped from the end and counted in `moreCount` until attributes
  /// plus content fit. Measured with the widest place the pager can write, so a later page tap, which changes only
  /// `place`, never takes it past the budget. Throws only if even no rows do not fit.
  public func fitted<Attributes: Encodable>(with attributes: Attributes, budget: Int = byteBudget) throws -> Self {
    var content = self
    func size() throws -> Int {
      var widest = content
      widest.place = try content.widestPlace()
      return try Self.encodedSize(widest, with: attributes)
    }
    while try size() > budget {
      guard !content.agents.isEmpty else { throw ActivityContentTooLarge(budget: budget) }
      content.agents.removeLast()
      content.moreCount += 1
    }
    return content
  }

  /// The place that takes the most bytes among this content's approval cards, or a list page when it has none.
  private func widestPlace() throws -> GhostexActivityPlace {
    let encoder = JSONEncoder()
    var widest = GhostexActivityPlace(card: nil, index: Int.max)
    var most = 0
    for row in agents where row.approval != nil || row.answerInTerminal == true {
      let place = GhostexActivityPlace(
        card: .init(
          machineId: row.target.machineId, sessionId: row.target.sessionId, requestId: row.approval?.requestId,
          command: row.approval.map { _ in String(repeating: "0", count: GhostexActivityPlace.fingerprintLength) }),
        index: Int.max)
      let bytes = try encoder.encode(place).count
      if bytes > most { (widest, most) = (place, bytes) }
    }
    return widest
  }

  /// The same rows in the same order, with the same states, requests and marks, the same counts and the same computers
  /// with old data as `other`: only times differ (the data time, the rows' times, when old data was read) and the place.
  public func sameBoard(as other: Self) -> Bool {
    withoutTimes == other.withoutTimes
  }

  /// This content with every time and the place set to one value, so two contents compare by what they show.
  private var withoutTimes: Self {
    var content = self
    content.updatedAt = .distantPast
    content.place = nil
    content.agents = agents.map { row in
      var row = row
      row.startedAt = .distantPast
      row.finishedAt = nil
      row.expiresAt = nil
      return row
    }
    content.staleComputers = staleComputers?.map { GhostexActivityStaleComputer(name: $0.name, readAt: .distantPast) }
    return content
  }
}

// MARK: - Writes

/// A running activity as the app writes it: ActivityKit's `Activity` in the app (`GhostexLiveActivityModule`), a
/// stand-in in the tests.
public protocol GhostexActivityHandle: AnyObject {
  var id: String { get }
  /// The content state and stale date the activity shows now.
  var shown: (state: GhostexActivityContent, staleDate: Date?) { get }
  func show(_ state: GhostexActivityContent, staleDate: Date?) async
}

/// The one owner of every write to the app's Live Activity: the app's start, update and end and the pager's taps run
/// one after another in the order they arrive, each against what the activity shows when it runs, so no write puts
/// back a state read before an earlier write. After `close()` (the app module's `OnDestroy`) returns, no queued or
/// later write starts.
///
/// Every ActivityKit call a write makes goes through `callLocked` (synchronous calls) or `call` (asynchronous ones),
/// after the write has read what it needs and built the payload:
/// - A synchronous call (`Activity.request`) runs under the same lock `close()` takes, so the check and the call are
///   one step against it: once `close()` returns, no such call begins; one that began before waits `close()` out.
/// - An asynchronous call (`update`, `end`) is admitted only if the owner is open at its check, the last synchronous
///   step before the call with no suspension between them. That is admission before close, not more: the check and
///   the call's entry cannot share the lock (a lock cannot be held across the `await` that enters the call), so a
///   `close()` on another thread that lands between them returns while that call still begins. A call ActivityKit
///   already has cannot be withdrawn either.
public final class GhostexActivityWrites<Handle: GhostexActivityHandle> {
  private let lock = NSLock()
  /// The last write queued; each write starts once the one before it finished.
  private var tail: Task<Void, Never>?
  private var closed = false

  public init() {}

  /// Runs `write` after every earlier write; false, with nothing run, once the owner is closed.
  @discardableResult
  public func run(_ write: @escaping () async throws -> Void) async throws -> Bool {
    try await enqueue(write).value
  }

  /// A pager tap on the activity `activityID` (the one the tapped view draws): `place` on what that activity shows
  /// when this write runs, its latest content and stale date. Nothing when that activity is no longer running.
  /// The content is fitted into ActivityKit's 4 KB again: a computer's pushed content (its rows in `agents` and
  /// `moreAgents`) is written back with this side's encoding, which can be larger than the computer's own.
  public func show(_ place: GhostexActivityPlace, activityID: String, in activities: @escaping () -> [Handle]) {
    enqueue { [weak self] in
      guard let activity = activities().first(where: { $0.id == activityID }) else { return }
      let shown = activity.shown
      var state = shown.state
      state.place = place
      state = try state.fitted(with: GhostexActivityAttributes())
      await self?.call { await activity.show(state, staleDate: shown.staleDate) }
    }
  }

  /// Within a write: the asynchronous ActivityKit call `sdkCall`, admitted only while the owner is open; nil, with
  /// nothing called, once it is closed. Read and build everything the call needs before: between this check and the
  /// call's entry nothing suspends, but a `close()` on another thread can still land there (see the type's comment).
  @discardableResult
  public func call<Result>(_ sdkCall: () async throws -> Result) async rethrows -> Result? {
    guard isOpen else { return nil }
    return try await sdkCall()
  }

  /// Within a write: the synchronous ActivityKit call `sdkCall` under the lock `close()` takes, so it either begins
  /// before `close()` returns or not at all; nil, with nothing called, once the owner is closed.
  @discardableResult
  public func callLocked<Result>(_ sdkCall: () throws -> Result) rethrows -> Result? {
    lock.lock()
    defer { lock.unlock() }
    guard !closed else { return nil }
    return try sdkCall()
  }

  /// Stops the writes: nothing queued runs any more, nothing is queued later, no call is admitted any more. Waits for
  /// a synchronous call that already holds the lock (`callLocked`).
  public func close() {
    lock.lock()
    closed = true
    lock.unlock()
  }

  /// The app's content as a write puts it on `activity`, fitted into ActivityKit's 4 KB. The app's content names no
  /// place: it shows page 1 whenever its rows, their states or its counts differ from what that activity shows at that
  /// moment, as every computer's push does, so the most urgent come first after any change; the place shown stays only
  /// when nothing but times changed (`sameBoard`). A pager tap is a write of its own (`show(_:activityID:in:)`).
  ///
  /// CDXC:LiveActivity 2026-12-07 WHY: A page kept across a change would hide a session that just became the most
  /// urgent. So every change to rows, states or counts shows page 1, on the app's own updates and on a computer's push
  /// alike; a tap on ‹ › and a change of times alone do not.
  public static func content(_ state: GhostexActivityContent, keepingPlaceOf activity: Handle?) throws
    -> GhostexActivityContent
  {
    var state = try state.fitted(with: GhostexActivityAttributes())
    if state.place == nil, let shown = activity?.shown.state, state.sameBoard(as: shown) { state.place = shown.place }
    return state
  }

  @discardableResult
  private func enqueue(_ write: @escaping () async throws -> Void) -> Task<Bool, Error> {
    lock.lock()
    defer { lock.unlock() }
    let previous = tail
    let task = Task<Bool, Error> { [weak self] in
      await previous?.value
      guard let self, self.isOpen else { return false }
      try await write()
      return true
    }
    tail = Task { _ = await task.result }
    return task
  }

  private var isOpen: Bool {
    lock.lock()
    defer { lock.unlock() }
    return !closed
  }
}

/// The request an approval row answers (the widget snapshot's `GhostexApprovalRequest`, same keys).
public struct GhostexActivityApproval: Codable, Hashable, Sendable {
  public var requestId: String
  /// The app's command text; nil when the app does not have it (Approve/Deny pause).
  public var command: String?
  /// The command with its hidden characters written out, only where that differs from `command`.
  public var display: String?
  /// The app's card answers it with exact buttons; absent counts as false.
  public var answerable: Bool?

  public init(requestId: String, command: String?, display: String? = nil, answerable: Bool?) {
    self.requestId = requestId
    self.command = command
    self.display = display
    self.answerable = answerable
  }
}

/// Where the pager stands (`GhostexPlace` in `modules/ghostex-widgets/ios/Shared`, same keys): this pod does not know
/// that one, the extension compiles both.
public struct GhostexActivityPlace: Codable, Hashable, Sendable {
  public struct Card: Codable, Hashable, Sendable {
    public var machineId: String
    public var sessionId: String
    public var requestId: String?
    /// The command's SHA-256 in hex.
    public var command: String?

    public init(machineId: String, sessionId: String, requestId: String?, command: String?) {
      self.machineId = machineId
      self.sessionId = sessionId
      self.requestId = requestId
      self.command = command
    }
  }

  static let fingerprintLength = 64

  public var card: Card?
  public var index: Int?

  public init(card: Card?, index: Int?) {
    self.card = card
    self.index = index
  }
}

public struct GhostexActivityStaleComputer: Codable, Hashable, Sendable {
  public var name: String
  public var readAt: Date

  public init(name: String, readAt: Date) {
    self.name = name
    self.readAt = readAt
  }

  private enum CodingKeys: String, CodingKey { case name, readAt }

  public init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    name = try container.decode(String.self, forKey: .name)
    readAt = try ActivityTime.decode(container, .readAt)
  }

  public func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(name, forKey: .name)
    try container.encode(ActivityTime.text(readAt), forKey: .readAt)
  }
}

public struct ActivityContentTooLarge: Error, CustomStringConvertible {
  public let budget: Int
  public var description: String { "The Live Activity content does not fit \(budget) bytes even without rows" }
}

/// Times travel as ISO 8601 text; the app writes them with milliseconds (`toISOString`).
enum ActivityTime {
  // ISO8601DateFormatter is thread safe; one instance per format is shared.
  private static let withFraction: ISO8601DateFormatter = {
    let formatter = ISO8601DateFormatter()
    formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return formatter
  }()
  private static let withoutFraction = ISO8601DateFormatter()

  static func text(_ date: Date) -> String {
    withFraction.string(from: date)
  }

  /// A host may send whole seconds; both forms are read.
  static func parse(_ text: String) -> Date? {
    withFraction.date(from: text) ?? withoutFraction.date(from: text)
  }

  static func decode<Key: CodingKey>(_ container: KeyedDecodingContainer<Key>, _ key: Key) throws -> Date {
    let text = try container.decode(String.self, forKey: key)
    guard let date = parse(text) else {
      throw DecodingError.dataCorruptedError(forKey: key, in: container, debugDescription: "Not an ISO 8601 time: \(text)")
    }
    return date
  }

  static func decodeIfPresent<Key: CodingKey>(_ container: KeyedDecodingContainer<Key>, _ key: Key) throws -> Date? {
    guard container.contains(key) else { return nil }
    return try decode(container, key)
  }
}
