'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import toast from 'react-hot-toast';
import {
  CalendarDays,
  MapPin,
  ArrowLeft,
  Wallet,
  Clock,
  CheckCircle2,
  XCircle,
  Info,
} from 'lucide-react';
import { eventsApi, seatsApi, bookingsApi, walletApi } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { formatCurrency, formatDate, generateIdempotencyKey, getRemainingTime } from '@/lib/utils';
import { PageSpinner } from '@/components/Spinner';
import Spinner from '@/components/Spinner';

interface Seat {
  _id: string;
  seatNumber: string;
  row: string | null;
  section: string;
  status: 'available' | 'reserved' | 'booked';
  price: number;
  reservedBy?: string | null;
  reservedUntil?: string | null;
}

interface Event {
  _id: string;
  title: string;
  venue: string;
  date: string;
  pricePerSeat: number;
  availableSeats: number;
  status: string;
}

type BookingStep = 'select' | 'confirm' | 'success';

export default function SeatSelectionPage() {
  const router = useRouter();
  const params = useParams();
  const eventId = params.id as string;
  const { isAuthenticated, user } = useAuthStore();

  const [event, setEvent] = useState<Event | null>(null);
  const [seats, setSeats] = useState<Seat[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [step, setStep] = useState<BookingStep>('select');
  const [wallet, setWallet] = useState<{ balance: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [reserving, setReserving] = useState(false);
  const [booking, setBooking] = useState(false);
  const [confirmedBookingId, setConfirmedBookingId] = useState<string | null>(null);

  // Reservation expiry timer
  const [reservedUntil, setReservedUntil] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState('');
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
    if (user?.role === 'admin') router.push('/admin/events');
  }, [isAuthenticated, user, router]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [eventRes, seatsRes, walletRes] = await Promise.all([
        eventsApi.get(eventId),
        seatsApi.getByEvent(eventId),
        walletApi.get(),
      ]);
      setEvent(eventRes.data.event);
      setSeats(seatsRes.data.seats || []);
      setWallet(walletRes.data.wallet);
    } catch {
      toast.error('Failed to load event data');
      router.push('/events');
    } finally {
      setLoading(false);
    }
  }, [eventId, router]);

  useEffect(() => {
    if (isAuthenticated && user?.role === 'user') fetchData();
  }, [isAuthenticated, user, fetchData]);

  // Countdown timer for reservation
  useEffect(() => {
    if (!reservedUntil) return;
    timerRef.current = setInterval(() => {
      const remaining = getRemainingTime(reservedUntil);
      setTimeLeft(remaining);
      if (remaining === '0:00') {
        clearInterval(timerRef.current!);
        toast.error('Reservation expired! Please select seats again.');
        setStep('select');
        setSelected([]);
        setReservedUntil(null);
        fetchData();
      }
    }, 1000);
    return () => clearInterval(timerRef.current!);
  }, [reservedUntil, fetchData]);

  const toggleSeat = (seatId: string, status: string) => {
    if (status === 'booked') return;
    if (status === 'reserved') {
      // Allow selecting own reserved seat (already selected)
      const seat = seats.find((s) => s._id === seatId);
      if (seat?.reservedBy !== user?._id) return;
    }
    setSelected((prev) =>
      prev.includes(seatId) ? prev.filter((id) => id !== seatId) : [...prev, seatId]
    );
  };

  const handleReserve = async () => {
    if (selected.length === 0) {
      toast.error('Select at least one seat');
      return;
    }
    setReserving(true);
    try {
      const key = generateIdempotencyKey();
      const res = await seatsApi.reserve(eventId, selected, key);
      const expiry = res.data.reservedUntil;
      setReservedUntil(expiry);
      // Refresh seats to show reservation
      const seatsRes = await seatsApi.getByEvent(eventId);
      setSeats(seatsRes.data.seats || []);
      setStep('confirm');
      toast.success('Seats reserved for 5 minutes!');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Reservation failed';
      toast.error(msg);
    } finally {
      setReserving(false);
    }
  };

  const handleCancelReservation = async () => {
    try {
      await seatsApi.release(selected);
      setSelected([]);
      setStep('select');
      setReservedUntil(null);
      clearInterval(timerRef.current!);
      fetchData();
      toast('Reservation cancelled');
    } catch {
      toast.error('Failed to release seats');
    }
  };

  const handleConfirmBooking = async () => {
    setBooking(true);
    try {
      const key = generateIdempotencyKey();
      const res = await bookingsApi.create({ eventId, seatIds: selected }, key);
      setConfirmedBookingId(res.data.booking._id);
      clearInterval(timerRef.current!);
      setStep('success');
      toast.success('Booking confirmed!');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Booking failed';
      toast.error(msg);
      if (msg.toLowerCase().includes('insufficient')) {
        // Prompt to top up
      }
    } finally {
      setBooking(false);
    }
  };

  const selectedSeats = seats.filter((s) => selected.includes(s._id));
  const totalAmount = selectedSeats.reduce((sum, s) => sum + s.price, 0);
  const hasEnoughBalance = wallet ? wallet.balance >= totalAmount : false;

  // Group seats by section/row
  const grouped = seats.reduce<Record<string, Seat[]>>((acc, seat) => {
    const key = seat.row ? `Row ${seat.row}` : seat.section || 'General';
    if (!acc[key]) acc[key] = [];
    acc[key].push(seat);
    return acc;
  }, {});

  const seatBtnClass = (seat: Seat) => {
    if (selected.includes(seat._id)) return 'bg-indigo-600 text-white border-indigo-700 scale-105';
    if (seat.status === 'booked') return 'bg-gray-200 text-gray-400 cursor-not-allowed border-gray-300';
    if (seat.status === 'reserved') return 'bg-yellow-200 text-yellow-800 border-yellow-400 cursor-not-allowed';
    return 'bg-white hover:bg-indigo-50 hover:border-indigo-400 text-gray-700 border-gray-300 cursor-pointer';
  };

  if (!isAuthenticated) return null;
  if (loading) return <PageSpinner />;
  if (!event) return <div className="text-center py-20 text-gray-400">Event not found</div>;

  // ── Success screen ──────────────────────────────────────────────────────────
  if (step === 'success') {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <div className="bg-white rounded-2xl border border-gray-200 p-10 shadow-sm">
          <CheckCircle2 size={56} className="text-green-500 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Booking Confirmed!</h1>
          <p className="text-gray-500 mb-6">Your seats have been booked successfully.</p>
          <div className="bg-gray-50 rounded-xl p-4 text-left mb-6 space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-gray-500">Event</span><span className="font-medium">{event.title}</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Seats</span><span className="font-medium">{selectedSeats.map(s => s.seatNumber).join(', ')}</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Total paid</span><span className="font-semibold text-indigo-600">{formatCurrency(totalAmount)}</span></div>
          </div>
          <div className="flex gap-3">
            <Link href="/bookings" className="flex-1 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium text-center hover:bg-indigo-700 transition-colors">
              View Bookings
            </Link>
            <Link href="/events" className="flex-1 py-2.5 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium text-center hover:bg-gray-50 transition-colors">
              More Events
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      {/* Back */}
      <Link href="/events" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-indigo-600 mb-5 transition-colors">
        <ArrowLeft size={15} /> Back to Events
      </Link>

      {/* Event info */}
      <div className="bg-white border border-gray-200 rounded-2xl p-5 mb-6">
        <h1 className="text-xl font-bold text-gray-900 mb-2">{event.title}</h1>
        <div className="flex flex-wrap gap-4 text-sm text-gray-500">
          <span className="flex items-center gap-1.5"><CalendarDays size={14} />{formatDate(event.date)}</span>
          <span className="flex items-center gap-1.5"><MapPin size={14} />{event.venue}</span>
          <span className="flex items-center gap-1.5"><Wallet size={14} />{formatCurrency(event.pricePerSeat)} / seat</span>
        </div>
      </div>

      {/* ── Confirm step ── */}
      {step === 'confirm' && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 mb-6">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <Clock size={20} className="text-amber-600" />
              <div>
                <p className="font-semibold text-amber-900">Seats reserved – complete payment</p>
                <p className="text-sm text-amber-700">Expires in <span className="font-bold tabular-nums">{timeLeft}</span></p>
              </div>
            </div>
            <button onClick={handleCancelReservation} className="text-sm text-amber-700 hover:text-red-600 underline">
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Seat map */}
        <div className="flex-1">
          {/* Legend */}
          <div className="flex items-center gap-4 mb-4 text-xs text-gray-500">
            <span className="flex items-center gap-1.5"><span className="w-4 h-4 rounded border border-gray-300 bg-white inline-block" /> Available</span>
            <span className="flex items-center gap-1.5"><span className="w-4 h-4 rounded bg-indigo-600 inline-block" /> Selected</span>
            <span className="flex items-center gap-1.5"><span className="w-4 h-4 rounded bg-yellow-200 border border-yellow-400 inline-block" /> Reserved</span>
            <span className="flex items-center gap-1.5"><span className="w-4 h-4 rounded bg-gray-200 inline-block" /> Booked</span>
          </div>

          {/* Stage indicator */}
          <div className="bg-gray-800 text-white text-xs text-center py-1.5 rounded-t-xl mb-4 tracking-widest uppercase">
            Stage / Screen
          </div>

          {/* Grouped rows */}
          <div className="space-y-4">
            {Object.entries(grouped).map(([rowLabel, rowSeats]) => (
              <div key={rowLabel}>
                <p className="text-xs font-semibold text-gray-400 uppercase mb-2">{rowLabel}</p>
                <div className="flex flex-wrap gap-2">
                  {rowSeats
                    .sort((a, b) => a.seatNumber.localeCompare(b.seatNumber, undefined, { numeric: true }))
                    .map((seat) => (
                      <button
                        key={seat._id}
                        onClick={() => step === 'select' && toggleSeat(seat._id, seat.status)}
                        disabled={step === 'confirm'}
                        title={`${seat.seatNumber} – ${formatCurrency(seat.price)} – ${seat.status}`}
                        className={`w-10 h-10 rounded-lg border text-xs font-medium transition-all ${seatBtnClass(seat)}`}
                      >
                        {seat.seatNumber}
                      </button>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Booking summary sidebar */}
        <div className="lg:w-72 shrink-0">
          <div className="bg-white border border-gray-200 rounded-2xl p-5 sticky top-20">
            <h2 className="font-bold text-gray-900 mb-4">Booking Summary</h2>

            {selected.length === 0 ? (
              <div className="text-center text-gray-400 py-6 text-sm">
                <Info size={24} className="mx-auto mb-2 opacity-40" />
                Select seats to continue
              </div>
            ) : (
              <>
                <div className="space-y-2 mb-4">
                  {selectedSeats.map((s) => (
                    <div key={s._id} className="flex justify-between text-sm">
                      <span className="text-gray-600">Seat {s.seatNumber}</span>
                      <span className="font-medium">{formatCurrency(s.price)}</span>
                    </div>
                  ))}
                  <div className="border-t border-gray-100 pt-2 flex justify-between font-semibold">
                    <span>Total</span>
                    <span className="text-indigo-600">{formatCurrency(totalAmount)}</span>
                  </div>
                </div>

                {/* Wallet balance */}
                <div className={`rounded-xl p-3 mb-4 text-sm flex items-center justify-between ${hasEnoughBalance ? 'bg-green-50' : 'bg-red-50'}`}>
                  <span className="flex items-center gap-1.5 text-gray-600">
                    <Wallet size={14} /> Wallet
                  </span>
                  <div className="text-right">
                    <p className={`font-semibold ${hasEnoughBalance ? 'text-green-700' : 'text-red-600'}`}>
                      {wallet ? formatCurrency(wallet.balance) : '—'}
                    </p>
                    {!hasEnoughBalance && (
                      <Link href="/wallet" className="text-xs text-indigo-600 underline">Top up</Link>
                    )}
                  </div>
                </div>

                {step === 'select' && (
                  <button
                    onClick={handleReserve}
                    disabled={reserving}
                    className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white py-2.5 rounded-lg text-sm font-medium transition-colors"
                  >
                    {reserving ? <Spinner size="sm" /> : null}
                    {reserving ? 'Reserving…' : `Reserve ${selected.length} seat${selected.length > 1 ? 's' : ''}`}
                  </button>
                )}

                {step === 'confirm' && (
                  <div className="space-y-2">
                    <button
                      onClick={handleConfirmBooking}
                      disabled={booking || !hasEnoughBalance}
                      className="w-full flex items-center justify-center gap-2 bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white py-2.5 rounded-lg text-sm font-medium transition-colors"
                    >
                      {booking ? <Spinner size="sm" /> : <CheckCircle2 size={16} />}
                      {booking ? 'Processing…' : 'Confirm & Pay'}
                    </button>
                    <button
                      onClick={handleCancelReservation}
                      className="w-full flex items-center justify-center gap-2 border border-gray-300 text-gray-600 hover:bg-gray-50 py-2.5 rounded-lg text-sm transition-colors"
                    >
                      <XCircle size={16} /> Cancel Reservation
                    </button>
                    {!hasEnoughBalance && (
                      <p className="text-xs text-red-500 text-center">Insufficient wallet balance</p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
