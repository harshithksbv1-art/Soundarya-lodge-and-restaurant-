import { useState, type FormEvent } from 'react';
import { CalendarDays, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';
import { adminFetch } from '../../lib/adminSession.ts';
import type {
  MediaAssetRecord,
  ReservationRecord,
  RoomBlockRecord,
  RoomOperationalStatus,
  RoomRecord,
} from '../../shared/types.ts';

interface AdminRoomsTabProps {
  rooms: RoomRecord[];
  blocks: RoomBlockRecord[];
  reservations: ReservationRecord[];
  media: MediaAssetRecord[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, kind?: 'ok' | 'err') => void;
}

export function AdminRoomsTab({
  rooms,
  blocks,
  reservations,
  media,
  onRefresh,
  onNotify,
}: AdminRoomsTabProps) {
  const [editingRoom, setEditingRoom] = useState<RoomRecord | null>(null);
  const [roomName, setRoomName] = useState('');
  const [roomDesc, setRoomDesc] = useState('');
  const [roomStatus, setRoomStatus] = useState<RoomOperationalStatus>('available');
  const [roomRate, setRoomRate] = useState<string>('');
  const [roomMax, setRoomMax] = useState<string>('');
  const [roomImg, setRoomImg] = useState<string>('');
  const [roomNotes, setRoomNotes] = useState<string>('');
  const [savingRoom, setSavingRoom] = useState(false);

  // Maintenance block creator
  const [blockRoomId, setBlockRoomId] = useState<number>(rooms[0]?.id ?? 1);
  const [blockStart, setBlockStart] = useState('');
  const [blockEnd, setBlockEnd] = useState('');
  const [blockType, setBlockType] = useState<'maintenance' | 'unavailable'>('maintenance');
  const [blockReason, setBlockReason] = useState('');
  const [creatingBlock, setCreatingBlock] = useState(false);

  // Visual Calendar Month
  const now = new Date();
  const [calYear, setCalYear] = useState(now.getUTCFullYear());
  const [calMonth, setCalMonth] = useState(now.getUTCMonth()); // 0..11

  const daysInMonth = new Date(Date.UTC(calYear, calMonth + 1, 0)).getUTCDate();
  const monthLabel = new Date(Date.UTC(calYear, calMonth, 1)).toLocaleString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  function startEdit(r: RoomRecord) {
    setEditingRoom(r);
    setRoomName(r.name);
    setRoomDesc(r.description);
    setRoomStatus(r.operationalStatus);
    setRoomRate(r.nightlyRate !== null ? String(r.nightlyRate) : '');
    setRoomMax(r.maxMembers !== null ? String(r.maxMembers) : '');
    setRoomImg(r.imageUrl ?? '');
    setRoomNotes(r.maintenanceNotes ?? '');
  }

  async function saveRoom(e: FormEvent) {
    e.preventDefault();
    if (!editingRoom) return;
    setSavingRoom(true);
    try {
      const res = await adminFetch(`/api/admin/rooms/${editingRoom.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: roomName.trim(),
          description: roomDesc.trim(),
          operationalStatus: roomStatus,
          nightlyRate: roomRate.trim() ? Number(roomRate) : null,
          maxMembers: roomMax.trim() ? Number(roomMax) : null,
          imageUrl: roomImg.trim() || null,
          isPhotoIllustrative: false,
          maintenanceNotes: roomNotes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Could not update room.', 'err');
        return;
      }
      onNotify(`${editingRoom.code} updated.`, 'ok');
      setEditingRoom(null);
      await onRefresh();
    } catch {
      onNotify('Network error saving room.', 'err');
    } finally {
      setSavingRoom(false);
    }
  }

  async function handleAddBlock(e: FormEvent) {
    e.preventDefault();
    if (!blockStart || !blockEnd || !blockReason.trim()) {
      onNotify('Select start date, end date, and reason.', 'err');
      return;
    }
    setCreatingBlock(true);
    try {
      const res = await adminFetch('/api/admin/room-blocks', {
        method: 'POST',
        body: JSON.stringify({
          roomId: Number(blockRoomId),
          startDate: blockStart,
          endDate: blockEnd,
          blockType,
          reason: blockReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Could not create block.', 'err');
        return;
      }
      onNotify('Maintenance/unavailable block saved.', 'ok');
      setBlockStart('');
      setBlockEnd('');
      setBlockReason('');
      await onRefresh();
    } catch {
      onNotify('Network error creating block.', 'err');
    } finally {
      setCreatingBlock(false);
    }
  }

  async function handleRemoveBlock(id: number) {
    try {
      const res = await adminFetch(`/api/admin/room-blocks/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        onNotify('Could not remove block.', 'err');
        return;
      }
      onNotify('Block removed.', 'ok');
      await onRefresh();
    } catch {
      onNotify('Network error.', 'err');
    }
  }

  function cellStatus(roomId: number, dateStr: string): 'confirmed' | 'pending' | 'block' | 'open' {
    const hasConfirmed = reservations.some(
      (r) => r.roomId === roomId && r.status === 'confirmed' && r.checkIn <= dateStr && r.checkOut > dateStr,
    );
    if (hasConfirmed) return 'confirmed';
    const hasBlock = blocks.some(
      (b) => b.roomId === roomId && b.startDate <= dateStr && b.endDate > dateStr,
    );
    if (hasBlock) return 'block';
    const hasPending = reservations.some(
      (r) => r.roomId === roomId && r.status === 'pending' && r.checkIn <= dateStr && r.checkOut > dateStr,
    );
    if (hasPending) return 'pending';
    return 'open';
  }

  return (
    <div className="space-y-10">
      {/* Room Inventory Grid (All 15 Rooms) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {rooms.map((r) => (
          <div
            key={r.id}
            className="p-5 bg-[#171614] border border-[#39342C] flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-xs text-[#C6A66B] tabular">{r.code}</p>
                <p className="font-editorial text-xl text-[#F5F0E6] mt-0.5">{r.name}</p>
              </div>
              <span className="text-[11px] capitalize text-[#B7B0A4]">
                {r.operationalStatus.replace('_', ' ')}
              </span>
            </div>
            <p className="text-xs text-[#B7B0A4] tabular">
              Tariff: {r.nightlyRate !== null ? `₹${r.nightlyRate}/night` : 'Not set'} · Max:{' '}
              {r.maxMembers !== null ? `${r.maxMembers} guests` : 'Not set'}
            </p>
            <button
              type="button"
              onClick={() => startEdit(r)}
              className="self-start text-xs text-[#C6A66B] hover:text-[#F5F0E6] cursor-pointer"
            >
              Edit Room Details →
            </button>
          </div>
        ))}
      </div>

      {/* Inline Room Editor */}
      {editingRoom && (
        <form onSubmit={saveRoom} className="p-6 bg-[#171614] border border-[#C6A66B]/60 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="font-editorial text-2xl text-[#F5F0E6]">
              Edit {editingRoom.code}
            </h3>
            <button
              type="button"
              onClick={() => setEditingRoom(null)}
              className="text-xs text-[#B7B0A4] hover:text-[#F5F0E6] cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1">
              <label className="text-xs text-[#B7B0A4]">Display Name</label>
              <input
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#B7B0A4]">Operational Status</label>
              <select
                value={roomStatus}
                onChange={(e) => setRoomStatus(e.target.value as RoomOperationalStatus)}
                className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
              >
                <option value="available">Available</option>
                <option value="booked">Booked</option>
                <option value="temporarily_unavailable">Temporarily Unavailable</option>
                <option value="maintenance">Maintenance</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#B7B0A4]">Nightly Rate (INR, optional)</label>
              <input
                type="number"
                min={0}
                value={roomRate}
                onChange={(e) => setRoomRate(e.target.value)}
                placeholder="Blank = tariff on request"
                className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6] tabular"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#B7B0A4]">Max Members (optional)</label>
              <input
                type="number"
                min={1}
                value={roomMax}
                onChange={(e) => setRoomMax(e.target.value)}
                placeholder="Blank = flexible"
                className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6] tabular"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs text-[#B7B0A4]">Description</label>
              <textarea
                rows={2}
                value={roomDesc}
                onChange={(e) => setRoomDesc(e.target.value)}
                className="w-full p-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#B7B0A4]">Room Photo (from Media Library or URL)</label>
              <select
                value={roomImg}
                onChange={(e) => setRoomImg(e.target.value)}
                className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
              >
                <option value="">No photo (show clean room frame)</option>
                {media.map((m) => (
                  <option key={m.id} value={m.url}>
                    {m.title}
                  </option>
                ))}
              </select>
              <input
                value={roomNotes}
                onChange={(e) => setRoomNotes(e.target.value)}
                placeholder="Internal maintenance notes (private)"
                className="w-full h-9 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6] mt-2"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={savingRoom}
            className="px-5 py-2.5 bg-[#C6A66B] text-[#101010] text-xs font-medium cursor-pointer"
          >
            {savingRoom ? 'Saving…' : 'Save Room Changes'}
          </button>
        </form>
      )}

      {/* Visual Monthly Availability Calendar */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-[#C6A66B]" />
            <h3 className="font-editorial text-2xl text-[#F5F0E6]">
              Visual Room Calendar — {monthLabel}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (calMonth === 0) {
                  setCalMonth(11);
                  setCalYear((y) => y - 1);
                } else setCalMonth((m) => m - 1);
              }}
              className="p-2 border border-[#39342C] bg-[#171614] cursor-pointer"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (calMonth === 11) {
                  setCalMonth(0);
                  setCalYear((y) => y + 1);
                } else setCalMonth((m) => m + 1);
              }}
              className="p-2 border border-[#39342C] bg-[#171614] cursor-pointer"
              aria-label="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-5 text-[11px] text-[#B7B0A4]">
          <span>Confirmed: <strong className="text-emerald-400">C</strong></span>
          <span>Pending Request: <strong className="text-[#C6A66B]">P</strong></span>
          <span>Maintenance/Block: <strong className="text-red-400">M</strong></span>
          <span>Open: <strong className="text-[#F5F0E6]/40">·</strong></span>
        </div>

        <div className="overflow-x-auto border border-[#39342C] bg-[#171614]">
          <table className="w-full text-[10px] tabular border-collapse">
            <thead>
              <tr className="bg-[#101010] border-b border-[#39342C]">
                <th className="sticky left-0 bg-[#101010] px-3 py-2 text-left text-[#C6A66B] font-mono min-w-[78px]">
                  Room
                </th>
                {Array.from({ length: daysInMonth }, (_, i) => (
                  <th key={i} className="px-1 py-2 text-center text-[#B7B0A4] font-normal min-w-[26px]">
                    {i + 1}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#39342C]/60">
              {rooms.map((room) => (
                <tr key={room.id}>
                  <td className="sticky left-0 bg-[#171614] px-3 py-1.5 font-mono text-[#F5F0E6] border-r border-[#39342C]">
                    {room.code}
                  </td>
                  {Array.from({ length: daysInMonth }, (_, i) => {
                    const ds = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`;
                    const st = cellStatus(room.id, ds);
                    return (
                      <td
                        key={ds}
                        title={`${room.code} · ${ds}: ${st}`}
                        className={`text-center py-1.5 border-r border-[#39342C]/25 ${
                          st === 'confirmed'
                            ? 'bg-emerald-900/50 text-emerald-300 font-semibold'
                            : st === 'block'
                              ? 'bg-red-900/50 text-red-300 font-semibold'
                              : st === 'pending'
                                ? 'bg-[#C6A66B]/25 text-[#C6A66B]'
                                : 'text-[#B7B0A4]/25'
                        }`}
                      >
                        {st === 'confirmed' ? 'C' : st === 'block' ? 'M' : st === 'pending' ? 'P' : '·'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Maintenance & Unavailable Date Blocks */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleAddBlock} className="lg:col-span-5 p-6 bg-[#171614] border border-[#39342C] space-y-4">
          <h3 className="font-editorial text-2xl text-[#F5F0E6]">Schedule Maintenance Block</h3>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={blockRoomId}
              onChange={(e) => setBlockRoomId(Number(e.target.value))}
              className="h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
            >
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code}
                </option>
              ))}
            </select>
            <select
              value={blockType}
              onChange={(e) => setBlockType(e.target.value as 'maintenance' | 'unavailable')}
              className="h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
            >
              <option value="maintenance">Maintenance</option>
              <option value="unavailable">Temporarily Unavailable</option>
            </select>
            <input
              type="date"
              required
              value={blockStart}
              onChange={(e) => setBlockStart(e.target.value)}
              className="h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6] tabular"
            />
            <input
              type="date"
              required
              value={blockEnd}
              onChange={(e) => setBlockEnd(e.target.value)}
              className="h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6] tabular"
            />
          </div>
          <input
            type="text"
            required
            placeholder="Reason (e.g. Painting, Plumbing check)"
            value={blockReason}
            onChange={(e) => setBlockReason(e.target.value)}
            className="w-full h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
          />
          <button
            type="submit"
            disabled={creatingBlock}
            className="w-full py-2.5 bg-[#C6A66B] text-[#101010] text-xs font-medium cursor-pointer"
          >
            {creatingBlock ? 'Checking conflicts…' : 'Save Block'}
          </button>
        </form>

        <div className="lg:col-span-7 p-6 bg-[#171614] border border-[#39342C] space-y-4">
          <h3 className="font-editorial text-2xl text-[#F5F0E6]">Active Blocks ({blocks.length})</h3>
          {blocks.length === 0 ? (
            <p className="text-xs text-[#B7B0A4]">No maintenance or unavailable blocks scheduled.</p>
          ) : (
            <div className="divide-y divide-[#39342C]">
              {blocks.map((b) => (
                <div key={b.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <p className="text-[#F5F0E6] tabular">
                      <span className="font-mono text-[#C6A66B]">{b.roomCode}</span> · {b.startDate} → {b.endDate}
                    </p>
                    <p className="text-[#B7B0A4] capitalize">
                      {b.blockType}: {b.reason}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveBlock(b.id)}
                    aria-label="Remove block"
                    className="p-2 text-red-300 hover:text-red-200 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
