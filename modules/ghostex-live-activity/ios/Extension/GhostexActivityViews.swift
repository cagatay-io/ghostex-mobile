import SwiftUI
import WidgetKit

// The extension compiles `Shared/` into its own module; the Swift test package (`Package.swift`) has it as a
// separate module.
#if canImport(GhostexLiveActivityModel)
  import GhostexLiveActivityModel
#endif

// The Live Activity of the approved design: the Lock Screen card (364 / 371 / 338 × ≤ 160 pt),
// the expanded island (364 × ≤ 160 pt), compact (230 × 37), minimal (37), and while the island is limited in width the
// iPhone Duo block where it fits, else the filled 28 pt points (sizes of the Duo block are assumptions of the set until
// a device check). The same board, header, pager, rows and approval card as the widgets (`GhostexBoardParts.swift`).

// MARK: - Board from the content state

extension GhostexActivityContent {
  /// The board this content shows at `now`. Content from a computer or an older app has only the three-valued `state`
  /// and `counts`: its waiting rows read as waiting (or a question). A finished row, from a computer (no `status`) or
  /// from the app (`status` as the Sessions list shows it, waiting), reads as that status until its `expiresAt` (its 2
  /// minutes after the finish) and as idle at or after it, or without one, so it is no longer drawn on the Lock Screen
  /// or in the island. The header counts stay the content's: a computer's `counts` leave finished agents out; the app's
  /// `statusCounts` count a finished row by its status, so each finished row past its window is taken out of them
  /// again. `moreCount` (rows the producer cut for the 4 KB limit or could not give a row) stays on the board, so the
  /// last list page names them ("+N more"). The expiry applies only to finished rows the content carries: a finished
  /// agent the producer already cut into `moreCount`, or counted without a row, has no `expiresAt` here, so "+N more"
  /// and the app's counts keep it until new content arrives.
  func board(isStale: Bool, now: Date) -> GhostexBoard {
    var expiredCounted: [String: Int] = [:]
    let sessions = agents.map { row -> GhostexBoardSession in
      let sent = row.status.flatMap(GhostexSessionStatus.init(rawValue:))
      let status: GhostexSessionStatus
      if row.state == .finished, row.expiresAt.map({ now < $0 }) != true {
        status = .idle
        if let sent, sent != .idle { expiredCounted[sent.rawValue, default: 0] += 1 }
      } else {
        status = sent ?? {
          switch row.state {
          case .working: return .working
          case .waiting: return row.asksQuestion ? .question : .waiting
          case .finished: return .waiting
          }
        }()
      }
      let approval = row.approval.map {
        GhostexApprovalRequest(requestId: $0.requestId, command: $0.command, answerable: $0.answerable ?? false)
      }
      return GhostexBoardSession(
        machineId: row.target.machineId, sessionId: row.target.sessionId, name: row.agentName, icon: row.agentIcon,
        tint: row.agentTint, project: row.project, computer: row.computer, status: status, since: row.startedAt,
        lastKnown: row.lastKnown ?? false, approval: status == .approval ? approval : nil)
    }
    var counts: [GhostexSessionStatus: Int] = [:]
    if let statusCounts {
      for status in GhostexSessionStatus.urgencyOrder {
        counts[status] = max(0, (statusCounts[status.rawValue] ?? 0) - expiredCounted[status.rawValue, default: 0])
      }
    } else {
      counts[.working] = self.counts.working
      counts[.waiting] = self.counts.waiting
    }
    return GhostexBoard(
      sessions: sessions, counts: counts, dataTime: updatedAt, isStale: isStale,
      staleComputers: (staleComputers ?? []).map { GhostexStaleComputer(name: $0.name, readAt: $0.readAt) },
      moreCount: moreCount)
  }

  /// The board an activity's view draws: judged at the moment it is drawn (`Date()`), never at the content's data time,
  /// so a finished row whose 2 minutes ran out is not shown again as waiting when old content is drawn anew.
  func boardAtDrawing(isStale: Bool) -> GhostexBoard {
    board(isStale: isStale, now: Date())
  }
}

/// The time in a row: minutes in the state ("11m"), counting on by itself while the content is current (iOS 18) and
/// stopped at the data time once it is old; empty for a session without a time.
struct ElapsedText: View {
  let since: Date?
  /// The data time when the content is old; nil while it is current.
  let frozenAt: Date?
  let size: CGFloat
  let lineHeight: CGFloat
  let color: Color

  private static let minutes = Date.ComponentsFormatStyle(style: .narrow, fields: [.hour, .minute])

  var body: some View {
    Group {
      if let since {
        if let frozenAt {
          Text(BoardTime.elapsed(from: since, to: max(since, frozenAt)) ?? "")
        } else if #available(iOS 18.0, *) {
          Text(.dateRange(startingAt: since), format: Self.minutes)
        } else {
          Text(timerInterval: since...Date.distantFuture, countsDown: false)
        }
      } else {
        Text("")
      }
    }
    .font(.system(size: size))
    .monospacedDigit()
    .foregroundStyle(color)
    .lineLimit(1)
    .multilineTextAlignment(.trailing)
    .frame(height: lineHeight)
  }
}

/// The time text of a row on an activity surface: frozen at `frozenAt` (old content, and the geometry audit).
struct ActivityClock {
  let frozenAt: Date?

  func text(_ session: GhostexBoardSession, size: CGFloat, palette: BoardPalette) -> some View {
    ElapsedText(since: session.since, frozenAt: frozenAt, size: size, lineHeight: 13, color: palette.secondary)
  }
}

// MARK: - Lock Screen card

