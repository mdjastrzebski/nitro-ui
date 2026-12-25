package com.margelo.nitro.dev

import com.margelo.nitro.core.Promise
import com.margelo.nitro.core.resolve

// JSRuntime runs JavaScript on the main thread, so Nitro calls these synchronous methods there.
class HybridDevInput : HybridDevInputSpec() {
  companion object : HybridDevInputSpec.Companion {
    override fun touch(fromX: Double, fromY: Double, toX: Double, toY: Double, steps: Double): Promise<Unit> {
      val promise = Promise<Unit>()
      TestInput.touch(fromX, fromY, toX, toY, steps.toInt().coerceAtLeast(0)) { promise.resolve() }
      return promise
    }

    override fun insertText(text: String) {
      TestInput.insertText(text)
    }

    override fun deleteBackward() {
      TestInput.deleteBackward()
    }
  }
}
