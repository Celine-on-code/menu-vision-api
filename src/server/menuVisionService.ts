import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import type { DistrictZone, ParsedMenuResponse } from '../shared/menuTypes.ts';

export const MENU_VISION_MODEL = 'gemini-4-hydrogen';

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

export const MENU_VISION_JSON_SCHEMA = {
  type: 'object',
  properties: {
    store_profile: {
      type: 'object',
      properties: {
        store_name: {
          type: 'string',
          description: 'Recognized restaurant or beverage shop name, or descriptive fallback if not shown on menu.',
        },
        store_type: {
          type: 'string',
          description: 'Category of shop, e.g., 台式便當店, 手搖飲料店, 麵食小吃, 早午餐.',
        },
        inferred_district_style: {
          type: 'string',
          description: 'Inferred service style such as 校園平價餐飲, 商圈外帶茶飲, 內用小吃.',
        },
        currency: {
          type: 'string',
          description: 'Currency code, typically TWD.',
        },
        confidence_overall: {
          type: 'number',
          description: 'Overall extraction confidence between 0 and 1.',
        },
      },
      required: ['store_name', 'store_type', 'inferred_district_style', 'currency', 'confidence_overall'],
    },
    categories: {
      type: 'array',
      description: 'Menu categories ordered from top to bottom as shown on the menu.',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          display_order: { type: 'integer' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                name: { type: 'string' },
                english_name: { type: 'string' },
                description: { type: 'string' },
                base_price: {
                  type: 'number',
                  description: 'Primary or minimum price in TWD. Use 0 only if price is illegible.',
                },
                variants: {
                  type: 'array',
                  description: 'Size or serving variants such as 小/大 or M/L with explicit prices.',
                  items: {
                    type: 'object',
                    properties: {
                      label: { type: 'string' },
                      price: { type: 'number' },
                    },
                    required: ['label', 'price'],
                  },
                },
                customization_group_ids: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'IDs of applicable customization_groups from the top-level customization_groups array.',
                },
                tags: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'Semantic tags useful for voice/intent ordering such as 主食, 炸物, 非油炸, 湯品, 飲品, 小菜, 素食.',
                },
                confidence: {
                  type: 'number',
                  description: 'Item-level OCR and price confidence between 0 and 1.',
                },
                needs_review: {
                  type: 'boolean',
                  description: 'True if text is blurry, price is ambiguous, or handwriting is uncertain.',
                },
                review_note: {
                  type: 'string',
                  description: 'Short explanation in Traditional Chinese when needs_review is true.',
                },
              },
              required: [
                'id',
                'name',
                'base_price',
                'variants',
                'customization_group_ids',
                'tags',
                'confidence',
                'needs_review',
              ],
            },
          },
        },
        required: ['id', 'name', 'display_order', 'items'],
      },
    },
    customization_groups: {
      type: 'array',
      description: 'Shared customization option groups like 甜度, 冰塊, 辣度, 加料, 加飯.',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          selection_type: {
            type: 'string',
            enum: ['single', 'multiple'],
          },
          required: { type: 'boolean' },
          options: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                price_delta: { type: 'number' },
              },
              required: ['label', 'price_delta'],
            },
          },
        },
        required: ['id', 'name', 'selection_type', 'required', 'options'],
      },
    },
    raw_notes: {
      type: 'array',
      items: { type: 'string' },
      description: 'Any store announcements, combo rules, takeout notices, or footnotes visible on the menu.',
    },
    extraction_summary: {
      type: 'object',
      properties: {
        total_categories: { type: 'integer' },
        total_items: { type: 'integer' },
        total_customization_groups: { type: 'integer' },
        review_required_count: { type: 'integer' },
        warnings: {
          type: 'array',
          items: { type: 'string' },
        },
      },
      required: [
        'total_categories',
        'total_items',
        'total_customization_groups',
        'review_required_count',
        'warnings',
      ],
    },
  },
  required: ['store_profile', 'categories', 'customization_groups', 'raw_notes', 'extraction_summary'],
} as const;

let cachedAiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured on the server.');
    (err as Error & { code?: string }).code = 'MISSING_API_KEY';
    throw err;
  }
  if (!cachedAiClient) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAiClient;
}

export interface ParseMenuInput {
  imageBase64: string;
  mimeType: string;
  storeHint?: string;
  district?: DistrictZone;
  includeEnglish?: boolean;
}