/// A Lock-Screen row (`.row.lk`): mark, name and (when both fit) project, state flush right, a 28 pt time column.
struct LockRow: View {
  struct Style {
    var height: CGFloat
    var mark: CGFloat
    var gap: CGFloat = 6
    var nameSize: CGFloat
    var nameLine: CGFloat
    var projectSize: CGFloat
    var projectLine: CGFloat
    var stateSize: CGFloat
    var stateLine: CGFloat
    var timeWidth: CGFloat = 28
    var rowWidth: Double = 336

    static let regular = Style(
      height: 26, mark: 18, nameSize: 14, nameLine: 18, projectSize: 12, projectLine: 16, stateSize: 12, stateLine: 15)
    static let compact = Style(
      height: 22, mark: 16, nameSize: 13, nameLine: 16, projectSize: 11.5, projectLine: 14, stateSize: 11.5, stateLine: 14)
    static let card = Style(
      height: 18, mark: 18, nameSize: 14, nameLine: 18, projectSize: 12, projectLine: 16, stateSize: 12, stateLine: 15)
    static let lower = Style(
      height: 18, mark: 18, gap: 5, nameSize: 13, nameLine: 16, projectSize: 12, projectLine: 16, stateSize: 11.5,
      stateLine: 14, timeWidth: 24)
    static let island = Style(
      height: 21, mark: 18, nameSize: 13.5, nameLine: 16, projectSize: 12, projectLine: 16, stateSize: 11.5, stateLine: 14)
    static let islandCard = Style(
      height: 18, mark: 18, nameSize: 13.5, nameLine: 16, projectSize: 12, projectLine: 16, stateSize: 11.5, stateLine: 14)
  }

  let session: GhostexBoardSession
  let style: Style
  let position: String?
  let clock: ActivityClock
  let palette: BoardPalette

  var body: some View {
    let extra = max(0, (position.map { GhostexHeaderFit.textWidth($0, size: 11.5, bold: true) } ?? 50) - 50)
    let project: String? = {
      if GhostexHeaderFit.lockProjectFits(
        name: session.name, project: session.whereText, status: session.status, extraRight: position == nil ? 0 : extra,
        rowWidth: style.rowWidth)
      {
        return session.whereText
      }
      // An old computer's row still says "last known" when its full project does not fit.
      if session.lastKnown, let computer = session.computer,
        GhostexHeaderFit.lockProjectFits(
          name: session.name, project: "\(computer) · last known", status: session.status,
          extraRight: position == nil ? 0 : extra, rowWidth: style.rowWidth)
      {
        return "\(computer) · last known"
      }
      return nil
    }()
    HStack(spacing: style.gap) {
      AgentMarkView(iconId: session.icon, tint: session.tint, size: style.mark, color: palette.markColor(tint: session.tint))
      HStack(alignment: .firstTextBaseline, spacing: 6) {
        BoardLine(session.name, size: style.nameSize, weight: .semibold, lineHeight: style.nameLine, color: palette.text)
          .layoutPriority(1)
          .gxTag("name")
        if let project {
          BoardLine(project, size: style.projectSize, lineHeight: style.projectLine, color: palette.secondary).gxTag("proj")
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      if let position {
        StateLabel(status: session.status, size: 11, lineHeight: 14, dot: 7, gap: 4, weight: .semibold, text: position,
          palette: palette)
      } else {
        StateLabel(status: session.status, size: style.stateSize, lineHeight: style.stateLine, dot: 7, gap: 4,
          dimmed: session.lastKnown, palette: palette)
      }
      // The set's time column (`.row.lk .time`: a fixed width, text-align end, no clipping): a time that fits stands
      // flush right in it; a longer one ("1h 2m") is drawn whole from the column's start and runs past its end.
      clock.text(session, size: 11, palette: palette)
        .fixedSize()
        .frame(minWidth: style.timeWidth, alignment: .trailing)
        .fixedSize()
        .frame(width: style.timeWidth, alignment: .leading)
        .gxTag("time")
    }
    .frame(height: style.height)
    .accessibilityElement(children: .combine)
    .gxTag("row")
    .modifier(SessionLink(session: session))
  }
}

/// The hairline footer of the Lock Screen and the expanded island (`.lfoot`): the unlock hint (a locked phone shows no
/// command and no buttons), "Updated … · Approvals paused" (old data pauses the buttons) or "Approvals paused" (a
/// request the app cannot answer here), and on the last list page "+N more" for the sessions the content carries no
/// row for (as the expanded island said before the set).
struct LockFooter: View {
  enum Kind { case unlock, updated(String) }

  let kind: Kind?
  var more: Int = 0
  /// Off where no row stands between the header's hairline and the footer (a list page that only names "+N more").
  var hairline = true
  let palette: BoardPalette
  var marginTop: CGFloat = 1
  var paddingTop: CGFloat = 2
  var inset: CGFloat = 0
  var textSize: CGFloat = 10.5

  /// The footer of a list page: old data first, then the unlock hint while answerable approvals wait on a locked
  /// phone, then "Approvals paused" without a data time while an approval shows whose request the app
  /// cannot answer here (a request known only from a push, without its text, or not answerable with exact buttons),
  /// then the unlock hint for approvals counted without a row. Without controls (iOS 16) nothing is offered, so
  /// nothing pauses and nothing asks to unlock; old data still says "Updated …". Nil when none applies.
  static func kind(board: GhostexBoard, locked: Bool, controls: Bool) -> Kind? {
    if let footer = BoardTime.staleFooter(board, controls: controls, compact: false) { return .updated(footer) }
    guard controls else { return nil }
    let approvals = board.counts[.approval, default: 0] > 0
    if locked && board.hasAnswerableApproval { return .unlock }
    if board.hasHeldApproval { return .updated("Approvals paused") }
    if locked && approvals { return .unlock }
    return nil
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      if hairline { palette.line.frame(height: 1) }
      HStack(spacing: 6) {
        Group {
          switch kind {
          case .unlock?:
            HStack(spacing: 4) {
              Image(systemName: "lock").font(.system(size: 9, weight: .medium)).frame(width: 10, height: 11).opacity(0.85)
                .accessibilityHidden(true)
              BoardLine("Unlock for approvals", size: 10.5, weight: .medium, lineHeight: 13, color: palette.secondary)
            }
            .foregroundStyle(palette.secondary)
          case .updated(let text)?:
            BoardLine(text, size: textSize, weight: textSize == 10.5 ? .medium : .regular, lineHeight: 13,
              color: palette.secondary)
          case nil:
            EmptyView()
          }
        }
        .gxTag("lfoot-hint")
        if more > 0 {
          Spacer(minLength: 0)
          BoardLine("+\(more) more", size: textSize, weight: .semibold, lineHeight: 13, color: palette.secondary)
            .fixedSize()
            .gxTag("lfoot-more")
        }
      }
      .padding(.top, paddingTop)
      .padding(.horizontal, inset)
      .frame(maxWidth: .infinity, minHeight: 16 - 1 - paddingTop, alignment: .leading)
    }
    .padding(.top, marginTop)
    .gxTag("lfoot")
  }
}

struct LockScreenBoard: View {
  let board: GhostexBoard
  let width: CGFloat
  let locked: Bool
  let page: Int
  let clock: ActivityClock
  let actions: BoardActions
  var palette: BoardPalette = .lockScreen

