import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff, AlertCircle, Mail, ShieldCheck, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { authAPI } from '../api/axios';
import { Modal, FormField, AnimatedLogo } from '../components/ui';
import { errorMessage } from '../lib/format';
import { getCurrentLocation } from '../lib/geolocation';
import { isLowPowerDevice } from '../lib/perfTier';

// All of the following arrays are fixed (not re-randomized per render) so
// none of these ambient layers ever causes a reflow or a visual "jump" on
// re-render — every one is only generated once, on module load.

// Layer 3 — diagonal light beams: each its own angle/peak opacity/speed/
// delay so none of the sweeps ever move in lockstep.
const BEAMS = [
  { top: '8%', angle: -16, peak: 0.6, duration: 27, delay: 0 },
  { top: '34%', angle: -22, peak: 0.45, duration: 42, delay: -14 },
  { top: '58%', angle: -12, peak: 0.5, duration: 34, delay: -6 },
  { top: '80%', angle: -20, peak: 0.4, duration: 55, delay: -30 },
];

// Layer 4 — floating 3D glass ribbons ("glass bridges"): kept off to the
// sides so they never cross behind the logo or the Sign In card. Each
// carries its own rotation range, drift distance, depth (translateZ) and
// duration so every ribbon tumbles through 3D space differently.
const RIBBONS = [
  { top: '6%', left: '4%', w: 260, h: 120, rx0: 10, ry0: -14, rz0: 6, rx1: -16, ry1: 18, rz1: -8, dx: 22, dy: -26, tz: 60, opLo: 0.55, opHi: 0.9, duration: 38 },
  { top: '68%', left: '2%', w: 220, h: 100, rx0: -8, ry0: 12, rz0: -4, rx1: 14, ry1: -10, rz1: 10, dx: -18, dy: 22, tz: 40, opLo: 0.5, opHi: 0.85, duration: 49 },
  { top: '14%', left: '80%', w: 300, h: 140, rx0: 6, ry0: 16, rz0: -6, rx1: -12, ry1: -20, rz1: 8, dx: -24, dy: 20, tz: 70, opLo: 0.55, opHi: 0.9, duration: 61 },
  { top: '74%', left: '84%', w: 210, h: 95, rx0: -12, ry0: -8, rz0: 5, rx1: 18, ry1: 14, rz1: -10, dx: 20, dy: -18, tz: 30, opLo: 0.45, opHi: 0.8, duration: 27 },
];

// Layer 5 — floating glass rings (large translucent rings / abstract glass
// architecture): each its own tilt range and duration.
const RINGS = [
  { top: '20%', left: '10%', size: 130, rx0: 58, ry0: 0, rx1: 66, ry1: 180, op: 0.6, duration: 44 },
  { top: '64%', left: '88%', size: 100, rx0: 50, ry0: 0, rx1: 58, ry1: 180, op: 0.55, duration: 57 },
];

// Layer 6 — rotating glass arcs (partial rings): each its own radius/speed.
const ARCS = [
  { top: '10%', left: '92%', size: 220, duration: 70 },
  { top: '80%', left: '6%', size: 170, duration: 52 },
];

// Layer 7 — floating translucent glass spheres.
const SPHERES = [
  { top: '30%', left: '92%', size: 46, dx: 14, dy: -20, op: 0.75, duration: 20 },
  { top: '84%', left: '14%', size: 34, dx: -12, dy: 16, op: 0.7, duration: 26 },
  { top: '48%', left: '5%', size: 26, dx: 10, dy: -14, op: 0.65, duration: 17 },
];

// Layer 8 — tiny sparkle / crystal-fragment glints, twinkling independently.
// Count trimmed from 14 -> 8: each is cheap on its own, but every one is
// still a separately-composited, continuously-animated layer, and this adds
// up across the whole scene (see isLowPowerDevice()'s doc comment for the
// full picture) — noticeably fewer of these was one of the changes that
// actually moved the needle on weaker hardware, without the field reading
// as noticeably sparser.
const SPARKLES = Array.from({ length: 8 }, (_, i) => ({
  top: `${(i * 17 + 6) % 92}%`,
  left: `${(i * 29 + 4) % 96}%`,
  opacity: 0.55 + ((i * 13) % 40) / 100,
  duration: 5 + ((i * 3) % 6),
  delay: -(i * 1.1),
}));

