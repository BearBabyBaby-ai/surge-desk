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
- 月曆的雲端連結：使用者自己在「設置」貼一次，用 safeStorage 加密存在 desk.json 的 calLink；讀到的生日、節慶只放記憶體。本程式庫是公開的，連結、生日、密碼禁止寫進程式庫。
- 收進桌面散檔：複製到 `%USERPROFILE%\桌面散檔` 並逐檔 SHA-256 核對，原檔不刪。

## 建置與交付
- 推到 main 後 GitHub Actions（.github/workflows/build.yml）在 windows-latest 打包 NSIS 安裝檔，發佈到 release `desktop-build` 的 `surge-desk-setup.exe`（未簽章）。
- 簽章：用雲端 key 資料夾的 熊寶_程式碼簽章.pfx（密碼在同資料夾說明檔），`osslsigncode sign -h sha256`，驗證簽署者顯示「熊寶」。簽章檔與密碼禁止上傳 GitHub、禁止寫進任何檔案。
- 交付命名：`Surge桌面_電腦版_版本號.exe`（例：Surge桌面_電腦版_1.0.0.exe），放 repo 的 `download/` 或雲端「桌面整理」資料夾，給短連結文字（例：「電腦版 1.0.0」）。

- 下載檔要附更新清單：把簽章好的 exe 放進 `download/` 後執行 `node scripts/installer-manifest.js`，產生 `update/installer.json` 一起推上去，否則使用者收不到新版。單檔上限 100 MB。

## 桌面圖示收進格子（1.0.2 起，以此為準）
- 開啟程式就自動把桌面圖示收進九類分類格子，清單直接跟檔案總管要（桌面真正顯示的項目，含資源回收筒、本機等系統圖示），名稱照桌面顯示、不帶 .lnk／.url。新增、刪除檔案自動更新，新類型自動多一格，空的收掉。
- 程式自己不搬、不刪檔案，全部留在桌面資料夾；只有使用者自己按刪除、或拖進資料夾框框時才動檔案（1.0.4 起）。只有確定每個項目都已顯示在格子裡，才隱藏桌面原本的圖示。
- 還原：結束程式、登出關機、解除安裝（build/installer.nsh 用 --restore-icons）時恢復；格子畫面當掉時先恢復。只恢復我們隱藏的（desk.json 的 iconsHiddenByUs），使用者本來就隱藏的不動；使用者自己從右鍵選單打開就照使用者的。系統匣有「顯示桌面原本圖示」。
- 不再自動建立文件、圖片、下載、音樂、桌面散檔五個預設格子；升級時沒改過的只從畫面移除，使用者自己新增或改過的保留。
- 禁止鎖定特定螢幕大小、電腦或路徑：格子欄數、寬高依當下螢幕可用範圍與項目多寡計算（layout.pack），桌面位置用系統回報的。交付前要用多種螢幕大小與縮放檢查成品畫面。

## 一鍵收納與格子不重疊（1.0.1 起）
- 一鍵收納（系統匣、格子右鍵選單）：桌面（含公用桌面）項目依副檔名分九類（lib/category.js），同類型放同一個格子。檔案留在桌面資料夾，不搬、不刪。重按不會重複建格子；桌面上已沒有的類型會收掉格子。
- 格子可自由移動，但不能和其他格子、膠囊條、右側常駐小工具重疊：放開時壓到就移到最近的空位，沒空位回原位；縮放碰到就停；放不下才縮小重排（lib/layout.js）。

## 快捷列（膠囊條）可拖曳、收檔可停止（1.0.3 起）
- 快捷列整條都能按住拖曳（按鈕也可以，移動不到 5 像素算點按鈕），位置記在 capR，重開後還在原處。拖曳由 renderer/capsule.js 自己處理，不用 Windows 內建的視窗拖曳（偶爾吃不到按下的動作）。
- 放開後不會壓到格子和右側小工具：附近有空位就靠過去，沒有就由格子讓開；格子排不下時快捷列回上方中間。
- 收進桌面散檔可隨時停止（格子上的「停止」、系統匣「停止收進桌面散檔」）：複製到一半的用暫存檔名，停止或結束程式時清掉；已收好的保留，桌面原檔不動，不覆蓋同名檔。

