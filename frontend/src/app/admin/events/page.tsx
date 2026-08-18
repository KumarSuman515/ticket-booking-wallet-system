'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { Plus, Pencil, Trash2, CalendarDays, MapPin, Users } from 'lucide-react';
import { eventsApi, seatsApi } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { formatCurrency, formatDate, statusColor, toPaise } from '@/lib/utils';
import { PageSpinner } from '@/components/Spinner';
import Spinner from '@/components/Spinner';

interface Event {
  _id: string;
  title: string;
  venue: string;
  date: string;
  pricePerSeat: number;
  totalSeats: number;
  availableSeats: number;
  category: string;
  status: string;
  description: string;
}

const EMPTY_FORM = {
  title: '', description: '', venue: '', date: '',
  pricePerSeat: '', totalSeats: '', category: 'General', status: 'upcoming',
};

export default function AdminEventsPage() {
  const router = useRouter();
  const { isAuthenticated, user } = useAuthStore();

  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Event | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  // Seat bulk-create state
  const [showSeatModal, setShowSeatModal] = useState(false);
  const [seatEventId, setSeatEventId] = useState('');
  const [seatCount, setSeatCount] = useState('');
  const [seatRows, setSeatRows] = useState('');
  const [creatingSeats, setCreatingSeats] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
    if (user?.role !== 'admin') router.push('/events');
  }, [isAuthenticated, user, router]);

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await eventsApi.list({ limit: 100 });
      setEvents(res.data.events || []);
    } catch { toast.error('Failed to load events'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (isAuthenticated && user?.role === 'admin') fetchEvents();
  }, [isAuthenticated, user, fetchEvents]);

  const openCreate = () => { setEditing(null); setForm(EMPTY_FORM); setShowModal(true); };
  const openEdit = (ev: Event) => {
    setEditing(ev);
    setForm({
      title: ev.title, description: ev.description || '',
      venue: ev.venue, date: new Date(ev.date).toISOString().slice(0, 16),
      pricePerSeat: String(ev.pricePerSeat / 100),
      totalSeats: String(ev.totalSeats),
      category: ev.category, status: ev.status,
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title || !form.venue || !form.date || !form.pricePerSeat || !form.totalSeats) {
      toast.error('Please fill all required fields'); return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        pricePerSeat: toPaise(parseFloat(form.pricePerSeat)),
        totalSeats: parseInt(form.totalSeats),
      };
      if (editing) {
        await eventsApi.update(editing._id, payload);
        toast.success('Event updated');
      } else {
        await eventsApi.create(payload);
        toast.success('Event created');
      }
      setShowModal(false);
      fetchEvents();
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Save failed');
    } finally { setSaving(false); }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this event? This cannot be undone.')) return;
    setDeleting(id);
    try {
      await eventsApi.delete(id);
      toast.success('Event deleted');
      fetchEvents();
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Delete failed');
    } finally { setDeleting(null); }
  };

  const handleBulkSeats = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!seatCount) { toast.error('Enter seat count'); return; }
    setCreatingSeats(true);
    try {
      await seatsApi.bulkCreate(seatEventId, { count: parseInt(seatCount), rows: seatRows || undefined });
      toast.success('Seats created successfully');
      setShowSeatModal(false);
      setSeatCount(''); setSeatRows('');
      fetchEvents();
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to create seats');
    } finally { setCreatingSeats(false); }
  };

  if (!isAuthenticated || user?.role !== 'admin') return null;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Event Management</h1>
        <button onClick={openCreate} className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors">
          <Plus size={16} /> New Event
        </button>
      </div>

      {loading ? <PageSpinner /> : events.length === 0 ? (
        <div className="text-center py-20 text-gray-400">No events yet. Create one to get started.</div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {['Event', 'Date', 'Venue', 'Price', 'Seats', 'Status', 'Actions'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {events.map((ev) => (
                <tr key={ev._id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-medium text-gray-900 truncate max-w-[180px]">{ev.title}</p>
                    <p className="text-xs text-gray-400">{ev.category}</p>
                  </td>
                  <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                    <span className="flex items-center gap-1"><CalendarDays size={12} />{new Date(ev.date).toLocaleDateString('en-IN')}</span>
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    <span className="flex items-center gap-1 truncate max-w-[140px]"><MapPin size={12} />{ev.venue}</span>
                  </td>
                  <td className="px-4 py-3 font-medium text-indigo-600">{formatCurrency(ev.pricePerSeat)}</td>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-1 text-gray-600"><Users size={12} />{ev.availableSeats}/{ev.totalSeats}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusColor[ev.status]}`}>{ev.status}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <button onClick={() => openEdit(ev)} className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors" title="Edit">
                        <Pencil size={15} />
                      </button>
                      <button
                        onClick={() => { setSeatEventId(ev._id); setShowSeatModal(true); }}
                        className="p-1.5 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded-lg transition-colors text-xs font-medium"
                        title="Bulk create seats"
                      >
                        <Users size={15} />
                      </button>
                      <button
                        onClick={() => handleDelete(ev._id)}
                        disabled={deleting === ev._id}
                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="Delete"
                      >
                        {deleting === ev._id ? <Spinner size="sm" /> : <Trash2 size={15} />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4 py-8 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-5">{editing ? 'Edit Event' : 'Create Event'}</h2>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Title *</label>
                <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" required />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Description</label>
                <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Venue *</label>
                  <input value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" required />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Category</label>
                  <input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Date & Time *</label>
                <input type="datetime-local" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Price per seat (₹) *</label>
                  <input type="number" min="0" step="0.01" value={form.pricePerSeat} onChange={(e) => setForm({ ...form, pricePerSeat: e.target.value })} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" required />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Total Seats *</label>
                  <input type="number" min="1" value={form.totalSeats} onChange={(e) => setForm({ ...form, totalSeats: e.target.value })} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" required />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                  {['upcoming', 'ongoing', 'completed', 'cancelled'].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="flex-1 py-2.5 border border-gray-300 text-gray-700 rounded-lg text-sm hover:bg-gray-50">Cancel</button>
                <button type="submit" disabled={saving} className="flex-1 flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white py-2.5 rounded-lg text-sm font-medium">
                  {saving ? <Spinner size="sm" /> : null}
                  {saving ? 'Saving…' : editing ? 'Update Event' : 'Create Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk seat modal */}
      {showSeatModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-4">Bulk Create Seats</h2>
            <form onSubmit={handleBulkSeats} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Number of Seats *</label>
                <input type="number" min="1" max="500" value={seatCount} onChange={(e) => setSeatCount(e.target.value)} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" required />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Rows (e.g. A,B,C) — optional</label>
                <input value={seatRows} onChange={(e) => setSeatRows(e.target.value)} placeholder="A,B,C,D" className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div className="flex gap-3">
                <button type="button" onClick={() => setShowSeatModal(false)} className="flex-1 py-2.5 border border-gray-300 text-gray-700 rounded-lg text-sm hover:bg-gray-50">Cancel</button>
                <button type="submit" disabled={creatingSeats} className="flex-1 flex items-center justify-center gap-2 bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white py-2.5 rounded-lg text-sm font-medium">
                  {creatingSeats ? <Spinner size="sm" /> : null}
                  {creatingSeats ? 'Creating…' : 'Create Seats'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