// Layer 9 — volumetric particles: varied size/opacity/duration/delay, each
// on a loose non-repeating drift path (see .auth-glow-particle's keyframe,
// which reads --p1x/--p1y/--p2x/--p2y/--p3x/--p3y per-particle).
// Count trimmed from 22 -> 12 for the same reason as SPARKLES above.
const PARTICLES = Array.from({ length: 12 }, (_, i) => ({
  left: `${(i * 37 + 5) % 100}%`,
  size: 1.5 + ((i * 7) % 4),
  opacity: 0.4 + ((i * 11) % 40) / 100,
  duration: 16 + ((i * 5) % 18),
  delay: -(i * 1.7),
  p1x: `${((i * 13) % 27) - 13}px`, p1y: `${-14 - ((i * 9) % 12)}px`,
  p2x: `${((i * 19) % 33) - 16}px`, p2y: `${-30 - ((i * 7) % 16)}px`,
  p3x: `${((i * 23) % 29) - 14}px`, p3y: `${-48 - ((i * 11) % 20)}px`,
}));

// Layer 11 — enormous, barely-visible glass waves, each at a very different
// vertical position/duration so they never appear to move as one.
const WAVES = [
  { top: '18%', duration: 68, delay: 0 },
  { top: '52%', duration: 90, delay: -30 },
  { top: '86%', duration: 55, delay: -18 },
];

// Layer 13 — ambient reflections: long, unsynchronized cycles so each one
// appears, sweeps, fades, and only returns much later, independently of
// the others.
const REFLECTIONS = [
  { duration: 46, delay: 0 },
  { duration: 63, delay: -28 },
];

/** True once, read synchronously so the very first render already knows
 * whether to skip the pointer-driven tilt/parallax (keeps things simple
 * — no layout jump from a later effect switching it off). */
