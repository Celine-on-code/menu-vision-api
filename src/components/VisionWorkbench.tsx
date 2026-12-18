import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  Check,
  Code2,
  Copy,
  Download,
  FileJson,
  ImageIcon,
  Loader2,
  RefreshCw,
  ScanText,
  Upload,
} from 'lucide-react';
import type {
  DistrictZone,
  ParseMenuApiMetadata,
  ParsedMenuResponse,
} from '../shared/menuTypes.ts';
import {
  compressBlobToPayload,
  downloadMenuJson,
  formatBytes,
  loadSampleAssetToPayload,
  type PreparedImagePayload,
} from '../utils/imageUtils.ts';

export interface SampleMenuPreset {
  id: string;
  label: string;
  district: DistrictZone;
  storeHint: string;
  assetUrl: string;
}

export const SAMPLE_MENU_PRESETS: SampleMenuPreset[] = [
  {
    id: 'bento',
    label: '範例菜單：西門町台式便當店',
    district: 'ximending',
    storeHint: '永和正宗台式便當 - 滷肉飯專賣店',
    assetUrl: '/src/assets/images/sample_bento_menu_1797510864398.jpg',
  },
  {
    id: 'boba',
    label: '範例菜單：大安區古早味手搖飲',
    district: 'daan',
    storeHint: '台灣古早味飲品菜單',
    assetUrl: '/src/assets/images/sample_boba_menu_1797510862876.jpg',
  },
];

interface VisionWorkbenchProps {
  preparedImage: PreparedImagePayload | null;
  selectedSampleLabel: string;
  district: DistrictZone;
  storeHint: string;
  includeEnglish: boolean;
  isParsing: boolean;
  errorMessage: string | null;
  parsedMenu: ParsedMenuResponse | null;
  apiMetadata: ParseMenuApiMetadata | null;
  onImagePrepared: (payload: PreparedImagePayload, label: string) => void;
  onDistrictChange: (district: DistrictZone) => void;
  onStoreHintChange: (hint: string) => void;
  onIncludeEnglishChange: (val: boolean) => void;
  onRunParse: (overrideImage?: PreparedImagePayload, overrideDistrict?: DistrictZone, overrideHint?: string) => void;
  onNavigateEditor: () => void;
  onNavigatePreview: () => void;
}

