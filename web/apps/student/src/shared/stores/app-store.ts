'use client'

import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/**
 * Global client state shared across the app shell (sidebar, selected grade,
 * user preferences). Server data never lives here — it belongs in TanStack
 * Query (see `@scholarbot/api-client/react`).
 */
export interface AppState {
  readonly sidebarOpen: boolean
  readonly selectedGradeId: string | null
  readonly preferences: {
    readonly reduceMotion: boolean
  }
  setSidebarOpen: (open: boolean) => void
  toggleSidebar: () => void
  setSelectedGradeId: (id: string | null) => void
  setReduceMotion: (value: boolean) => void
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      sidebarOpen: false,
      selectedGradeId: null,
      preferences: { reduceMotion: false },
      setSidebarOpen: (open) => set({ sidebarOpen: open }),
      toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
      setSelectedGradeId: (id) => set({ selectedGradeId: id }),
      setReduceMotion: (value) =>
        set((state) => ({ preferences: { ...state.preferences, reduceMotion: value } })),
    }),
    {
      name: 'scholarbot-app-state',
      // Only persist preferences; UI chrome state resets per session.
      partialize: (state) => ({
        selectedGradeId: state.selectedGradeId,
        preferences: state.preferences,
      }),
    },
  ),
)