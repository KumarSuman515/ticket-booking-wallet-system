'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { BookOpen, CalendarDays, MapPin, Ticket, ChevronRight } from 'lucide-react';
import { bookingsApi } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { formatCurrency, formatDate, statusColor } from '@/lib/utils';
import { PageSpinner } from '@/components/Spinner';

interface Booking {
  _id: string;
  eventId: {
    _id: string;
    title: string;
    venue: string;
    date: string;
  } | null;
  seats: { seatNumber: string; price: number }[];
  totalAmount: number;
  status: 'pending' | 'confirmed' | 'cancelled' | 'refunded';
  createdAt: string;
}

export default function BookingsPage() {
  const router = useRouter();
  const { isAuthenticated, user } = useAuthStore();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [filterStatus, setFilterStatus] = useState('all');

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
    if (user?.role === 'admin') router.push('/admin/bookings');
  }, [isAuthenticated, user, router]);

  const fetchBookings = useCallback(async (p = 1) => {
    setLoading(true);
    try {
      const res = await bookingsApi.myBookings(p, 10, filterStatus !== 'all' ? filterStatus : undefined);
      setBookings(res.data.bookings || []);
      setTotalPages(res.data.totalPages || 1);
    } catch {
      toast.error('Failed to load bookings');
    } finally {
      setLoading(false);
    }
  }, [filterStatus]);

  useEffect(() => {
    if (isAuthenticated && user?.role === 'user') {
      fetchBookings(1);
      setPage(1);
    }
  }, [isAuthenticated, user, filterStatus, fetchBookings]);

  const STATUSES = ['all', 'confirmed', 'pending', 'cancelled', 'refunded'];

  if (!isAuthenticated) return null;

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <div className="flex items-center gap-2 mb-6">
        <BookOpen size={22} className="text-indigo-600" />
        <h1 className="text-2xl font-bold text-gray-900">My Bookings</h1>
      </div>

      {/* Status filter */}
      <div className="flex gap-2 flex-wrap mb-5">
        {STATUSES.map((s) => (
          <button
            key={s}
            onClick={() => setFilterStatus(s)}
            className={`px-3 py-1 text-xs rounded-full border font-medium capitalize transition-colors ${
              filterStatus === s
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'border-gray-300 text-gray-600 hover:border-indigo-400'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {loading ? (
        <PageSpinner />
      ) : bookings.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <Ticket size={48} className="mx-auto mb-3 opacity-30" />
          <p className="text-lg font-medium">No bookings found</p>
          <Link href="/events" className="text-sm text-indigo-600 mt-2 inline-block hover:underline">
            Browse events →
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {bookings.map((booking) => (
            <Link
              key={booking._id}
              href={`/bookings/${booking._id}`}
              className="block bg-white border border-gray-200 rounded-2xl p-5 hover:shadow-md hover:border-indigo-200 transition-all"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusColor[booking.status]}`}
                    >
                      {booking.status}
                    </span>
                    <span className="text-xs text-gray-400">
                      #{booking._id.slice(-8).toUpperCase()}
                    </span>
                  </div>

                  <h3 className="font-semibold text-gray-900 truncate">
                    {booking.eventId?.title || 'Event Deleted'}
                  </h3>

                  <div className="flex flex-wrap gap-3 mt-2 text-xs text-gray-500">
                    {booking.eventId && (
                      <>
                        <span className="flex items-center gap-1">
                          <CalendarDays size={12} />
                          {formatDate(booking.eventId.date)}
                        </span>
                        <span className="flex items-center gap-1">
                          <MapPin size={12} />
                          {booking.eventId.venue}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-3 mt-2">
                    <span className="text-xs text-gray-500">
                      Seats:{' '}
                      <span className="font-medium text-gray-700">
                        {booking.seats.map((s) => s.seatNumber).join(', ')}
                      </span>
                    </span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-lg font-bold text-indigo-600">
                    {formatCurrency(booking.totalAmount)}
                  </p>
                  <p className="text-xs text-gray-400">{formatDate(booking.createdAt)}</p>
                  <ChevronRight size={16} className="text-gray-300 mt-1 ml-auto" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {!loading && totalPages > 1 && (
        <div className="flex justify-center gap-2 mt-6">
          <button
            disabled={page === 1}
            onClick={() => { setPage(page - 1); fetchBookings(page - 1); }}
            className="px-4 py-2 text-sm border rounded-lg disabled:opacity-40 hover:bg-gray-50"
          >
            Previous
          </button>
          <span className="px-4 py-2 text-sm text-gray-600">{page} / {totalPages}</span>
          <button
            disabled={page === totalPages}
            onClick={() => { setPage(page + 1); fetchBookings(page + 1); }}
            className="px-4 py-2 text-sm border rounded-lg disabled:opacity-40 hover:bg-gray-50"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
