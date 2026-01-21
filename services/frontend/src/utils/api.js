import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json'
  }
})

// Response interceptor for handling errors
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config

    // Handle 401 errors
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true

      // Try to refresh token
      const { useAuthStore } = await import('../store/auth')
      const refreshed = await useAuthStore.getState().refreshTokens()

      if (refreshed) {
        return api(originalRequest)
      }
    }

    return Promise.reject(error)
  }
)

export default api
