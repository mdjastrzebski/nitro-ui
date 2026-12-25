#if DEBUG
import NitroModules
import UIKit

// UIKit has no public API to send touches, so this uses private methods. Debug builds only.
@MainActor
enum TouchInput {
  private static let frameDuration = Duration.milliseconds(16)
  private static let restFrames = 8

  static func send(from start: CGPoint, to end: CGPoint, steps: Int, completion: @escaping @MainActor () -> Void) throws {
    // Observe the keyboard before the touch can move it.
    let keyboard = KeyboardMotion.shared
    let touch = try SyntheticTouch(window: keyWindow(), at: start)
    touch.send(.began, at: start)
    Task { @MainActor in
      if steps > 0 {
        // Repeating the last point brings the velocity to zero, so a drag does not end in a fling.
        for step in 1...(steps + restFrames) {
          try? await Task.sleep(for: frameDuration)
          let progress = CGFloat(min(step, steps)) / CGFloat(steps)
          let point = CGPoint(x: start.x + (end.x - start.x) * progress, y: start.y + (end.y - start.y) * progress)
          touch.send(.moved, at: point)
        }
      }
      try? await Task.sleep(for: frameDuration)
      touch.send(.ended, at: end)
      try? await Task.sleep(for: frameDuration)
      await keyboard.waitUntilFinished()
      completion()
    }
  }

  static func keyWindow() throws -> UIWindow {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    guard let window = scenes.flatMap(\.windows).first(where: \.isKeyWindow) else {
      throw RuntimeError("The app has no key window to touch.")
    }
    return window
  }
}

@MainActor
private final class KeyboardMotion {
  static let shared = KeyboardMotion()
  private var isMoving = false

  private init() {
    let center = NotificationCenter.default
    for name in [UIResponder.keyboardWillShowNotification, UIResponder.keyboardWillHideNotification] {
      center.addObserver(self, selector: #selector(didStart), name: name, object: nil)
    }
    for name in [UIResponder.keyboardDidShowNotification, UIResponder.keyboardDidHideNotification] {
      center.addObserver(self, selector: #selector(didFinish), name: name, object: nil)
    }
  }

  @objc private func didStart() {
    isMoving = true
  }

  @objc private func didFinish() {
    isMoving = false
  }

  func waitUntilFinished() async {
    let deadline = ContinuousClock.now + .seconds(2)
    while isMoving, ContinuousClock.now < deadline {
      try? await Task.sleep(for: .milliseconds(16))
    }
  }
}

@MainActor
private final class SyntheticTouch {
  private typealias SetFlag = @convention(c) (AnyObject, Selector, Bool) -> Void
  private typealias SetLocation = @convention(c) (AnyObject, Selector, CGPoint, Bool) -> Void
  private typealias SetTimestamp = @convention(c) (AnyObject, Selector, TimeInterval) -> Void
  private typealias AddTouch = @convention(c) (AnyObject, Selector, AnyObject, Bool) -> Void

  private let touch = UITouch()
  private let event: UIEvent
  private let setLocation: (CGPoint, Bool) -> Void
  private let setTimestamp: (TimeInterval) -> Void
  private let addTouch: () -> Void

  init(window: UIWindow, at point: CGPoint) throws {
    guard let view = window.hitTest(point, with: nil) else {
      throw RuntimeError("There is no view to touch at (\(point.x), \(point.y)).")
    }
    let eventSelector = NSSelectorFromString("_touchesEvent")
    guard UIApplication.shared.responds(to: eventSelector),
          let event = UIApplication.shared.perform(eventSelector)?.takeUnretainedValue() as? UIEvent else {
      throw RuntimeError("This iOS version does not support test touches: UIApplication._touchesEvent is missing.")
    }
    let touch = touch
    let location = try Self.method("_setLocationInWindow:resetPrevious:", of: touch, as: SetLocation.self)
    let timestamp = try Self.method("_setTimestamp:", of: event, as: SetTimestamp.self)
    let add = try Self.method("_addTouch:forDelayedDelivery:", of: event, as: AddTouch.self)
    let first = try Self.method("_setIsFirstTouchForView:", of: touch, as: SetFlag.self)
    self.event = event
    setLocation = { location.call(touch, location.selector, $0, $1) }
    setTimestamp = { timestamp.call(event, timestamp.selector, $0) }
    addTouch = { add.call(event, add.selector, touch, false) }

    touch.setValue(window, forKey: "window")
    touch.setValue(view, forKey: "view")
    touch.setValue(1, forKey: "tapCount")
    first.call(touch, first.selector, true)
  }

  func send(_ phase: UITouch.Phase, at point: CGPoint) {
    let time = ProcessInfo.processInfo.systemUptime
    touch.setValue(phase.rawValue, forKey: "phase")
    touch.setValue(time, forKey: "timestamp")
    setLocation(point, phase == .began)
    clearTouches()
    addTouch()
    setTimestamp(time)
    UIApplication.shared.sendEvent(event)
    // UIKit reuses this event for real touches.
    if phase == .ended { clearTouches() }
  }

  private func clearTouches() {
    event.perform(NSSelectorFromString("_clearTouches"))
  }

  private static func method<Function>(_ name: String, of object: NSObject, as type: Function.Type) throws -> (call: Function, selector: Selector) {
    let selector = NSSelectorFromString(name)
    guard object.responds(to: selector), let implementation = object.method(for: selector) else {
      throw RuntimeError("This iOS version does not support test touches: \(name) is missing.")
    }
    return (call: unsafeBitCast(implementation, to: type), selector: selector)
  }
}
#endif
