'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  CalendarDays,
  MapPin,
  Ticket,
  Wallet,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { bookingsApi } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { formatCurrency, formatDate, statusColor } from '@/lib/utils';
import { PageSpinner } from '@/components/Spinner';
import Spinner from '@/components/Spinner';

interface BookingDetail {
  _id: string;
  eventId: {
    _id: string;
    title: string;
    venue: string;
    date: string;
    category: string;
  } | null;
  seats: { seatId: string; seatNumber: string; price: number }[];
  totalAmount: number;
  status: 'pending' | 'confirmed' | 'cancelled' | 'refunded';
  transactionId: {
    _id: string;
    type: string;
    amount: number;
    createdAt: string;
  } | null;
  createdAt: string;
  cancelledAt: string | null;
  adminNote: string | null;
}

const statusIcon = {
  confirmed: <CheckCircle2 size={20} className="text-green-500" />,
  pending: <Clock size={20} className="text-yellow-500" />,
  cancelled: <XCircle size={20} className="text-red-500" />,
  refunded: <RefreshCw size={20} className="text-blue-500" />,
};

export default function BookingDetailPage() {
  const router = useRouter();
  const params = useParams();
  const bookingId = params.id as string;
  const { isAuthenticated, user } = useAuthStore();

  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
  }, [isAuthenticated, router]);

  const fetchBooking = useCallback(async () => {
    setLoading(true);
    try {
      const res = await bookingsApi.get(bookingId);
      setBooking(res.data.booking);
    } catch {
      toast.error('Booking not found');
      router.push('/bookings');
    } finally {
      setLoading(false);
    }
  }, [bookingId, router]);

  useEffect(() => {
    if (isAuthenticated) fetchBooking();
  }, [isAuthenticated, fetchBooking]);

  const handleCancel = async () => {
    setCancelling(true);
    try {
      await bookingsApi.cancel(bookingId);
      toast.success('Booking cancelled and refund initiated');
      setShowCancelConfirm(false);
      fetchBooking();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Cancellation failed';
      toast.error(msg);
    } finally {
      setCancelling(false);
    }
  };

  if (!isAuthenticated) return null;
  if (loading) return <PageSpinner />;
  if (!booking) return null;

  const canCancel = booking.status === 'confirmed' || booking.status === 'pending';

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <Link
        href="/bookings"
        className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-indigo-600 mb-6 transition-colors"
      >
        <ArrowLeft size={15} /> Back to Bookings
      </Link>

      {/* Status banner */}
      <div className={`flex items-center gap-3 p-4 rounded-2xl mb-6 ${
        booking.status === 'confirmed' ? 'bg-green-50 border border-green-200' :
        booking.status === 'cancelled' ? 'bg-red-50 border border-red-200' :
        booking.status === 'refunded' ? 'bg-blue-50 border border-blue-200' :
        'bg-yellow-50 border border-yellow-200'
      }`}>
        {statusIcon[booking.status]}
        <div>
          <p className="font-semibold text-gray-900 capitalize">{booking.status}</p>
          <p className="text-xs text-gray-500">
            Booking ID: #{booking._id.slice(-10).toUpperCase()}
          </p>
        </div>
        <span className={`ml-auto text-xs px-2 py-1 rounded-full font-medium ${statusColor[booking.status]}`}>
          {booking.status}
        </span>
      </div>

      {/* Event info */}
      {booking.eventId && (
        <div className="bg-white border border-gray-200 rounded-2xl p-5 mb-4">
          <h2 className="font-bold text-gray-900 text-lg mb-3">{booking.eventId.title}</h2>
          <div className="space-y-2 text-sm text-gray-600">
            <div className="flex items-center gap-2">
              <CalendarDays size={15} className="text-gray-400 shrink-0" />
              {formatDate(booking.eventId.date)}
            </div>
            <div className="flex items-center gap-2">
              <MapPin size={15} className="text-gray-400 shrink-0" />
              {booking.eventId.venue}
            </div>
          </div>
        </div>
      )}

      {/* Seats */}
      <div className="bg-white border border-gray-200 rounded-2xl p-5 mb-4">
        <h3 className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
          <Ticket size={16} className="text-indigo-600" /> Seats
        </h3>
        <div className="space-y-2">
          {booking.seats.map((s, i) => (
            <div key={i} className="flex justify-between text-sm py-1.5 border-b border-gray-50 last:border-0">
              <span className="text-gray-600 font-medium">Seat {s.seatNumber}</span>
              <span className="text-gray-900">{formatCurrency(s.price)}</span>
            </div>
          ))}
          <div className="flex justify-between font-bold text-base pt-2">
            <span>Total</span>
            <span className="text-indigo-600">{formatCurrency(booking.totalAmount)}</span>
          </div>
        </div>
      </div>

      {/* Payment info */}
      {booking.transactionId && (
        <div className="bg-white border border-gray-200 rounded-2xl p-5 mb-4">
          <h3 className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
            <Wallet size={16} className="text-indigo-600" /> Payment
          </h3>
          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500">Transaction ID</span>
              <span className="font-mono text-xs text-gray-700">
                #{booking.transactionId._id.slice(-10).toUpperCase()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Amount</span>
              <span className="font-semibold text-red-600">
                −{formatCurrency(booking.transactionId.amount)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Date</span>
              <span>{formatDate(booking.transactionId.createdAt)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Admin note */}
      {booking.adminNote && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-4 text-sm text-amber-800">
          <p className="font-semibold mb-1">Note from Admin</p>
          <p>{booking.adminNote}</p>
        </div>
      )}

      {/* Booked on */}
      <p className="text-xs text-gray-400 text-center mb-6">
        Booked on {formatDate(booking.createdAt)}
        {booking.cancelledAt && ` · Cancelled on ${formatDate(booking.cancelledAt)}`}
      </p>

      {/* Cancel button */}
      {canCancel && user?.role === 'user' && (
        <div>
          {!showCancelConfirm ? (
            <button
              onClick={() => setShowCancelConfirm(true)}
              className="w-full py-2.5 border border-red-300 text-red-600 rounded-lg text-sm font-medium hover:bg-red-50 transition-colors"
            >
              Cancel Booking
            </button>
          ) : (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-5">
              <p className="text-sm font-semibold text-red-800 mb-1">Cancel this booking?</p>
              <p className="text-xs text-red-600 mb-4">
                Your wallet will be refunded {formatCurrency(booking.totalAmount)}.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowCancelConfirm(false)}
                  className="flex-1 py-2.5 border border-gray-300 text-gray-700 rounded-lg text-sm hover:bg-gray-50"
                >
                  Keep Booking
                </button>
                <button
                  onClick={handleCancel}
                  disabled={cancelling}
                  className="flex-1 flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 text-white py-2.5 rounded-lg text-sm font-medium disabled:opacity-60"
                >
                  {cancelling ? <Spinner size="sm" /> : null}
                  {cancelling ? 'Cancelling…' : 'Yes, Cancel'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
