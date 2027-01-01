# Surge 桌面（surge-desk）

Windows 桌面整理＋小工具程式，主角 SURGE、套 Surge 主題。

## 動手前必讀
1. 雲端「熊熊綜合系統」資料夾的〈各系統總表 版本 進度 規格 命名〉：https://docs.google.com/document/d/17N-Wezr-6sV7zQcbIITkZcsy1E88XdRBzcF-VAFZckE
2. 本檔。

## 規則（照總表）
- 只做使用者明確交代的事，沒交代的不准改、不准猜著改；說幾項做幾項，前後不同以後面為準。
- 修改流程：先把要改的原檔備份到「更新記錄」資料夾（https://drive.google.com/drive/folders/1B9BXWkg9Qal_tazNgOVdxOcjGbVlUiJR），子資料夾命名 `YYYYMMDD_HHMM_Surge桌面_修改前備份` → 修改 → 推上 GitHub → 更新總表（版本、進度、修改項目、特殊規格、檔案命名，並在「十、本文件更新紀錄」加一行）。
- SURGE 不是熊寶，角色、圖、文字都不要混用。
- 配色只用淺色明亮系；禁止深色底、藍色字、粗體、粉紅；不同類別顏色要明顯不同；分類按鈕文字不換行；表格文字上下左右置中。
- 日期格式 YYYY/MM/DD HH:MM；有日期時間的一律依日期時間排序。
- 畫面禁止出現試算表／工作表名稱與任何「來源」字樣；查詢、搜尋結果不設上限。
- 禁止用 API 串 AI（圖片文字辨識用隨附的離線 tesseract 語言檔）。
- 「為啥…?」只回答原因，說「改」才動；說「停」立刻全部停。
- 沒實測過的不能當完成，沒驗證的要先講。

## 資料存放（使用者同意的範圍）
- 收納格子、待辦、隨記、小工具設定：`%APPDATA%\Surge 桌面\desk.json`。
- 剪貼簿紀錄：`%APPDATA%\Surge 桌面\clip\`，文字紀錄用 Windows 帳號加密（safeStorage）存成 history.bin；無法加密時只留在記憶體。
- 全磁碟搜尋索引只在記憶體，不寫檔。
- 收進桌面散檔：複製到 `%USERPROFILE%\桌面散檔` 並逐檔 SHA-256 核對，原檔不刪。

## 建置與交付
- 推到 main 後 GitHub Actions（.github/workflows/build.yml）在 windows-latest 打包 NSIS 安裝檔，發佈到 release `desktop-build` 的 `surge-desk-setup.exe`（未簽章）。
- 簽章：用雲端 key 資料夾的 熊寶_程式碼簽章.pfx（密碼在同資料夾說明檔），`osslsigncode sign -h sha256`，驗證簽署者顯示「熊寶」。簽章檔與密碼禁止上傳 GitHub、禁止寫進任何檔案。
- 交付命名：`Surge桌面_電腦版_版本號.exe`（例：Surge桌面_電腦版_1.0.0.exe），放 repo 的 `download/` 或雲端「桌面整理」資料夾，給短連結文字（例：「電腦版 1.0.0」）。

## 程式結構
- main.js：主程序（收納格子視窗、膠囊條、側邊小工具、F7 面板、Alt+D 搜尋、Alt+V 剪貼簿、系統匣、快捷鍵、雙擊桌面空白處）。
- lib/win32.js：koffi 呼叫 user32（釘在桌面、偵測桌面空白處雙擊、貼上）。
- lib/indexer.js：全磁碟索引（worker thread）。lib/collect.js：桌面散檔複製核對。
- lib/ocr.js + lib/ocrproc.js：離線文字辨識（utilityProcess，語言檔由 127.0.0.1 提供；tesseract.js 在 Electron 內會被判成瀏覽器環境，所以不能直接給本機路徑）。
- lib/todoparse.js（自然語氣日期時間）、lib/lunar.js（農曆節氣）、lib/weather.js（Open-Meteo，免金鑰）、lib/id3.js（音樂標籤）。
- renderer/：各視窗畫面，theme.css 為 Surge 主題參數。
