'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { Ticket, Eye, EyeOff, LogIn, Shield, User } from 'lucide-react';
import { authApi } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import Spinner from '@/components/Spinner';

export default function LoginPage() {
  const router = useRouter();
  const { setAuth, isAuthenticated, user } = useAuthStore();

  const [userForm, setUserForm]   = useState({ email: '', password: '' });
  const [adminForm, setAdminForm] = useState({ email: '', password: '' });
  const [showUserPass, setShowUserPass]   = useState(false);
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [userLoading, setUserLoading]   = useState(false);
  const [adminLoading, setAdminLoading] = useState(false);

  // Redirect if already logged in
  useEffect(() => {
    if (isAuthenticated && user) {
      router.replace(user.role === 'admin' ? '/admin/events' : '/events');
    }
  }, [isAuthenticated, user, router]);

  /* ── User login ── */
  const handleUserLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userForm.email || !userForm.password) { toast.error('Please fill in all fields'); return; }
    setUserLoading(true);
    try {
      const res = await authApi.login(userForm);
      const { token, user: userData } = res.data;
      if (userData.role !== 'user') { toast.error('Use the Admin panel to login as admin'); return; }
      setAuth(userData, token);
      toast.success(`Welcome back, ${userData.name}!`);
      router.push('/events');
    } catch (err: unknown) {
      toast.error(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Login failed. Please try again.'
      );
    } finally { setUserLoading(false); }
  };

  /* ── Admin login ── */
  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminForm.email || !adminForm.password) { toast.error('Please fill in all fields'); return; }
    setAdminLoading(true);
    try {
      const res = await authApi.adminLogin(adminForm);
      const { token, user: userData } = res.data;
      setAuth(userData, token);
      toast.success(`Welcome, ${userData.name}!`);
      router.push('/admin/events');
    } catch (err: unknown) {
      toast.error(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Invalid admin credentials.'
      );
    } finally { setAdminLoading(false); }
  };

  return (
    <div className="min-h-[calc(100vh-64px)] flex items-center justify-center px-4 py-12 bg-gray-50">
      <div className="w-full max-w-4xl">

        {/* Page header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center bg-indigo-50 p-3 rounded-full mb-3">
            <Ticket className="text-indigo-600" size={28} />
          </div>
          <h1 className="text-3xl font-bold text-gray-900">TicketHub</h1>
          <p className="text-gray-500 text-sm mt-1">Sign in to continue</p>
        </div>

        {/* Two panels */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

          {/* ── LEFT: User Login ── */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8 flex flex-col">
            <div className="flex items-center gap-3 mb-6">
              <div className="bg-indigo-50 p-2.5 rounded-xl">
                <User size={20} className="text-indigo-600" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-gray-900">User Login</h2>
                <p className="text-xs text-gray-400">Browse & book events</p>
              </div>
            </div>

            <form onSubmit={handleUserLogin} className="space-y-4 flex-1 flex flex-col">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email address</label>
                <input
                  type="email"
                  value={userForm.email}
                  onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                  placeholder="user@demo.com"
                  autoComplete="email"
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                <div className="relative">
                  <input
                    type={showUserPass ? 'text' : 'password'}
                    value={userForm.password}
                    onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowUserPass(!showUserPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showUserPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {/* Demo hint */}
              <button
                type="button"
                onClick={() => setUserForm({ email: 'user@demo.com', password: 'password123' })}
                className="text-xs text-indigo-500 hover:text-indigo-700 text-left underline underline-offset-2 w-fit"
              >
                Use demo credentials
              </button>

              <div className="mt-auto pt-2">
                <button
                  type="submit"
                  disabled={userLoading}
                  className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-medium py-2.5 rounded-lg transition-colors"
                >
                  {userLoading ? <Spinner size="sm" /> : <LogIn size={16} />}
                  {userLoading ? 'Signing in…' : 'Sign In as User'}
                </button>

                <p className="text-center text-sm text-gray-500 mt-4">
                  Don&apos;t have an account?{' '}
                  <Link href="/signup" className="text-indigo-600 font-medium hover:underline">
                    Sign up
                  </Link>
                </p>
              </div>
            </form>
          </div>

          {/* ── RIGHT: Admin Login ── */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8 flex flex-col relative overflow-hidden">
            {/* subtle top accent */}
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-orange-400 to-rose-500 rounded-t-2xl" />

            <div className="flex items-center gap-3 mb-6">
              <div className="bg-orange-50 p-2.5 rounded-xl">
                <Shield size={20} className="text-orange-500" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-gray-900">Admin Login</h2>
                <p className="text-xs text-gray-400">Manage events & bookings</p>
              </div>
            </div>

            <form onSubmit={handleAdminLogin} className="space-y-4 flex-1 flex flex-col">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Admin Email</label>
                <input
                  type="email"
                  value={adminForm.email}
                  onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })}
                  placeholder="admin@demo.com"
                  autoComplete="email"
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                <div className="relative">
                  <input
                    type={showAdminPass ? 'text' : 'password'}
                    value={adminForm.password}
                    onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPass(!showAdminPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showAdminPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {/* Demo hint */}
              <button
                type="button"
                onClick={() => setAdminForm({ email: 'admin@demo.com', password: 'password123' })}
                className="text-xs text-orange-500 hover:text-orange-700 text-left underline underline-offset-2 w-fit"
              >
                Use demo admin credentials
              </button>

              <div className="mt-auto pt-2">
                <button
                  type="submit"
                  disabled={adminLoading}
                  className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-600 hover:to-rose-600 disabled:opacity-60 disabled:cursor-not-allowed text-white font-medium py-2.5 rounded-lg transition-all"
                >
                  {adminLoading ? <Spinner size="sm" /> : <Shield size={16} />}
                  {adminLoading ? 'Signing in…' : 'Sign In as Admin'}
                </button>

                <div className="mt-4 bg-orange-50 border border-orange-100 rounded-xl p-3 text-xs text-orange-700">
                  <p className="font-semibold mb-0.5">🔒 Admin access only</p>
                  <p className="text-orange-500">Admin accounts cannot be created via signup.</p>
                </div>
              </div>
            </form>
          </div>
        </div>

        {/* Divider note */}
        <p className="text-center text-xs text-gray-400 mt-6">
          New here?{' '}
          <Link href="/signup" className="text-indigo-600 hover:underline font-medium">
            Create a user account
          </Link>
          {' '}to start booking tickets.
        </p>
      </div>
    </div>
  );
}
