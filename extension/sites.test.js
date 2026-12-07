// node extension/sites.test.js — kiểm tra blacklist (quyết định 26).
const assert = require('node:assert');
const { blacklistSite: b } = require('./sites.js');
for (const [u, e] of [
  ['https://www.facebook.com/', 'facebook.com'], ['https://www.facebook.com/messages/t/1', null], ['https://www.facebook.com/groups/x', null],
  ['https://www.facebook.com/reel/123', 'facebook.com'], ['https://m.facebook.com/watch/?v=1', 'facebook.com'],
  ['https://www.instagram.com/', 'instagram.com'], ['https://www.instagram.com/direct/inbox/', null],
  ['https://www.instagram.com/reels/abc', 'instagram.com'], ['https://www.instagram.com/explore/', 'instagram.com'],
  ['https://www.youtube.com/', 'youtube.com'], ['https://www.youtube.com/shorts/x', 'youtube.com'],
  ['https://www.youtube.com/watch?v=1', null], ['https://www.youtube.com/results?search_query=a', null],
  ['https://www.tiktok.com/@a/video/1', 'tiktok.com'], ['https://evilfacebook.com/', null], ['not a url', null],
]) assert.strictEqual(b(u), e, u);
console.log('sites.test.js: ok');
