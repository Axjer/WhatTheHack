import { useEffect } from 'react';
import type { PageMeta } from '../routes';

/**
 * 站內換頁時，把瀏覽器分頁的標題與頁面描述換成這一頁的。直接開啟頁面時，建置產生的 HTML 已經帶有同樣的內容
 * （build/static-entries.ts），所以改現有的標籤，而不是再加一組（React 19 的 <title> 會變成兩個）。
 */
export default function DocumentMeta({ title, description }: PageMeta) {
  useEffect(() => {
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  }, [title, description]);

  return null;
}
