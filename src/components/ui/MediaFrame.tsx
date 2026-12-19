import { useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';

interface MediaFrameProps {
  src: string | null | undefined;
  alt: string;
  aspectClass?: string;
  className?: string;
  imgClassName?: string;
  fallbackTitle?: string;
  fallbackSubtitle?: string;
  isIllustrative?: boolean;
  showIllustrativeLabel?: boolean;
  loading?: 'eager' | 'lazy';
  fetchPriority?: 'high' | 'low' | 'auto';
}

export function MediaFrame({
  src,
  alt,
  aspectClass = 'aspect-[4/3]',
  className = '',
  imgClassName = '',
  fallbackTitle,
  fallbackSubtitle,
  isIllustrative = false,
  showIllustrativeLabel = true,
  loading = 'lazy',
  fetchPriority = 'auto',
}: MediaFrameProps) {
  const [errored, setErrored] = useState(false);

  if (!src || errored) {
    return (
      <div
        className={`relative overflow-hidden bg-[#171614] border border-[#39342C] flex flex-col items-center justify-center p-6 text-center ${aspectClass} ${className}`}
      >
        <div className="flex flex-col items-center gap-2.5 max-w-xs">
          <div className="w-9 h-9 rounded-full border border-[#39342C] bg-[#201E1A] flex items-center justify-center text-[#C6A66B]">
            <ImageIcon className="w-4 h-4" />
          </div>
          {fallbackTitle && (
            <p className="font-editorial text-xl text-[#F5F0E6] leading-snug">{fallbackTitle}</p>
          )}
          {fallbackSubtitle && (
            <p className="text-xs text-[#B7B0A4] leading-relaxed">{fallbackSubtitle}</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#171614] ${aspectClass} ${className}`}>
      <img
        src={src}
        alt={alt}
        loading={loading}
        decoding="async"
        fetchPriority={fetchPriority}
        referrerPolicy="no-referrer"
        onError={() => setErrored(true)}
        className={`w-full h-full object-cover transition-transform duration-500 ease-out ${imgClassName}`}
      />
      {isIllustrative && showIllustrativeLabel && (
        <span className="absolute bottom-2.5 left-2.5 text-[11px] tracking-wide text-[#F5F0E6]/95 bg-[#101010]/85 px-2.5 py-1 border border-[#39342C]">
          Illustrative photography
        </span>
      )}
    </div>
  );
}
