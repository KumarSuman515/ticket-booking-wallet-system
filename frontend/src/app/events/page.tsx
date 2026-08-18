'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { CalendarDays, MapPin, Tag, Search, SlidersHorizontal, Ticket } from 'lucide-react';
import { eventsApi } from '@/lib/api';
import { formatCurrency, formatDate, statusColor } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { PageSpinner } from '@/components/Spinner';

interface Event {
  _id: string;
  title: string;
  description: string;
  venue: string;
  date: string;
  pricePerSeat: number;
  totalSeats: number;
  availableSeats: number;
  category: string;
  status: string;
}

const CATEGORIES = ['All', 'Music', 'Sports', 'Theatre', 'Comedy', 'Conference', 'General'];
const STATUSES = ['all', 'upcoming', 'ongoing'];

export default function EventsPage() {
  const router = useRouter();
  const { isAuthenticated, user } = useAuthStore();

  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [status, setStatus] = useState('upcoming');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
    if (user?.role === 'admin') router.push('/admin/events');
  }, [isAuthenticated, user, router]);

  const fetchEvents = useCallback(async (p = 1) => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = { page: p, limit: 9 };
      if (search) params.search = search;
      if (category !== 'All') params.category = category;
      if (status !== 'all') params.status = status;
      const res = await eventsApi.list(params);
      setEvents(res.data.events || []);
      setTotalPages(res.data.totalPages || 1);
    } catch {
      toast.error('Failed to load events');
    } finally {
      setLoading(false);
    }
  }, [search, category, status]);

  useEffect(() => {
    if (isAuthenticated && user?.role === 'user') {
      fetchEvents(1);
      setPage(1);
    }
  }, [search, category, status, isAuthenticated, user, fetchEvents]);

  if (!isAuthenticated) return null;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Upcoming Events</h1>
        <p className="text-gray-500 text-sm mt-1">Browse and book seats for events near you</p>
      </div>

      {/* Search + Filter bar */}
      <div className="flex gap-3 mb-4 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search events…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <button
          onClick={() => setShowFilters(!showFilters)}
          className="flex items-center gap-2 px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 transition-colors"
        >
          <SlidersHorizontal size={16} /> Filters
        </button>
      </div>

      {/* Filter panel */}
      {showFilters && (
        <div className="bg-white border border-gray-200 rounded-xl p-4 mb-4 flex flex-wrap gap-6">
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Category</p>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  onClick={() => setCategory(c)}
                  className={`px-3 py-1 text-xs rounded-full border font-medium transition-colors ${
                    category === c
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'border-gray-300 text-gray-600 hover:border-indigo-400'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Status</p>
            <div className="flex gap-2">
              {STATUSES.map((s) => (
                <button
                  key={s}
                  onClick={() => setStatus(s)}
                  className={`px-3 py-1 text-xs rounded-full border font-medium capitalize transition-colors ${
                    status === s
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'border-gray-300 text-gray-600 hover:border-indigo-400'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Events grid */}
      {loading ? (
        <PageSpinner />
      ) : events.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <Ticket size={48} className="mx-auto mb-3 opacity-30" />
          <p className="text-lg font-medium">No events found</p>
          <p className="text-sm mt-1">Try adjusting your filters</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {events.map((event) => {
            const isSoldOut = event.availableSeats === 0;
            return (
              <div
                key={event._id}
                className="bg-white border border-gray-200 rounded-2xl overflow-hidden hover:shadow-md transition-shadow flex flex-col"
              >
                {/* Colour banner based on category */}
                <div className="h-2 bg-gradient-to-r from-indigo-500 to-purple-500" />

                <div className="p-5 flex flex-col flex-1">
                  {/* Status + category */}
                  <div className="flex items-center justify-between mb-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusColor[event.status]}`}>
                      {event.status}
                    </span>
                    <span className="flex items-center gap-1 text-xs text-gray-400">
                      <Tag size={12} /> {event.category}
                    </span>
                  </div>

                  <h2 className="text-base font-bold text-gray-900 mb-1 line-clamp-2">{event.title}</h2>
                  <p className="text-xs text-gray-500 line-clamp-2 mb-3">{event.description}</p>

                  <div className="space-y-1.5 mb-4">
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <CalendarDays size={13} className="shrink-0" />
                      {formatDate(event.date)}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <MapPin size={13} className="shrink-0" />
                      {event.venue}
                    </div>
                  </div>

                  {/* Seat availability bar */}
                  <div className="mb-4">
                    <div className="flex justify-between text-xs text-gray-500 mb-1">
                      <span>{event.availableSeats} seats left</span>
                      <span>{event.totalSeats} total</span>
                    </div>
                    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isSoldOut ? 'bg-red-400' : event.availableSeats < event.totalSeats * 0.2 ? 'bg-orange-400' : 'bg-green-400'
                        }`}
                        style={{ width: `${(event.availableSeats / event.totalSeats) * 100}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between mt-auto">
                    <div>
                      <p className="text-xs text-gray-400">per seat</p>
                      <p className="text-lg font-bold text-indigo-600">{formatCurrency(event.pricePerSeat)}</p>
                    </div>
                    {isSoldOut ? (
                      <span className="px-4 py-2 bg-gray-100 text-gray-400 rounded-lg text-sm font-medium cursor-not-allowed">
                        Sold Out
                      </span>
                    ) : (
                      <Link
                        href={`/events/${event._id}/seats`}
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium transition-colors"
                      >
                        Book Now
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {!loading && totalPages > 1 && (
        <div className="flex justify-center gap-2 mt-8">
          <button
            disabled={page === 1}
            onClick={() => { setPage(page - 1); fetchEvents(page - 1); }}
            className="px-4 py-2 text-sm border rounded-lg disabled:opacity-40 hover:bg-gray-50"
          >
            Previous
          </button>
          <span className="px-4 py-2 text-sm text-gray-600">{page} / {totalPages}</span>
          <button
            disabled={page === totalPages}
            onClick={() => { setPage(page + 1); fetchEvents(page + 1); }}
            className="px-4 py-2 text-sm border rounded-lg disabled:opacity-40 hover:bg-gray-50"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