export const VisionWorkbench: React.FC<VisionWorkbenchProps> = ({
  preparedImage,
  selectedSampleLabel,
  district,
  storeHint,
  includeEnglish,
  isParsing,
  errorMessage,
  parsedMenu,
  apiMetadata,
  onImagePrepared,
  onDistrictChange,
  onStoreHintChange,
  onIncludeEnglishChange,
  onRunParse,
  onNavigateEditor,
  onNavigatePreview,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isPreparingFile, setIsPreparingFile] = useState(false);
  const [localFileError, setLocalFileError] = useState<string | null>(null);
  const [responseTab, setResponseTab] = useState<'structured' | 'json' | 'code'>('structured');
  const [copiedJson, setCopiedJson] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);
  const [imageLoadFailed, setImageLoadFailed] = useState(false);

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setLocalFileError(null);
    setImageLoadFailed(false);
    if (!file.type.startsWith('image/')) {
      setLocalFileError('請選擇 JPG、PNG 或 WebP 格式的菜單圖片檔案。');
      return;
    }
    setIsPreparingFile(true);
    try {
      const payload = await compressBlobToPayload(file);
      onImagePrepared(payload, file.name);
    } catch (err) {
      setLocalFileError(err instanceof Error ? err.message : '圖片處理失敗。');
    } finally {
      setIsPreparingFile(false);
    }
  };

  const handleSelectSample = async (preset: SampleMenuPreset, autoParse = false) => {
    setLocalFileError(null);
    setImageLoadFailed(false);
    setIsPreparingFile(true);
    try {
      const payload = await loadSampleAssetToPayload(preset.assetUrl);
      onImagePrepared(payload, preset.label);
      onDistrictChange(preset.district);
      onStoreHintChange(preset.storeHint);
      if (autoParse) {
        onRunParse(payload, preset.district, preset.storeHint);
      }
    } catch (err) {
      setLocalFileError(err instanceof Error ? err.message : '無法載入範例菜單圖片。');
    } finally {
      setIsPreparingFile(false);
    }
  };

  const handleCopyJson = async () => {
    if (!parsedMenu) return;
    await navigator.clipboard.writeText(JSON.stringify(parsedMenu, null, 2));
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 1800);
  };

  const curlSnippet = `curl -X POST "${window.location.origin}/api/v1/menu-vision/parse" \\
  -H "Content-Type: application/json" \\
  -d '{
    "imageBase64": "<BASE64_ENCODED_MENU_IMAGE>",
    "mimeType": "${preparedImage?.mimeType || 'image/jpeg'}",
    "district": "${district}",
    "storeHint": "${storeHint.replace(/'/g, '')}",
    "includeEnglish": ${includeEnglish}
  }'`;

  const handleCopyCurl = async () => {
    await navigator.clipboard.writeText(curlSnippet);
    setCopiedCurl(true);
    setTimeout(() => setCopiedCurl(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-emerald-700">
            模組 M1 / T2 · 業務現場 30 秒拍照建檔引擎
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            AI 菜單視覺辨識 API 工作台
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            上傳紙本菜單或牆面價目表照片，即時呼叫後端多模態視覺端點解析品項、多規格價格與客製化選項。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 lg:pt-0">
          {SAMPLE_MENU_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              disabled={isPreparingFile || isParsing}
              onClick={() => handleSelectSample(preset, true)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-emerald-600 hover:text-emerald-700 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <ImageIcon className="h-3.5 w-3.5 text-emerald-700" />
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        {/* Left column: Upload & API Request Config */}
        <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              1. 菜單影像輸入與請求參數
            </h2>
            <span className="font-mono text-xs text-slate-500">POST /api/v1/menu-vision/parse</span>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              void handleFileSelected(file);
            }}
            className={`mt-4 rounded-lg border border-dashed p-4 transition-colors ${
              isDragging
                ? 'border-emerald-600 bg-emerald-50/40'
                : 'border-slate-300 bg-slate-50/70'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => void handleFileSelected(e.target.files?.[0])}
              className="hidden"
            />

            {preparedImage ? (
              <div className="space-y-3">
                <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-slate-900">
                  {!imageLoadFailed ? (
                    <img
                      src={preparedImage.dataUrl}
                      alt={selectedSampleLabel || '待辨識菜單圖片'}
                      referrerPolicy="no-referrer"
                      onError={() => setImageLoadFailed(true)}
                      className="mx-auto max-h-80 w-full object-contain"
                    />
                  ) : (
                    <div className="flex h-56 flex-col items-center justify-center gap-2 bg-slate-100 text-slate-500">
                      <ImageIcon className="h-8 w-8" />
                      <span className="text-xs font-medium">{selectedSampleLabel || '菜單圖片預覽'}</span>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span className="truncate font-medium text-slate-800 max-w-[200px]">
                    {selectedSampleLabel}
                  </span>
                  <span className="font-mono tabular-nums text-slate-500">
                    {preparedImage.width}×{preparedImage.height}px · {formatBytes(preparedImage.byteSize)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isPreparingFile || isParsing}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    更換菜單照片
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600">
                  {isPreparingFile ? (
                    <Loader2 className="h-5 w-5 animate-spin text-emerald-700" />
                  ) : (
                    <Camera className="h-5 w-5" />
                  )}
                </div>
                <p className="mt-3 text-sm font-medium text-slate-800">
                  拖曳菜單照片至此，或點擊拍照 / 選擇檔案
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  支援 JPG、PNG、WebP · 自動壓縮至最佳辨識尺寸（上限 10 MB）
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isPreparingFile}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  選擇菜單圖片
                </button>
              </div>
            )}
          </div>

          {localFileError && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{localFileError}</span>
            </div>
          )}

          {/* Request Parameters */}
          <div className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                商圈戰區代碼（district）
              </label>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    { value: 'ximending', label: '西門町商圈' },
                    { value: 'daan', label: '大安森林公園' },
                    { value: 'other', label: '其他商圈' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onDistrictChange(opt.value)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      district === opt.value
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="store-hint-input" className="block text-xs font-medium text-slate-700">
                店名或營業型態提示（storeHint，選填）
              </label>
              <input
                id="store-hint-input"
                type="text"
                value={storeHint}
                onChange={(e) => onStoreHintChange(e.target.value)}
                placeholder="例如：西門町排骨飯老店、大安區手搖飲"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5">
              <div>
                <span className="block text-xs font-medium text-slate-800">
                  自動補齊英文品名（includeEnglish）
                </span>
                <span className="block text-xs text-slate-500">
                  若菜單無英文翻譯，由模型自動產生簡潔英文菜名
                </span>
              </div>
              <input
                type="checkbox"
                checked={includeEnglish}
                onChange={(e) => onIncludeEnglishChange(e.target.checked)}
                className="h-4 w-4 accent-emerald-700"
              />
            </label>
          </div>

          <div className="mt-auto pt-5">
            <button
              type="button"
              disabled={!preparedImage || isParsing || isPreparingFile}
              onClick={() => onRunParse()}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300 whitespace-nowrap"
            >
              {isParsing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  正在呼叫 AI 視覺解析菜單...
                </>
              ) : (
                <>
                  <ScanText className="h-4 w-4" />
                  執行 AI 菜單辨識
                </>
              )}
            </button>
          </div>
        </section>

        {/* Right column: Structured Response & Metrics */}
        <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              2. 辨識結果與結構化輸出
            </h2>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'structured', label: '品項結構預覽' },
                  { id: 'json', label: 'JSON 回應' },
                  { id: 'code', label: 'cURL 範例' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setResponseTab(tab.id)}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    responseTab === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Error state */}
          {errorMessage && (
            <div className="mt-4 flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <div>
                  <p className="font-semibold">API 解析失敗</p>
                  <p className="mt-0.5 text-xs text-red-700">{errorMessage}</p>
                </div>
              </div>
              {preparedImage && (
                <button
                  type="button"
                  onClick={() => onRunParse()}
                  className="inline-flex items-center gap-1 rounded-md border border-red-300 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-3 w-3" />
                  重試
                </button>
              )}
            </div>
          )}

          {/* Loading skeleton state */}
          {isParsing && (
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3 border-b border-slate-100 pb-4 sm:grid-cols-5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="space-y-1.5">
                    <div className="h-3 w-14 animate-pulse rounded bg-slate-200" />
                    <div className="h-6 w-12 animate-pulse rounded bg-slate-200" />
                  </div>
                ))}
              </div>
              <div className="space-y-2.5">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-3"
                  >
                    <div className="space-y-1.5">
                      <div className="h-4 w-36 animate-pulse rounded bg-slate-200" />
                      <div className="h-3 w-24 animate-pulse rounded bg-slate-100" />
                    </div>
                    <div className="h-4 w-16 animate-pulse rounded bg-slate-200" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Empty state */}
          {!isParsing && !parsedMenu && responseTab !== 'code' && (
            <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500">
                <FileJson className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-slate-900">
                尚未執行菜單辨識
              </h3>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                請於左側上傳菜單照片，或直接點擊上方「範例菜單」按鈕，系統將在數秒內回傳可編輯的點餐 JSON。
              </p>
              <button
                type="button"
                disabled={isPreparingFile}
                onClick={() => void handleSelectSample(SAMPLE_MENU_PRESETS[0], true)}
                className="mt-4 inline-flex items-center gap-2 rounded-lg border border-emerald-700 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
              >
                一鍵測試西門町便當菜單辨識
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* cURL tab even before parse */}
          {!isParsing && responseTab === 'code' && (
            <div className="mt-4 flex flex-1 flex-col space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                  <Code2 className="h-4 w-4 text-slate-500" />
                  HTTP POST 呼叫範例（cURL）
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyCurl()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  {copiedCurl ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedCurl ? '已複製' : '複製 cURL'}
                </button>
              </div>
              <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
                {curlSnippet}
              </pre>
            </div>
          )}

          {/* Populated state */}
          {!isParsing && parsedMenu && responseTab !== 'code' && (
            <div className="mt-4 flex flex-1 flex-col space-y-4">
              {/* Summary Strip (unboxed tabular metrics) */}
              <div className="grid grid-cols-2 gap-4 border-b border-slate-200 pb-4 sm:grid-cols-5">
                <div>
                  <span className="block text-xs text-slate-500">解析類別</span>
                  <span className="mt-0.5 block font-mono text-lg font-semibold tabular-nums text-slate-900">
                    {parsedMenu.extraction_summary.total_categories}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">品項總數</span>
                  <span className="mt-0.5 block font-mono text-lg font-semibold tabular-nums text-slate-900">
                    {parsedMenu.extraction_summary.total_items}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">客製群組</span>
                  <span className="mt-0.5 block font-mono text-lg font-semibold tabular-nums text-slate-900">
                    {parsedMenu.extraction_summary.total_customization_groups}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">需人工覆核</span>
                  <span
                    className={`mt-0.5 block font-mono text-lg font-semibold tabular-nums ${
                      parsedMenu.extraction_summary.review_required_count > 0
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {parsedMenu.extraction_summary.review_required_count}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500">API 耗時</span>
                  <span className="mt-0.5 block font-mono text-lg font-semibold tabular-nums text-slate-900">
                    {apiMetadata ? `${(apiMetadata.processing_ms / 1000).toFixed(2)}s` : '—'}
                  </span>
                </div>
              </div>

              {/* Action bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-slate-600">
                  <span className="font-semibold text-slate-900">
                    {parsedMenu.store_profile.store_name}
                  </span>
                  <span className="mx-1.5 text-slate-400">·</span>
                  <span>{parsedMenu.store_profile.store_type}</span>
                  <span className="mx-1.5 text-slate-400">·</span>
                  <span className="font-mono tabular-nums">
                    信心度 {Math.round(parsedMenu.store_profile.confidence_overall * 100)}%
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyJson()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    {copiedJson ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedJson ? '已複製' : '複製 JSON'}
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadMenuJson(parsedMenu)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    下載 JSON
                  </button>
                  <button
                    type="button"
                    onClick={onNavigateEditor}
                    className="inline-flex items-center gap-1.5 rounded-md border border-emerald-700 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                  >
                    人工微調後台
                  </button>
                  <button
                    type="button"
                    onClick={onNavigatePreview}
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                  >
                    預覽點餐頁
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {parsedMenu.extraction_summary.warnings.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  <p className="font-semibold">辨識提醒</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {parsedMenu.extraction_summary.warnings.map((warn, i) => (
                      <li key={i}>{warn}</li>
                    ))}
                  </ul>
                </div>
              )}

              {responseTab === 'structured' ? (
                <div className="max-h-[460px] space-y-5 overflow-y-auto pr-1">
                  {parsedMenu.categories.map((cat) => (
                    <div key={cat.id} className="space-y-2">
                      <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                        <h3 className="text-sm font-semibold text-slate-900">{cat.name}</h3>
                        <span className="font-mono text-xs tabular-nums text-slate-500">
                          {cat.items.length} 項
                        </span>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {cat.items.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-start justify-between gap-4 py-2.5"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-medium text-slate-900">
                                  {item.name}
                                </span>
                                {item.english_name && (
                                  <span className="text-xs text-slate-500">{item.english_name}</span>
                                )}
                                {item.needs_review && (
                                  <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                                    <AlertTriangle className="h-3.5 w-3.5" />
                                    需覆核
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                {item.tags.length > 0 && (
                                  <span>{item.tags.join(' · ')}</span>
                                )}
                                {item.review_note && (
                                  <span className="text-amber-700">
                                    · 備註：{item.review_note}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              {item.variants.length > 0 ? (
                                <div className="font-mono text-xs tabular-nums text-slate-800">
                                  {item.variants.map((v) => `${v.label} $${v.price}`).join(' / ')}
                                </div>
                              ) : (
                                <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                                  ${item.base_price}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}

                  {parsedMenu.customization_groups.length > 0 && (
                    <div className="space-y-2 border-t border-slate-200 pt-4">
                      <h3 className="text-sm font-semibold text-slate-900">
                        抽取之客製化選項群組
                      </h3>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {parsedMenu.customization_groups.map((grp) => (
                          <div
                            key={grp.id}
                            className="rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-slate-900">{grp.name}</span>
                              <span className="text-slate-500">
                                {grp.selection_type === 'single' ? '單選' : '複選'}
                                {grp.required ? ' · 必選' : ''}
                              </span>
                            </div>
                            <p className="mt-1.5 text-xs text-slate-600">
                              {grp.options
                                .map((o) =>
                                  o.price_delta > 0 ? `${o.label}(+$${o.price_delta})` : o.label
                                )
                                .join(' · ')}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <pre className="max-h-[460px] overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
                  {JSON.stringify(parsedMenu, null, 2)}
                </pre>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
