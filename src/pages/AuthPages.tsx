import { useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Eye, EyeOff, LockKeyhole, Mail, Phone, ShieldCheck, UserRound, LoaderCircle } from 'lucide-react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import Header from '../components/Header'
import Footer from '../components/Footer'
import { ApiError, authApi } from '../lib/api'
import { useAuth } from '../context/AuthContext'

type Status = { kind: 'error' | 'success' | 'info'; message: string } | null
type FieldErrors = Record<string, string>

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const normalizeMobile = (value: string) => value.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '')
const validMobile = (value: string) => /^[6-9]\d{9}$/.test(normalizeMobile(value))
const validEmail = (value: string) => emailPattern.test(value.trim())
const validPassword = (value: string) => value.length >= 12 && /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value)

function errorMessage(error: unknown) {
  if (error instanceof ApiError) return error.message
  return 'The request could not be completed. Please try again.'
}

function passwordScore(password: string) {
  return [password.length >= 12, /[a-z]/.test(password) && /[A-Z]/.test(password), /\d/.test(password), /[^A-Za-z0-9]/.test(password)].filter(Boolean).length
}

function PasswordStrength({ password }: { password: string }) {
  if (!password) return <p className="password-hint">Use 12+ characters with upper and lower case letters and a number.</p>
  const score = passwordScore(password)
  const label = score <= 1 ? 'Just starting' : score === 2 ? 'Getting stronger' : score === 3 ? 'Good strength' : 'Strong password'
  return <div className="password-strength" aria-live="polite"><div className="strength-bars">{[1, 2, 3, 4].map(step => <span key={step} className={step <= score ? `strength-${score}` : ''}/>)}</div><span>{label}</span></div>
}

function AuthShell({ eyebrow, children }: { eyebrow: string; children: ReactNode }) {
  return <main className="auth-page phase-auth-page"><div className="auth-photo"><img src="/images/full-sleeve-editorial.png" alt="Stillform menswear campaign"/><div><span className="eyebrow">A BETTER KIND OF EVERYDAY</span><p>Feel good.<br/><em>Look like you.</em></p><span>Thoughtful essentials, made in India.</span></div><span className="auth-photo-mark">STILLFORM · 001</span></div><div className="auth-panel"><Link to="/" className="auth-back"><ArrowLeft size={15}/> BACK TO SHOP</Link><div className="auth-form-wrap"><span className="eyebrow">{eyebrow}</span>{children}<div className="auth-trust"><ShieldCheck size={15}/> PASSWORDS ARE HASHED BY THE ACCOUNT SERVICE</div></div></div></main>
}

function InlineStatus({ status }: { status: Status }) {
  if (!status) return null
  return <div className={`auth-status auth-status-${status.kind}`} role={status.kind === 'error' ? 'alert' : 'status'}>{status.kind === 'success' ? <Check size={15}/> : status.kind === 'error' ? <span className="status-mark">!</span> : <ShieldCheck size={15}/>}<span>{status.message}</span></div>
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? <span className="field-error" id={`${id}-error`}>{message}</span> : null
}

function PasswordField({ id, label, value, onChange, error, autoComplete, showStrength = false, confirmation = false }: {
  id: string; label: string; value: string; onChange: (value: string) => void; error?: string; autoComplete: string; showStrength?: boolean; confirmation?: boolean
}) {
  const [visible, setVisible] = useState(false)
  return <label className="phase-auth-field" htmlFor={id}>{label}<div className={`input-with-icon ${error ? 'has-error' : ''}`}><LockKeyhole/><input id={id} name={id} aria-label={label} type={visible ? 'text' : 'password'} value={value} onChange={event => onChange(event.target.value)} autoComplete={autoComplete} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : showStrength ? `${id}-strength` : undefined} placeholder={confirmation ? 'Enter your password again' : 'At least 12 characters'} minLength={confirmation ? undefined : 12}/><button type="button" className="show-password" onClick={() => setVisible(!visible)} aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}>{visible ? <EyeOff size={15}/> : <Eye size={15}/>}<span>{visible ? 'HIDE' : 'SHOW'}</span></button></div><FieldError id={id} message={error}/>{showStrength && <div id={`${id}-strength`}><PasswordStrength password={value}/></div>}</label>
}

