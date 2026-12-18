export const SPEC_DOC_FILENAME = 'AI 菜單視覺辨識 API 功能說明書.md';

export const SPEC_DOC_MARKDOWN = `# AI 菜單視覺辨識 API 功能說明書（Dot & Go 2.0）

> **對應模組**：模組 M1（AI 菜單視覺辨識建檔）／技術模組 T2（AI 菜單視覺辨識 API）  
> **版本**：v1.0-MVP（2026/12 雙校共筆實戰版）  
> **適用專案**：來點送 2.0（Dot & Go 2.0）— 北護大 AI 新秀計畫（西門町商圈）× 文化大學產業新尖兵計畫（大安森林公園商圈）  
> **目標交付**：Phase 1 P0 核心破冰武器（Code Freeze：2027/01/25）

---

## 1. 產品定位與業務痛點解決

### 1.1 為什麼需要這支 API？
在「來點送 2.0」的零風險特約開發模式中，北護大與文大 BD 團隊及全班「探點特派員」需在實地拜訪西門町與大安區店家時，快速完成數位點餐建檔。傳統人工逐字輸入菜單平均耗時 **25～40 分鐘／店**，不僅拖慢陌生開發節奏，也容易漏掉「大/小碗價差」、「甜度冰塊」、「加飯加蛋」等客製細節。

### 1.2 核心價值閉環
1. **30 秒拍照建檔**：BD 業務使用手機拍攝店家牆面價目表、護貝菜單或紙本點餐單，立即呼叫本 API 解析。
2. **結構化 JSON 輸出**：自動拆解「店家輪廓、分類、品項、多規格價格（M/L、小/大）、客製化群組與加價、語意搜尋標籤」。
3. **人工覆核標記（Human-in-the-Loop）**：反光、模糊或疑似重複的品項會自動標記 \`needs_review: true\` 與 \`review_note\`，引導業務在後台快速確認後發布。
4. **無縫銜接 M2 / M3 / M4**：輸出的標準 JSON 可直接寫入 T1 資料庫，同時驅動 M2 學生行動點餐頁（含 $1,000 掛帳 $10 折價券動態核銷）與 M3 語音／語意條件篩選。

---

## 2. 系統架構與技術選型

\`\`\`text
[手機拍照 / 圖片上傳]
        │ (客戶端壓縮 <= 10MB, Base64)
        ▼
[Express API Gateway]  POST /api/v1/menu-vision/parse
        │ (MIME 白名單檢查 · 大小限制 · System Instruction 注入)
        ▼
[Gemini Vision 多模態引擎]  @google/genai · Interactions API (gemini-4-hydrogen)
        │ (Strict JSON Schema 約束 · store: false 零保留隱私模式)
        ▼
[標準化 JSON 回應] ──▶ [菜單人工微調後台] ──▶ [T1 資料庫 / M2 點餐頁 / M3 語意引擎]
\`\`\`

### 技術規格摘要
* **AI SDK**：\`@google/genai\`（Server-side 呼叫 \`ai.interactions.create\`）
* **視覺模型**：\`gemini-4-hydrogen\`（支援繁體中文餐飲名詞、手寫價格與複雜多欄排版）
* **資料隱私**：預設 \`store: false\`，不於模型端保留店家原始菜單影像
* **輸出約束**：透過 \`response_format\` 強制執行 JSON Schema 結構驗證，避免前端解析失敗

---

## 3. API 端點規格總覽

### 3.1 健康檢查
* **Endpoint**：\`GET /api/v1/health\`
* **用途**：確認後端 API Gateway 與環境服務存活狀態。
* **回應範例**：
\`\`\`json
{
  "status": "ok",
  "service": "dot-and-go-menu-vision-api",
  "model": "gemini-4-hydrogen",
  "timestamp": "2026-12-17T04:30:00.000Z"
}
\`\`\`

### 3.2 取得標準 JSON Schema
* **Endpoint**：\`GET /api/v1/menu-vision/schema\`
* **用途**：供 T1（資料庫設計）、T3（語音點餐）、T4（前端點餐 UI）開發成員即時查詢最新回傳結構定義。

### 3.3 菜單視覺辨識解析（核心端點）
* **Endpoint**：\`POST /api/v1/menu-vision/parse\`
* **Content-Type**：\`application/json\`

#### Request Body 參數表

| 欄位名稱 | 型別 | 必填 | 說明 |
| :--- | :--- | :---: | :--- |
| \`imageBase64\` | \`string\` | ✅ | 圖片純 Base64 字串（可含或不含 \`data:image/...;base64,\` 前綴，後端自動正規化；解碼後上限 10 MB）。 |
| \`mimeType\` | \`string\` | ✅ | 允許類型：\`image/jpeg\`、\`image/png\`、\`image/webp\`、\`image/heic\`、\`image/heif\`。 |
| \`district\` | \`string\` | ❌ | 商圈戰區代碼：\`"ximending"\`（西門町）、\`"daan"\`（大安森林公園）、\`"other"\`（預設）。 |
| \`storeHint\` | \`string\` | ❌ | 業務現場補充的店名或營業型態提示（例：「永和正宗台式便當」），可提升店名辨識準確度。 |
| \`includeEnglish\` | \`boolean\` | ❌ | 是否為缺少英文品名的菜色自動補齊 \`english_name\`（預設 \`false\`）。 |

#### Response 成功結構（HTTP 200）

\`\`\`json
{
  "success": true,
  "metadata": {
    "request_id": "mv_a1b2c3d4e5f6",
    "model": "gemini-4-hydrogen",
    "processing_ms": 3420,
    "district": "ximending",
    "timestamp": "2026-12-17T04:35:12.120Z"
  },
  "data": {
    "store_profile": {
      "store_name": "永和正宗台式便當 - 滷肉飯專賣店",
      "store_type": "台式便當店",
      "inferred_district_style": "校園平價餐飲",
      "currency": "TWD",
      "confidence_overall": 0.96
    },
    "categories": [
      {
        "id": "cat_bento",
        "name": "招牌便當 BENTO",
        "display_order": 1,
        "items": [
          {
            "id": "item_pork_chop",
            "name": "招牌排骨飯",
            "english_name": "Pork Chop Bento",
            "description": "",
            "base_price": 110,
            "variants": [],
            "customization_group_ids": ["group_addons", "group_spice"],
            "tags": ["主食", "飯類", "便當", "炸物"],
            "confidence": 0.98,
            "needs_review": false,
            "review_note": ""
          }
        ]
      }
    ],
    "customization_groups": [
      {
        "id": "group_addons",
        "name": "加購選項",
        "selection_type": "multiple",
        "required": false,
        "options": [
          { "label": "加飯", "price_delta": 10 },
          { "label": "加滷蛋", "price_delta": 15 }
        ]
      },
      {
        "id": "group_spice",
        "name": "辣度選擇",
        "selection_type": "single",
        "required": false,
        "options": [
          { "label": "不辣", "price_delta": 0 },
          { "label": "小辣", "price_delta": 0 },
          { "label": "大辣", "price_delta": 0 }
        ]
      }
    ],
    "raw_notes": ["外帶請提早告知"],
    "extraction_summary": {
      "total_categories": 3,
      "total_items": 15,
      "total_customization_groups": 2,
      "review_required_count": 1,
      "warnings": ["小菜區出現重複品項『滷油豆腐 25元』，建議確認是否需保留或移除重複列。"]
    }
  }
}
\`\`\`

---

## 4. 結構化資料契約（Data Contract）

### 4.1 \`store_profile\`（店家輪廓）
* \`store_name\`：店名文字；若菜單未印店名，回傳描述性暫稱供業務補填。
* \`store_type\`：餐飲類型（如「台式便當店」、「手搖飲料店」）。
* \`inferred_district_style\`：客群風格推測（輔助商圈分析）。
* \`currency\`：幣別代碼，台灣特約店固定為 \`TWD\`。
* \`confidence_overall\`：整體辨識信心度（\`0.0\`～\`1.0\`）。

### 4.2 \`categories[].items[]\`（餐點品項）
* \`base_price\`：基礎價格；若有多規格（如 \`小 35 / 大 50\` 或 \`M 50 / L 60\`），\`base_price\` 取最低價格，並在 \`variants\` 列出所有規格。
* \`variants\`：\`[{ "label": "M", "price": 50 }, { "label": "L", "price": 60 }]\`。
* \`customization_group_ids\`：關聯至頂層 \`customization_groups[].id\` 的陣列，避免重複儲存「正常/少糖/半糖/微糖/無糖」等選項。
* \`tags\`：語意分類標籤（如 \`主食\`、\`非油炸\`、\`純茶\`、\`素食\`），專供 **T3 AI 語音／語意點餐引擎**進行自然語言過濾。
* \`needs_review\` & \`review_note\`：當文字反光、價格模糊或排版疑似誤印時自動標記，方便 BD 在「人工微調後台」一鍵確認。

### 4.3 \`customization_groups[]\`（客製化選項群組）
* \`selection_type\`：\`"single"\`（單選，如甜度、冰塊、辣度）或 \`"multiple"\`（複選，如加珍珠 +10、加椰果 +10）。
* \`required\`：是否為必選規格。
* \`options[].price_delta\`：相對加價金額（新台幣，無加價為 \`0\`）。

---

## 5. 多模態解析準則與人工覆核設計

1. **台灣餐飲慣用語識別**：
   * 價格雙欄：自動拆解 \`小35/大50\`、\`M50 L60\`、\`單點80 套餐110\` 至 \`variants\`。
   * 底部備註抽取：自動辨識「\*加飯+10元」「甜度：正常/少糖/半糖/微糖/無糖」「加料：波霸+10 奶蓋+20」並轉化為共用 \`customization_groups\`。
2. **不編造原則（Anti-Hallucination）**：
   * 遇無法辨識價格之品項，\`base_price\` 設為 \`0\` 並強制標記 \`needs_review: true\`，絕不猜測金額。
3. **影像前處理建議（前端實作）**：
   * 建議於客戶端將手機拍攝照片等比例縮放至長邊 \`<= 1600px\`、JPEG 品質 \`0.85\`，可將上傳體積壓縮至 \`300KB～800KB\`，同時維持極高文字清晰度並加速辨識回應。

---

## 6. 錯誤碼與例外處理對照表

| HTTP Status | 錯誤代碼 (\`error.code\`) | 觸發原因 | 前端／呼叫端建議處理方式 |
| :---: | :--- | :--- | :--- |
| \`400\` | \`INVALID_PAYLOAD\` | 缺少 \`imageBase64\` 或 \`mimeType\` 格式不符 | 檢查前端上傳格式與欄位名稱 |
| \`400\` | \`UNSUPPORTED_MIME_TYPE\` | 圖片非 JPG / PNG / WebP / HEIC / HEIF | 提示使用者改用支援之圖片格式 |
| \`413\` | \`IMAGE_TOO_LARGE\` | Base64 解碼後超過 10 MB 上限 | 啟用客戶端 Canvas 壓縮後重送 |
| \`422\` | \`INVALID_JSON_OUTPUT\` | 圖片非菜單或內容過於模糊導致無法解析 | 引導業務重拍（保持正面、避免反光） |
| \`429\` | \`RATE_LIMIT_EXCEEDED\` | 上游 Gemini API 配額達上限 | 採指數退避重試，或檢查服務配額設定 |
| \`500\` | \`MISSING_API_KEY\` | 伺服器尚未配置 \`GEMINI_API_KEY\` | 請於環境變數或 Secrets 面板完成設定 |
| \`502\` | \`UPSTREAM_AI_ERROR\` | 上游模型服務暫時異常 | 顯示錯誤提示並提供重試按鈕 |

---

## 7. 跨模組串接指南（Dot & Go 2.0 團隊專用）

* **對接 T1（資料庫與權限底座）**：
  * 業務在「人工微調後台」確認所有 \`needs_review\` 品項後，將 \`store_profile\`、\`categories\` 與 \`customization_groups\` 一次寫入店家菜單表，並綁定該店每月 \`$1,000\` 掛帳額度。
* **對接 T3（AI 語音／語意點餐 — Sam / Iris）**：
  * 直接索引 \`items[].tags\` 與 \`base_price\`，即可實現「預算 100 元、西門町走路 5 分鐘內、不想吃炸的（排除 \`炸物\` 標籤）」精準推薦，並透過 \`customization_group_ids\` 引導語音補問「甜度冰塊要什麼？」。
* **對接 T4（行動端點餐與動態防偽核銷 UI）**：
  * 點餐頁計算邏輯：\`訂單小計 = Σ(單品選用規格價 + 客製加價)\`；套用特約 \`$10\` 折價券後產生「綠底白字＋即時秒數跳動防偽核銷畫面」。
* **對接 T5（店家月結戰報與併單引擎 — Mars / Sam）**：
  * 以 \`items[].id\` 與 \`category.id\` 作為銷售統計鍵值，月底自動彙整店家熱銷品項排行與客單價報表。

---

## 8. 快速呼叫範例

### cURL 範例
\`\`\`bash
IMAGE_B64=$(base64 -w 0 ./menu.jpg)

curl -X POST "http://localhost:3000/api/v1/menu-vision/parse" \\
  -H "Content-Type: application/json" \\
  -d "{
    \\"imageBase64\\": \\"$IMAGE_B64\\",
    \\"mimeType\\": \\"image/jpeg\\",
    \\"district\\": \\"ximending\\",
    \\"storeHint\\": \\"永和正宗台式便當\\",
    \\"includeEnglish\\": false
  }"
\`\`\`

### TypeScript (Frontend Fetch) 範例
\`\`\`typescript
const response = await fetch('/api/v1/menu-vision/parse', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    imageBase64,
    mimeType: 'image/jpeg',
    district: 'daan',
    storeHint: '台灣古早味飲品',
    includeEnglish: false,
  }),
});

const result = await response.json();
if (!result.success) {
  throw new Error(result.error.message);
}
console.log(result.data.categories);
\`\`\`

---

## 9. MVP 驗收標準（Phase 1 交付檢查）

- [x] **真實多模態視覺解析**：支援上傳任意台灣便當店、手搖飲店或小吃店菜單圖片並即時解析為 JSON。
- [x] **多規格與客製化抽取**：正確拆解雙欄價格（小/大、M/L）與加價選項（如加飯 +10、波霸 +10）。
- [x] **人工微調後台**：支援修改品名、價格、分類、刪除誤判品項、新增遺漏品項與一鍵確認覆核狀態。
- [x] **點餐頁與防偽核銷預覽**：解析完成後可即時預覽學生點餐頁與 \`$10\` 折價券綠底動態防偽核銷畫面。
- [x] **API 文件與一鍵下載**：提供完整繁體中文 Markdown 功能說明書下載與即時 Schema 查詢端點。
`;
