import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Heart, Lock, X } from 'lucide-react';
import { CustomerUser, WishlistItem } from '../lib/types';

interface CustomerAuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'register';
  pendingProductName?: string;
  onClose: () => void;
  onAuthenticated: (customer: CustomerUser, wishlist: WishlistItem[]) => void;
}

export const CustomerAuthModal: React.FC<CustomerAuthModalProps> = ({
  open,
  initialMode = 'login',
  pendingProductName,
  onClose,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setError(null);
    setPassword('');
    setShowPassword(false);
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const endpoint =
        mode === 'register' ? '/api/customer/auth/register' : '/api/customer/auth/login';
      const payload =
        mode === 'register'
          ? { fullName: fullName.trim(), email: email.trim(), password }
          : { email: email.trim(), password };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not sign in. Please check your details.');
        return;
      }
      onAuthenticated(data.customer, Array.isArray(data.wishlist) ? data.wishlist : []);
    } catch {
      setError('Network error while connecting to ZORVIQUE.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cust-auth-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 overflow-y-auto"
    >
      <div className="relative w-full max-w-md bg-[#F7F7F5] rounded-3xl border border-[#DCDCD5] p-6 sm:p-8 shadow-2xl space-y-5 my-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute top-4 right-4 w-9 h-9 rounded-full bg-[#FFFFFF] border border-[#DCDCD5] text-[#111111] inline-flex items-center justify-center hover:bg-[#EFEFEA] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-2 pr-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EFEFEA] border border-[#DCDCD5] text-[11px] font-medium text-[#111111]">
            <Heart className="w-3.5 h-3.5 text-[#FF7300]" />
            <span>ZORVIQUE Wishlist Account</span>
          </div>
          <h2
            id="cust-auth-title"
            className="font-display text-2xl font-bold text-[#111111] tracking-tight"
          >
            {mode === 'login' ? 'Sign in to save hoodies' : 'Create your ZORVIQUE account'}
          </h2>
          <p className="text-[13px] text-[#52524E] leading-relaxed">
            {pendingProductName
              ? `Sign in or create an account to save The ${pendingProductName} to your personal Wishlist across devices.`
              : 'Save favorite silhouettes and access your Wishlist anytime you return.'}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#EFEFEA] border border-[#DCDCD5]">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`py-2 text-[12px] font-semibold rounded-lg transition-colors ${
              mode === 'login'
                ? 'bg-[#111111] text-[#F7F7F5]'
                : 'text-[#52524E] hover:text-[#111111]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`py-2 text-[12px] font-semibold rounded-lg transition-colors ${
              mode === 'register'
                ? 'bg-[#111111] text-[#F7F7F5]'
                : 'text-[#52524E] hover:text-[#111111]'
            }`}
          >
            Create Account
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-[#FDF2EF] border border-[#E84A27]/40 text-[12px] text-[#9E2B12] font-medium"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label
                htmlFor="cust-auth-name"
                className="block text-[12px] font-medium text-[#3D3D38] mb-1"
              >
                Full Name
              </label>
              <input
                id="cust-auth-name"
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ayesha Khan"
                autoComplete="name"
                className="w-full px-3.5 py-2.5 text-[14px] bg-[#FFFFFF] border border-[#DCDCD5] rounded-xl text-[#111111] focus:outline-none focus:border-[#111111]"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="cust-auth-email"
              className="block text-[12px] font-medium text-[#3D3D38] mb-1"
            >
              Email Address
            </label>
            <input
              id="cust-auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              className="w-full px-3.5 py-2.5 text-[14px] bg-[#FFFFFF] border border-[#DCDCD5] rounded-xl text-[#111111] focus:outline-none focus:border-[#111111]"
            />
          </div>

          <div>
            <label
              htmlFor="cust-auth-password"
              className="block text-[12px] font-medium text-[#3D3D38] mb-1"
            >
              Password {mode === 'register' ? '(min 8 characters)' : ''}
            </label>
            <div className="relative">
              <input
                id="cust-auth-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                className="w-full pl-3.5 pr-11 py-2.5 text-[14px] bg-[#FFFFFF] border border-[#DCDCD5] rounded-xl text-[#111111] focus:outline-none focus:border-[#111111]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#6E6E68] hover:text-[#111111]"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 px-6 rounded-full bg-[#111111] text-[#F7F7F5] text-[13px] font-semibold hover:bg-[#2A2A27] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>
              {submitting
                ? mode === 'register'
                  ? 'Creating Account...'
                  : 'Signing In...'
                : mode === 'register'
                  ? 'Create Account & Continue'
                  : 'Sign In'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
};
