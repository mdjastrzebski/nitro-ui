import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/DevInput'

/** Sends touches and text to the app's own window, for tests. Points are in window coordinates. */
@Android({ language: 'kotlin', implementation: { className: 'HybridDevInput' } })
@iOS({
  language: 'swift',
  implementation: {
    className: 'HybridDevInput',
  },
})
export declare class DevInput extends HybridObject {
  /**
   * Touches down at a point, moves to another one in `steps` moves, and lifts. With 0 steps it is a tap.
   * Resolves after the touch ended and any keyboard animation it started finished.
   */
  static touch(fromX: number, fromY: number, toX: number, toY: number, steps: number): Promise<void>
  /** Inserts text at the focused input's selection, as the keyboard does. A line break presses Return. */
  static insertText(text: string): void
  /** Deletes the focused input's selection, or the character before the cursor. */
  static deleteBackward(): void
}
