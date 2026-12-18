import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MENU_VISION_JSON_SCHEMA,
  MENU_VISION_MODEL,
  parseMenuImageWithGemini,
} from './src/server/menuVisionService.ts';
import { SPEC_DOC_FILENAME, SPEC_DOC_MARKDOWN } from './src/data/specDocument.ts';
import { exportAppSourceZip } from './src/server/zipExporter.ts';
import type { DistrictZone, ParseMenuApiError, ParseMenuApiResult } from './src/shared/menuTypes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const MAX_DECODED_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

function extractErrorStatusAndCode(error: unknown): {
  status: number;
  code: string;
  message: string;
} {
  const errObj = error as { status?: number; code?: string; message?: string };
  const rawMessage = errObj?.message || 'Unexpected error during menu recognition.';

  if (errObj?.code === 'MISSING_API_KEY') {
    return {
      status: 500,
      code: 'MISSING_API_KEY',
      message: '伺服器尚未設定 GEMINI_API_KEY，請於 Settings > Secrets 面板確認金鑰設定。',
    };
  }
  if (errObj?.code === 'INVALID_JSON_OUTPUT' || errObj?.code === 'EMPTY_AI_RESPONSE') {
    return {
      status: 422,
      code: errObj.code,
      message: '無法從該圖片解析出有效菜單結構，請確認照片文字清晰且無嚴重反光後重試。',
    };
  }
  if (rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Gemini API 請求次數已達目前配額上限，請稍候再試或檢查計費配額設定。',
    };
  }
  if (
    rawMessage.includes('403') ||
    rawMessage.includes('PERMISSION_DENIED') ||
    rawMessage.includes('API_KEY_INVALID')
  ) {
    return {
      status: 403,
      code: 'API_KEY_INVALID',
      message: 'Gemini API 金鑰無效或權限不足，請在 Settings > Secrets 面板確認金鑰狀態。',
    };
  }

  return {
    status: 502,
    code: 'UPSTREAM_AI_ERROR',
    message: rawMessage,
  };
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'dot-and-go-menu-vision-api',
      model: MENU_VISION_MODEL,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/v1/menu-vision/schema', (_req, res) => {
    res.json({
      version: 'v1.0-MVP',
      model: MENU_VISION_MODEL,
      schema: MENU_VISION_JSON_SCHEMA,
    });
  });

  app.get('/api/v1/spec-doc', (_req, res) => {
    const encodedFilename = encodeURIComponent(SPEC_DOC_FILENAME);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="menu-vision-api-spec.md"; filename*=UTF-8''${encodedFilename}`
    );
    res.send(SPEC_DOC_MARKDOWN);
  });

  app.get('/api/v1/download-app', (_req, res) => {
    try {
      const zipBuffer = exportAppSourceZip(__dirname);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="dot-and-go-menu-vision-api.zip"'
      );
      res.send(zipBuffer);
    } catch {
      res.status(500).json({
        success: false,
        error: {
          code: 'EXPORT_FAILED',
          message: '無法封裝專案原始碼壓縮檔。',
        },
      });
    }
  });

  app.post('/api/v1/menu-vision/parse', async (req, res) => {
    const body = req.body as {
      imageBase64?: unknown;
      mimeType?: unknown;
      storeHint?: unknown;
      district?: unknown;
      includeEnglish?: unknown;
    } | null;

    if (!body || typeof body !== 'object') {
      const errRes: ParseMenuApiError = {
        success: false,
        error: { code: 'INVALID_PAYLOAD', message: '請求內容必須為 JSON 物件。' },
      };
      return res.status(400).json(errRes);
    }

    if (typeof body.imageBase64 !== 'string' || body.imageBase64.trim().length === 0) {
      const errRes: ParseMenuApiError = {
        success: false,
        error: { code: 'INVALID_PAYLOAD', message: '缺少必要欄位 imageBase64。' },
      };
      return res.status(400).json(errRes);
    }

    if (typeof body.mimeType !== 'string' || !ALLOWED_IMAGE_MIME_TYPES.has(body.mimeType)) {
      const errRes: ParseMenuApiError = {
        success: false,
        error: {
          code: 'UNSUPPORTED_MIME_TYPE',
          message: '不支援的圖片格式，僅接受 image/jpeg、image/png、image/webp、image/heic 或 image/heif。',
        },
      };
      return res.status(400).json(errRes);
    }

    // Strip optional data URL prefix if caller passed a full Data URI
    const cleanedBase64 = body.imageBase64.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
    if (!/^[A-Za-z0-9+/=]+$/.test(cleanedBase64)) {
      const errRes: ParseMenuApiError = {
        success: false,
        error: { code: 'INVALID_PAYLOAD', message: 'imageBase64 格式不正確。' },
      };
      return res.status(400).json(errRes);
    }

    const decodedSize = Buffer.byteLength(cleanedBase64, 'base64');
    if (decodedSize > MAX_DECODED_IMAGE_BYTES) {
      const errRes: ParseMenuApiError = {
        success: false,
        error: {
          code: 'IMAGE_TOO_LARGE',
          message: '圖片解碼後超過 10 MB 上限，請先壓縮圖片後再上傳。',
        },
      };
      return res.status(413).json(errRes);
    }

    const district: DistrictZone =
      body.district === 'ximending' || body.district === 'daan' ? body.district : 'other';
    const storeHint =
      typeof body.storeHint === 'string' ? body.storeHint.trim().slice(0, 120) : undefined;
    const includeEnglish = Boolean(body.includeEnglish);

    try {
      const result = await parseMenuImageWithGemini({
        imageBase64: cleanedBase64,
        mimeType: body.mimeType,
        district,
        storeHint,
        includeEnglish,
      });

      const okRes: ParseMenuApiResult = {
        success: true,
        metadata: {
          request_id: result.requestId,
          model: MENU_VISION_MODEL,
          processing_ms: result.processingMs,
          district,
          timestamp: new Date().toISOString(),
        },
        data: result.parsed,
      };
      return res.json(okRes);
    } catch (error) {
      const mapped = extractErrorStatusAndCode(error);
      const errRes: ParseMenuApiError = {
        success: false,
        error: {
          code: mapped.code,
          message: mapped.message,
        },
      };
      return res.status(mapped.status).json(errRes);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  return app;
}

createApp()
  .then((app) => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Dot & Go 2.0 Menu Vision API server listening on http://0.0.0.0:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
