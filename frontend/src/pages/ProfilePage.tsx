import { useState, useEffect, useRef, FormEvent } from 'react'
import type { AxiosError } from 'axios'
import { AlertCircle, CheckCircle2, Loader2, RotateCcw, ShieldCheck, User } from 'lucide-react'
import Navbar from '../components/Navbar'
import { useAuth } from '../context/AuthContext'
import { authApi, UserProfile } from '../api/auth'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Badge } from '../components/ui/Badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/Card'

interface ProfileFormState {
  fullName: string
  phone: string
  street: string
  city: string
  state: string
  postalCode: string
  country: string
}

function buildFormState(user: UserProfile | null): ProfileFormState {
  return {
    fullName: user?.fullName ?? '',
    phone: user?.phone ?? '',
    street: user?.address?.street ?? '',
    city: user?.address?.city ?? '',
    state: user?.address?.state ?? '',
    postalCode: user?.address?.postalCode ?? '',
    country: user?.address?.country ?? 'India',
  }
}

export default function ProfilePage() {
  const { user, isLoading, refresh } = useAuth()

  const [form, setForm] = useState<ProfileFormState>(() => buildFormState(user))
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const fullNameRef = useRef<HTMLInputElement>(null)
  const streetRef = useRef<HTMLInputElement>(null)
  const cityRef = useRef<HTMLInputElement>(null)
  const stateRef = useRef<HTMLInputElement>(null)
  const postalCodeRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setForm(buildFormState(user))
  }, [user])

  const initialForm = buildFormState(user)
  const isDirty =
    form.fullName !== initialForm.fullName ||
    form.phone !== initialForm.phone ||
    form.street !== initialForm.street ||
    form.city !== initialForm.city ||
    form.state !== initialForm.state ||
    form.postalCode !== initialForm.postalCode ||
    form.country !== initialForm.country

  function markTouched(field: string) {
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }))
  }

  function shouldShowError(field: string): boolean {
    return Boolean(submitAttempted || touched[field])
  }

  function validateForm() {
    const errors: Record<string, string> = {}

    if (!form.fullName.trim()) {
      errors.fullName = 'Full name is required.'
    } else if (form.fullName.trim().length < 2) {
      errors.fullName = 'Full name must be at least 2 characters.'
    }

    const hasAddressInput = Boolean(
      form.street.trim() ||
        form.city.trim() ||
        form.state.trim() ||
        form.postalCode.trim()
    )

    if (hasAddressInput) {
      if (!form.street.trim()) errors.street = 'Street address is required.'
      if (!form.city.trim()) errors.city = 'City is required.'
      if (!form.state.trim()) errors.state = 'State is required.'
      if (!form.postalCode.trim()) errors.postalCode = 'Postal code is required.'
    }

    return { errors, hasAddressInput }
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: value }))
    if (success) setSuccess(null)
  }

  function handleReset() {
    setForm(buildFormState(user))
    setTouched({})
    setSubmitAttempted(false)
    setError(null)
    setSuccess(null)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (saving) return

    setSubmitAttempted(true)
    setError(null)
    setSuccess(null)

    const { errors, hasAddressInput } = validateForm()
    if (Object.keys(errors).length > 0) {
      setError('Please correct the highlighted fields before saving.')
      if (errors.fullName) fullNameRef.current?.focus()
      else if (errors.street) streetRef.current?.focus()
      else if (errors.city) cityRef.current?.focus()
      else if (errors.state) stateRef.current?.focus()
      else if (errors.postalCode) postalCodeRef.current?.focus()
      return
    }

    setSaving(true)
    try {
      await authApi.updateProfile({
        fullName: form.fullName.trim(),
        phone: form.phone.trim() || undefined,
        ...(hasAddressInput
          ? {
              address: {
                street: form.street.trim(),
                city: form.city.trim(),
                state: form.state.trim(),
                postalCode: form.postalCode.trim(),
                country: form.country.trim() || 'India',
              },
            }
          : {}),
      })
      await refresh()
      setTouched({})
      setSubmitAttempted(false)
      setSuccess('Your profile details have been updated.')
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: string }>
      setError(axiosErr.response?.data?.error || 'Failed to update profile. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const { errors } = validateForm()
  const fullNameInvalid = shouldShowError('fullName') && Boolean(errors.fullName)
  const streetInvalid = shouldShowError('street') && Boolean(errors.street)
  const cityInvalid = shouldShowError('city') && Boolean(errors.city)
  const stateInvalid = shouldShowError('state') && Boolean(errors.state)
  const postalCodeInvalid = shouldShowError('postalCode') && Boolean(errors.postalCode)

  const formattedMemberSince = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : '—'

  return (
    <div className="flex min-h-screen flex-col bg-[#09090b] text-neutral-100">
      <Navbar />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-2 border-b border-neutral-800 pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-neutral-100">
              Customer Profile
            </h1>
            <p className="mt-0.5 text-xs text-neutral-400">
              Review your account membership details and update your contact or delivery address.
            </p>
          </div>
          {user && (
            <Badge
              variant={user.isActive ? 'default' : 'outline'}
              className="w-fit text-xs"
            >
              {user.isActive ? 'Active Member' : 'Inactive Account'}
            </Badge>
          )}
        </div>

        {isLoading ? (
          <div
            role="status"
            aria-live="polite"
            className="mt-8 flex items-center justify-center gap-2.5 rounded-md border border-neutral-800 bg-neutral-950 p-8 text-sm text-neutral-400"
          >
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Loading profile…</span>
          </div>
        ) : !user ? (
          <div
            role="alert"
            className="mt-8 flex items-center gap-2.5 rounded-md border border-neutral-800 bg-neutral-950 p-6 text-sm text-neutral-300"
          >
            <AlertCircle className="h-4 w-4 text-neutral-400" aria-hidden="true" />
            <span>Unable to load account details. Please refresh or sign in again.</span>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-1 border-neutral-800 bg-[#09090b]">
              <CardHeader className="pb-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-neutral-400" aria-hidden="true" />
                  <CardTitle className="text-sm">Account Metadata</CardTitle>
                </div>
                <CardDescription>
                  Managed by library administration and read-only.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="space-y-1">
                  <div className="text-xs text-neutral-400">Email address</div>
                  <div className="text-sm font-medium text-neutral-100 break-all">
                    {user.email}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-xs text-neutral-400">Customer ID</div>
                  <div className="text-sm font-medium text-neutral-100 tabular-nums">
                    #{user.customerId ?? user.userId}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-xs text-neutral-400">Member since</div>
                  <div className="text-sm text-neutral-200 tabular-nums">
                    {formattedMemberSince}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-xs text-neutral-400">Account status</div>
                  <div className="text-sm text-neutral-200">
                    {user.isActive ? 'Active' : 'Inactive'}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2 border-neutral-800 bg-[#09090b]">
              <CardHeader className="pb-4">
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-neutral-400" aria-hidden="true" />
                  <CardTitle className="text-sm">Contact &amp; Delivery Details</CardTitle>
                </div>
                <CardDescription>
                  Keep your phone number and delivery address current for courier dispatches.
                </CardDescription>
              </CardHeader>

              <CardContent>
                <form onSubmit={handleSubmit} noValidate className="space-y-4">
                  {error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-md border border-rose-900/60 bg-rose-950/30 p-3 text-xs text-rose-200"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" aria-hidden="true" />
                      <span>{error}</span>
                    </div>
                  )}

                  {success && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="flex items-start gap-2 rounded-md border border-emerald-900/60 bg-emerald-950/30 p-3 text-xs text-emerald-200"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" aria-hidden="true" />
                      <span>{success}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label htmlFor="profile-full-name" className="block text-xs font-medium text-neutral-300">
                        Full name
                      </label>
                      <Input
                        ref={fullNameRef}
                        id="profile-full-name"
                        name="fullName"
                        type="text"
                        value={form.fullName}
                        onChange={handleChange}
                        onBlur={() => markTouched('fullName')}
                        autoComplete="name"
                        aria-invalid={fullNameInvalid ? 'true' : 'false'}
                        aria-describedby={fullNameInvalid ? 'profile-full-name-error' : undefined}
                        required
                      />
                      {fullNameInvalid && (
                        <p id="profile-full-name-error" className="text-xs text-rose-400">
                          {errors.fullName}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="profile-phone" className="block text-xs font-medium text-neutral-300">
                        Phone number
                      </label>
                      <Input
                        id="profile-phone"
                        name="phone"
                        type="tel"
                        value={form.phone}
                        onChange={handleChange}
                        placeholder="+91 98765 43210"
                        autoComplete="tel"
                      />
                    </div>
                  </div>

                  <fieldset className="space-y-3.5 rounded-md border border-neutral-800/80 p-4">
                    <legend className="px-1 text-xs font-medium text-neutral-300">
                      Delivery address
                    </legend>

                    <div className="space-y-1.5">
                      <label htmlFor="profile-street" className="block text-xs font-medium text-neutral-300">
                        Street address
                      </label>
                      <Input
                        ref={streetRef}
                        id="profile-street"
                        name="street"
                        type="text"
                        value={form.street}
                        onChange={handleChange}
                        onBlur={() => markTouched('street')}
                        placeholder="42 MG Road, Indiranagar"
                        autoComplete="street-address"
                        aria-invalid={streetInvalid ? 'true' : 'false'}
                        aria-describedby={streetInvalid ? 'profile-street-error' : undefined}
                      />
                      {streetInvalid && (
                        <p id="profile-street-error" className="text-xs text-rose-400">
                          {errors.street}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label htmlFor="profile-city" className="block text-xs font-medium text-neutral-300">
                          City
                        </label>
                        <Input
                          ref={cityRef}
                          id="profile-city"
                          name="city"
                          type="text"
                          value={form.city}
                          onChange={handleChange}
                          onBlur={() => markTouched('city')}
                          placeholder="Bengaluru"
                          autoComplete="address-level2"
                          aria-invalid={cityInvalid ? 'true' : 'false'}
                          aria-describedby={cityInvalid ? 'profile-city-error' : undefined}
                        />
                        {cityInvalid && (
                          <p id="profile-city-error" className="text-xs text-rose-400">
                            {errors.city}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="profile-state" className="block text-xs font-medium text-neutral-300">
                          State
                        </label>
                        <Input
                          ref={stateRef}
                          id="profile-state"
                          name="state"
                          type="text"
                          value={form.state}
                          onChange={handleChange}
                          onBlur={() => markTouched('state')}
                          placeholder="Karnataka"
                          autoComplete="address-level1"
                          aria-invalid={stateInvalid ? 'true' : 'false'}
                          aria-describedby={stateInvalid ? 'profile-state-error' : undefined}
                        />
                        {stateInvalid && (
                          <p id="profile-state-error" className="text-xs text-rose-400">
                            {errors.state}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label htmlFor="profile-postal-code" className="block text-xs font-medium text-neutral-300">
                          Postal code
                        </label>
                        <Input
                          ref={postalCodeRef}
                          id="profile-postal-code"
                          name="postalCode"
                          type="text"
                          value={form.postalCode}
                          onChange={handleChange}
                          onBlur={() => markTouched('postalCode')}
                          placeholder="560038"
                          autoComplete="postal-code"
                          aria-invalid={postalCodeInvalid ? 'true' : 'false'}
                          aria-describedby={postalCodeInvalid ? 'profile-postal-code-error' : undefined}
                        />
                        {postalCodeInvalid && (
                          <p id="profile-postal-code-error" className="text-xs text-rose-400">
                            {errors.postalCode}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="profile-country" className="block text-xs font-medium text-neutral-300">
                          Country
                        </label>
                        <Input
                          id="profile-country"
                          name="country"
                          type="text"
                          value={form.country}
                          onChange={handleChange}
                          placeholder="India"
                          autoComplete="country-name"
                        />
                      </div>
                    </div>
                  </fieldset>

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-neutral-800 pt-4">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleReset}
                      disabled={saving || !isDirty}
                      className="gap-1.5"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Cancel</span>
                    </Button>
                    <Button type="submit" disabled={saving}>
                      {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                      {saving ? 'Saving changes...' : 'Save changes'}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        )}
      </main>
    </div>
  )
}

