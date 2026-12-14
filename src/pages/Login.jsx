import { useEffect, useState } from 'react'
import axiosClient from '../lib/axios'
import { isMockModeEnabled } from '../services/_adapter'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useAuth } from '../store'
import Button from '../components/ui/Button'
import Input from '../components/ui/Input'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(false)
  const navigate = useNavigate()
  const { login, isLoading, error } = useAuth()
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    // Wake the free Render service while the user fills in the form.
    if (import.meta.env.PROD && !isMockModeEnabled()) {
      fetch(axiosClient.getUri({ url: '/health' }), { credentials: 'omit' })
        .catch(() => {}) // Only the sign-in request should report errors.
    }
  }, [])

  useEffect(() => {
    if (!isLoading) {
      setSlow(false)
      return
    }
    const timer = setTimeout(() => setSlow(true), 5000)
    return () => clearTimeout(timer)
  }, [isLoading])

  const handleSubmit = async (e) => {
    e.preventDefault()
    try {
      await login(email, password, rememberMe)
      navigate('/dashboard')
    } catch {
      // Error is handled in store
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="bg-white p-8 rounded-3xl shadow-float border border-neutral-100"
    >
      <div className="mb-8">
        <h2 className="text-3xl font-bold text-neutral-900 mb-2">Welcome back</h2>
        <p className="text-neutral-500">Enter your details to access your study materials.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-100 text-error text-sm">
            {error}
          </div>
        )}

        <Input
          label="Email address"
          type="email"
          required
          placeholder="jane@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <Input
          label="Password"
          type="password"
          required
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="w-4 h-4 rounded border-neutral-300 text-primary-500 focus:ring-primary-500"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
            />
            <span className="text-sm text-neutral-600">Remember me</span>
          </label>
          <a href="#" className="text-sm font-medium text-primary-600 hover:text-primary-700">
            Forgot password?
          </a>
        </div>

        <Button
          type="submit"
          fullWidth
          size="lg"
          isLoading={isLoading}
          disabled={!email || !password}
          className="mt-6"
        >
          Sign in
        </Button>
        {isLoading && slow && (
          <p role="status" className="text-sm text-neutral-600">
            Waiting for the server. It can take up to a minute to wake up.
          </p>
        )}
      </form>

      <div className="mt-8 text-center text-sm text-neutral-500">
        Don't have an account?{' '}
        <Link to="/signup" className="font-medium text-primary-600 hover:text-primary-700">
          Sign up for free
        </Link>
      </div>
    </motion.div>
  )
}