  private var commandWidth: CGFloat { width - 28 }

  var body: some View {
    let counts = board.countList
    let plan = GhostexBoardPlan(board: board, surface: .lock(locked: locked), page: page, controls: actions.controls) {
      command in
      Self.parts(command, width: commandWidth).count
    }
    let footer = LockFooter.kind(board: board, locked: locked, controls: plan.controls)
    let hasCards = plan.pages.contains { if case .approval = $0 { return true } else { return false } }
    VStack(alignment: .leading, spacing: 0) {
      HStack(spacing: 6) {
        GhostexLogo(size: 15)
        HeaderCounts(
          counts: counts, words: GhostexHeaderFit.wordsFit(counts, maxWidth: plan.hasPager ? 212 : 265, fontSize: 10.5),
          style: .lock, palette: palette)
        if plan.hasPager {
          PagerView(index: plan.index, count: plan.pages.count, style: .card, palette: palette, actions: actions)
        }
      }
      .frame(height: 19)
      .padding(.bottom, 4)
      .overlay(alignment: .bottom) { palette.line.frame(height: 1).offset(y: 1) }
      .padding(.bottom, 1)
      .gxTag("lhead")
      switch plan.page {
      case let .approval(session, _, _, part, _, preview, _):
        ApprovalCardBody(
          session: session, part: part, page: plan.page, width: commandWidth,
          row: .card, buttons: .regular, commandColor: palette.secondary,
          clock: clock, palette: palette, actions: actions)
        if let preview {
          VStack(spacing: 0) {
            palette.line.frame(height: 1)
            LockRow(session: preview, style: .lower, position: nil, clock: clock, palette: palette).padding(.top, 1)
          }
          .frame(height: 20, alignment: .top)
          .gxTag("ab-lower")
        }
      case let .rows(active, _):
        VStack(spacing: 0) {
          ForEach(Array(active.enumerated()), id: \.offset) { _, session in
            LockRow(session: session, style: hasCards ? .regular : .compact, position: nil, clock: clock, palette: palette)
          }
        }
        .gxTag("rows")
        if footer != nil || plan.moreCount > 0 {
          LockFooter(kind: footer, more: plan.moreCount, hairline: !active.isEmpty, palette: palette)
        }
      case .empty:
        if plan.moreCount > 0 {
          LockFooter(kind: footer, more: plan.moreCount, hairline: false, palette: palette)
        }
      }
    }
    .padding(.top, 8)
    .padding(.horizontal, 14)
    .padding(.bottom, 4)
    .frame(width: width, alignment: .topLeading)
    .foregroundStyle(palette.text)
    .environment(\.boardPageIndex, plan.index)
    .dynamicTypeSize(...DynamicTypeSize.xLarge)
    .gxTag("surface")
  }

  /// A command whose card would pass 160 pt shows lines 1–3 first, then the
  /// rest in parts of up to 4 lines, the most the ≤ 160 pt card holds; a command of up to 4 lines is one part.
  static func parts(_ command: String, width: CGFloat) -> [[String]] {
    CommandLayout.parts(command, size: 11, width: width, maxLines: 4, firstLines: 3)
  }
}

/// The open approval card (`.ab`) of the Lock Screen and the expanded islands.
struct ApprovalCardBody: View {
  let session: GhostexBoardSession
  let part: Int
  let page: GhostexBoardPage
  let width: CGFloat
  let row: LockRow.Style
  let buttons: CardButtons.Style
  let commandColor: Color
  let clock: ActivityClock
  let palette: BoardPalette
  let actions: BoardActions
  var topPadding: CGFloat = 0

