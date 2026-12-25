import { Component, type ReactNode } from 'react'
import type { Fiber } from 'react-reconciler'
import type { View } from './specs/View.nitro'

/** A native view React has mounted, with the element that created it. */
export interface MountedElement {
  /** The host type, such as `View`, `Text` or `ListView`. A cell of a `List` is a `ListCell`. */
  type: string
  /** The props of the last commit. A `Text` has its content in `children`. A `ListCell` has no props. */
  props: Readonly<Record<string, unknown>>
  /** The native view, the same object a ref receives. For a `ListCell`, the content view of the native cell. */
  view: View
  /** Child elements in order. A `ListView` has the cells that are bound to a row now, in data order. */
  children: MountedElement[]
}

export interface MountedTreeProps {
  children?: ReactNode
}

/**
 * Lets test tools read the native views mounted below it. It renders no view of its own.
 * @example
 * const tree = createRef<MountedTree>()
 * await render(<MountedTree ref={tree}><Counter /></MountedTree>)
 * tree.current?.getElements() // [{ type: 'View', props: { ... }, view: view, children: [ ... ] }]
 */
export class MountedTree extends Component<MountedTreeProps> {
  // React sets this on every class component instance.
  private declare readonly _reactInternals: Fiber

  /**
   * Reads the tree of the last commit. The result is a snapshot, so call it again after an update.
   * It leaves out views that React hides, such as the previous content of a suspended `Suspense`.
   */
  getElements(): MountedElement[] {
    const fiber = findCurrentFiber(this, this._reactInternals)
    return fiber === undefined ? [] : readElements(fiber)
  }

  override render(): ReactNode {
    return this.props.children
  }
}

// The fiber tags of react-reconciler, which doesn't export them.
const HostRoot = 3
const HostPortal = 4
const HostComponent = 5
const Offscreen = 22

function readElements(parent: Fiber): MountedElement[] {
  const elements: MountedElement[] = []
  const rowIndexes = new Map<MountedElement, number>()
  let list: MountedElement | undefined

  function visitSiblings(first: Fiber | null) {
    for (let fiber = first; fiber !== null; fiber = fiber.sibling) {
      if (fiber.tag === HostComponent) {
        const element: MountedElement = {
          type: fiber.type,
          props: fiber.memoizedProps,
          view: fiber.stateNode,
          children: readElements(fiber),
        }
        elements.push(element)
        if (element.type === 'ListView') list = element
      } else if (fiber.tag === HostPortal && list !== undefined) {
        // List renders a portal per native cell, right after its ListView.
        const cell: MountedElement = {
          type: 'ListCell',
          props: {},
          view: fiber.stateNode.containerInfo.rootView,
          children: readElements(fiber),
        }
        list.children.push(cell)
        rowIndexes.set(cell, fiber.child?.memoizedProps.index ?? 0)
      } else if (fiber.tag !== Offscreen || fiber.memoizedState === null) {
        // An Offscreen fiber has state only while its children are hidden.
        visitSiblings(fiber.child)
      }
    }
  }

  visitSiblings(parent.child)
  // Native cells are created and recycled in any order.
  const rowIndex = (cell: MountedElement) => rowIndexes.get(cell) ?? 0
  for (const element of elements) {
    if (element.type === 'ListView') element.children.sort((a, b) => rowIndex(a) - rowIndex(b))
  }
  return elements
}

/** React keeps up to two fibers per component, so this looks for the one in the committed tree. */
function findCurrentFiber(instance: MountedTree, fiber: Fiber): Fiber | undefined {
  let root = fiber
  while (root.return !== null) root = root.return
  // An unmounted component has no path to a root.
  if (root.tag !== HostRoot) return undefined

  function find(first: Fiber | null): Fiber | undefined {
    for (let candidate = first; candidate !== null; candidate = candidate.sibling) {
      if (candidate.stateNode === instance) return candidate
      const found = find(candidate.child)
      if (found !== undefined) return found
    }
    return undefined
  }

  const current: Fiber = root.stateNode.current
  return find(current.child)
}
