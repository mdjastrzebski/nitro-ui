#if DEBUG
import NitroModules
import UIKit

@MainActor
enum TextEditing {
  static func insert(_ text: String) throws {
    let input = try focusedInput()
    // Return never inserts a line break into a single-line field. The keyboard asks the delegate instead.
    if text == "\n", let field = input as? UITextField {
      _ = field.delegate?.textFieldShouldReturn?(field)
      return
    }
    guard let range = selectedRange(of: input) else { return input.insertText(text) }
    if shouldChange(input, in: range, replacement: text) { input.insertText(text) }
  }

  static func deleteBackward() throws {
    let input = try focusedInput()
    guard var range = selectedRange(of: input) else { return input.deleteBackward() }
    if range.length == 0 {
      guard range.location > 0 else { return }
      range = (text(of: input) as NSString).rangeOfComposedCharacterSequence(at: range.location - 1)
    }
    if shouldChange(input, in: range, replacement: "") { input.deleteBackward() }
  }

  // The keyboard asks the delegate before every edit, but `insertText` and `deleteBackward` do not.
  private static func shouldChange(_ input: any UIKeyInput, in range: NSRange, replacement: String) -> Bool {
    if let field = input as? UITextField {
      return field.delegate?.textField?(field, shouldChangeCharactersIn: range, replacementString: replacement) ?? true
    }
    if let view = input as? UITextView {
      return view.delegate?.textView?(view, shouldChangeTextIn: range, replacementText: replacement) ?? true
    }
    return true
  }

  private static func text(of input: any UIKeyInput) -> String {
    if let field = input as? UITextField { return field.text ?? "" }
    if let view = input as? UITextView { return view.text }
    return ""
  }

  private static func selectedRange(of input: any UIKeyInput) -> NSRange? {
    guard input is UITextField || input is UITextView,
          let editor = input as? any UITextInput, let selection = editor.selectedTextRange else { return nil }
    let location = editor.offset(from: editor.beginningOfDocument, to: selection.start)
    return NSRange(location: location, length: editor.offset(from: selection.start, to: selection.end))
  }

  private static func focusedInput() throws -> any UIKeyInput {
    guard let input = firstResponder(in: try TouchInput.keyWindow()) as? any UIKeyInput else {
      throw RuntimeError("No text input is focused. Tap one first.")
    }
    return input
  }

  private static func firstResponder(in view: UIView) -> UIView? {
    if view.isFirstResponder { return view }
    for child in view.subviews {
      if let responder = firstResponder(in: child) { return responder }
    }
    return nil
  }
}
#endif