  var body: some View {
    let parts = LockScreenBoard.parts(session.approval?.command ?? "", width: width)
    var commandPalette = palette
    commandPalette.secondary = commandColor
    return VStack(alignment: .leading, spacing: 0) {
      LockRow(session: session, style: row, position: page.positionLabel, clock: clock, palette: palette)
      CommandLines(lines: parts[min(part, parts.count - 1)], size: 11, lineHeight: 12.5, palette: commandPalette)
        .padding(.top, 1)
        // A locked phone shows no command text; the plan offers no card there, this keeps it out of redaction too.
        .privacySensitive()
      CardButtons(page: page, style: buttons, palette: palette, actions: actions)
    }
    .padding(.top, topPadding)
    .gxTag("ab")
  }
}

// MARK: - Expanded island

/// The expanded island's parts, so the system's regions and the audit's whole card are the same views.
struct ExpandedIsland {
  let board: GhostexBoard
  let page: Int
  let clock: ActivityClock
  let actions: BoardActions
  let duo: Bool
  /// 364 (regular, Duo folded) or 371 (Duo unfolded).
  var width: CGFloat = 364
  let palette: BoardPalette = .island

  var horizontalPadding: CGFloat { duo ? 16 : 20 }
  var contentWidth: CGFloat { width - 2 - 2 * horizontalPadding }

  var plan: GhostexBoardPlan {
    GhostexBoardPlan(board: board, surface: duo ? .duoExpanded : .expanded, page: page, controls: actions.controls) {
      command in
      LockScreenBoard.parts(command, width: contentWidth).count
    }
  }

  /// The counts sit beside the mark (`use_inline_counts`): at most two groups whose words fit 96 pt.
  var inlineCounts: Bool {
    let counts = board.countList
    if GhostexHeaderFit.wordsFit(counts, maxWidth: 96, fontSize: 10) && counts.count <= 2 { return true }
    if case .rows = plan.page, counts.count <= 2, board.active.count == 1, !plan.hasCards { return true }
    return false
  }

  @ViewBuilder
  var leading: some View {
    HStack(spacing: 5) {
      GhostexLogo(size: 15, radius: 3.5)
      if inlineCounts {
        HeaderCounts(
          counts: board.countList, words: GhostexHeaderFit.wordsFit(board.countList, maxWidth: 96, fontSize: 10),
          style: .island, palette: palette)
      }
    }
    .gxTag("di-exp-lead")
  }

  @ViewBuilder
  var trailing: some View {
    let plan = plan
    if plan.hasPager {
      PagerView(index: plan.index, count: plan.pages.count, style: .card, palette: palette, actions: actions)
    }
  }

  /// Below the camera row: the counts (when not beside the mark), the card or rows, the footer.
  @ViewBuilder
  var bottom: some View {
    let plan = plan
    VStack(alignment: .leading, spacing: 0) {
      if !inlineCounts {
        HeaderCounts(
          counts: board.countList, words: GhostexHeaderFit.wordsFit(board.countList, maxWidth: 330, fontSize: 10.5),
          style: .island, palette: palette)
          // `min-height: 16px` includes the 3 pt padding and the hairline (border-box).
          .frame(minHeight: 12)
          .padding(.bottom, 3)
          .overlay(alignment: .bottom) { palette.line.frame(height: 1).offset(y: 1) }
          .padding(.bottom, 1)
          .gxTag("di-exp-sub")
      }
      body(plan)
    }
    .environment(\.boardPageIndex, plan.index)
  }

  @ViewBuilder
  private func body(_ plan: GhostexBoardPlan) -> some View {
    switch plan.page {
    case .approval(let session, _, _, let part, _, _, _):
      ApprovalCardBody(
        session: session, part: part, page: plan.page, width: contentWidth,
        row: duo ? duoStyle(.islandCard) : .islandCard,
        buttons: .island, commandColor: duo ? palette.secondary : Color(hex: 0xB5B5B5), clock: clock, palette: palette,
        actions: actions, topPadding: 2)
    case .rows(let active, _):
      VStack(spacing: 0) {
        ForEach(Array(active.enumerated()), id: \.offset) { _, session in
          LockRow(
            session: session, style: duo ? duoStyle(Self.duoRow) : .island, position: nil, clock: clock,
            palette: palette)
        }
      }
      .gxTag("rows")
      footer(plan, hairline: !active.isEmpty)
    case .empty:
      if plan.moreCount > 0 { footer(plan, hairline: false) }
    }
  }

  /// The expanded island's footer (old data, "+N more" on its last page). The island draws no lock state of its own.
  @ViewBuilder
  private func footer(_ plan: GhostexBoardPlan, hairline: Bool) -> some View {
    let kind = LockFooter.kind(board: board, locked: false, controls: plan.controls)
    if kind != nil || plan.moreCount > 0 {
      LockFooter(
        kind: kind, more: plan.moreCount, hairline: hairline, palette: palette, marginTop: 2, paddingTop: 3,
        inset: duo ? 0 : 4, textSize: 11)
    }
  }

  static let duoRow = LockRow.Style(
    height: 22, mark: 18, nameSize: 13.5, nameLine: 16, projectSize: 12, projectLine: 16, stateSize: 11.5,
    stateLine: 14)

  /// A Duo row judged at the set's row width (`row_avail_w`: the island's width less 32 pt, 332 folded and 339
  /// unfolded), so whether its project fits follows the width the island has.
  private func duoStyle(_ style: LockRow.Style) -> LockRow.Style {
    var style = style
    style.rowWidth = Double(width) - 32
    return style
  }

