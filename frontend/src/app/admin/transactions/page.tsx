'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { Wallet, ArrowUpRight, ArrowDownLeft, RefreshCw, Search } from 'lucide-react';
import { adminApi } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { formatCurrency, formatDate, statusColor } from '@/lib/utils';
import { PageSpinner } from '@/components/Spinner';

interface Transaction {
  _id: string;
  userId: { _id: string; name: string; email: string } | null;
  type: 'credit' | 'debit' | 'refund';
  amount: number;
  balanceAfter: number;
  description: string;
  status: string;
  createdAt: string;
  bookingId: { _id: string } | null;
}

const txIcon = (type: string) => {
  if (type === 'credit') return <ArrowDownLeft size={14} className="text-green-600" />;
  if (type === 'refund') return <RefreshCw size={14} className="text-blue-600" />;
  return <ArrowUpRight size={14} className="text-red-500" />;
};

export default function AdminTransactionsPage() {
  const router = useRouter();
  const { isAuthenticated, user } = useAuthStore();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [filterType, setFilterType] = useState('');
  const [search, setSearch] = useState('');

  // Summary stats
  const [stats, setStats] = useState({ totalCredits: 0, totalDebits: 0, totalRefunds: 0 });

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
    if (user?.role !== 'admin') router.push('/events');
  }, [isAuthenticated, user, router]);

  const fetchTransactions = useCallback(async (p = 1) => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = { page: p, limit: 20 };
      if (filterType) params.type = filterType;
      if (search) params.search = search;
      const res = await adminApi.getAllTransactions(params);
      const list: Transaction[] = res.data.transactions || [];
      setTransactions(list);
      setTotalPages(res.data.totalPages || 1);
      // Compute stats from current page (ideally backend sends totals)
      setStats({
        totalCredits: list.filter((t) => t.type === 'credit').reduce((s, t) => s + t.amount, 0),
        totalDebits: list.filter((t) => t.type === 'debit').reduce((s, t) => s + t.amount, 0),
        totalRefunds: list.filter((t) => t.type === 'refund').reduce((s, t) => s + t.amount, 0),
      });
    } catch { toast.error('Failed to load transactions'); }
    finally { setLoading(false); }
  }, [filterType, search]);

  useEffect(() => {
    if (isAuthenticated && user?.role === 'admin') { fetchTransactions(1); setPage(1); }
  }, [isAuthenticated, user, filterType, fetchTransactions]);

  const TYPES = ['', 'credit', 'debit', 'refund'];

  if (!isAuthenticated || user?.role !== 'admin') return null;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="flex items-center gap-2 mb-6">
        <Wallet size={22} className="text-indigo-600" />
        <h1 className="text-2xl font-bold text-gray-900">Transaction Monitor</h1>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        {[
          { label: 'Credits (this page)', value: stats.totalCredits, color: 'text-green-600', bg: 'bg-green-50', icon: <ArrowDownLeft size={18} /> },
          { label: 'Debits (this page)', value: stats.totalDebits, color: 'text-red-600', bg: 'bg-red-50', icon: <ArrowUpRight size={18} /> },
          { label: 'Refunds (this page)', value: stats.totalRefunds, color: 'text-blue-600', bg: 'bg-blue-50', icon: <RefreshCw size={18} /> },
        ].map((stat) => (
          <div key={stat.label} className={`${stat.bg} rounded-2xl p-4 flex items-center gap-3`}>
            <div className={`${stat.color}`}>{stat.icon}</div>
            <div>
              <p className="text-xs text-gray-500">{stat.label}</p>
              <p className={`text-xl font-bold ${stat.color}`}>{formatCurrency(stat.value)}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-5">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by user…"
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div className="flex gap-2">
          {TYPES.map((t) => (
            <button
              key={t || 'all'}
              onClick={() => setFilterType(t)}
              className={`px-3 py-1.5 text-xs rounded-full border font-medium capitalize transition-colors ${
                filterType === t
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'border-gray-300 text-gray-600 hover:border-indigo-400'
              }`}
            >
              {t || 'All'}
            </button>
          ))}
        </div>
      </div>

      {loading ? <PageSpinner /> : transactions.length === 0 ? (
        <div className="text-center py-20 text-gray-400">No transactions found</div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-sm min-w-[700px]">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {['Tx ID', 'User', 'Type', 'Amount', 'Balance After', 'Description', 'Status', 'Date'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {transactions.map((tx) => (
                <tr key={tx._id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-xs text-gray-400">#{tx._id.slice(-8).toUpperCase()}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-gray-900">{tx.userId?.name || 'Unknown'}</p>
                    <p className="text-xs text-gray-400">{tx.userId?.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full w-fit ${statusColor[tx.type]}`}>
                      {txIcon(tx.type)} {tx.type}
                    </span>
                  </td>
                  <td className={`px-4 py-3 font-semibold ${tx.type === 'debit' ? 'text-red-600' : 'text-green-600'}`}>
                    {tx.type === 'debit' ? '−' : '+'}{formatCurrency(tx.amount)}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{formatCurrency(tx.balanceAfter)}</td>
                  <td className="px-4 py-3 text-gray-500 truncate max-w-[160px]">{tx.description || '—'}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusColor[tx.status] || 'bg-gray-100 text-gray-700'}`}>{tx.status}</span>
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{formatDate(tx.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && totalPages > 1 && (
        <div className="flex justify-center gap-2 mt-5">
          <button disabled={page === 1} onClick={() => { setPage(page - 1); fetchTransactions(page - 1); }} className="px-4 py-2 text-sm border rounded-lg disabled:opacity-40 hover:bg-gray-50">Previous</button>
          <span className="px-4 py-2 text-sm text-gray-600">{page} / {totalPages}</span>
          <button disabled={page === totalPages} onClick={() => { setPage(page + 1); fetchTransactions(page + 1); }} className="px-4 py-2 text-sm border rounded-lg disabled:opacity-40 hover:bg-gray-50">Next</button>
        </div>
      )}
    </div>
  );
}
