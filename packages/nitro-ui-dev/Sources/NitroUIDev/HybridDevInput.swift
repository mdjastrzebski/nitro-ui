import NitroModules
import UIKit

// JSRuntime runs JavaScript on the main thread, so Nitro calls these synchronous methods there.
final class HybridDevInput: HybridDevInputSpec {
  static func touch(fromX: Double, fromY: Double, toX: Double, toY: Double, steps: Double) throws -> any Promise<Void> {
    try MainActor.assumeIsolated {
      #if DEBUG
      let promise: any Promise<Void> = .pending()
      let from = CGPoint(x: fromX, y: fromY)
      let to = CGPoint(x: toX, y: toY)
      try TouchInput.send(from: from, to: to, steps: max(0, Int(steps))) { promise.resolve(result: ()) }
      return promise
      #else
      throw RuntimeError("Test input is unavailable in Release.")
      #endif
    }
  }

  static func insertText(text: String) throws {
    try MainActor.assumeIsolated {
      #if DEBUG
      try TextEditing.insert(text)
      #else
      throw RuntimeError("Test input is unavailable in Release.")
      #endif
    }
  }

  static func deleteBackward() throws {
    try MainActor.assumeIsolated {
      #if DEBUG
      try TextEditing.deleteBackward()
      #else
      throw RuntimeError("Test input is unavailable in Release.")
      #endif
    }
  }
}
