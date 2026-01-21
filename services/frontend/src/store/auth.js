import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import api from '../utils/api'

export const useAuthStore = create(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,

      login: async (email, password) => {
        try {
          const response = await api.post('/api/auth/login', { email, password })
          const { user, tokens } = response.data

          set({
            user,
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            isAuthenticated: true
          })

          api.defaults.headers.common['Authorization'] = `Bearer ${tokens.accessToken}`

          return { success: true }
        } catch (error) {
          return {
            success: false,
            error: error.response?.data?.message || 'Login failed'
          }
        }
      },

      register: async (data) => {
        try {
          const response = await api.post('/api/auth/register', data)
          const { user, tokens } = response.data

          set({
            user,
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            isAuthenticated: true
          })

          api.defaults.headers.common['Authorization'] = `Bearer ${tokens.accessToken}`

          return { success: true }
        } catch (error) {
          return {
            success: false,
            error: error.response?.data?.message || 'Registration failed'
          }
        }
      },

      logout: async () => {
        try {
          await api.post('/api/auth/logout')
        } catch (e) {
          // Ignore errors
        }

        delete api.defaults.headers.common['Authorization']

        set({
          user: null,
          accessToken: null,
          refreshToken: null,
          isAuthenticated: false
        })
      },

      refreshTokens: async () => {
        const { refreshToken } = get()
        if (!refreshToken) return false

        try {
          const response = await api.post('/api/auth/refresh', { refreshToken })
          const { accessToken } = response.data

          set({ accessToken })
          api.defaults.headers.common['Authorization'] = `Bearer ${accessToken}`

          return true
        } catch (error) {
          get().logout()
          return false
        }
      },

      initAuth: () => {
        const { accessToken } = get()
        if (accessToken) {
          api.defaults.headers.common['Authorization'] = `Bearer ${accessToken}`
        }
      }
    }),
    {
      name: 'nexus-auth',
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        isAuthenticated: state.isAuthenticated
      })
    }
  )
)

// Initialize auth on load
useAuthStore.getState().initAuth()
