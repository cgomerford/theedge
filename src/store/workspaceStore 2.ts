'use client'
// src/store/workspaceStore.ts
//
// Global workspace state for My x9Lab (/me?v=3): the slicers, the explain mode, the seasonal desk
// mode and the active cross-filter selection.
//
// Why a store per page (createStore + context) and not one module-level store: on the server a
// module-level Zustand store is shared by every request, so one visitor's slicers could leak
// into another's render. Each <WorkspaceProvider> makes its own store from the URL.
//
// URL sync: every change is written to the query string with history.replaceState, which Next
// keeps in step with useSearchParams without a server round-trip, so slicing is instant and the
// link can be shared. Parsing and writing live in src/lib/me-workspace/url-state.ts (tested).

import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from 'react'
import { createStore, useStore, type StoreApi } from 'zustand'
import type { ActiveSelection, EntityScope, ExplainMode, RollingWindow, SeasonalMode, SplitFilter } from '@/lib/me-workspace/types'
import { parseSlicers, writeSlicers, type UrlSlicers } from '@/lib/me-workspace/url-state'

export type WorkspaceState = {
  entityScope: EntityScope
  rollingWindow: RollingWindow
  splitFilter: SplitFilter
  explainMode: ExplainMode
  /** The mode on screen: the preview override when allowed, else the detected one. */
  seasonalMode: SeasonalMode
  /** What the MLB calendar says today. */
  detectedMode: SeasonalMode
  /** Dev/admin only: lets the header switcher override the mode. */
  previewAllowed: boolean
  activeSelection: ActiveSelection | null
}

export type WorkspaceActions = {
  setEntityScope: (v: EntityScope) => void
  setRollingWindow: (v: RollingWindow) => void
  setSplitFilter: (v: SplitFilter) => void
  setExplainMode: (v: ExplainMode) => void
  /** Ignored unless previewAllowed. Passing the detected mode clears the override. */
  setSeasonalMode: (v: SeasonalMode) => void
  setActiveSelection: (v: ActiveSelection | null) => void
  resetSlicers: () => void
}

export type WorkspaceStore = WorkspaceState & WorkspaceActions

export function createWorkspaceStore(init: { detectedMode: SeasonalMode; previewAllowed: boolean; url: UrlSlicers }): StoreApi<WorkspaceStore> {
  const { detectedMode, previewAllowed, url } = init
  return createStore<WorkspaceStore>()(set => ({
    entityScope: url.entityScope,
    rollingWindow: url.rollingWindow,
    splitFilter: url.splitFilter,
    explainMode: url.explainMode,
    seasonalMode: previewAllowed && url.previewMode ? url.previewMode : detectedMode,
    detectedMode,
    previewAllowed,
    activeSelection: url.activeSelection,
    setEntityScope: v => set({ entityScope: v }),
    setRollingWindow: v => set({ rollingWindow: v }),
    setSplitFilter: v => set({ splitFilter: v }),
    setExplainMode: v => set({ explainMode: v }),
    setSeasonalMode: v => set(s => (s.previewAllowed ? { seasonalMode: v } : {})),
    setActiveSelection: v => set({ activeSelection: v }),
    resetSlicers: () => set({ entityScope: 'all', rollingWindow: '15g', splitFilter: 'all' }),
  }))
}

function toUrl(s: WorkspaceState): UrlSlicers {
  return {
    entityScope: s.entityScope,
    rollingWindow: s.rollingWindow,
    splitFilter: s.splitFilter,
    explainMode: s.explainMode,
    previewMode: s.previewAllowed && s.seasonalMode !== s.detectedMode ? s.seasonalMode : null,
    activeSelection: s.activeSelection,
  }
}

const WorkspaceContext = createContext<StoreApi<WorkspaceStore> | null>(null)

export function WorkspaceProvider({
  detectedMode,
  previewAllowed,
  initialQuery,
  children,
}: {
  detectedMode: SeasonalMode
  previewAllowed: boolean
  /** The page's query string as the server saw it, so server and first client render agree. */
  initialQuery: string
  children: ReactNode
}) {
  const [store] = useState(() => createWorkspaceStore({ detectedMode, previewAllowed, url: parseSlicers(new URLSearchParams(initialQuery)) }))

  useEffect(
    () =>
      store.subscribe(state => {
        const next = writeSlicers(new URLSearchParams(window.location.search), toUrl(state)).toString()
        const href = `${window.location.pathname}${next ? `?${next}` : ''}${window.location.hash}`
        if (href !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(window.history.state, '', href)
      }),
    [store]
  )

  return createElement(WorkspaceContext.Provider, { value: store }, children)
}

/** Read from the workspace store: useWorkspace(s => s.rollingWindow). */
export function useWorkspace<T>(selector: (s: WorkspaceStore) => T): T {
  const store = useContext(WorkspaceContext)
  if (!store) throw new Error('useWorkspace must be used inside <WorkspaceProvider>')
  return useStore(store, selector)
}
