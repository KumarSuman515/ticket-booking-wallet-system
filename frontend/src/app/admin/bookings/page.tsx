'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { BookOpen, Search, RefreshCw, XCircle } from 'lucide-react';
import { adminApi } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { formatCurrency, formatDate, statusColor } from '@/lib/utils';
import { PageSpinner } from '@/components/Spinner';
import Spinner from '@/components/Spinner';

interface AdminBooking {
  _id: string;
  userId: { _id: string; name: string; email: string } | null;
  eventId: { _id: string; title: string; venue: string } | null;
  seats: { seatNumber: string; price: number }[];
  totalAmount: number;
  status: string;
  createdAt: string;
  adminNote: string | null;
  refundTransactionId: string | null;
}

export default function AdminBookingsPage() {
  const router = useRouter();
  const { isAuthenticated, user } = useAuthStore();

  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [filterStatus, setFilterStatus] = useState('');
  const [search, setSearch] = useState('');

  const [actionId, setActionId] = useState<string | null>(null);
  const [actionType, setActionType] = useState<'cancel' | 'refund' | null>(null);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
    if (user?.role !== 'admin') router.push('/events');
  }, [isAuthenticated, user, router]);

  const fetchBookings = useCallback(async (p = 1) => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = { page: p, limit: 15 };
      if (filterStatus) params.status = filterStatus;
      if (search) params.search = search;
      const res = await adminApi.getAllBookings(params);
      setBookings(res.data.bookings || []);
      setTotalPages(res.data.totalPages || 1);
    } catch { toast.error('Failed to load bookings'); }
    finally { setLoading(false); }
  }, [filterStatus, search]);

  useEffect(() => {
    if (isAuthenticated && user?.role === 'admin') { fetchBookings(1); setPage(1); }
  }, [isAuthenticated, user, filterStatus, fetchBookings]);

  const handleAction = async () => {
    if (!actionId || !actionType) return;
    setSubmitting(true);
    try {
      if (actionType === 'cancel') await adminApi.cancelBooking(actionId, note);
      else await adminApi.refundBooking(actionId, note);
      toast.success(`Booking ${actionType === 'cancel' ? 'cancelled' : 'refunded'} successfully`);
      setActionId(null); setActionType(null); setNote('');
      fetchBookings(page);
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Action failed');
    } finally { setSubmitting(false); }
  };

  const STATUSES = ['', 'confirmed', 'pending', 'cancelled', 'refunded'];

  if (!isAuthenticated || user?.role !== 'admin') return null;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="flex items-center gap-2 mb-6">
        <BookOpen size={22} className="text-indigo-600" />
        <h1 className="text-2xl font-bold text-gray-900">Booking Management</h1>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-5">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by user or event…"
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div className="flex gap-2 flex-wrap">
          {STATUSES.map((s) => (
            <button
              key={s || 'all'}
              onClick={() => setFilterStatus(s)}
              className={`px-3 py-1.5 text-xs rounded-full border font-medium capitalize transition-colors ${
                filterStatus === s
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'border-gray-300 text-gray-600 hover:border-indigo-400'
              }`}
            >
              {s || 'All'}
            </button>
          ))}
        </div>
      </div>

      {loading ? <PageSpinner /> : bookings.length === 0 ? (
        <div className="text-center py-20 text-gray-400">No bookings found</div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-sm min-w-[800px]">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {['Booking ID', 'User', 'Event', 'Seats', 'Amount', 'Status', 'Date', 'Actions'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {bookings.map((b) => (
                <tr key={b._id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-xs text-gray-500">#{b._id.slice(-8).toUpperCase()}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-gray-900">{b.userId?.name || 'Unknown'}</p>
                    <p className="text-xs text-gray-400">{b.userId?.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-gray-900 truncate max-w-[140px]">{b.eventId?.title || '—'}</p>
                    <p className="text-xs text-gray-400 truncate max-w-[140px]">{b.eventId?.venue}</p>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{b.seats.map((s) => s.seatNumber).join(', ')}</td>
                  <td className="px-4 py-3 font-semibold text-indigo-600">{formatCurrency(b.totalAmount)}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusColor[b.status]}`}>{b.status}</span>
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{formatDate(b.createdAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      {(b.status === 'confirmed' || b.status === 'pending') && (
                        <button
                          onClick={() => { setActionId(b._id); setActionType('cancel'); setNote(''); }}
                          className="flex items-center gap-1 text-xs px-2 py-1 text-red-600 border border-red-200 rounded-lg hover:bg-red-50 transition-colors"
                        >
                          <XCircle size={12} /> Cancel
                        </button>
                      )}
                      {/* Refund: only cancelled bookings that haven't been refunded yet */}
                      {b.status === 'cancelled' && !b.refundTransactionId && (
                        <button
                          onClick={() => { setActionId(b._id); setActionType('refund'); setNote(''); }}
                          className="flex items-center gap-1 text-xs px-2 py-1 text-blue-600 border border-blue-200 rounded-lg hover:bg-blue-50 transition-colors"
                        >
                          <RefreshCw size={12} /> Refund
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && totalPages > 1 && (
        <div className="flex justify-center gap-2 mt-5">
          <button disabled={page === 1} onClick={() => { setPage(page - 1); fetchBookings(page - 1); }} className="px-4 py-2 text-sm border rounded-lg disabled:opacity-40 hover:bg-gray-50">Previous</button>
          <span className="px-4 py-2 text-sm text-gray-600">{page} / {totalPages}</span>
          <button disabled={page === totalPages} onClick={() => { setPage(page + 1); fetchBookings(page + 1); }} className="px-4 py-2 text-sm border rounded-lg disabled:opacity-40 hover:bg-gray-50">Next</button>
        </div>
      )}

      {/* Action modal */}
      {actionId && actionType && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-2 capitalize">{actionType} Booking</h2>
            <p className="text-sm text-gray-500 mb-4">
              {actionType === 'cancel'
                ? 'This will cancel the booking. You can refund the wallet separately.'
                : 'This will refund the booking amount to the user\'s wallet.'}
            </p>
            <div className="mb-4">
              <label className="block text-xs font-medium text-gray-700 mb-1">Admin Note (optional)</label>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                placeholder="Reason for cancellation…"
              />
            </div>
            <div className="flex gap-3">
              <button onClick={() => { setActionId(null); setActionType(null); }} className="flex-1 py-2.5 border border-gray-300 text-gray-700 rounded-lg text-sm hover:bg-gray-50">Cancel</button>
              <button
                onClick={handleAction}
                disabled={submitting}
                className={`flex-1 flex items-center justify-center gap-2 text-white py-2.5 rounded-lg text-sm font-medium disabled:opacity-60 ${
                  actionType === 'cancel' ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {submitting ? <Spinner size="sm" /> : null}
                {submitting ? 'Processing…' : `Confirm ${actionType}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
