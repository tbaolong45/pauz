import { useEffect, useState } from 'react';

/** File zip extension được workflow Pages build cùng web (scripts/build-extension.mjs). */
export const EXT_ZIP = `${import.meta.env.BASE_URL}pauz-extension.zip`;

const read = () => document.documentElement.dataset.pauzExt ?? null;

/** Phiên bản extension nếu nó đã gắn vào trang này (extension/app-bridge.js đặt data-pauz-ext trên <html>), ngược lại null. */
export function useExtension(): string | null {
  const [v, setV] = useState(read);
  useEffect(() => {
    const id = window.setInterval(() => setV(read()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return v;
}
