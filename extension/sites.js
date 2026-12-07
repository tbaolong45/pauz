// Blacklist: khu vực tính giờ lướt (và bị cảnh báo khi đang Lock-in). Theo DECISIONS.md quyết định 26–27:
// Facebook: Newsfeed, Reels, Watch, Stories (Messenger, Groups, Marketplace tự do)
// Instagram: Home, Reels, Explore, Stories (DM tự do) · YouTube: trang chủ, Shorts (tìm kiếm, kênh, link video tự do) · TikTok: toàn bộ.
// Trả tên site ('facebook.com', ...) nếu URL thuộc blacklist, ngược lại null.
function blacklistSite(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|web|mobile)\./, '');
  const p = u.pathname;
  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) return 'tiktok.com';
  if (host === 'facebook.com') return p === '/' || p === '/home.php' || /^\/(reel|reels|watch|stories)(\/|$)/.test(p) ? 'facebook.com' : null;
  if (host === 'instagram.com') return p === '/' || /^\/(reels?|explore|stories)(\/|$)/.test(p) ? 'instagram.com' : null;
  if (host === 'youtube.com') return p === '/' || /^\/shorts(\/|$)/.test(p) ? 'youtube.com' : null;
  return null;
}

if (typeof module !== 'undefined') module.exports = { blacklistSite };
