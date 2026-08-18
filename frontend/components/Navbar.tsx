'use client';

import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { Ticket, Wallet, LogOut, LayoutDashboard, CalendarDays, BookOpen, Menu, X } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuthStore();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    toast.success('Logged out successfully');
    router.push('/login');
  };

  const isAdmin = user?.role === 'admin';

  const userLinks = [
    { href: '/events', label: 'Events', icon: <CalendarDays size={16} /> },
    { href: '/wallet', label: 'Wallet', icon: <Wallet size={16} /> },
    { href: '/bookings', label: 'My Bookings', icon: <BookOpen size={16} /> },
  ];

  const adminLinks = [
    { href: '/admin/events', label: 'Events', icon: <CalendarDays size={16} /> },
    { href: '/admin/bookings', label: 'Bookings', icon: <BookOpen size={16} /> },
    { href: '/admin/transactions', label: 'Transactions', icon: <Wallet size={16} /> },
  ];

  const links = isAdmin ? adminLinks : userLinks;

  return (
    <nav className="bg-white border-b border-gray-200 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link href={isAdmin ? '/admin/events' : '/events'} className="flex items-center gap-2 font-bold text-xl text-indigo-600">
            <Ticket size={24} />
            <span>TicketHub</span>
          </Link>

          {/* Desktop nav */}
          {isAuthenticated && (
            <div className="hidden md:flex items-center gap-1">
              {links.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                    pathname.startsWith(l.href)
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {l.icon}
                  {l.label}
                </Link>
              ))}
            </div>
          )}

          {/* Right side */}
          <div className="hidden md:flex items-center gap-3">
            {isAuthenticated ? (
              <>
                <span className="text-sm text-gray-500">
                  {isAdmin && (
                    <span className="mr-1 bg-indigo-100 text-indigo-700 text-xs px-1.5 py-0.5 rounded font-medium">
                      Admin
                    </span>
                  )}
                  {user?.name}
                </span>
                <button
                  onClick={handleLogout}
                  className="flex items-center gap-1.5 text-sm text-gray-600 hover:text-red-600 transition-colors"
                >
                  <LogOut size={16} />
                  Logout
                </button>
              </>
            ) : (
              <div className="flex gap-2">
                <Link href="/login" className="text-sm px-3 py-1.5 rounded-md border border-gray-300 hover:bg-gray-50 transition-colors">
                  Login
                </Link>
                <Link href="/signup" className="text-sm px-3 py-1.5 rounded-md bg-indigo-600 text-white hover:bg-indigo-700 transition-colors">
                  Sign Up
                </Link>
              </div>
            )}
          </div>

          {/* Mobile hamburger */}
          <button className="md:hidden p-2" onClick={() => setMenuOpen(!menuOpen)}>
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="md:hidden border-t border-gray-100 bg-white px-4 pb-4 pt-2 space-y-1">
          {isAuthenticated &&
            links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setMenuOpen(false)}
                className={`flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium ${
                  pathname.startsWith(l.href)
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-gray-700 hover:bg-gray-100'
                }`}
              >
                {l.icon}
                {l.label}
              </Link>
            ))}
          {isAuthenticated ? (
            <button
              onClick={() => { setMenuOpen(false); handleLogout(); }}
              className="flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-md w-full"
            >
              <LogOut size={16} /> Logout
            </button>
          ) : (
            <div className="flex gap-2 pt-2">
              <Link href="/login" onClick={() => setMenuOpen(false)} className="flex-1 text-center text-sm px-3 py-2 border rounded-md">Login</Link>
              <Link href="/signup" onClick={() => setMenuOpen(false)} className="flex-1 text-center text-sm px-3 py-2 bg-indigo-600 text-white rounded-md">Sign Up</Link>
            </div>
          )}
        </div>
      )}
    </nav>
  );
}
