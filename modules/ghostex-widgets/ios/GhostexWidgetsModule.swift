import ExpoModulesCore
import UIKit
import WidgetKit

/// Writes the widget snapshot for `src/notifications/widgets.ts` and asks WidgetKit to reload the widgets. The widgets
/// live in the widget extension (`Extension/`); both sides find the file through `Shared/GhostexWidgetStore.swift`.
///
/// At start it tells the answer intents (`Shared/GhostexBoardIntents.swift`, which iOS runs in this process) how to
/// read whether the device is unlocked; without it every answer counts as sent from a locked phone and sends nothing.
public final class GhostexWidgetsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GhostexWidgets")

    OnCreate {
      Task { @MainActor in
        GhostexAnswerEnvironment.isDeviceUnlocked = { UIApplication.shared.isProtectedDataAvailable }
      }
    }

    AsyncFunction("writeSnapshot") { (json: String) throws in
      // Atomic: the extension never reads half a file.
      try Data(json.utf8).write(to: try Self.snapshotURL(), options: .atomic)
    }

    AsyncFunction("removeSnapshot") { () throws in
      do {
        try FileManager.default.removeItem(at: try Self.snapshotURL())
      } catch CocoaError.fileNoSuchFile {
        // Nothing written yet.
      }
    }

    Function("reloadTimelines") {
      WidgetCenter.shared.reloadTimelines(ofKind: GhostexWidgetStore.kind)
    }
  }

  private static func snapshotURL() throws -> URL {
    guard let url = GhostexWidgetStore.snapshotURL() else { throw NoAppGroupException() }
    return url
  }
}

final class NoAppGroupException: Exception {
  override var reason: String {
    "The App Group container for the widgets is not available (GhostexAppGroup in Info.plist, App Group entitlement)"
  }
}
