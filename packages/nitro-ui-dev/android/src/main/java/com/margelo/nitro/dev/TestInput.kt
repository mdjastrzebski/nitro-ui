package com.margelo.nitro.dev

import android.os.Build
import android.os.SystemClock
import android.view.InputDevice
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsAnimation
import android.view.inputmethod.EditorInfo
import android.view.inspector.WindowInspector
import android.widget.EditText
import androidx.annotation.RequiresApi
import com.margelo.nitro.renderer.AndroidHost

internal object TestInput {
  private const val FRAME_MS = 16L
  private const val REST_FRAMES = 8
  private var keyboard: KeyboardMotion? = null

  fun touch(fromX: Double, fromY: Double, toX: Double, toY: Double, steps: Int, completion: () -> Unit) {
    val root = focusedRoot()
    // Observe the keyboard before the touch can move it.
    val keyboard = keyboardMotion(root)
    val density = root.resources.displayMetrics.density
    val downAt = SystemClock.uptimeMillis()
    fun dispatch(action: Int, x: Double, y: Double) {
      val event = MotionEvent.obtain(
        downAt, SystemClock.uptimeMillis(), action, (x * density).toFloat(), (y * density).toFloat(), 0,
      )
      event.source = InputDevice.SOURCE_TOUCHSCREEN
      root.dispatchTouchEvent(event)
      event.recycle()
    }
    dispatch(MotionEvent.ACTION_DOWN, fromX, fromY)
    fun lift() {
      dispatch(MotionEvent.ACTION_UP, toX, toY)
      root.postDelayed({
        if (keyboard == null) completion() else keyboard.whenFinished(completion)
      }, FRAME_MS)
    }
    // Repeating the last point brings the velocity to zero, so a drag does not end in a fling.
    val moves = if (steps == 0) 0 else steps + REST_FRAMES
    fun move(step: Int) {
      root.postDelayed({
        if (step > moves) {
          lift()
        } else {
          val progress = minOf(step, steps).toDouble() / steps
          dispatch(MotionEvent.ACTION_MOVE, fromX + (toX - fromX) * progress, fromY + (toY - fromY) * progress)
          move(step + 1)
        }
      }, FRAME_MS)
    }
    move(1)
  }

  fun insertText(text: String) {
    val input = focusedInput()
    val info = EditorInfo()
    val connection = checkNotNull(input.onCreateInputConnection(info)) { "The focused text input is not editable." }
    if (text == "\n" && input.isSingleLine) {
      connection.performEditorAction(info.imeOptions and EditorInfo.IME_MASK_ACTION)
    } else {
      connection.commitText(text, 1)
    }
  }

  fun deleteBackward() {
    val input = focusedInput()
    val connection = checkNotNull(input.onCreateInputConnection(EditorInfo())) { "The focused text input is not editable." }
    if (input.selectionStart != input.selectionEnd) connection.commitText("", 1)
    else connection.deleteSurroundingTextInCodePoints(1, 0)
  }

  private fun focusedInput(): EditText =
    checkNotNull(focusedRoot().findFocus() as? EditText) { "No text input is focused. Tap one first." }

  private fun focusedRoot(): View {
    val activityRoot = AndroidHost.activity.window.decorView
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return activityRoot
    return WindowInspector.getGlobalWindowViews().lastOrNull { it.hasWindowFocus() } ?: activityRoot
  }

  private fun keyboardMotion(root: View): KeyboardMotion? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R || root !is ViewGroup) return null
    val current = keyboard
    if (current != null && current.root === root) return current
    current?.close()
    return KeyboardMotion(root).also { keyboard = it }
  }
}

@RequiresApi(Build.VERSION_CODES.R)
private class KeyboardMotion(val root: ViewGroup) {
  private val running = mutableSetOf<WindowInsetsAnimation>()
  // A view of its own, so it does not replace a callback the app set.
  private val observer = View(root.context)

  init {
    observer.setWindowInsetsAnimationCallback(
      object : WindowInsetsAnimation.Callback(DISPATCH_MODE_CONTINUE_ON_SUBTREE) {
        override fun onPrepare(animation: WindowInsetsAnimation) {
          if (animation.typeMask and WindowInsets.Type.ime() != 0) running.add(animation)
        }

        override fun onProgress(insets: WindowInsets, animations: MutableList<WindowInsetsAnimation>) = insets

        override fun onEnd(animation: WindowInsetsAnimation) {
          running.remove(animation)
        }
      },
    )
    root.addView(observer, ViewGroup.LayoutParams(0, 0))
  }

  fun whenFinished(completion: () -> Unit) {
    val deadline = SystemClock.uptimeMillis() + 2_000
    fun check() {
      if (running.isEmpty() || SystemClock.uptimeMillis() >= deadline) completion() else root.postDelayed(::check, 16)
    }
    check()
  }

  fun close() {
    root.removeView(observer)
  }
}