  /// The whole card as the set draws it, for the geometry audit and the screenshots (the system draws the island's
  /// shape and places the regions on the device).
  var card: some View {
    VStack(alignment: .leading, spacing: 0) {
      if duo {
        HStack(spacing: 5) {
          GhostexLogo(size: 15, radius: 3.5)
          HeaderCounts(
            counts: board.countList,
            words: GhostexHeaderFit.wordsFit(board.countList, maxWidth: plan.hasPager ? 220 : 305, fontSize: 10.5),
            style: .island, palette: palette)
          trailing
        }
        // `min-height: 22px` includes the 3 pt padding and the hairline (border-box).
        .frame(minHeight: 18)
        .padding(.bottom, 3)
        .overlay(alignment: .bottom) { palette.line.frame(height: 1).offset(y: 1) }
        .padding(.bottom, 1)
        .gxTag("di-duo-exp-head")
        body(plan).environment(\.boardPageIndex, plan.index)
      } else {
        HStack(spacing: 6) {
          leading.frame(maxWidth: .infinity, alignment: .leading)
          Capsule().fill(Color(red: 7 / 255, green: 8 / 255, blue: 11 / 255)).frame(width: 106, height: 24)
            .gxTag("di-exp-cam")
          trailing.frame(maxWidth: .infinity, alignment: .trailing)
        }
        .frame(minHeight: 24)
        .padding(.bottom, 3)
        .overlay(alignment: .bottom) { if inlineCounts { palette.line.frame(height: 1).offset(y: 1) } }
        .padding(.bottom, inlineCounts ? 1 : 0)
        .gxTag("di-exp-top")
        bottom
      }
    }
    .padding(.vertical, 10)
    .padding(.horizontal, horizontalPadding)
    .padding(1)
    .frame(width: width, alignment: .topLeading)
    .background(RoundedRectangle(cornerRadius: duo ? 26 : 36, style: .continuous).fill(Color.black))
    .overlay(RoundedRectangle(cornerRadius: duo ? 26 : 36, style: .continuous).strokeBorder(.white.opacity(duo ? 0.12 : 0.10)))
    .foregroundStyle(palette.text)
    .gxTag("surface")
  }
}

extension GhostexBoardPlan {
  var hasCards: Bool { pages.contains { if case .approval = $0 { return true } else { return false } } }
}

// MARK: - Presentations

/// The Lock Screen card at the width the system gives it; on a locked phone no command text and no buttons.
///
/// The card wraps a command into explicit lines and parts, so it needs its width before it draws; the Lock Screen
/// gives no geometry to a static view without reading the whole height. So the card is laid out for each width of
/// the set (371, 364, 338 pt) and the widest that fits is shown, at the height its content needs; a wider card
/// draws the 371 pt layout centred.
struct LockScreenPresentation: View {
  let content: GhostexActivityContent
  let isStale: Bool
  /// The activity this card draws: its pager pages exactly this one.
  let activityID: String
  @Environment(\.redactionReasons) private var redaction

  static let widths: [CGFloat] = [371, 364, 338, 320]

  var body: some View {
    let board = content.boardAtDrawing(isStale: isStale)
    ViewThatFits(in: .horizontal) {
      ForEach(Self.widths, id: \.self) { width in
        LockScreenBoard(
          board: board, width: width, locked: redaction.contains(.privacy), page: content.page ?? 0,
          clock: ActivityClock(frozenAt: isStale ? content.updatedAt : nil), actions: .activity(id: activityID))
      }
    }
    .frame(maxWidth: .infinity)
  }
}

/// The Dynamic Island of one activity, as the extension's `ActivityConfiguration` builds it
/// (`GhostexLiveActivityWidget.swift` only hands over the context): every region draws the one board judged at the
/// moment of drawing, so old content drawn anew does not show a finished row whose 2 minutes ran out as waiting. Each
/// slot's view is one property (`expandedLeading` … `minimal`), and `dynamicIsland` hands exactly these to its slots,
/// so the views a test renders are the ones the system gets; which slot receives which view is not readable outside
/// WidgetKit.
struct ActivityIsland {
  let board: GhostexBoard
  private let expanded: ExpandedIsland

  init(content: GhostexActivityContent, isStale: Bool, activityID: String) {
    self.board = content.boardAtDrawing(isStale: isStale)
    expanded = ExpandedIsland(
      board: board, page: content.page ?? 0, clock: ActivityClock(frozenAt: isStale ? content.updatedAt : nil),
      actions: .activity(id: activityID), duo: false)
  }

  var expandedLeading: some View { expanded.leading }
  var expandedTrailing: some View { expanded.trailing }
  var expandedBottom: some View { expanded.bottom }

  var compactLeading: some View {
    IslandWidthReader { limited in
      if limited {
        LimitedWidthIsland(board: board, region: .leading)
      } else {
        CompactWing(counts: board.urgentCounts, leading: true)
      }
    }
  }

  var compactTrailing: some View {
    IslandWidthReader { limited in
      if limited {
        LimitedWidthIsland(board: board, region: .trailing)
      } else {
        CompactWing(counts: board.passiveCounts, leading: false)
      }
    }
  }

  var minimal: some View {
    IslandWidthReader { limited in
      if limited {
        LimitedWidthIsland(board: board, region: .minimal)
      } else {
        MinimalIsland(counts: board.countList)
      }
    }
  }

  var dynamicIsland: DynamicIsland {
    DynamicIsland {
      DynamicIslandExpandedRegion(.leading) { expandedLeading }
      DynamicIslandExpandedRegion(.trailing) { expandedTrailing }
      DynamicIslandExpandedRegion(.bottom) { expandedBottom }
    } compactLeading: {
      compactLeading
    } compactTrailing: {
      compactTrailing
    } minimal: {
      minimal
    }
    .keylineTint(BoardPalette.island.approval)
  }
}

/// Passes `isDynamicIslandLimitedInWidth` (iOS 27) to its content; false where the system has no such state.
struct IslandWidthReader<Content: View>: View {
  @ViewBuilder let content: (Bool) -> Content

