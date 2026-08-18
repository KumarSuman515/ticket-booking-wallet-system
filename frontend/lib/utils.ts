/** Convert paise/cents (integer) to rupees/dollars for display */
export const formatCurrency = (paise: number): string => {
  return `₹${(paise / 100).toFixed(2)}`;
};

/** Convert rupees input to paise integer */
export const toPaise = (rupees: number): number => {
  return Math.round(rupees * 100);
};

/** Format a date string nicely */
export const formatDate = (date: string | Date): string => {
  return new Date(date).toLocaleDateString('en-IN', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

/** Generate a UUID v4 idempotency key */
export const generateIdempotencyKey = (): string => {
  return crypto.randomUUID();
};

/** Returns remaining time in mm:ss from a future Date */
export const getRemainingTime = (expiresAt: string | Date): string => {
  const diff = Math.max(0, new Date(expiresAt).getTime() - Date.now());
  const mins = Math.floor(diff / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

/** Truncate long strings */
export const truncate = (str: string, n: number): string =>
  str.length > n ? str.slice(0, n - 1) + '…' : str;

/** Status badge color classes */
export const statusColor: Record<string, string> = {
  available: 'bg-green-100 text-green-800',
  reserved: 'bg-yellow-100 text-yellow-800',
  booked: 'bg-red-100 text-red-800',
  confirmed: 'bg-green-100 text-green-800',
  pending: 'bg-yellow-100 text-yellow-800',
  cancelled: 'bg-red-100 text-red-800',
  refunded: 'bg-blue-100 text-blue-800',
  credit: 'bg-green-100 text-green-800',
  debit: 'bg-red-100 text-red-800',
  refund: 'bg-blue-100 text-blue-800',
  upcoming: 'bg-blue-100 text-blue-800',
  ongoing: 'bg-green-100 text-green-800',
  completed: 'bg-gray-100 text-gray-800',
};
