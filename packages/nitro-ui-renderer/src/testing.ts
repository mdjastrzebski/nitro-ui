/**
 * For test tools, and for renderers that render NitroUI components without `renderRoot`.
 * Apps don't need these exports. This entry point can change between minor versions, for
 * example when `RendererContextValue` gains an operation.
 */
export { MountedTree, type MountedElement, type MountedTreeProps } from './MountedTree'
export { RootProviders, type RootProvidersProps } from './RootProviders'
export type { RendererContextValue } from './contexts/RendererContext'
export type { ReactRoot } from './types/ReactRoot'