## 1.0.4 起（以此為準）
- 功能列（膠囊條）只有「音樂」（含上一首、播放、下一首、曲名）和「設置」。點熊熊圖示或空白處叫出小工具（同 F7）。設置是設置、小工具是小工具，不要混在一起。
- 右側由上到下：月曆、天氣、待辦、隨記。音樂不在右側。
- 月曆（lib/calendar.js）只顯示生日和節慶，不顯示農曆日期、節氣、搶票、提醒、活動。生日與雲端節日讀熊寶WebOS 同一份特殊日期、重要資訊提醒（類別與名稱判斷規則跟熊寶WebOS 一致），每 5 分鐘重讀，雲端增減就跟著變；讀不到時留著原本的。固定節慶由程式自己算。沒連結的電腦只看得到節慶。
- 音樂：開啟檔案、開啟資料夾、歌單、循環（全部／單曲／不循環）。移出歌單不動檔案。小工具裡的音樂平常不顯示歌單，按「歌單」小按鈕才展開。
- 框框：右上角縮小／放大。縮小只剩標題，可拖到任何空位；放大回到原本的位置和大小（f.r），縮小時的位置另外記（f.m）；原位被佔就讓別的框框讓開。新增框框在「設置」最上面。
- 框框內的項目（lib/fileops.js）：可多選（Ctrl、Shift、框選、Ctrl+A），拖曳換順序、拖到別格，右鍵有移到、剪下、複製、重新命名、刪除。刪除一律進資源回收筒，系統圖示不能刪。拖到別的分類框框只記位置（desk.json 的 placed），檔案留在桌面；拖到資料夾框框才真的搬檔，拖出來搬回桌面；同名加 (2)，不覆蓋。順序記在 order。
- 小工具「常用功能」（renderer/tools.js、lib/tools.js、lib/tools.ps1）：本機程式、系統功能、音量、亮度、Wi-Fi、藍牙；Word、Excel、Photoshop、Illustrator、Notepad++ 有裝才顯示，用程式自己的圖示。電腦沒有的功能不顯示。重新開機、關機先問一次。底層 PowerShell 用到才開，一分鐘沒用就關。
- 安裝或更新完成後，下載的安裝檔自動刪掉（build/installer.nsh 的 customInstall，做法同 Surge）。

## 1.0.5 起
- 天氣以熊寶WebOS 的為準：讀 bearbao-webos 的 wx/cwa.json（中央氣象署鄉鎮預報，WebOS 每小時更新，免金鑰），澎湖六鄉鎮適用；澎湖以外的城市或讀不到時才用 Open-Meteo。氣象署沒給降雨機率的時段顯示「－」，不拿別的數字補。
- 點月曆的日期，下面的天氣換成那一天，預報從那一天開始列，日期不加星期；沒有預報的日期顯示「尚無資料」。再點一次或按「今天」回到現在。
- 右側月曆上緣跟功能列上緣對齊；螢幕較窄時功能列往左讓。

## 自動更新（1.0.1 起，做法同 Surge）
- 啟動 8 秒後檢查，之後每 6 小時一次；都只讀本程式庫 main 的 update/，暫存放 userData 的 web-update、installer-update。
- 線上更新：`update/web.json`，只換 renderer 畫面檔，逐檔核對 SHA-256。每次改畫面檔：升 package.json 的 version → `node scripts/update-manifest.js` → 一起推。
- 底層（main.js、lib、preload）有改：package.json 的 `deskNative` 加一並升 version，舊安裝檔就不會套用新畫面檔，改走新版安裝檔。
- 新版安裝檔：`update/installer.json`，背景下載、核對 SHA-256 與大小；按「立即安裝」用 /S --updated --force-run，按取消則在結束程式時用 /S --updated 安裝。
- .gitattributes 固定不轉換換行，否則 Windows 建置的畫面檔雜湊會和清單不同。

## 程式結構
- main.js：主程序（收納格子視窗、膠囊條、側邊小工具、F7 面板、Alt+D 搜尋、Alt+V 剪貼簿、系統匣、快捷鍵、雙擊桌面空白處）。
- lib/win32.js：koffi 呼叫 user32（釘在桌面、偵測桌面空白處雙擊、貼上）。
- lib/indexer.js：全磁碟索引（worker thread）。lib/collect.js：桌面散檔複製核對。
- lib/ocr.js + lib/ocrproc.js：離線文字辨識（utilityProcess，語言檔由 127.0.0.1 提供；tesseract.js 在 Electron 內會被判成瀏覽器環境，所以不能直接給本機路徑）。
- lib/todoparse.js（自然語氣日期時間）、lib/calendar.js（月曆：生日、節慶）、lib/weather.js（Open-Meteo，免金鑰）、lib/id3.js（音樂標籤）。
- lib/shellview.js（COM 直接跟檔案總管溝通：列項目、隱藏／還原圖示、取系統圖示）、lib/shellworker.js（獨立執行緒）、lib/desktop.js（主程序介面，每個要求都有時限）。
- lib/category.js（一鍵收納分類）、lib/layout.js（格子不重疊排版）、lib/updater.js（自動更新）。
- renderer/：各視窗畫面，theme.css 為 Surge 主題參數。