  var body: some View {
    #if canImport(UIKit, _version: 9127.0.85)
      if #available(iOS 27.0, *) {
        LimitedWidthEnvironment(content: content)
      } else {
        content(false)
      }
    #else
      content(false)
    #endif
  }
}

#if canImport(UIKit, _version: 9127.0.85)
  @available(iOS 27.0, *)
  private struct LimitedWidthEnvironment<Content: View>: View {
    @Environment(\.isDynamicIslandLimitedInWidth) private var limited
    let content: (Bool) -> Content

    var body: some View {
      content(limited)
    }
  }
#endif

// MARK: - Compact, minimal, width-limited

/// One state count in the island (`.di-c`): dot and bold neutral number.
struct IslandChip: View {
  let status: GhostexSessionStatus
  let count: Int
  let size: CGFloat
  let lineHeight: CGFloat
  let dot: CGFloat
  let gap: CGFloat
  /// What VoiceOver reads; by default the count and its state's word.
  var label: String? = nil

  var body: some View {
    HStack(spacing: gap) {
      StatusDot(color: BoardPalette.island.dot(status), size: dot)
      // Proportional digits: the set's `.di-c { font: … }` shorthand resets its surface's tabular-nums.
      BoardLine("\(count)", size: size, weight: .bold, lineHeight: lineHeight, color: Color(hex: 0xFAFAFA), tabular: false)
        .fixedSize()
        .gxTag("di-n")
    }
    .fixedSize()
    .gxTag("di-c")
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(label ?? "\(count) \(status.word)"))
  }
}

/// Status dots under the most urgent count where a circle has no room for every number (`.di-subdots`).
struct IslandSubdots: View {
  let statuses: [GhostexSessionStatus]
  var size: CGFloat = 4

  var body: some View {
    HStack(spacing: 2) {
      ForEach(Array(statuses.prefix(4).enumerated()), id: \.offset) { _, status in
        StatusDot(color: BoardPalette.island.dot(status), size: size)
      }
    }
    .accessibilityHidden(true)
    .gxTag("di-subdots")
  }
}

/// One wing of the compact island (52 × 31): the urgent groups on the leading wing, waiting and working on the
/// trailing one; three or more groups wrap as Layout A (2 + 1, centred). No group: the Ghostex mark.
struct CompactWing: View {
  let counts: [(status: GhostexSessionStatus, count: Int)]
  let leading: Bool

  var body: some View {
    Group {
      if counts.isEmpty {
        GhostexLogo(size: 14, radius: 3.5)
      } else if counts.count >= 3 {
        VStack(spacing: 1.5) {
          chips(Array(counts.prefix(2)))
          chips(Array(counts.dropFirst(2)))
        }
      } else {
        chips(counts)
      }
    }
    .frame(width: 52, height: 31, alignment: counts.count >= 3 ? .center : (leading ? .leading : .trailing))
    .gxTag("di-wing")
  }

  private func chips(_ items: [(status: GhostexSessionStatus, count: Int)]) -> some View {
    HStack(spacing: counts.count >= 3 ? 3 : 4) {
      ForEach(Array(items.enumerated()), id: \.offset) { _, item in
        IslandChip(status: item.status, count: item.count, size: 9.5, lineHeight: 11, dot: 5, gap: 1.5)
      }
    }
  }
}

/// The minimal island (37 pt circle): one group, two stacked, three or four in a 2 × 2 grid, five as the top count
/// with four status dots (`.g1`, `.g2`, `.g4`, `.g5`).
struct MinimalIsland: View {
  let counts: [(status: GhostexSessionStatus, count: Int)]

  var body: some View {
    Group {
      switch counts.count {
      case 0:
        GhostexLogo(size: 14, radius: 3.5)
      case 1:
        IslandChip(status: counts[0].status, count: counts[0].count, size: 11.5, lineHeight: 13, dot: 6, gap: 2.5)
      case 2:
        VStack(spacing: 1) {
          ForEach(Array(counts.enumerated()), id: \.offset) { _, item in
            IslandChip(status: item.status, count: item.count, size: 10, lineHeight: 11.5, dot: 5, gap: 2)
          }
        }
      case 3, 4:
        VStack(spacing: 1) {
          HStack(spacing: 2) { chips(Array(counts.prefix(2))) }
          HStack(spacing: 2) { chips(Array(counts.dropFirst(2))) }
        }
      default:
        VStack(spacing: 2) {
          IslandChip(status: counts[0].status, count: counts[0].count, size: 10, lineHeight: 11, dot: 5, gap: 2)
          IslandSubdots(statuses: counts.dropFirst().map(\.status))
        }
      }
    }
    .frame(width: 31, height: 31)
    .gxTag("di-minimal")
  }

  @ViewBuilder
  private func chips(_ items: [(status: GhostexSessionStatus, count: Int)]) -> some View {
    ForEach(Array(items.enumerated()), id: \.offset) { _, item in
      IslandChip(status: item.status, count: item.count, size: 7.5, lineHeight: 8.5, dot: 4, gap: 1)
    }
  }
}

/// A 28 pt circle of the width-limited island (drawn with its grey guide line); the Ghostex mark when it has no
/// group. A place of the island (`side`) holds at most two colour groups, stacked, every number at the island's one
/// size; a group from 1000 on shows only its dot. The minimal circle holds one or two counts, or the top count with
/// status dots for three or more.
struct LimitedCircle: View {
  enum Form { case side, minimal }
  let groups: [IslandGroup]
  let form: Form
  /// The side's number size, the same for every number of the island (`GhostexBoard.limitedPlaces`).
  var numberSize: CGFloat = 8.5