export function LoginPage({ adminOnly = false }: { adminOnly?: boolean }) {
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState<Status>(null)
  const [errors, setErrors] = useState<FieldErrors>({})
  const { signIn, signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const next: FieldErrors = {}
    if (!identifier.trim()) next.identifier = 'Enter your email address or mobile number.'
    else if (!validEmail(identifier) && !validMobile(identifier)) next.identifier = 'Enter a valid email or 10-digit Indian mobile number.'
    if (!password) next.password = 'Enter your password.'
    setErrors(next)
    if (Object.keys(next).length) { setStatus({ kind: 'error', message: 'A couple of details need your attention.' }); return }
    setLoading(true); setStatus(null)
    try {
      const user = await signIn(identifier.trim(), password, remember)
      setPassword('')
      if (adminOnly && user.role !== 'admin') {
        await signOut()
        setStatus({ kind: 'error', message: 'This account does not have administrator access.' })
        return
      }
      const destination = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ?? '/account'
      navigate(adminOnly ? '/admin' : destination, { replace: true })
    } catch (error) {
      setStatus({ kind: 'error', message: errorMessage(error) })
    } finally { setLoading(false) }
  }

  return <><Header/><AuthShell eyebrow={adminOnly ? 'STILLFORM · STORE ADMIN' : 'WELCOME BACK'}><h1>{adminOnly ? 'Welcome to your studio.' : 'Good to have you back.'}</h1><p className="auth-sub">{adminOnly ? 'Sign in with your administrator account to manage the store.' : 'Sign in to pick up right where you left off.'}</p><InlineStatus status={status}/><form className="auth-form phase-auth-form" noValidate onSubmit={submit}>
    <label className="phase-auth-field" htmlFor="login-identifier">Email or mobile number<div className={`input-with-icon ${errors.identifier ? 'has-error' : ''}`}><UserRound/><input id="login-identifier" name="identifier" type="text" value={identifier} onChange={event => { setIdentifier(event.target.value); setErrors({ ...errors, identifier: '' }) }} autoComplete="username" aria-invalid={Boolean(errors.identifier)} aria-describedby={errors.identifier ? 'login-identifier-error' : undefined} placeholder="you@example.com or 98765 43210"/></div><FieldError id="login-identifier" message={errors.identifier}/></label>
    <PasswordField id="login-password" label="Password" value={password} onChange={value => { setPassword(value); setErrors({ ...errors, password: '' }) }} error={errors.password} autoComplete="current-password"/>
    <div className="auth-options"><label className="remember"><input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)}/> Remember me</label><Link to="/forgot-password">Forgot password?</Link></div>
    <button className="button button-dark auth-submit" disabled={loading}>{loading ? <>SIGNING IN <LoaderCircle className="auth-spinner" size={16}/></> : <>SIGN IN <ArrowRight size={17}/></>}</button>
  </form>{!adminOnly && <div className="auth-switch"><span>New around here?</span> <Link to="/register">Create an account <ArrowUpRight size={14}/></Link></div>}</AuthShell><Footer/></>
}

