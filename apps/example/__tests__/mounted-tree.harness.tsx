import { createRef } from 'react'
import { expect, it, render, waitFor } from 'nitro-ui-harness'
import { List, ListDataSource, Text, View, type ViewRef } from 'nitro-ui-renderer'
import { MountedTree } from 'nitro-ui-renderer/testing'

it('reads the native views below it', async () => {
  const tree = createRef<MountedTree>()
  const box = createRef<ViewRef>()
  await render(
    <MountedTree ref={tree}>
      <View ref={box} layout={{ width: 120, height: 40 }}><Text>Hello</Text></View>
    </MountedTree>,
  )
  const [view] = tree.current?.getElements() ?? []
  expect(view?.type).toBe('View')
  expect(view?.view).toBe(box.current)
  expect(view?.view.getFrame().width).toBe(120)
  expect(view?.children.map((element) => element.props.children)).toEqual(['Hello'])
})

it('has the rows a native List mounted, in data order', async () => {
  const tree = createRef<MountedTree>()
  const dataSource = new ListDataSource<{ row: { name: string } }>()
  const names = Array.from({ length: 200 }, (_, index) => `Row ${index}`)
  dataSource.replaceData(names.map((name) => ({ key: name, type: 'row' as const, data: { name: name } })))
  await render(
    <MountedTree ref={tree}>
      <List
        dataSource={dataSource}
        renderers={{ row: ({ item }) => <View layout={{ height: 60 }}><Text>{item.data.name}</Text></View> }}
      />
    </MountedTree>,
  )
  await waitFor(() => {
    const [list] = tree.current?.getElements() ?? []
    const cells = list?.children ?? []
    const rows = cells.map((cell) => cell.children[0]?.children[0]?.props.children)
    expect(rows.length).toBeGreaterThan(1)
    expect(rows.length).toBeLessThan(names.length)
    expect(rows).toEqual(names.slice(0, rows.length))
  })
})
