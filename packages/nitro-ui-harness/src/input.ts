import { DevInput } from 'nitro-ui-dev'

export interface Point {
  x: number
  y: number
}

/** A mounted view, such as the value of a `View`, `TextInput` or `ScrollView` ref. */
export interface TouchTarget {
  getFrameInWindow(): { x: number; y: number; width: number; height: number }
}

export interface DragOptions {
  /** Where the touch goes down. Defaults to the center of the target. */
  from?: Point
  /** How many moves the drag is split into, one per frame. Defaults to 20. */
  steps?: number
}

/** Taps the center of a view, or a point in the window. A view that covers the target can get the touch instead. */
export async function tap(target: TouchTarget | Point): Promise<void> {
  await nextFrames()
  const { x, y } = pointOf(target)
  await DevInput.touch(x, y, x, y, 0)
  await nextFrames()
}

/**
 * Touches a view, moves by a distance in points, and lifts without a fling.
 * Scroll views start scrolling a few points into the drag, so don't expect the exact distance.
 */
export async function drag(target: TouchTarget | Point, by: Point, options: DragOptions = {}): Promise<void> {
  const steps = options.steps ?? 20
  if (Number.isInteger(steps) === false || steps < 1) throw new Error(`drag() needs a positive whole number of steps, not ${steps}.`)
  await nextFrames()
  const { x, y } = options.from ?? pointOf(target)
  await DevInput.touch(x, y, x + by.x, y + by.y, steps)
  await nextFrames()
}

/**
 * Types into the focused input one character at a time, as the keyboard does. `\n` presses Return.
 * @example
 * await tap(input.current)
 * await typeText('Hello')
 */
export async function typeText(text: string): Promise<void> {
  for (const character of text) {
    DevInput.insertText(character)
    await nextFrames()
  }
}

/** Deletes the selection of the focused input, or the character before the cursor. */
export async function deleteText(): Promise<void> {
  DevInput.deleteBackward()
  await nextFrames()
}

function pointOf(target: TouchTarget | Point): Point {
  if ('getFrameInWindow' in target) {
    const { x, y, width, height } = target.getFrameInWindow()
    if (width === 0 || height === 0) throw new Error('Cannot touch a view that has no size.')
    return { x: x + width / 2, y: y + height / 2 }
  }
  return target
}

// Lets React commit updates and native views lay out. Android lays out scroll content a frame after a commit.
async function nextFrames(): Promise<void> {
  for (const _ of [1, 2]) {
    await new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)))
  }
}
