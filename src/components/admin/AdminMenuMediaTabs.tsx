import { useState, useEffect, type FormEvent, type ChangeEvent } from 'react';
import { Download, Plus, QrCode, Trash2, Upload } from 'lucide-react';
import { adminFetch } from '../../lib/adminSession.ts';
import type {
  MediaAssetRecord,
  MenuCategoryRecord,
  MenuItemRecord,
} from '../../shared/types.ts';

interface AdminMenuTabProps {
  categories: MenuCategoryRecord[];
  items: MenuItemRecord[];
  media: MediaAssetRecord[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, kind?: 'ok' | 'err') => void;
}

export function AdminMenuTab({
  categories,
  items,
  media,
  onRefresh,
  onNotify,
}: AdminMenuTabProps) {
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState<number>(categories[0]?.id ?? 1);
  const [price, setPrice] = useState('');
  const [desc, setDesc] = useState('');
  const [imgUrl, setImgUrl] = useState('');
  const [publishNow, setPublishNow] = useState(true);
  const [saving, setSaving] = useState(false);

  // QR Code state
  const [qrData, setQrData] = useState<{ menuUrl: string; isTemporaryUrl: boolean; dataUrl: string } | null>(null);

  useEffect(() => {
    fetch('/api/public/menu-qr?format=png')
      .then((r) => r.json())
      .then((d) => setQrData(d))
      .catch(() => {});
  }, []);

  async function handleAddDish(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const res = await adminFetch('/api/admin/menu', {
        method: 'POST',
        body: JSON.stringify({
          categoryId: Number(categoryId),
          name: name.trim(),
          description: desc.trim(),
          price: price.trim() ? Number(price) : null,
          imageUrl: imgUrl || null,
          isPhotoIllustrative: false,
          isAvailable: true,
          isPublished: publishNow,
          displayOrder: items.length + 1,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Could not add dish.', 'err');
        return;
      }
      setName('');
      setPrice('');
      setDesc('');
      setImgUrl('');
      onNotify(publishNow ? 'Dish added & published.' : 'Dish saved as draft.', 'ok');
      await onRefresh();
    } catch {
      onNotify('Network error adding dish.', 'err');
    } finally {
      setSaving(false);
    }
  }

  async function toggleField(item: MenuItemRecord, field: 'isPublished' | 'isAvailable') {
    try {
      const res = await adminFetch(`/api/admin/menu/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ [field]: !item[field], mode: 'publish' }),
      });
      if (!res.ok) {
        onNotify('Update failed.', 'err');
        return;
      }
      onNotify(`Updated ${item.name}.`, 'ok');
      await onRefresh();
    } catch {
      onNotify('Network error.', 'err');
    }
  }

  async function deleteDish(item: MenuItemRecord) {
    try {
      const res = await adminFetch(`/api/admin/menu/${item.id}`, { method: 'DELETE' });
      if (!res.ok) {
        onNotify('Delete failed.', 'err');
        return;
      }
      onNotify(`Removed ${item.name}.`, 'ok');
      await onRefresh();
    } catch {
      onNotify('Network error.', 'err');
    }
  }

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleAddDish} className="lg:col-span-7 p-6 bg-[#171614] border border-[#39342C] space-y-4">
          <h3 className="font-editorial text-2xl text-[#F5F0E6] flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#C6A66B]" />
            Add Menu Dish
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              placeholder="Dish name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
            />
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(Number(e.target.value))}
              className="h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              placeholder="Price INR (optional)"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6] tabular"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              placeholder="Short description"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              className="h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
            />
            <select
              value={imgUrl}
              onChange={(e) => setImgUrl(e.target.value)}
              className="h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
            >
              <option value="">No dish photograph</option>
              {media.map((m) => (
                <option key={m.id} value={m.url}>{m.title}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="inline-flex items-center gap-2 text-xs text-[#B7B0A4] cursor-pointer">
              <input
                type="checkbox"
                checked={publishNow}
                onChange={(e) => setPublishNow(e.target.checked)}
                className="accent-[#C6A66B]"
              />
              Publish immediately to public &amp; QR menu
            </label>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 bg-[#C6A66B] text-[#101010] text-xs font-medium cursor-pointer"
            >
              {saving ? 'Saving…' : publishNow ? 'Add & Publish' : 'Save Draft'}
            </button>
          </div>
        </form>

        {/* Live QR Code Generator */}
        <div className="lg:col-span-5 p-6 bg-[#171614] border border-[#39342C] flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs text-[#C6A66B] flex items-center gap-1.5">
                <QrCode className="w-3.5 h-3.5" />
                Digital Menu QR Code
              </p>
              <p className="text-xs text-[#B7B0A4] leading-relaxed">
                {qrData?.isTemporaryUrl
                  ? 'Currently points to the deployment preview URL. Set a Canonical Public URL under Business Info to regenerate for print.'
                  : 'Points to your configured canonical public menu URL.'}
              </p>
              {qrData?.menuUrl && (
                <p className="text-[11px] font-mono text-[#F5F0E6] break-all pt-1">{qrData.menuUrl}</p>
              )}
            </div>
            {qrData?.dataUrl && (
              <img
                src={qrData.dataUrl}
                alt="QR code for Soundarya Digital Menu"
                className="w-24 h-24 border border-[#39342C] shrink-0 bg-[#F5F0E6] p-1"
              />
            )}
          </div>
          {qrData?.dataUrl && (
            <a
              href={qrData.dataUrl}
              download="soundarya-digital-menu-qr.png"
              className="inline-flex items-center justify-center gap-2 py-2.5 border border-[#C6A66B] text-[#C6A66B] text-xs hover:bg-[#C6A66B]/10"
            >
              <Download className="w-3.5 h-3.5" />
              Download QR Code (PNG)
            </a>
          )}
        </div>
      </div>

      {/* Menu Items List */}
      {items.length === 0 ? (
        <div className="p-10 bg-[#171614] border border-[#39342C] text-center text-sm text-[#B7B0A4]">
          No menu dishes added yet. Add verified dishes and prices above to publish them instantly to the Restaurant page and QR Menu.
        </div>
      ) : (
        <div className="overflow-x-auto border border-[#39342C] bg-[#171614]">
          <table className="w-full text-left text-xs min-w-[680px]">
            <thead className="border-b border-[#39342C] bg-[#101010] text-[#B7B0A4]">
              <tr>
                <th className="py-3 px-4 font-medium">Dish</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium text-right">Price</th>
                <th className="py-3 px-4 font-medium">Availability</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#39342C] tabular">
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="py-3 px-4 text-[#F5F0E6]">
                    <p>{item.name}</p>
                    {item.description && (
                      <p className="text-[11px] text-[#B7B0A4] line-clamp-1">{item.description}</p>
                    )}
                  </td>
                  <td className="py-3 px-4 text-[#B7B0A4]">{item.categoryName}</td>
                  <td className="py-3 px-4 text-right font-mono text-[#C6A66B]">
                    {item.price !== null ? `₹${item.price}` : '—'}
                  </td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleField(item, 'isAvailable')}
                      className={`cursor-pointer ${item.isAvailable ? 'text-emerald-400' : 'text-amber-300'}`}
                    >
                      {item.isAvailable ? 'Available' : 'Unavailable'}
                    </button>
                  </td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleField(item, 'isPublished')}
                      className={`cursor-pointer ${item.isPublished ? 'text-[#C6A66B]' : 'text-[#B7B0A4]'}`}
                    >
                      {item.isPublished ? 'Published' : 'Draft'}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => deleteDish(item)}
                      className="p-1.5 text-red-300 hover:text-red-200 cursor-pointer"
                      aria-label={`Delete ${item.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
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

interface AdminMediaTabProps {
  assets: MediaAssetRecord[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, kind?: 'ok' | 'err') => void;
}

export function AdminMediaTab({ assets, onRefresh, onNotify }: AdminMediaTabProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('room_photography');
  const [altText, setAltText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<{ base64: string; mimeType: string; name: string } | null>(null);

  function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      onNotify('Only JPEG, PNG, and WebP images are supported.', 'err');
      return;
    }
    if (file.size > 2_400_000) {
      onNotify('Image must be under 2.4 MB.', 'err');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setSelectedFile({
        base64: String(reader.result ?? ''),
        mimeType: file.type,
        name: file.name,
      });
      if (!title) setTitle(file.name.replace(/\.[^/.]+$/, ''));
    };
    reader.readAsDataURL(file);
  }

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!selectedFile || !title.trim()) {
      onNotify('Choose an image file and enter a title.', 'err');
      return;
    }
    setUploading(true);
    try {
      const res = await adminFetch('/api/admin/media', {
        method: 'POST',
        body: JSON.stringify({
          category,
          title: title.trim(),
          altText: altText.trim(),
          mimeType: selectedFile.mimeType,
          dataBase64: selectedFile.base64,
          isIllustrative: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || 'Upload failed.', 'err');
        return;
      }
      setTitle('');
      setAltText('');
      setSelectedFile(null);
      onNotify('Owner-approved photograph uploaded.', 'ok');
      await onRefresh();
    } catch {
      onNotify('Network error uploading image.', 'err');
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(id: number) {
    try {
      const res = await adminFetch(`/api/admin/media/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        onNotify('Delete failed.', 'err');
        return;
      }
      onNotify('Media asset removed.', 'ok');
      await onRefresh();
    } catch {
      onNotify('Network error.', 'err');
    }
  }

  return (
    <div className="space-y-8">
      <form onSubmit={handleUpload} className="p-6 bg-[#171614] border border-[#39342C] space-y-4">
        <h3 className="font-editorial text-2xl text-[#F5F0E6] flex items-center gap-2">
          <Upload className="w-4 h-4 text-[#C6A66B]" />
          Upload Owner-Approved Photograph
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            required
            placeholder="Title (e.g. Room 01 Interior)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
          >
            <option value="room_photography">Room Photography</option>
            <option value="homepage">Homepage</option>
            <option value="restaurant_interior">Restaurant Interior</option>
            <option value="lodge_exterior">Lodge Exterior</option>
            <option value="breakfast">Breakfast</option>
            <option value="lunch">Lunch</option>
            <option value="dinner">Dinner</option>
            <option value="about_us">About Us</option>
            <option value="brand_identity">Brand Identity</option>
          </select>
          <input
            placeholder="Alt text (accessibility)"
            value={altText}
            onChange={(e) => setAltText(e.target.value)}
            className="h-10 px-3 bg-[#101010] border border-[#39342C] text-xs text-[#F5F0E6]"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFile}
            className="text-xs text-[#B7B0A4] file:mr-3 file:py-2 file:px-3 file:border file:border-[#39342C] file:bg-[#101010] file:text-[#F5F0E6]"
          />
          <button
            type="submit"
            disabled={uploading || !selectedFile}
            className="px-5 py-2.5 bg-[#C6A66B] text-[#101010] text-xs font-medium disabled:opacity-50 cursor-pointer"
          >
            {uploading ? 'Uploading…' : 'Upload Image'}
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {assets.map((asset) => (
          <div key={asset.id} className="bg-[#171614] border border-[#39342C] overflow-hidden flex flex-col">
            <img
              src={asset.url}
              alt={asset.altText || asset.title}
              referrerPolicy="no-referrer"
              className="w-full aspect-[4/3] object-cover bg-[#101010]"
            />
            <div className="p-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-[#F5F0E6] truncate">{asset.title}</p>
                <p className="text-[11px] text-[#B7B0A4] capitalize">
                  {asset.category.replace('_', ' ')} ·{' '}
                  <span className={asset.isIllustrative ? 'text-[#C6A66B]' : 'text-emerald-400'}>
                    {asset.isIllustrative ? 'Illustrative' : 'Owner-approved'}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(asset.id)}
                className="p-1.5 text-red-300 hover:text-red-200 cursor-pointer shrink-0"
                aria-label="Delete image"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
