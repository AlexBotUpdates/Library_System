import { useState, useEffect, useRef, FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { authApi, RegisterPayload } from '../api/auth'
import type { AxiosError } from 'axios'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '../components/ui/Card'
import { BookOpen, AlertCircle, Loader2, Eye, EyeOff } from 'lucide-react'

interface AuthPageProps {
  defaultMode?: 'login' | 'register'
}

interface AddressFormState {
  street: string
  city: string
  state: string
  postalCode: string
  country: string
}

const INITIAL_ADDRESS: AddressFormState = {
  street: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'India',
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}

export default function AuthPage({ defaultMode = 'login' }: AuthPageProps) {
  const { login, user } = useAuth()
  const navigate = useNavigate()

  const [mode, setMode] = useState<'login' | 'register'>(defaultMode)

  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [showLoginPassword, setShowLoginPassword] = useState(false)

  const [registerForm, setRegisterForm] = useState<Omit<RegisterPayload, 'address'>>({
    email: '',
    password: '',
    fullName: '',
    phone: '',
  })
  const [addressForm, setAddressForm] = useState<AddressFormState>(INITIAL_ADDRESS)
  const [showRegisterPassword, setShowRegisterPassword] = useState(false)

  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const loginEmailRef = useRef<HTMLInputElement>(null)
  const loginPasswordRef = useRef<HTMLInputElement>(null)
  const fullNameRef = useRef<HTMLInputElement>(null)
  const registerEmailRef = useRef<HTMLInputElement>(null)
  const registerPasswordRef = useRef<HTMLInputElement>(null)
  const streetRef = useRef<HTMLInputElement>(null)
  const cityRef = useRef<HTMLInputElement>(null)
  const stateRef = useRef<HTMLInputElement>(null)
  const postalCodeRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (user) {
      navigate(user.role === 'LIBRARIAN' ? '/librarian' : '/dashboard', { replace: true })
    }
  }, [user, navigate])

  if (user) {
    return null
  }

  function markTouched(field: string) {
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }))
  }

  function shouldShowError(field: string): boolean {
    return Boolean(submitAttempted || touched[field])
  }

  function getLoginErrors() {
    const errors: Record<string, string> = {}
    if (!loginEmail.trim()) {
      errors.loginEmail = 'Email address is required.'
    } else if (!isValidEmail(loginEmail)) {
      errors.loginEmail = 'Enter a valid email address (for example, customer@libsys.dev).'
    }
    if (!loginPassword) {
      errors.loginPassword = 'Password is required.'
    }
    return errors
  }

  function getRegisterErrors() {
    const errors: Record<string, string> = {}
    if (!registerForm.fullName.trim()) {
      errors.fullName = 'Full name is required.'
    }
    if (!registerForm.email.trim()) {
      errors.registerEmail = 'Email address is required.'
    } else if (!isValidEmail(registerForm.email)) {
      errors.registerEmail = 'Enter a valid email address (for example, customer@libsys.dev).'
    }
    if (!registerForm.password) {
      errors.registerPassword = 'Password is required.'
    } else if (registerForm.password.length < 8) {
      errors.registerPassword = 'Password must be at least 8 characters long.'
    }

    const hasPartialAddress = Boolean(
      addressForm.street.trim() ||
        addressForm.city.trim() ||
        addressForm.state.trim() ||
        addressForm.postalCode.trim()
    )

    if (hasPartialAddress) {
      if (!addressForm.street.trim()) errors.street = 'Street address is required when adding an address.'
      if (!addressForm.city.trim()) errors.city = 'City is required when adding an address.'
      if (!addressForm.state.trim()) errors.state = 'State is required when adding an address.'
      if (!addressForm.postalCode.trim()) errors.postalCode = 'Postal code is required when adding an address.'
    }

    return { errors, hasPartialAddress }
  }

  function handleRegisterChange(e: React.ChangeEvent<HTMLInputElement>) {
    const { name, value } = e.target
    setRegisterForm((f) => ({ ...f, [name]: value }))
  }

  function handleAddressChange(e: React.ChangeEvent<HTMLInputElement>) {
    const { name, value } = e.target
    setAddressForm((a) => ({ ...a, [name]: value }))
  }

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault()
    if (loading) return
    setSubmitAttempted(true)

    const errors = getLoginErrors()
    if (Object.keys(errors).length > 0) {
      setError('Please review the highlighted fields before signing in.')
      if (errors.loginEmail) loginEmailRef.current?.focus()
      else if (errors.loginPassword) loginPasswordRef.current?.focus()
      return
    }

    setError(null)
    setLoading(true)
    try {
      await login({ email: loginEmail.trim(), password: loginPassword })
    } catch (err) {
      const axiosErr = err as AxiosError<{ error: string }>
      setError(axiosErr.response?.data?.error || 'Invalid email or password.')
    } finally {
      setLoading(false)
    }
  }

  async function handleRegisterSubmit(e: FormEvent) {
    e.preventDefault()
    if (loading) return
    setSubmitAttempted(true)

    const { errors, hasPartialAddress } = getRegisterErrors()
    if (Object.keys(errors).length > 0) {
      setError('Please fix the highlighted fields before creating your account.')
      if (errors.fullName) fullNameRef.current?.focus()
      else if (errors.registerEmail) registerEmailRef.current?.focus()
      else if (errors.registerPassword) registerPasswordRef.current?.focus()
      else if (errors.street) streetRef.current?.focus()
      else if (errors.city) cityRef.current?.focus()
      else if (errors.state) stateRef.current?.focus()
      else if (errors.postalCode) postalCodeRef.current?.focus()
      return
    }

    setError(null)
    setLoading(true)
    try {
      const payload: RegisterPayload = {
        email: registerForm.email.trim(),
        password: registerForm.password,
        fullName: registerForm.fullName.trim(),
        ...(registerForm.phone?.trim() ? { phone: registerForm.phone.trim() } : {}),
        ...(hasPartialAddress
          ? {
              address: {
                street: addressForm.street.trim(),
                city: addressForm.city.trim(),
                state: addressForm.state.trim(),
                postalCode: addressForm.postalCode.trim(),
                country: addressForm.country.trim() || 'India',
              },
            }
          : {}),
      }

      await authApi.register(payload)
      await login({
        email: payload.email,
        password: payload.password,
      })
      navigate('/dashboard', { replace: true })
    } catch (err) {
      const axiosErr = err as AxiosError<{ error: string }>
      setError(axiosErr.response?.data?.error || 'Registration failed. Please check your details.')
    } finally {
      setLoading(false)
    }
  }

  const loginErrors = getLoginErrors()
  const { errors: registerErrors } = getRegisterErrors()

  const loginEmailInvalid = shouldShowError('loginEmail') && Boolean(loginErrors.loginEmail)
  const loginPasswordInvalid = shouldShowError('loginPassword') && Boolean(loginErrors.loginPassword)

  const fullNameInvalid = shouldShowError('fullName') && Boolean(registerErrors.fullName)
  const registerEmailInvalid = shouldShowError('registerEmail') && Boolean(registerErrors.registerEmail)
  const registerPasswordInvalid = shouldShowError('registerPassword') && Boolean(registerErrors.registerPassword)
  const streetInvalid = shouldShowError('street') && Boolean(registerErrors.street)
  const cityInvalid = shouldShowError('city') && Boolean(registerErrors.city)
  const stateInvalid = shouldShowError('state') && Boolean(registerErrors.state)
  const postalCodeInvalid = shouldShowError('postalCode') && Boolean(registerErrors.postalCode)

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#09090b] px-4 py-12">
      <Card
        className={`w-full border-neutral-800 bg-[#09090b] shadow-none ${
          mode === 'register' ? 'max-w-md' : 'max-w-sm'
        }`}
      >
        <CardHeader className="space-y-1 text-center">
          <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-md border border-neutral-800 bg-neutral-900/60 mb-2">
            <BookOpen className="h-4 w-4 text-neutral-200" aria-hidden="true" />
          </div>
          <CardTitle className="text-xl font-semibold tracking-tight text-neutral-100">
            {mode === 'login' ? 'Sign in to LibSys' : 'Create an account'}
          </CardTitle>
          <CardDescription className="text-xs text-neutral-400">
            {mode === 'login'
              ? 'Enter your credentials to access your account'
              : 'Enter your details below to create your customer account'}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-rose-900/60 bg-rose-950/30 p-3 text-xs text-rose-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLoginSubmit} noValidate className="space-y-3.5">
              <div className="space-y-1.5 text-left">
                <label htmlFor="login-email" className="block text-xs font-medium text-neutral-300">
                  Email address
                </label>
                <Input
                  ref={loginEmailRef}
                  id="login-email"
                  name="email"
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  onBlur={() => markTouched('loginEmail')}
                  placeholder="customer@libsys.dev"
                  autoComplete="email"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  aria-invalid={loginEmailInvalid ? 'true' : 'false'}
                  aria-describedby={loginEmailInvalid ? 'login-email-error' : undefined}
                  required
                />
                {loginEmailInvalid && (
                  <p id="login-email-error" className="text-xs text-rose-400">
                    {loginErrors.loginEmail}
                  </p>
                )}
              </div>

              <div className="space-y-1.5 text-left">
                <label htmlFor="login-password" className="block text-xs font-medium text-neutral-300">
                  Password
                </label>
                <div className="relative">
                  <Input
                    ref={loginPasswordRef}
                    id="login-password"
                    name="password"
                    type={showLoginPassword ? 'text' : 'password'}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    onBlur={() => markTouched('loginPassword')}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    className="pr-10"
                    aria-invalid={loginPasswordInvalid ? 'true' : 'false'}
                    aria-describedby={loginPasswordInvalid ? 'login-password-error' : undefined}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((prev) => !prev)}
                    aria-pressed={showLoginPassword}
                    aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                    aria-describedby="login-password-toggle-warning"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-1 text-neutral-400 hover:text-neutral-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400 cursor-pointer"
                  >
                    {showLoginPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                  <span id="login-password-toggle-warning" className="visually-hidden">
                    Warning: this will display your password on the screen.
                  </span>
                </div>
                {loginPasswordInvalid && (
                  <p id="login-password-error" className="text-xs text-rose-400">
                    {loginErrors.loginPassword}
                  </p>
                )}
              </div>

              <Button type="submit" disabled={loading} className="w-full mt-2">
                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                {loading ? 'Signing in...' : 'Sign In'}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} noValidate className="space-y-3.5">
              <div className="space-y-1.5 text-left">
                <label htmlFor="register-full-name" className="block text-xs font-medium text-neutral-300">
                  Full name
                </label>
                <Input
                  ref={fullNameRef}
                  id="register-full-name"
                  type="text"
                  name="fullName"
                  value={registerForm.fullName}
                  onChange={handleRegisterChange}
                  onBlur={() => markTouched('fullName')}
                  placeholder="Aryan Chavan"
                  autoComplete="name"
                  aria-invalid={fullNameInvalid ? 'true' : 'false'}
                  aria-describedby={fullNameInvalid ? 'register-full-name-error' : undefined}
                  required
                />
                {fullNameInvalid && (
                  <p id="register-full-name-error" className="text-xs text-rose-400">
                    {registerErrors.fullName}
                  </p>
                )}
              </div>

              <div className="space-y-1.5 text-left">
                <label htmlFor="register-email" className="block text-xs font-medium text-neutral-300">
                  Email address
                </label>
                <Input
                  ref={registerEmailRef}
                  id="register-email"
                  type="email"
                  name="email"
                  value={registerForm.email}
                  onChange={handleRegisterChange}
                  onBlur={() => markTouched('registerEmail')}
                  placeholder="customer@libsys.dev"
                  autoComplete="email"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  aria-invalid={registerEmailInvalid ? 'true' : 'false'}
                  aria-describedby={registerEmailInvalid ? 'register-email-error' : undefined}
                  required
                />
                {registerEmailInvalid && (
                  <p id="register-email-error" className="text-xs text-rose-400">
                    {registerErrors.registerEmail}
                  </p>
                )}
              </div>

              <div className="space-y-1.5 text-left">
                <label htmlFor="register-phone" className="block text-xs font-medium text-neutral-300">
                  Phone number (optional)
                </label>
                <Input
                  id="register-phone"
                  type="tel"
                  name="phone"
                  value={registerForm.phone}
                  onChange={handleRegisterChange}
                  placeholder="+91 98765 43210"
                  autoComplete="tel"
                />
              </div>

              <div className="space-y-1.5 text-left">
                <label htmlFor="register-password" className="block text-xs font-medium text-neutral-300">
                  Password
                </label>
                <span id="register-password-hint" className="block text-xs text-neutral-500">
                  Must be at least 8 characters.
                </span>
                <div className="relative">
                  <Input
                    ref={registerPasswordRef}
                    id="register-password"
                    type={showRegisterPassword ? 'text' : 'password'}
                    name="password"
                    value={registerForm.password}
                    onChange={handleRegisterChange}
                    onBlur={() => markTouched('registerPassword')}
                    placeholder="At least 8 characters"
                    autoComplete="new-password"
                    minLength={8}
                    className="pr-10"
                    aria-invalid={registerPasswordInvalid ? 'true' : 'false'}
                    aria-describedby={
                      registerPasswordInvalid
                        ? 'register-password-hint register-password-error'
                        : 'register-password-hint'
                    }
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegisterPassword((prev) => !prev)}
                    aria-pressed={showRegisterPassword}
                    aria-label={showRegisterPassword ? 'Hide password' : 'Show password'}
                    aria-describedby="register-password-toggle-warning"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-1 text-neutral-400 hover:text-neutral-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400 cursor-pointer"
                  >
                    {showRegisterPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                  <span id="register-password-toggle-warning" className="visually-hidden">
                    Warning: this will display your password on the screen.
                  </span>
                </div>
                {registerPasswordInvalid && (
                  <p id="register-password-error" className="text-xs text-rose-400">
                    {registerErrors.registerPassword}
                  </p>
                )}
              </div>

              <fieldset className="space-y-3 rounded-md border border-neutral-800/80 p-3.5">
                <legend className="px-1 text-xs font-medium text-neutral-300">
                  Delivery address (optional)
                </legend>

                <div className="space-y-1.5 text-left">
                  <label htmlFor="register-street" className="block text-xs font-medium text-neutral-300">
                    Street address
                  </label>
                  <Input
                    ref={streetRef}
                    id="register-street"
                    type="text"
                    name="street"
                    value={addressForm.street}
                    onChange={handleAddressChange}
                    onBlur={() => markTouched('street')}
                    placeholder="42 MG Road, Indiranagar"
                    autoComplete="street-address"
                    aria-invalid={streetInvalid ? 'true' : 'false'}
                    aria-describedby={streetInvalid ? 'register-street-error' : undefined}
                  />
                  {streetInvalid && (
                    <p id="register-street-error" className="text-xs text-rose-400">
                      {registerErrors.street}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5 text-left">
                    <label htmlFor="register-city" className="block text-xs font-medium text-neutral-300">
                      City
                    </label>
                    <Input
                      ref={cityRef}
                      id="register-city"
                      type="text"
                      name="city"
                      value={addressForm.city}
                      onChange={handleAddressChange}
                      onBlur={() => markTouched('city')}
                      placeholder="Bengaluru"
                      autoComplete="address-level2"
                      aria-invalid={cityInvalid ? 'true' : 'false'}
                      aria-describedby={cityInvalid ? 'register-city-error' : undefined}
                    />
                    {cityInvalid && (
                      <p id="register-city-error" className="text-xs text-rose-400">
                        {registerErrors.city}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5 text-left">
                    <label htmlFor="register-state" className="block text-xs font-medium text-neutral-300">
                      State
                    </label>
                    <Input
                      ref={stateRef}
                      id="register-state"
                      type="text"
                      name="state"
                      value={addressForm.state}
                      onChange={handleAddressChange}
                      onBlur={() => markTouched('state')}
                      placeholder="Karnataka"
                      autoComplete="address-level1"
                      aria-invalid={stateInvalid ? 'true' : 'false'}
                      aria-describedby={stateInvalid ? 'register-state-error' : undefined}
                    />
                    {stateInvalid && (
                      <p id="register-state-error" className="text-xs text-rose-400">
                        {registerErrors.state}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5 text-left">
                    <label htmlFor="register-postal-code" className="block text-xs font-medium text-neutral-300">
                      Postal code
                    </label>
                    <Input
                      ref={postalCodeRef}
                      id="register-postal-code"
                      type="text"
                      name="postalCode"
                      value={addressForm.postalCode}
                      onChange={handleAddressChange}
                      onBlur={() => markTouched('postalCode')}
                      placeholder="560038"
                      autoComplete="postal-code"
                      aria-invalid={postalCodeInvalid ? 'true' : 'false'}
                      aria-describedby={postalCodeInvalid ? 'register-postal-code-error' : undefined}
                    />
                    {postalCodeInvalid && (
                      <p id="register-postal-code-error" className="text-xs text-rose-400">
                        {registerErrors.postalCode}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5 text-left">
                    <label htmlFor="register-country" className="block text-xs font-medium text-neutral-300">
                      Country
                    </label>
                    <Input
                      id="register-country"
                      type="text"
                      name="country"
                      value={addressForm.country}
                      onChange={handleAddressChange}
                      placeholder="India"
                      autoComplete="country-name"
                    />
                  </div>
                </div>
              </fieldset>

              <Button type="submit" disabled={loading} className="w-full mt-2">
                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                {loading ? 'Creating account...' : 'Create Account'}
              </Button>
            </form>
          )}
        </CardContent>

        <CardFooter className="flex flex-col border-t border-neutral-800/80 pt-4 text-center">
          <p className="text-xs text-neutral-400">
            {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
            <button
              type="button"
              onClick={() => {
                setError(null)
                setTouched({})
                setSubmitAttempted(false)
                setShowLoginPassword(false)
                setShowRegisterPassword(false)
                setMode(mode === 'login' ? 'register' : 'login')
              }}
              className="font-medium text-neutral-200 underline underline-offset-4 hover:text-white cursor-pointer"
            >
              {mode === 'login' ? 'Register' : 'Sign in'}
            </button>
          </p>
        </CardFooter>
      </Card>
    </div>
  )
}