const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [setupSession, setSetupSession] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const { login, completeFirstLoginPassword } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const sceneRef = useRef(null);
  const logoBoxRef = useRef(null);
  const logoHaloRef = useRef(null);
  const reducedMotion = useMemo(prefersReducedMotion, []);
  // Computed once via a synchronous CPU probe (see lib/perfTier.js) — true
  // on genuinely weak/"potato" hardware, regardless of whether it's a
  // phone, a laptop or a desktop. Gates out the heaviest background layers
  // (the 3D-tumbling glass ribbons/rings, spheres, waves, reflections) and
  // switches AnimatedLogo to its plain static frame instead of the looping
  // shatter animation, so those devices get a lighter, still-polished page
  // instead of a stuttery one. Mid/high-end hardware is completely
  // unaffected and keeps the full effect exactly as before.
  const lowPower = useMemo(isLowPowerDevice, []);

  // Subtle pointer-driven depth: a small tilt on the card and independent
  // parallax drift on the background layers. Pure CSS custom properties
  // updated via rAF-throttled transform writes only — no layout reads in
  // the handler, so this never triggers layout thrashing. Skipped
  // entirely for touch devices, prefers-reduced-motion, and low-power
  // devices (one more continuous per-frame cost removed for them).
  useEffect(() => {
    if (reducedMotion || lowPower) return undefined;
    const el = sceneRef.current;
    if (!el) return undefined;
    let raf = null;
    const onMove = (e) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = null;
        const rect = el.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        el.style.setProperty('--tilt-x', (nx * 4).toFixed(2));
        el.style.setProperty('--tilt-y', (-ny * 4).toFixed(2));
        el.style.setProperty('--px', `${(nx * 18).toFixed(1)}px`);
        el.style.setProperty('--py', `${(ny * 18).toFixed(1)}px`);
      });
    };
    const onLeave = () => {
      el.style.setProperty('--tilt-x', 0);
      el.style.setProperty('--tilt-y', 0);
      el.style.setProperty('--px', '0px');
      el.style.setProperty('--py', '0px');
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [reducedMotion, lowPower]);

  // Size the logo's glass glow to the logo itself: measure the actual
  // rendered box of the AnimatedLogo wrapper (which always matches the
  // real image dimensions at the current height, per .dl-logo__sizer) and
  // write it straight onto the halo element as CSS custom properties, so
  // .auth-logo-halo's width/height (index.css) can be a calc() off the
  // logo's real size plus fixed padding — no React state, no re-render,
  // just a direct style write, same technique as the pointer-tilt effect
  // above. Re-measures on any layout change (viewport resize, the logo
  // image finishing load, a text-zoom, etc.) via ResizeObserver so the
  // glow never drifts out of sync with the logo across screen sizes.
  useEffect(() => {
    const box = logoBoxRef.current;
    const halo = logoHaloRef.current;
    if (!box || !halo) return undefined;
    const apply = () => {
      const { width, height } = box.getBoundingClientRect();
      if (width > 0 && height > 0) {
        halo.style.setProperty('--logo-w', `${width.toFixed(1)}px`);
        halo.style.setProperty('--logo-h', `${height.toFixed(1)}px`);
      }
    };
    apply();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', apply);
      return () => window.removeEventListener('resize', apply);
    }
    const ro = new ResizeObserver(apply);
    ro.observe(box);
    return () => ro.disconnect();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      // Attempts to read the device's current location so the server can
      // apply office geo-fencing when it's turned on for this account's
      // role (see server/services/accessControlService.js). This never
      // blocks or fails the submit itself — if permission is denied, the
      // browser doesn't support it, or it times out, `geo` is simply null
      // and the login proceeds without it; the server is the one that
      // decides whether a missing location matters for this particular
      // account. Roles exempt from geo-fencing (CEO/CTO/Project Head) are
      // unaffected either way.
      const geo = await getCurrentLocation();
      const resData = await login(email.trim(), password, remember, geo);
      if (resData?.mustChangePassword) {
        setSetupSession({ token: resData.passwordSetupToken, email: resData.email });
        setPassword('');
        toast.success('One-time password verified. Create your new password to continue.');
        return;
      }
      toast.success('Welcome back');
      setSuccess(true);
      navigate(location.state?.from || '/dashboard', { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Sign in failed. Check your email and password.'));
      setShake(true);
      setTimeout(() => setShake(false), 420);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateOwnPassword = async (e) => {
    e.preventDefault();
    if (submitting || !setupSession) return;
    setError('');
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&]).{8,}$/.test(newPassword)) {
      setError('Password must be 8+ characters with uppercase, lowercase, number, and special character (@$!%*?&).');
      return;
    }
    setSubmitting(true);
    try {
      await completeFirstLoginPassword(setupSession.token, newPassword);
      toast.success('Password created. Welcome to your workspace!');
      setSuccess(true);
      navigate(location.state?.from || '/dashboard', { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Failed to set password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div ref={sceneRef} className="auth-scene flex min-h-screen items-center justify-center p-4">
      {/* Premium light-theme "glass architecture" background — thirteen
          independent depth layers (base wash, glow wash, diagonal beams, 3D
          glass ribbons, glass rings, glass arcs, glass spheres, sparkles,
          volumetric particles, tinted fog, giant glass waves, a faint
          blueprint grid and slow ambient reflections), every one animated
          with transform/opacity/filter only (GPU-composited) on its own
          unsynchronized duration. All z-index 0 — strictly behind the
          logo/card, which live in the z-index 10 block below and are
          completely untouched. The whole stack collapses to a still frame
          under prefers-reduced-motion (see index.css). */}

      {/* Layer 2 — soft glow wash behind the logo/upper scene */}
      <div className="auth-glow-wash auth-parallax" style={{ '--depth': 0.35 }} aria-hidden="true" />

      {/* Layer 3 — diagonal light beams */}
      {BEAMS.map((b, i) => (
        <div
          key={i}
          className="auth-beam"
          style={{
            top: b.top, '--beam-angle': `${b.angle}deg`, '--beam-peak': b.peak,
            animationDuration: `${b.duration}s`, animationDelay: `${b.delay}s`,
          }}
          aria-hidden="true"
        />
      ))}

      {/* Layer 4 — floating 3D glass ribbons. Skipped on low-power devices:
          these tumble continuously in 3D AND previously carried a
          backdrop-filter blur (now a plain self-filter — see index.css),
          which was the single heaviest combination on the page; on weak
          hardware it's cheaper to not render them at all than to keep
          asking for it every frame. */}
      {!lowPower && RIBBONS.map((r, i) => (
        <div
          key={i}
          className="auth-glass-ribbon auth-parallax"
          style={{
            top: r.top, left: r.left, width: r.w, height: r.h,
            '--rx0': `${r.rx0}deg`, '--ry0': `${r.ry0}deg`, '--rz0': `${r.rz0}deg`,
            '--rx1': `${r.rx1}deg`, '--ry1': `${r.ry1}deg`, '--rz1': `${r.rz1}deg`,
            '--dx': `${r.dx}px`, '--dy': `${r.dy}px`, '--tz': `${r.tz}px`,
            '--ribbon-op-lo': r.opLo, '--ribbon-op-hi': r.opHi,
            '--depth': 0.3 + i * 0.08,
            animationDuration: `${r.duration}s`, animationDelay: `${-i * 5}s`,
          }}
          aria-hidden="true"
        />
      ))}

      {/* Layer 5 — floating glass rings (large translucent rings / abstract
          glass architecture), tumbling slowly in 3D */}
      {!lowPower && RINGS.map((r, i) => (
        <div
          key={i}
          className="auth-glass-ring auth-parallax"
          style={{
            top: r.top, left: r.left, width: r.size, height: r.size,
            borderWidth: Math.max(1, Math.round(r.size * 0.012)),
            '--rx0': `${r.rx0}deg`, '--ry0': `${r.ry0}deg`,
            '--rx1': `${r.rx1}deg`, '--ry1': `${r.ry1}deg`,
            '--ring-op': r.op,
            '--depth': 0.22 + i * 0.06,
            animationDuration: `${r.duration}s`, animationDelay: `${-i * 9}s`,
          }}
          aria-hidden="true"
        />
      ))}

      {/* Layer 6 — rotating glass arcs (partial rings) */}
      {!lowPower && ARCS.map((a, i) => (
        <div
          key={i}
          className="auth-glass-arc"
          style={{
            top: a.top, left: a.left, width: a.size, height: a.size,
            animationDuration: `${a.duration}s`, animationDelay: `${-i * 12}s`,
          }}
          aria-hidden="true"
        />
      ))}

      {/* Layer 7 — floating translucent glass spheres */}
      {!lowPower && SPHERES.map((s, i) => (
        <div
          key={i}
          className="auth-glass-sphere"
          style={{
            top: s.top, left: s.left, width: s.size, height: s.size,
            '--dx': `${s.dx}px`, '--dy': `${s.dy}px`, '--sphere-op': s.op,
            animationDuration: `${s.duration}s`, animationDelay: `${-i * 4}s`,
          }}
          aria-hidden="true"
        />
      ))}

      {/* Layer 8 — tiny sparkle / crystal-fragment glints */}
      {!reducedMotion && !lowPower && SPARKLES.map((sp, i) => (
        <div
          key={i}
          className="auth-sparkle"
          style={{
            top: sp.top, left: sp.left,
            '--sparkle-op': sp.opacity,
            animationDuration: `${sp.duration}s`, animationDelay: `${sp.delay}s`,
          }}
          aria-hidden="true"
        />
      ))}

      {/* Layer 9 — volumetric particles */}
      {!reducedMotion && !lowPower && PARTICLES.map((p, i) => (
        <span
          key={i}
          className="auth-glow-particle"
          style={{
            left: p.left, bottom: '-6%', width: p.size, height: p.size,
            boxShadow: `0 0 ${p.size * 2}px ${p.size * 0.6}px rgba(147, 197, 253, 0.45)`,
            '--p-op': p.opacity,
            '--p1x': p.p1x, '--p1y': p.p1y, '--p2x': p.p2x, '--p2y': p.p2y, '--p3x': p.p3x, '--p3y': p.p3y,
            animationDuration: `${p.duration}s`, animationDelay: `${p.delay}s`,
          }}
          aria-hidden="true"
        />
      ))}

      {/* Layer 10 — tinted depth fog (masked away from the logo/card column).
          Skipped on low-power devices — each is a large, animated,
          filter:blur() layer. */}
      {!lowPower && <div className="auth-fog auth-fog--near" aria-hidden="true" />}
      {!lowPower && <div className="auth-fog auth-fog--far" aria-hidden="true" />}

      {/* Layer 11 — enormous barely-visible glass waves */}
      {!lowPower && WAVES.map((w, i) => (
        <div
          key={i}
          className="auth-wave"
          style={{ top: w.top, animationDuration: `${w.duration}s`, animationDelay: `${w.delay}s` }}
          aria-hidden="true"
        />
      ))}

      {/* Layer 12 — faint blueprint grid. Cheap (no blur, a static
          background-image drifting by background-position only) — kept for
          every device tier. */}
      <div className="auth-blueprint" aria-hidden="true" />

      {/* Layer 13 — slow ambient reflections */}
      {!lowPower && REFLECTIONS.map((r, i) => (
        <div
          key={i}
          className="auth-reflection"
          style={{ animationDuration: `${r.duration}s`, animationDelay: `${r.delay}s` }}
          aria-hidden="true"
        />
      ))}

      <div className="dl-stagger relative z-10 w-full max-w-md">
        <div className="relative mb-8 flex flex-col items-center text-center">
          {/* No card, no box, no plate — the mark floats directly on the
              scene, exactly as asked. The halo is a sibling behind it
              (lower in the stacking order), never touching AnimatedLogo
              itself, so the logo now reads as lit from behind. Its size is
              driven entirely by --logo-w/--logo-h (set from logoBoxRef's
              real rendered box in the effect above), so the glass badge
              always hugs the actual logo footprint instead of a fixed
              oversized ellipse. */}
          <div ref={logoHaloRef} className="auth-logo-halo" aria-hidden="true" />
          <div ref={logoBoxRef} className="relative mb-4 inline-flex">
            {/* Low-power devices get the plain, always-visible logo — no
                clip-path segments, no shatter loop — instead of the
                cinematic assemble/shatter animation. This is what "the logo
                animation looks laggy" on weaker hardware actually was: the
                mark itself renders identically either way, only the motion
                is skipped. */}
            <AnimatedLogo className="h-16" reveal={!lowPower} />
          </div>
          <p className="relative flex items-center gap-1.5 text-sm font-medium tracking-wide text-indigo-900/80">
            <ShieldCheck className="h-4 w-4 text-indigo-500" /> HRMS Portal
          </p>
        </div>

        <div className="auth-card rounded-2xl p-7">
          {setupSession ? (
            <>
              <h2 className="text-2xl font-bold tracking-tight text-gray-900">Create your password</h2>
              <p className="mb-5 mt-1.5 text-sm text-gray-500">
                Your one-time password for <strong>{setupSession.email}</strong> has been consumed. Set a personal password to unlock your account.
              </p>

              {error && (
                <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50/90 p-3">
                  <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-600" />
                  <p className="text-sm text-red-700">{error}</p>
                </div>
              )}

              <form onSubmit={handleCreateOwnPassword} className="space-y-4">
                <FormField label="New Password" required>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="auth-input"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="8+ chars, A-Z, a-z, 0-9, @$!%*?&"
                    required
                  />
                </FormField>
                <FormField label="Confirm Password" required>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="auth-input"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    required
                  />
                </FormField>
                <button
                  type="submit"
                  disabled={submitting}
                  className="auth-btn flex w-full items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {submitting ? 'Saving password…' : 'Set Password & Sign in'}
                </button>
              </form>
            </>
          ) : (
            <>
              <h2 className="text-2xl font-bold tracking-tight text-gray-900">Sign in</h2>
              <p className="mb-6 mt-1.5 text-sm text-gray-500">Enter your credentials to access the portal</p>

              {error && (
                <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50/90 p-3">
                  <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-600" />
                  <p className="text-sm text-red-700">{error}</p>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <FormField label="Email address" required>
              <div className="auth-input-wrap">
                <input
                  type="email"
                  className={`auth-input pr-10 ${shake ? 'is-invalid' : ''}`}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="username"
                  required
                />
                <Mail className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              </div>
            </FormField>

            <FormField label="Password" required>
              <div className="auth-input-wrap">
                <input
                  type={showPassword ? 'text' : 'password'}
                  className={`auth-input pr-10 ${shake ? 'is-invalid' : ''}`}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 h-7 w-7 -translate-y-1/2 rounded-md text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  <span className={`auth-eye-icon ${showPassword ? '' : 'is-hidden'}`}><EyeOff className="h-4 w-4" /></span>
                  <span className={`auth-eye-icon ${showPassword ? 'is-hidden' : ''}`}><Eye className="h-4 w-4" /></span>
                </button>
              </div>
            </FormField>

            <div className="flex items-center justify-between">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-600">
                <span
                  role="checkbox"
                  aria-checked={remember}
                  tabIndex={0}
                  className={`auth-check ${remember ? 'is-checked' : ''}`}
                  onClick={() => setRemember((v) => !v)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setRemember((v) => !v); } }}
                >
                  <svg viewBox="0 0 20 20"><path d="M4 10.5l4 4 8-9" /></svg>
                </span>
                Remember me
              </label>
              <button type="button" onClick={() => setForgotOpen(true)} className="text-sm font-medium text-primary-600 hover:underline">
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className={`auth-btn flex w-full items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60 ${success ? 'is-success' : ''}`}
            >
              {success ? <><Check className="h-4 w-4" /> Signed in</> : submitting ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
            </>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-slate-500/90">
          &copy; {new Date().getFullYear()} DutyLaunch Solutions Private Limited
        </p>
      </div>

      <ForgotPasswordModal open={forgotOpen} onClose={() => setForgotOpen(false)} defaultEmail={email} />
    </div>
  );
}

// Matches the rule the server enforces (see HRMS-server/controllers/authController.js
// resetSchema) and the wording already used on the Settings page's security notes.
const PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])/;
const PASSWORD_HINT = 'Min. 8 characters, with uppercase, lowercase, a number and a special character.';

function ForgotPasswordModal({ open, onClose, defaultEmail }) {
  // 'email' → enter address and request a code; 'otp' → enter the 6-digit
  // code plus a new password; 'done' → confirmation.
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState(defaultEmail || '');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [sending, setSending] = useState(false);
  const [fieldError, setFieldError] = useState('');

  const reset = () => {
    setStep('email');
    setOtp('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setFieldError('');
  };
  const close = () => { reset(); onClose(); };

  const requestCode = async (e) => {
    e.preventDefault();
    if (sending) return;
    setSending(true);
    try {
      await authAPI.forgotPassword(email.trim());
      setStep('otp');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const submitReset = async (e) => {
    e.preventDefault();
    if (sending) return;
    setFieldError('');
    if (!/^\d{6}$/.test(otp.trim())) {
      setFieldError('Enter the 6-digit code from your email');
      return;
    }
    if (!PASSWORD_RULE.test(password)) {
      setFieldError(PASSWORD_HINT);
      return;
    }
    if (password !== confirmPassword) {
      setFieldError('Passwords do not match');
      return;
    }
    setSending(true);
    try {
      await authAPI.resetPassword({ email: email.trim(), otp: otp.trim(), password });
      setStep('done');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const resendCode = async () => {
    if (sending) return;
    setSending(true);
    try {
      await authAPI.forgotPassword(email.trim());
      toast.success('A new code has been sent');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal open={open} onClose={close} title="Reset your password" size="sm">
      <div className="p-5">
        {step === 'email' && (
          <form onSubmit={requestCode} className="space-y-4">
            <p className="text-sm text-gray-600">
              Enter your work email address and we will send you a 6-digit code to reset your password.
            </p>
            <FormField label="Email address" required>
              <input type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </FormField>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" className="btn-secondary" onClick={close}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={sending}>
                {sending ? 'Sending…' : 'Send code'}
              </button>
            </div>
          </form>
        )}

        {step === 'otp' && (
          <form onSubmit={submitReset} className="space-y-4">
            <p className="text-sm text-gray-600">
              If an account exists for <span className="font-medium">{email}</span>, a 6-digit code has been sent to
              that address. It expires in 10 minutes.
            </p>
            <FormField label="Reset code" required>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                className="input tracking-[0.3em]"
                placeholder="000000"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
              />
            </FormField>
            <FormField label="New password" required hint={PASSWORD_HINT}>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="input pr-10"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-gray-400 hover:text-gray-600"
                  onClick={() => setShowPassword((v) => !v)}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </FormField>
            <FormField label="Confirm new password" required error={fieldError}>
              <input
                type={showPassword ? 'text' : 'password'}
                className="input"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </FormField>
            <div className="flex items-center justify-between pt-2">
              <button type="button" className="text-xs font-medium text-indigo-600 hover:text-indigo-700" onClick={resendCode} disabled={sending}>
                Resend code
              </button>
              <div className="flex gap-3">
                <button type="button" className="btn-secondary" onClick={close}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={sending}>
                  {sending ? 'Resetting…' : 'Reset password'}
                </button>
              </div>
            </div>
          </form>
        )}

        {step === 'done' && (
          <>
            <p className="text-sm text-gray-600">
              Your password has been reset. You can now sign in with your new password.
            </p>
            <div className="mt-6 flex justify-end">
              <button type="button" className="btn-primary" onClick={close}>Done</button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}