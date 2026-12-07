// Chạy trên trang Pauz: báo cho web app biết extension đã cài (trang Extension và bước Quyền hiện "Đã kết nối").
document.documentElement.dataset.pauzExt = chrome.runtime.getManifest().version;