export function RegistrationPage() {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [mobile, setMobile] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [terms, setTerms] = useState(false)
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState<Status>(null)
  const [errors, setErrors] = useState<FieldErrors>({})
  const { register } = useAuth()
  const navigate = useNavigate()

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const next: FieldErrors = {}
    if (fullName.trim().length < 2) next.fullName = 'Enter your name.'
    if (!validEmail(email)) next.email = 'Enter a valid email address.'
    if (!validMobile(mobile)) next.mobile = 'Enter a valid 10-digit Indian mobile number.'
    if (!validPassword(password)) next.password = 'Use 12+ characters with upper and lower case letters and a number.'
    if (password !== confirmation) next.confirmation = 'Your passwords do not match.'
    if (!terms) next.terms = 'Please agree to the terms to continue.'
    setErrors(next)
    if (Object.keys(next).length) { setStatus({ kind: 'error', message: 'Please review the highlighted details before continuing.' }); return }
    setLoading(true); setStatus(null)
    try {
      await register({ full_name: fullName.trim(), email: email.trim(), mobile: `+91${normalizeMobile(mobile)}`, password })
      setPassword(''); setConfirmation('')
      navigate('/account', { replace: true })
    } catch (error) {
      setStatus({ kind: 'error', message: errorMessage(error) })
    } finally { setLoading(false) }
  }

  return <><Header/><AuthShell eyebrow="A GOOD PLACE TO BEGIN"><h1>Make yourself at home.</h1><p className="auth-sub">Create a profile for a more personal way to shop.</p><InlineStatus status={status}/><form className="auth-form phase-auth-form registration-form" noValidate onSubmit={submit}>
    <label className="phase-auth-field" htmlFor="register-name">Full name<div className={`input-with-icon ${errors.fullName ? 'has-error' : ''}`}><UserRound/><input id="register-name" value={fullName} onChange={event => { setFullName(event.target.value); setErrors({ ...errors, fullName: '' }) }} autoComplete="name" placeholder="Your name" aria-invalid={Boolean(errors.fullName)} aria-describedby={errors.fullName ? 'register-name-error' : undefined}/></div><FieldError id="register-name" message={errors.fullName}/></label>
    <label className="phase-auth-field" htmlFor="register-email">Email address<div className={`input-with-icon ${errors.email ? 'has-error' : ''}`}><Mail/><input id="register-email" type="email" value={email} onChange={event => { setEmail(event.target.value); setErrors({ ...errors, email: '' }) }} autoComplete="email" placeholder="you@example.com" aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'register-email-error' : undefined}/></div><FieldError id="register-email" message={errors.email}/></label>
    <label className="phase-auth-field" htmlFor="register-mobile">Mobile number<div className={`input-with-icon ${errors.mobile ? 'has-error' : ''}`}><Phone/><span className="phone-prefix">+91</span><input id="register-mobile" type="tel" value={mobile} onChange={event => { setMobile(event.target.value); setErrors({ ...errors, mobile: '' }) }} autoComplete="tel-national" placeholder="98765 43210" aria-invalid={Boolean(errors.mobile)} aria-describedby={errors.mobile ? 'register-mobile-error' : undefined}/></div><FieldError id="register-mobile" message={errors.mobile}/></label>
    <PasswordField id="register-password" label="Password" value={password} onChange={value => { setPassword(value); setErrors({ ...errors, password: '' }) }} error={errors.password} autoComplete="new-password" showStrength/>
    <PasswordField id="register-confirmation" label="Confirm password" value={confirmation} onChange={value => { setConfirmation(value); setErrors({ ...errors, confirmation: '' }) }} error={errors.confirmation} autoComplete="new-password" confirmation/>
    <div><label className={`terms-check ${errors.terms ? 'terms-error' : ''}`}><input type="checkbox" checked={terms} onChange={event => { setTerms(event.target.checked); setErrors({ ...errors, terms: '' }) }} aria-invalid={Boolean(errors.terms)} aria-describedby={errors.terms ? 'register-terms-error' : undefined}/><span>I agree to the <Link to="/terms">Terms and Conditions</Link> and Privacy Policy.</span></label><FieldError id="register-terms" message={errors.terms}/></div>
    <button className="button button-dark auth-submit" disabled={loading}>{loading ? <>CREATING ACCOUNT <LoaderCircle className="auth-spinner" size={16}/></> : <>CREATE ACCOUNT <ArrowRight size={17}/></>}</button>
  </form><div className="auth-switch"><span>Already have an account?</span> <Link to="/login">Sign in <ArrowUpRight size={14}/></Link></div></AuthShell><Footer/></>
}