  var body: some View {
    Group {
      if groups.isEmpty {
        GhostexLogo(size: 13, radius: 3)
      } else if form == .side {
        VStack(spacing: 0.5) {
          ForEach(Array(groups.enumerated()), id: \.offset) { _, group in side(group) }
        }
      } else if groups.count == 1 {
        IslandChip(status: groups[0].status, count: groups[0].count, size: 10.5, lineHeight: 12, dot: 5, gap: 1.5)
      } else if groups.count == 2 {
        VStack(spacing: 0.5) {
          ForEach(Array(groups.enumerated()), id: \.offset) { _, group in
            IslandChip(status: group.status, count: group.count, size: 8.5, lineHeight: 9.5, dot: 4, gap: 1.5)
          }
        }
      } else {
        VStack(spacing: 1.5) {
          IslandChip(status: groups[0].status, count: groups[0].count, size: 9.5, lineHeight: 10, dot: 4.5, gap: 1.5)
          IslandSubdots(statuses: groups.dropFirst().map(\.status))
        }
      }
    }
    .frame(width: 28, height: 28)
    .background(Circle().fill(form == .side ? Color(red: 14 / 255, green: 16 / 255, blue: 20 / 255) : .black))
    .overlay(Circle().strokeBorder(.white.opacity(0.16), lineWidth: 1))
    .gxTag("di-circle")
  }

  /// One group of a place: its dot and number, or from 1000 on its dot alone (no number of any length fits there).
  @ViewBuilder
  private func side(_ group: IslandGroup) -> some View {
    if group.count >= 1000 {
      IslandSubdots(statuses: [group.status])
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(group.label))
    } else {
      IslandChip(
        status: group.status, count: group.count, size: numberSize, lineHeight: numberSize * 9.5 / 8.5, dot: 4,
        gap: 1.5, label: group.label)
    }
  }
}

// MARK: - Width-limited island: the iPhone Duo block where it fits, else the 28 pt points

/// The island while iOS reports it limited in width (`isDynamicIslandLimitedInWidth`: the iPhone Duo's vertical island,
/// and a regular iPhone in landscape or beside a second activity; iOS tells them apart by no value, so both draw the
/// same). Leading and minimal draw the set's Duo block, every count in one block, where a concrete proposal holds it
/// (chosen only by the size iOS proposes; a proposal without a concrete, finite width or height gives no proof that a
/// block fits). Otherwise the two places hold the colour groups by rank (`limitedPlaces`): the leading place the most
/// urgent, the trailing place the next, at most two in each, red the sum of approvals and errors; with one group the
/// trailing place draws nothing (an empty view, which the system hides), with none both draw the Ghostex mark. The
/// minimal circle keeps every count.
struct LimitedWidthIsland: View {
  enum Region { case leading, trailing, minimal }
  let board: GhostexBoard
  let region: Region

  var body: some View {
    switch region {
    case .trailing:
      let places = board.limitedPlaces
      if places.second.isEmpty && !places.first.isEmpty {
        EmptyView()
      } else {
        LimitedCircle(groups: places.second, form: .side, numberSize: places.numberSize)
      }
    case .leading, .minimal:
      let counts = board.countList
      ConcreteProposal {
        ViewThatFits(in: [.horizontal, .vertical]) {
          ForEach(DuoBlock.candidates.indices, id: \.self) { index in
            DuoBlock(counts: counts, form: DuoBlock.candidates[index].form, size: DuoBlock.candidates[index].size)
          }
          if region == .leading {
            let places = board.limitedPlaces
            LimitedCircle(groups: places.first, form: .side, numberSize: places.numberSize)
          } else {
            LimitedCircle(groups: counts.map { IslandGroup(status: $0.status, count: $0.count) }, form: .minimal)
          }
        }
      }
    }
  }
}

/// Hands its content the proposal with every unspecified or non-finite axis as zero: `ViewThatFits` would otherwise
/// take its first candidate for an unspecified proposal, where nothing shows that it fits, and an infinite axis
/// (`.infinity`, SwiftUI's maximum-size query) holds every candidate without being room the region has; at zero none
/// fits, so the last one (the points) is drawn.
private struct ConcreteProposal: Layout {
  private func concrete(_ proposal: ProposedViewSize) -> ProposedViewSize {
    func axis(_ value: CGFloat?) -> CGFloat { value.flatMap { $0.isFinite ? $0 : nil } ?? 0 }
    return ProposedViewSize(width: axis(proposal.width), height: axis(proposal.height))
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    subviews.first?.sizeThatFits(concrete(proposal)) ?? .zero
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    subviews.first?.place(
      at: CGPoint(x: bounds.midX, y: bounds.midY), anchor: .center, proposal: ProposedViewSize(bounds.size))
  }
}

/// A Duo block at the size the set draws it, which is also the size it is chosen by: portrait 42 pt wide for one or
/// two groups and 56 pt for more (the set's unfolded Duo: 44 / 60), landscape 36 pt (38), as tall as the set's line
/// heights and room above and below make it. The size variants name the set's screens; which one is drawn follows
/// only the proposal.
struct DuoBlock: View {
  enum Form { case portrait, landscape }
  enum Size { case unfolded, folded }
  let counts: [(status: GhostexSessionStatus, count: Int)]
  let form: Form
  let size: Size

  /// In the order they are tried: the larger first, portrait before landscape.
  static let candidates: [(form: Form, size: Size)] = [
    (.portrait, .unfolded), (.portrait, .folded), (.landscape, .unfolded), (.landscape, .folded),
  ]

