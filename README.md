# Topstep 助理瀏覽器外掛

## 功能特色
- **介面翻譯**：自動將 Topstep 交易頁面的標籤、按鈕與動態產生的元件翻成繁體中文。
- **持倉限制**：設定「最大持倉口數」後，當同方向淨部位已達上限，`買進 / 賣出` 及 `跟隨買價 / 跟隨賣價` 按鈕會自動反灰且停用；反向下單仍可執行，超標嘗試時會跳出 toast 提示。
- **設定介面**：`popup.html` 與 `options.html` 提供開關翻譯與調整上限，設定值保存在 `chrome.storage.sync`。

## 安裝步驟
1. 下載專案並移動至 `extension/` 目錄。
2. 開啟 Chrome → `chrome://extensions`，啟用右上角「開發人員模式」。
3. 點擊「載入未封裝項目」，選擇 `extension/`。
4. 安裝後，工具列會出現「Topstep 助理」，點擊即可開啟 popup。

## 使用方式
1. 進入 Topstep 交易頁（例如 `https://topstepx.com/trade`）。
2. 在 popup 勾選「翻譯介面」，並輸入想要的「最大持倉口數」。
3. 重新整理交易頁：
   - 所有按鈕/標籤會自動變成中文。
   - 當淨部位達上限時，同方向下單與跟隨按鈕會反灰，不可再加碼；反向平倉仍可操作。

## 主要檔案
- `manifest.json`：Chrome MV3 設定與權限（支援 app/trade/topstepx/頂尖交易等網域）。
- `contentScript.js`：翻譯、口數限制判斷、DOM 監聽與樣式注入。
- `popup.html/css/js`、`options.html`：使用者設定介面。

## 開發提示
- 修改 content script 後，需在 `chrome://extensions` 重新載入外掛並刷新交易頁。
- 若 Topstep 未來調整 DOM 結構，可在 `TRANSLATABLE_SELECTORS`、`ORDER_BUTTON_SELECTOR` 或文字匹配處調整。
- 可依需求延伸更多設定（如不同帳號上限、多語系等）。

