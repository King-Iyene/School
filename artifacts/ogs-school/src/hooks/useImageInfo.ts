import { useEffect, useState } from 'react';

/** Resolves to the image's natural size once it has loaded, or null if the file does not exist. */
export function useImageInfo(src: string): { width: number; height: number } | null {
  const [info, setInfo] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.onload = () => { if (!cancelled) setInfo({ width: img.naturalWidth, height: img.naturalHeight }); };
    img.onerror = () => { if (!cancelled) setInfo(null); };
    img.src = src;
    return () => { cancelled = true; };
  }, [src]);
  return info;
}
