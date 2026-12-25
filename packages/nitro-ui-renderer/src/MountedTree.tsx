import { Component, type ReactNode } from 'react'
import type { Fiber } from 'react-reconciler'
import type { View } from './specs/View.nitro'

export interface MountedElement {
  /** The host type, such as `View` or `Text`. A cell of a `List` is a `ListCell`. */
  type: string
  props: Readonly<Record<string, unknown>>
  view: View
  children: MountedElement[]
}

export interface MountedTreeProps {
  children?: ReactNode
}

/**
 * Lets test tools read the native views mounted below it.
 * @example
 * const tree = createRef<MountedTree>()
 * await render(<MountedTree ref={tree}><Counter /></MountedTree>)
 * tree.current?.getElements()
 */
export class MountedTree extends Component<MountedTreeProps> {
  private declare readonly _reactInternals: Fiber

  /** Returns a snapshot of the last commit, without content that `Suspense` hides. */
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
        // List renders its cells as portals next to its ListView.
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
  // Portals are in cell creation order, not row order.
  const rowIndex = (cell: MountedElement) => rowIndexes.get(cell) ?? 0
  for (const element of elements) {
    if (element.type === 'ListView') element.children.sort((a, b) => rowIndex(a) - rowIndex(b))
  }
  return elements
}

// `_reactInternals` can be the fiber of an older commit.
function findCurrentFiber(instance: MountedTree, fiber: Fiber): Fiber | undefined {
  let root = fiber
  while (root.return !== null) root = root.return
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