export async function parseMenuImageWithGemini(input: ParseMenuInput): Promise<{
  requestId: string;
  processingMs: number;
  parsed: ParsedMenuResponse;
}> {
  const startedAt = Date.now();
  const requestId = `mv_${crypto.randomUUID().slice(0, 12)}`;
  const ai = getGeminiClient();

  const districtLabel =
    input.district === 'ximending'
      ? '西門町商圈（北護大團隊戰區）'
      : input.district === 'daan'
        ? '大安森林公園周邊商圈（文大團隊戰區）'
        : '一般校園特約商圈';

  const systemInstruction = [
    '你是「來點送 2.0（Dot & Go 2.0）」的 AI 菜單視覺辨識引擎（模組 T2 / M1）。',
    '你的任務是精準辨識台灣餐廳、便當店、小吃攤或手搖飲料店的菜單照片（紙本菜單、護貝菜單、牆面價目表或手寫白板），並輸出結構化繁體中文 JSON。',
    '核心辨識規則：',
    '1. 品項與價格：準確區分單一價格與多規格價格（如 小/大、M/L、單點/套餐）。若有多規格，base_price 設為最低規格價格，並在 variants 中完整列出每個規格名稱與價格。',
    '2. 客製化選項：抽取菜單底部或側邊的加料、甜度、冰塊、辣度、加飯/加麵規則，建立 customization_groups（例如 group_sweetness、group_ice、group_toppings、group_spice、group_addons），並將對應的 group id 綁定到相關品項的 customization_group_ids。',
    '3. 語意標籤（tags）：為每個品項補上適合學生語意/語音點餐（模組 M3）搜尋的標籤，例如：主食、飯類、麵食、湯品、小菜、炸物、非油炸、純茶、奶茶、鮮果茶、素食、甜品。',
    '4. 人工覆核機制：若圖片部分反光、文字模糊、價格被遮擋或手寫字跡難以確定，務必將該品項標記 needs_review: true、降低 confidence（例如 0.55），並在 review_note 用繁體中文說明不確定的原因，供業務現場微調。',
    '5. 去重複與整潔：若菜單上同一品項因排版誤印出現完全重複列，請在 review_note 提示或保留正確價格。不要憑空編造菜單上沒有的品項。',
    '6. extraction_summary 的數量統計必須與實際輸出的 categories、items、customization_groups、needs_review 數量完全一致。',
  ].join('\n');

  const userPrompt = [
    `請辨識這張菜單圖片並產生「來點送 2.0」標準建檔 JSON。`,
    `目標商圈：${districtLabel}`,
    input.storeHint ? `業務補充店名提示：${input.storeHint}` : '',
    input.includeEnglish
      ? '若菜單無英文品名，請協助為各品項補上自然簡潔的 english_name。'
      : '僅保留菜單上原有的 english_name，若菜單無英文可留空字串。',
  ]
    .filter(Boolean)
    .join('\n');

  const interaction = await ai.interactions.create({
    model: MENU_VISION_MODEL,
    system_instruction: systemInstruction,
    input: [
      {
        type: 'image',
        mime_type: input.mimeType,
        data: input.imageBase64,
      },
      {
        type: 'text',
        text: userPrompt,
      },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: MENU_VISION_JSON_SCHEMA as unknown as Record<string, unknown>,
    },
    generation_config: {
      thinking_level: 'low',
    },
    store: false,
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    const err = new Error('Model returned an empty response for this menu image.');
    (err as Error & { code?: string }).code = 'EMPTY_AI_RESPONSE';
    throw err;
  }

  let parsed: ParsedMenuResponse;
  try {
    parsed = JSON.parse(rawText) as ParsedMenuResponse;
  } catch {
    const err = new Error('Model output was not valid JSON.');
    (err as Error & { code?: string }).code = 'INVALID_JSON_OUTPUT';
    throw err;
  }

  // Normalize summary counts so metrics always match exact array lengths
  const categories = Array.isArray(parsed.categories) ? parsed.categories : [];
  const customizationGroups = Array.isArray(parsed.customization_groups)
    ? parsed.customization_groups
    : [];

  let totalItems = 0;
  let reviewRequiredCount = 0;

  for (const cat of categories) {
    const items = Array.isArray(cat.items) ? cat.items : [];
    totalItems += items.length;
    for (const item of items) {
      if (item.needs_review) {
        reviewRequiredCount += 1;
      }
    }
  }

  parsed.extraction_summary = {
    total_categories: categories.length,
    total_items: totalItems,
    total_customization_groups: customizationGroups.length,
    review_required_count: reviewRequiredCount,
    warnings: Array.isArray(parsed.extraction_summary?.warnings)
      ? parsed.extraction_summary.warnings
      : [],
  };

  return {
    requestId,
    processingMs: Date.now() - startedAt,
    parsed,
  };
}