export function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState<Status>(null)
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!validEmail(identifier) && !validMobile(identifier)) {
      setError('Enter a valid email address or 10-digit Indian mobile number.')
      setStatus({ kind: 'error', message: 'Check the contact detail and try again.' })
      return
    }
    setError(''); setLoading(true); setStatus(null)
    try {
      await authApi.requestReset(identifier.trim())
      setStatus({ kind: 'success', message: 'If an account matches, recovery instructions will be sent once email/SMS delivery is configured.' })
    } catch (reason) { setStatus({ kind: 'error', message: errorMessage(reason) }) }
    finally { setLoading(false) }
  }
  return <><Header/><AuthShell eyebrow="A WAY BACK IN"><h1>Let’s get you back.</h1><p className="auth-sub">Enter the email or mobile number connected to your account.</p><InlineStatus status={status}/><form className="auth-form phase-auth-form" noValidate onSubmit={submit}><label className="phase-auth-field" htmlFor="forgot-identifier">Email or mobile number<div className={`input-with-icon ${error ? 'has-error' : ''}`}><Mail/><input id="forgot-identifier" value={identifier} onChange={event => { setIdentifier(event.target.value); setError('') }} autoComplete="username" placeholder="you@example.com or 98765 43210" aria-invalid={Boolean(error)} aria-describedby={error ? 'forgot-identifier-error' : undefined}/></div><FieldError id="forgot-identifier" message={error}/></label><button className="button button-dark auth-submit" disabled={loading}>{loading ? <>SENDING REQUEST <LoaderCircle className="auth-spinner" size={16}/></> : <>CONTINUE <ArrowRight size={17}/></>}</button></form><div className="auth-switch"><span>Remembered it?</span> <Link to="/login">Back to sign in <ArrowUpRight size={14}/></Link></div></AuthShell><Footer/></>
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const [token, setToken] = useState(searchParams.get('token') ?? '')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState<Status>(null)
  const [complete, setComplete] = useState(false)
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const next: FieldErrors = {}
    if (token.trim().length < 20) next.token = 'Open the reset link from your email or enter its token.'
    if (!validPassword(password)) next.password = 'Use 12+ characters with upper and lower case letters and a number.'
    if (password !== confirmation) next.confirmation = 'Your passwords do not match.'
    setErrors(next)
    if (Object.keys(next).length) { setStatus({ kind: 'error', message: 'Please resolve the highlighted fields.' }); return }
    setLoading(true); setStatus(null)
    try {
      await authApi.resetPassword(token.trim(), password)
      setPassword(''); setConfirmation(''); setComplete(true)
      setStatus({ kind: 'success', message: 'Password updated. Sign in again with your new password.' })
    } catch (reason) { setStatus({ kind: 'error', message: errorMessage(reason) }) }
    finally { setLoading(false) }
  }
  return <><Header/><AuthShell eyebrow="A FRESH START"><h1>Choose a new password.</h1><p className="auth-sub">Use the secure reset token from your recovery email.</p><InlineStatus status={status}/>{!complete ? <form className="auth-form phase-auth-form" noValidate onSubmit={submit}><label className="phase-auth-field" htmlFor="reset-token">Reset token<input id="reset-token" className="reset-token-input" value={token} onChange={event => { setToken(event.target.value); setErrors({ ...errors, token: '' }) }} autoComplete="one-time-code" aria-invalid={Boolean(errors.token)}/><FieldError id="reset-token" message={errors.token}/></label><PasswordField id="reset-password" label="New password" value={password} onChange={value => { setPassword(value); setErrors({ ...errors, password: '' }) }} error={errors.password} autoComplete="new-password" showStrength/><PasswordField id="reset-confirmation" label="Confirm new password" value={confirmation} onChange={value => { setConfirmation(value); setErrors({ ...errors, confirmation: '' }) }} error={errors.confirmation} autoComplete="new-password" confirmation/><button className="button button-dark auth-submit" disabled={loading}>{loading ? <>SAVING PASSWORD <LoaderCircle className="auth-spinner" size={16}/></> : <>RESET PASSWORD <ArrowRight size={17}/></>}</button></form> : <Link className="button button-dark auth-submit reset-back" to="/login">BACK TO SIGN IN <ArrowRight size={16}/></Link>}<div className="auth-switch"><span>Need a recovery link?</span> <Link to="/forgot-password">Forgot password <ArrowUpRight size={14}/></Link></div></AuthShell><Footer/></>
}
