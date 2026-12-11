import { useEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router';

/**
 * 換頁時捲回頂端：React Router 換頁不會重設捲動位置，例如從頁尾的 logo 回首頁會停在頁面中間。
 * 不處理上一頁／下一頁（POP，瀏覽器會還原位置）與帶段落錨點的網址（由來源與說明頁捲到那一段）。
 */
export default function ScrollToTop() {
  const { key, hash } = useLocation();
  const navigationType = useNavigationType();

  // key 每次點連結都不同：點的是目前這一頁的連結也會捲回頂端
  useEffect(() => {
    if (navigationType !== 'POP' && !hash) window.scrollTo(0, 0);
  }, [key, hash, navigationType]);

  return null;
}
