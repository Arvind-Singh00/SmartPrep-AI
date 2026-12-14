import authService from '../services/authService'

const tokenKey = 'study_buddy_token'
const readToken = () => localStorage.getItem(tokenKey) || sessionStorage.getItem(tokenKey)

function saveSession(user, accessToken, rememberMe) {
  if (!user || typeof accessToken !== 'string' || !accessToken) throw new Error('INVALID_SESSION')
  const storage = rememberMe ? localStorage : sessionStorage
  storage.setItem(tokenKey, accessToken)
  const other = rememberMe ? sessionStorage : localStorage
  other.removeItem(tokenKey)
}

const createAuthSlice = (set, get) => ({
  // State
  user: null,
  token: null,
  isAuthenticated: false,
  isAuthLoading: true,
  authError: null,
  rememberMe: false,

  // Actions
  login: async (email, password, rememberMe = false) => {
    set({ isAuthLoading: true, authError: null })
    try {
      const { user, accessToken } = await authService.login({ email, password })
      saveSession(user, accessToken, rememberMe)
      set({ user, token: accessToken, isAuthenticated: true, isAuthLoading: false, rememberMe })
    } catch (err) {
      let msg = 'Login failed. Please try again.'
      if (['ECONNABORTED', 'ETIMEDOUT'].includes(err.code)) {
        msg = 'The server took too long to respond. Please try signing in again.'
      } else if (err.code === 'ERR_NETWORK') {
        msg = 'Could not reach the sign-in server. Please try again shortly.'
      } else if (['API_RETURNED_HTML', 'INVALID_SESSION'].includes(err.message)) {
        msg = 'Unexpected sign-in response. Please check the API configuration.'
      } else if (err.response?.data?.error) {
        msg = err.response.data.error.message
      } else if (err.message === 'INVALID_CREDENTIALS') {
        msg = 'Invalid email or password. Try jane@example.com / password123'
      }
      set({ authError: msg, isAuthLoading: false })
      throw err
    }
  },

  signup: async (name, email, password) => {
    set({ isAuthLoading: true, authError: null })
    try {
      const { user, accessToken } = await authService.signup({ name, email, password })
      saveSession(user, accessToken, true)
      set({ user, token: accessToken, isAuthenticated: true, isAuthLoading: false })
    } catch (err) {
      let msg = 'Signup failed. Please try again.'
      if (err.response?.data?.error) {
        const backendError = err.response.data.error
        msg = backendError.details ? backendError.details[0] : backendError.message
      } else if (err.message === 'EMAIL_EXISTS') {
        msg = 'An account with this email already exists.'
      }
      set({ authError: msg, isAuthLoading: false })
      throw err
    }
  },

  logout: () => {
    localStorage.removeItem('study_buddy_token')
    sessionStorage.removeItem('study_buddy_token')
    set({ user: null, token: null, isAuthenticated: false, error: null })
  },

  loadSession: async () => {
    set({ isAuthLoading: true })
    try {
      const token = readToken()
      if (!token) return

      // Axios already refreshes an expired token and retries /auth/me once.
      const { user } = await authService.validateToken(token)
      const currentToken = readToken()
      if (user && currentToken) {
        set({ user, token: currentToken, isAuthenticated: true })
      }
    } catch (err) {
      if (err.response?.status === 401 || err.message === 'INVALID_TOKEN') {
        get().logout()
      } else {
        set({ authError: 'Could not restore your session. Please sign in again.' })
      }
    } finally {
      set({ isAuthLoading: false })
    }
  },

  updateProfile: async (data) => {
    set({ isAuthLoading: true, authError: null })
    try {
      const { user } = await authService.updateProfile(data)
      set({ user, isAuthLoading: false })
    } catch {
      set({ authError: 'Failed to update profile.', isAuthLoading: false })
      throw new Error('Failed to update profile')
    }
  },

  changePassword: async (currentPassword, newPassword) => {
    set({ isAuthLoading: true, authError: null })
    try {
      await authService.changePassword({ currentPassword, newPassword })
      set({ isAuthLoading: false })
    } catch (err) {
      const msg = err.message === 'WRONG_PASSWORD'
        ? 'Current password is incorrect.'
        : 'Failed to change password.'
      set({ authError: msg, isAuthLoading: false })
      throw new Error(msg)
    }
  },

  deleteAccount: async () => {
    set({ isAuthLoading: true })
    try {
      await authService.deleteAccount()
      get().logout()
    } catch {
      set({ isAuthLoading: false })
      throw new Error('Failed to delete account')
    }
  },

  clearError: () => set({ authError: null }),
  setRememberMe: (val) => set({ rememberMe: val }),

  // Selectors
  selectUserInitials: () => {
    const name = get().user?.name || ''
    return name.split(' ').slice(0, 2).map((n) => n[0]?.toUpperCase()).join('')
  },
})

export default createAuthSlice