  var width: CGFloat {
    switch form {
    case .portrait: return counts.count >= 3 ? (size == .unfolded ? 60 : 56) : (size == .unfolded ? 44 : 42)
    case .landscape: return size == .unfolded ? 38 : 36
    }
  }

  /// The set's height, from its line heights without pixel rounding: portrait rows of 11 pt, 3 pt apart, the mark
  /// 13 pt; landscape lines of 9.5 pt, 2.5 pt apart, the mark 12 pt; 10 pt room above and below (11 pt in the unfolded
  /// portrait). Drawn lines round up to whole pixels, so the content may pass it by a sixth of a point per line.
  var height: CGFloat {
    let groups = counts.count
    switch form {
    case .portrait:
      let rows = groups <= 2 ? groups : (groups + 1) / 2
      let content = groups <= 1 ? 13 + CGFloat(groups) * (3 + 11) : CGFloat(rows) * 11 + CGFloat(rows - 1) * 3
      return content + 2 * (size == .unfolded ? 11 : 10)
    case .landscape:
      let lines = CGFloat(groups) * 9.5 + CGFloat(max(0, groups - 1)) * 2.5
      return (groups <= 1 ? 12 + (groups == 1 ? 2.5 + lines : 0) : lines) + 2 * 10
    }
  }

  var body: some View {
    Group {
      switch form {
      case .portrait: DuoPortraitBlock(counts: counts)
      case .landscape: DuoLandscapeBlock(counts: counts)
      }
    }
    .frame(width: width, height: height)
    .gxTag("di-duo-block")
  }
}

/// The Duo's vertical island in portrait: one block, no inner circles, no divider; 1–2 groups stacked (one group with
/// the mark above it, no group the mark alone), three as Layout A, four as 2 × 2, five as 2 + 2 + 1.
struct DuoPortraitBlock: View {
  let counts: [(status: GhostexSessionStatus, count: Int)]

  var body: some View {
    VStack(spacing: 3) {
      if counts.count <= 1 {
        GhostexLogo(size: 13, radius: 3)
        if let only = counts.first { chip(only) }
      } else if counts.count == 2 {
        ForEach(Array(counts.enumerated()), id: \.offset) { _, item in chip(item) }
      } else {
        ForEach(Array(stride(from: 0, to: counts.count, by: 2)), id: \.self) { start in
          HStack(spacing: 4) {
            ForEach(Array(counts[start..<min(start + 2, counts.count)].enumerated()), id: \.offset) { _, item in chip(item) }
          }
          .gxTag("di-row")
        }
      }
    }
    .gxTag("di-duo-u")
  }

  private func chip(_ item: (status: GhostexSessionStatus, count: Int)) -> some View {
    IslandChip(status: item.status, count: item.count, size: 9.5, lineHeight: 11, dot: 5, gap: 1.5)
  }
}

/// The Duo's vertical island in landscape: one narrow block, every group in one column (8.5 pt); the mark above one
/// group, or alone without any.
struct DuoLandscapeBlock: View {
  let counts: [(status: GhostexSessionStatus, count: Int)]

  var body: some View {
    VStack(spacing: 2.5) {
      if counts.count <= 1 { GhostexLogo(size: 12, radius: 3) }
      ForEach(Array(counts.enumerated()), id: \.offset) { _, item in
        IslandChip(status: item.status, count: item.count, size: 8.5, lineHeight: 9.5, dot: 4, gap: 1.5)
      }
    }
    .gxTag("di-duo-u")
  }
}

/// A colour group of the width-limited island: one dot colour and the number of sessions it stands for.
struct IslandGroup {
  let status: GhostexSessionStatus
  let count: Int
  /// What VoiceOver reads for it: each state it counts, with its own number.
  var label: String

  init(status: GhostexSessionStatus, count: Int, label: String? = nil) {
    self.status = status
    self.count = count
    self.label = label ?? "\(count) \(status.word)"
  }
}

extension GhostexBoard {
  /// The compact island's wings: urgent groups lead, waiting and working trail.
  var urgentCounts: [(status: GhostexSessionStatus, count: Int)] { countList.filter { $0.status.isUrgent } }
  var passiveCounts: [(status: GhostexSessionStatus, count: Int)] { countList.filter { !$0.status.isUrgent } }

  /// The width-limited island's colour groups in rank order: red (approvals and errors as one group, their sum), pink
  /// (questions), light blue (waiting), amber (working); a group without sessions is left out.
  var colourGroups: [IslandGroup] {
    let counts = countList
    let red = counts.filter { $0.status == .approval || $0.status == .error }
    var groups: [IslandGroup] = []
    if !red.isEmpty {
      groups.append(IslandGroup(
        status: red[0].status, count: red.reduce(0) { $0 + $1.count },
        label: red.map { "\($0.count) \($0.status.word)" }.joined(separator: ", ")))
    }
    for status in [GhostexSessionStatus.question, .waiting, .working] {
      if let item = counts.first(where: { $0.status == status }) {
        groups.append(IslandGroup(status: status, count: item.count))
      }
    }
    return groups
  }

  /// The two places of the width-limited island: one group in the first; two, one in each; three, the first two in
  /// the first and the third in the second; four, two in each. Never more than two in a place, the more urgent first.
  /// One number size for both: 8.5 pt, and 7 pt for every number while any group counts 100 or more.
  var limitedPlaces: (first: [IslandGroup], second: [IslandGroup], numberSize: CGFloat) {
    let groups = colourGroups
    let first = groups.count <= 2 ? 1 : 2
    return (Array(groups.prefix(first)), Array(groups.dropFirst(first)), groups.contains { $0.count >= 100 } ? 7 : 8.5)
  }
}
