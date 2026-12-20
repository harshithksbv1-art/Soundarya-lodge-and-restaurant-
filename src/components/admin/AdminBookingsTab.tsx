import { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Ban,
  CheckCheck,
  MessageCircle,
  Download,
  AlertTriangle,
} from 'lucide-react';
import { adminFetch } from '../../lib/adminSession.ts';
import { buildWhatsAppUrl, type ReservationRecord } from '../../shared/types.ts';

interface AdminBookingsTabProps {
  reservations: ReservationRecord[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, kind?: 'ok' | 'err') => void;
}

export function AdminBookingsTab({ reservations, onRefresh, onNotify }: AdminBookingsTabProps) {
  const [filter, setFilter] = useState<string>('all');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [showExportWarning, setShowExportWarning] = useState(false);

  const filters = ['all', 'pending', 'confirmed', 'rejected', 'cancelled', 'completed'];
  const visible =
    filter === 'all' ? reservations : reservations.filter((r) => r.status === filter);

  async function runAction(id: number, action: 'confirm' | 'reject' | 'cancel' | 'complete') {
    setBusyId(id);
    try {
      const res = await adminFetch(`/api/admin/reservations/${id}/${action}`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || `Failed to ${action} reservation.`, 'err');
        return;
      }
      onNotify(`Reservation updated to ${data.reservation.status}.`, 'ok');
      await onRefresh();
    } catch {
      onNotify('Network error performing booking action.', 'err');
    } finally {
      setBusyId(null);
    }
  }

  async function handleExportCsv() {
    try {
      const res = await adminFetch('/api/admin/export/reservations.csv');
      if (!res.ok) {
        onNotify('Could not export CSV.', 'err');
        return;
      }
      const csvText = await res.text();
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `soundarya-reservations-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setShowExportWarning(false);
      onNotify('Reservations exported securely to CSV.', 'ok');
    } catch {
      onNotify('Export failed.', 'err');
    }
  }

  const statusTone: Record<string, string> = {
    pending: 'text-[#C6A66B]',
    confirmed: 'text-emerald-400',
    rejected: 'text-red-400',
    cancelled: 'text-[#B7B0A4]',
    completed: 'text-sky-300',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-1 border border-[#39342C] bg-[#171614] p-1">
          {filters.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 text-xs capitalize transition-colors cursor-pointer ${
                filter === f
                  ? 'bg-[#C6A66B] text-[#101010] font-medium'
                  : 'text-[#B7B0A4] hover:text-[#F5F0E6]'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setShowExportWarning(true)}
          className="inline-flex items-center gap-2 px-4 py-2 border border-[#39342C] bg-[#171614] text-xs text-[#F5F0E6] hover:border-[#C6A66B] cursor-pointer self-start"
        >
          <Download className="w-3.5 h-3.5 text-[#C6A66B]" />
          Export CSV
        </button>
      </div>

      {showExportWarning && (
        <div className="p-4 bg-[#171614] border border-amber-500/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-2.5 text-xs text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Exported CSV contains guest names and phone numbers. Store it securely and do not share publicly.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowExportWarning(false)}
              className="px-3 py-1.5 text-xs border border-[#39342C] text-[#B7B0A4] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-1.5 text-xs bg-[#C6A66B] text-[#101010] font-medium cursor-pointer"
            >
              Confirm Export
            </button>
          </div>
        </div>
      )}

      {visible.length === 0 ? (
        <div className="p-12 bg-[#171614] border border-[#39342C] text-center text-sm text-[#B7B0A4]">
          No reservations match the selected filter.
        </div>
      ) : (
        <div className="overflow-x-auto border border-[#39342C] bg-[#171614]">
          <table className="w-full text-left text-xs min-w-[920px]">
            <thead className="border-b border-[#39342C] bg-[#101010] text-[#B7B0A4]">
              <tr>
                <th className="py-3 px-4 font-medium">Reference</th>
                <th className="py-3 px-4 font-medium">Guest</th>
                <th className="py-3 px-4 font-medium">Phone</th>
                <th className="py-3 px-4 font-medium">Room</th>
                <th className="py-3 px-4 font-medium">Stay Dates</th>
                <th className="py-3 px-4 font-medium text-right">Days / Guests</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#39342C] tabular">
              {visible.map((r) => (
                <tr key={r.id} className="hover:bg-[#201E1A]/60 transition-colors">
                  <td className="py-3 px-4 font-mono text-[#C6A66B]">{r.bookingReference}</td>
                  <td className="py-3 px-4 text-[#F5F0E6]">{r.customerName}</td>
                  <td className="py-3 px-4 text-[#B7B0A4]">{r.customerPhone}</td>
                  <td className="py-3 px-4 font-mono text-[#F5F0E6]">{r.roomCode}</td>
                  <td className="py-3 px-4 text-[#B7B0A4]">
                    {r.checkIn} → {r.checkOut}
                  </td>
                  <td className="py-3 px-4 text-right text-[#F5F0E6]">
                    {r.numDays}d / {r.numMembers}m
                  </td>
                  <td className={`py-3 px-4 capitalize font-medium ${statusTone[r.status] ?? 'text-[#F5F0E6]'}`}>
                    {r.status}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-end gap-1.5">
                      {r.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => runAction(r.id, 'confirm')}
                            title="Confirm (checks overlaps inside transaction)"
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-900/50 border border-emerald-600/50 text-emerald-300 hover:bg-emerald-800/60 cursor-pointer disabled:opacity-40"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Confirm
                          </button>
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => runAction(r.id, 'reject')}
                            title="Reject request"
                            className="p-1.5 border border-[#39342C] text-red-300 hover:border-red-500 cursor-pointer disabled:opacity-40"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      {r.status === 'confirmed' && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => runAction(r.id, 'complete')}
                            title="Mark Completed"
                            className="p-1.5 border border-[#39342C] text-sky-300 hover:border-sky-500 cursor-pointer disabled:opacity-40"
                          >
                            <CheckCheck className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => runAction(r.id, 'cancel')}
                            title="Cancel reservation (releases dates)"
                            className="p-1.5 border border-[#39342C] text-amber-300 hover:border-amber-500 cursor-pointer disabled:opacity-40"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <a
                        href={buildWhatsAppUrl(
                          r.customerPhone,
                          `Hello ${r.customerName}, regarding your Soundarya Grand Lodge booking ${r.bookingReference} (${r.roomCode}, ${r.checkIn} to ${r.checkOut}): Current status is ${r.status.toUpperCase()}.`,
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Contact Guest on WhatsApp"
                        className="p-1.5 border border-[#39342C] text-[#C6A66B] hover:border-[#C6A66B]"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
