import { expect, test } from 'bun:test'
import { Suspense, createRef, use, useState } from 'react'
import { FakeView, List, ListDataSource, Text, View, listView, mount } from './listHarness'
import { MountedTree, type MountedElement } from '../src/testing'

function rowNames(elements: MountedElement[] | undefined) {
  const [list] = elements ?? []
  return list?.children.map((cell) => cell.children.map((element) => element.props.children))
}

test('reads the committed elements after every update', () => {
  const app = mount()
  const tree = createRef<MountedTree>()
  let update: (count: number) => void = () => {}
  function Counter() {
    const [count, setCount] = useState(0)
    update = setCount
    return (
      <View layout={{ padding: 8 }}>
        <Text fontSize={count + 10}>{`Count: ${count}`}</Text>
        {count === 2 ? null : <Text>Not two</Text>}
      </View>
    )
  }
  app.render(<View><MountedTree ref={tree}><Counter /></MountedTree></View>)

  const views = new Set()
  // React alternates between two fibers, so check more than two commits.
  for (const count of [0, 1, 2, 3, 4]) {
    app.renderer.flushSync(() => update(count))
    const [view, ...others] = tree.current?.getElements() ?? []
    expect(others).toEqual([])
    expect(view?.type).toBe('View')
    expect(view?.props.layout).toEqual({ padding: 8 })
    const [label] = view?.children ?? []
    expect(label?.props.fontSize).toBe(count + 10)
    const labels = view?.children.map((element) => element.props.children)
    expect(labels).toEqual(count === 2 ? ['Count: 2'] : [`Count: ${count}`, 'Not two'])
    views.add(label?.view)
  }
  expect(views.size).toBe(1)
  expect([...views][0]).toBeInstanceOf(FakeView)
  app.unmount()
})

test('is empty without children and after it unmounts', () => {
  const app = mount()
  const tree = createRef<MountedTree>()
  app.render(<MountedTree ref={tree} />)
  const mounted = tree.current
  expect(mounted?.getElements()).toEqual([])
  app.render(<MountedTree ref={tree}><Text>Hello</Text></MountedTree>)
  expect(mounted?.getElements()).toHaveLength(1)
  app.unmount()
  expect(mounted?.getElements()).toEqual([])
})

test('has the bound cells of a List in data order', () => {
  const app = mount()
  const tree = createRef<MountedTree>()
  const dataSource = new ListDataSource<{ row: { name: string } }>()
  const names = ['A', 'B', 'C', 'D']
  dataSource.replaceData(names.map((name) => ({ key: name, type: 'row' as const, data: { name: name } })))
  app.render(
    <MountedTree ref={tree}>
      <List dataSource={dataSource} renderers={{ row: ({ item }) => <Text>{item.data.name}</Text> }} />
      <Text>Footer</Text>
    </MountedTree>,
  )
  expect(rowNames(tree.current?.getElements())).toEqual([])

  const list = listView()
  const first = new FakeView('cell')
  const second = new FakeView('cell')
  list.requestCell(1, 2, first)
  list.requestCell(2, 0, second)
  const elements = tree.current?.getElements()
  expect(elements?.map((element) => element.type)).toEqual(['ListView', 'Text'])
  expect(elements?.[0]?.view).toBe(list)
  expect(elements?.[0]?.children.map((cell) => [cell.type, cell.view])).toEqual([['ListCell', second], ['ListCell', first]])
  expect(rowNames(elements)).toEqual([['A'], ['C']])

  // The native list recycles the second cell for the last row.
  list.requestCell(2, 3, second)
  expect(rowNames(tree.current?.getElements())).toEqual([['C'], ['D']])
  app.unmount()
})

test('leaves out content that Suspense hides', async () => {
  const app = mount()
  const tree = createRef<MountedTree>()
  const { promise, resolve } = Promise.withResolvers<string>()
  function Name() {
    return <Text>{use(promise)}</Text>
  }
  const labels = () => tree.current?.getElements().map((element) => element.props.children)
  const content = (loadsName: boolean) => (
    <MountedTree ref={tree}>
      <Suspense fallback={<Text>Loading</Text>}>
        <Text>Title</Text>
        {loadsName && <Name />}
      </Suspense>
    </MountedTree>
  )
  app.render(content(false))
  expect(labels()).toEqual(['Title'])
  app.render(content(true))
  expect(labels()).toEqual(['Loading'])

  resolve('Ada')
  await promise
  app.render(content(true))
  expect(labels()).toEqual(['Title', 'Ada'])
  app.unmount()
})
