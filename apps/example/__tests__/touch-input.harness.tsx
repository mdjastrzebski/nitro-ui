import { createRef, type RefObject } from 'react'
import { deleteText, describe, drag, expect, fn, it, render, tap, typeText, waitFor } from 'nitro-ui-harness'
import { Platform } from 'nitro-ui-core'
import {
  GestureRecognizerState,
  Keyboard,
  PanGestureRecognizer,
  ScrollView,
  ScrollViewContent,
  TapGestureRecognizer,
  Text,
  TextInput,
  View,
  type GestureRecognizer,
  type ScrollViewRef,
  type TextInputRef,
  type ViewRef,
} from 'nitro-ui-renderer'

function mounted<T>(ref: RefObject<T | null>): T {
  if (ref.current === null) throw new Error('The view did not mount.')
  return ref.current
}

describe('tap', () => {
  it('ends a tap gesture at the center of the view', async () => {
    const box = createRef<ViewRef>()
    const taps: { state: GestureRecognizerState; x: number; y: number }[] = []
    const recognizer = new TapGestureRecognizer()
    recognizer.onTap = (gesture, view) => {
      const { x, y } = gesture.location(view)
      taps.push({ state: gesture.state, x: x, y: y })
    }
    await render(<View ref={box} gestureRecognizers={[recognizer]} layout={{ width: 100, height: 60, marginTop: 200 }} />)
    await tap(mounted(box))
    expect(taps).toEqual([{ state: GestureRecognizerState.Ended, x: expect.closeTo(50, 0), y: expect.closeTo(30, 0) }])
  })

  it('reaches the content of a scroll view right after it renders', async () => {
    const onTap = fn()
    const recognizer = new TapGestureRecognizer()
    recognizer.onTap = onTap
    const box = createRef<ViewRef>()
    await render(
      <ScrollView layout={{ flex: 0, height: 400, marginTop: 100 }}>
        <ScrollViewContent>
          <View ref={box} gestureRecognizers={[recognizer]} layout={{ height: 200 }} />
        </ScrollViewContent>
      </ScrollView>,
    )
    await tap(mounted(box))
    expect(onTap).toHaveBeenCalledTimes(1)
  })

  it('does not reach a view that ignores touches', async () => {
    const box = createRef<ViewRef>()
    const onTap = fn()
    const recognizer = new TapGestureRecognizer()
    recognizer.onTap = onTap
    await render(
      <View ref={box} isUserInteractionEnabled={false} gestureRecognizers={[recognizer]} layout={{ width: 100, height: 60, marginTop: 200 }} />,
    )
    await tap(mounted(box))
    expect(onTap).not.toHaveBeenCalled()
  })

  it('rejects for a view without a size', async () => {
    const box = createRef<ViewRef>()
    await render(<View ref={box} layout={{ width: 0, height: 0 }} />)
    await expect(tap(mounted(box))).rejects.toThrow('no size')
  })
})

describe('drag', () => {
  async function renderScrollView(gesture?: PanGestureRecognizer) {
    const scrollView = createRef<ScrollViewRef>()
    const onScroll = fn()
    await render(
      <ScrollView ref={scrollView} onScroll={onScroll} layout={{ flex: 0, height: 400, marginTop: 100 }}>
        <ScrollViewContent>
          <View gestureRecognizers={gesture === undefined ? [] : [gesture]} layout={{ height: 3000 }}>
            <Text>Tall</Text>
          </View>
        </ScrollViewContent>
      </ScrollView>,
    )
    return { scrollView: mounted(scrollView), onScroll: onScroll }
  }

  it('scrolls a scroll view without a fling', async () => {
    const { scrollView, onScroll } = await renderScrollView()
    await drag(scrollView, { x: 0, y: -200 })
    const calls = onScroll.mock.calls.length
    expect(calls).toBeGreaterThan(0)
    await new Promise<void>((resolve) => setTimeout(resolve, 200))
    expect(onScroll.mock.calls.length).toBeLessThanOrEqual(calls + 1)
  })

  it('does not scroll when the pan gesture of the scroll view is disabled', async () => {
    const { scrollView, onScroll } = await renderScrollView()
    scrollView.panGestureRecognizer.isEnabled = false
    await drag(scrollView, { x: 0, y: -200 })
    expect(onScroll).not.toHaveBeenCalled()
  })

  it('passes the scroll view its own pan gesture in a relation', async () => {
    const pan = new PanGestureRecognizer()
    const others: GestureRecognizer[] = []
    const onPan = fn()
    pan.onPan = onPan
    pan.shouldRecognizeSimultaneouslyWith = (_, other) => {
      others.push(other)
      return true
    }
    const { scrollView, onScroll } = await renderScrollView(pan)
    await drag(scrollView, { x: 0, y: -200 })
    expect(others.includes(scrollView.panGestureRecognizer)).toBe(true)
    expect(onPan).toHaveBeenCalled()
    expect(onScroll).toHaveBeenCalled()
  })
})

describe('typeText and deleteText', () => {
  it('run the callbacks of the focused input', async () => {
    const input = createRef<TextInputRef>()
    const texts: string[] = []
    await render(
      <TextInput
        ref={input}
        onBeforeTextChange={({ proposedText }) => proposedText.toLowerCase()}
        onTextChanged={({ text }) => texts.push(text)}
        layout={{ marginTop: 200 }}
      />,
    )
    await tap(mounted(input))
    expect(mounted(input).isFocused).toBe(true)
    await typeText('Ab👍')
    expect(mounted(input).text).toBe('ab👍')
    await deleteText()
    expect(mounted(input).text).toBe('ab')
    expect(texts).toEqual(['a', 'ab', 'ab👍', 'ab'])
    await Keyboard.dismiss()
  })

  it('adds a line break to a multiline input but not to a single-line one', async () => {
    const single = createRef<TextInputRef>()
    const multiple = createRef<TextInputRef>()
    await render(
      <View layout={{ marginTop: 100 }}>
        <TextInput ref={single} />
        <TextInput ref={multiple} multiline />
      </View>,
    )
    await tap(mounted(single))
    await typeText('a\n')
    expect(mounted(single).text).toBe('a')
    await tap(mounted(multiple))
    await typeText('a\nb')
    expect(mounted(multiple).text).toBe('a\nb')
    await Keyboard.dismiss()
  })

  it('rejects when no input is focused', async () => {
    await render(<Text>{Platform.OS}</Text>)
    await expect(typeText('a')).rejects.toThrow('No text input is focused')
  })
})

describe('waiting for the keyboard', () => {
  it('resolves a tap after the keyboard it dismissed is gone', async () => {
    const input = createRef<TextInputRef>()
    const button = createRef<ViewRef>()
    const onDismissed = fn()
    const recognizer = new TapGestureRecognizer()
    recognizer.onTap = () => {
      Keyboard.dismiss().then(onDismissed, onDismissed)
    }
    await render(
      <View layout={{ marginTop: 100 }}>
        <TextInput ref={input} />
        <View ref={button} gestureRecognizers={[recognizer]} layout={{ height: 60 }} />
      </View>,
    )
    await tap(mounted(input))
    await tap(mounted(button))
    await waitFor(() => expect(onDismissed).toHaveBeenCalledTimes(1), { timeout: 100 })
    expect(mounted(input).isFocused).toBe(false)
  })
})
