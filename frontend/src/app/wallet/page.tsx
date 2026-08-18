'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import {
  Wallet,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  RefreshCw,
  TrendingUp,
  IndianRupee,
} from 'lucide-react';
import { walletApi } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { formatCurrency, toPaise, generateIdempotencyKey, formatDate, statusColor } from '@/lib/utils';
import { PageSpinner } from '@/components/Spinner';
import Spinner from '@/components/Spinner';

interface Transaction {
  _id: string;
  type: 'credit' | 'debit' | 'refund';
  amount: number;
  balanceAfter: number;
  description: string;
  createdAt: string;
  status: string;
  bookingId?: { _id: string } | null;
}

interface WalletData {
  balance: number;
  updatedAt: string;
}

export default function WalletPage() {
  const router = useRouter();
  const { isAuthenticated, user } = useAuthStore();

  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingWallet, setLoadingWallet] = useState(true);
  const [loadingTx, setLoadingTx] = useState(true);
  const [adding, setAdding] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [addAmount, setAddAmount] = useState('');

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
    if (user?.role === 'admin') router.push('/admin/events');
  }, [isAuthenticated, user, router]);

  const fetchWallet = useCallback(async () => {
    try {
      setLoadingWallet(true);
      const res = await walletApi.get();
      setWallet(res.data.wallet);
    } catch {
      toast.error('Failed to load wallet');
    } finally {
      setLoadingWallet(false);
    }
  }, []);

  const fetchTransactions = useCallback(async (p = 1) => {
    try {
      setLoadingTx(true);
      const res = await walletApi.getTransactions(p, 10);
      setTransactions(res.data.transactions);
      setTotalPages(res.data.totalPages || 1);
    } catch {
      toast.error('Failed to load transactions');
    } finally {
      setLoadingTx(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated && user?.role === 'user') {
      fetchWallet();
      fetchTransactions(1);
    }
  }, [isAuthenticated, user, fetchWallet, fetchTransactions]);

  const handleAddMoney = async () => {
    const rupees = parseFloat(addAmount);
    if (!rupees || rupees <= 0) {
      toast.error('Enter a valid amount');
      return;
    }
    if (rupees > 100000) {
      toast.error('Maximum top-up is ₹1,00,000 at once');
      return;
    }
    setAdding(true);
    try {
      const key = generateIdempotencyKey();
      await walletApi.addMoney(toPaise(rupees), key);
      toast.success(`₹${rupees.toFixed(2)} added to wallet!`);
      setShowAddModal(false);
      setAddAmount('');
      await fetchWallet();
      await fetchTransactions(1);
      setPage(1);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Failed to add money';
      toast.error(msg);
    } finally {
      setAdding(false);
    }
  };

  const quickAmounts = [500, 1000, 2000, 5000];

  const txIcon = (type: string) => {
    if (type === 'credit') return <ArrowDownLeft size={16} className="text-green-600" />;
    if (type === 'refund') return <RefreshCw size={16} className="text-blue-600" />;
    return <ArrowUpRight size={16} className="text-red-500" />;
  };

  if (!isAuthenticated) return null;

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Wallet size={24} className="text-indigo-600" /> My Wallet
        </h1>
        <button
          onClick={() => setShowAddModal(true)}
          className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          <Plus size={16} /> Add Money
        </button>
      </div>

      {/* Balance card */}
      {loadingWallet ? (
        <div className="flex justify-center py-8"><PageSpinner /></div>
      ) : wallet ? (
        <div className="bg-gradient-to-br from-indigo-600 to-indigo-800 rounded-2xl p-6 text-white shadow-lg">
          <div className="flex items-center gap-2 text-indigo-200 text-sm mb-2">
            <TrendingUp size={14} /> Available Balance
          </div>
          <div className="flex items-end gap-1">
            <IndianRupee size={28} className="mb-0.5" />
            <span className="text-5xl font-bold tracking-tight">
              {(wallet.balance / 100).toFixed(2)}
            </span>
          </div>
          <p className="text-indigo-300 text-xs mt-3">
            Last updated: {formatDate(wallet.updatedAt)}
          </p>
        </div>
      ) : (
        <div className="bg-gray-100 rounded-2xl p-6 text-center text-gray-500">Wallet not found</div>
      )}

      {/* Transactions */}
      <div>
        <h2 className="text-lg font-semibold text-gray-800 mb-3">Transaction History</h2>

        {loadingTx ? (
          <div className="flex justify-center py-8"><PageSpinner /></div>
        ) : transactions.length === 0 ? (
          <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-gray-400">
            No transactions yet. Add money to get started.
          </div>
        ) : (
          <div className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100 overflow-hidden">
            {transactions.map((tx) => (
              <div key={tx._id} className="flex items-center justify-between px-4 py-3.5 hover:bg-gray-50 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="bg-gray-100 p-2 rounded-full">{txIcon(tx.type)}</div>
                  <div>
                    <p className="text-sm font-medium text-gray-900 capitalize">
                      {tx.description || tx.type}
                    </p>
                    <p className="text-xs text-gray-400">{formatDate(tx.createdAt)}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className={`text-sm font-semibold ${tx.type === 'debit' ? 'text-red-600' : 'text-green-600'}`}>
                    {tx.type === 'debit' ? '−' : '+'}{formatCurrency(tx.amount)}
                  </p>
                  <p className="text-xs text-gray-400">Bal: {formatCurrency(tx.balanceAfter)}</p>
                  <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${statusColor[tx.type]}`}>
                    {tx.type}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex justify-center gap-2 mt-4">
            <button
              disabled={page === 1}
              onClick={() => { setPage(page - 1); fetchTransactions(page - 1); }}
              className="px-3 py-1 text-sm border rounded-md disabled:opacity-40 hover:bg-gray-50"
            >
              Previous
            </button>
            <span className="px-3 py-1 text-sm text-gray-600">{page} / {totalPages}</span>
            <button
              disabled={page === totalPages}
              onClick={() => { setPage(page + 1); fetchTransactions(page + 1); }}
              className="px-3 py-1 text-sm border rounded-md disabled:opacity-40 hover:bg-gray-50"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* Add Money Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-4">Add Money to Wallet</h2>

            {/* Quick amounts */}
            <div className="grid grid-cols-4 gap-2 mb-4">
              {quickAmounts.map((amt) => (
                <button
                  key={amt}
                  onClick={() => setAddAmount(String(amt))}
                  className={`py-2 text-sm rounded-lg border font-medium transition-colors ${
                    addAmount === String(amt)
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'border-gray-300 hover:border-indigo-400 hover:text-indigo-600'
                  }`}
                >
                  ₹{amt}
                </button>
              ))}
            </div>

            <div className="relative mb-4">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-medium">₹</span>
              <input
                type="number"
                min="1"
                max="100000"
                value={addAmount}
                onChange={(e) => setAddAmount(e.target.value)}
                placeholder="Enter amount"
                className="w-full pl-8 pr-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => { setShowAddModal(false); setAddAmount(''); }}
                className="flex-1 py-2.5 border border-gray-300 text-gray-700 rounded-lg text-sm hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleAddMoney}
                disabled={adding || !addAmount}
                className="flex-1 flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white py-2.5 rounded-lg text-sm font-medium transition-colors"
              >
                {adding ? <Spinner size="sm" /> : <Plus size={16} />}
                {adding ? 'Adding…' : 'Add Money'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
