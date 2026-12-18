import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { ApiDocsAndSpecPanel } from './components/ApiDocsAndSpecPanel.tsx';
import { MenuEditorPanel } from './components/MenuEditorPanel.tsx';
import { StorefrontPreview } from './components/StorefrontPreview.tsx';
import { VisionWorkbench } from './components/VisionWorkbench.tsx';
import type {
  DistrictZone,
  ParseMenuApiError,
  ParseMenuApiMetadata,
  ParseMenuApiResult,
  ParsedMenuResponse,
} from './shared/menuTypes.ts';
import { downloadMarkdownSpec, type PreparedImagePayload } from './utils/imageUtils.ts';

type WorkspaceTab = 'workbench' | 'editor' | 'preview' | 'docs';

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('workbench');
  const [preparedImage, setPreparedImage] = useState<PreparedImagePayload | null>(null);
  const [selectedSampleLabel, setSelectedSampleLabel] = useState<string>('');
  const [district, setDistrict] = useState<DistrictZone>('ximending');
  const [storeHint, setStoreHint] = useState<string>('');
  const [includeEnglish, setIncludeEnglish] = useState<boolean>(false);

  const [isParsing, setIsParsing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [parsedMenu, setParsedMenu] = useState<ParsedMenuResponse | null>(null);
  const [apiMetadata, setApiMetadata] = useState<ParseMenuApiMetadata | null>(null);

  const handleImagePrepared = (payload: PreparedImagePayload, label: string) => {
    setPreparedImage(payload);
    setSelectedSampleLabel(label);
    setErrorMessage(null);
  };

  const handleRunParse = async (
    overrideImage?: PreparedImagePayload,
    overrideDistrict?: DistrictZone,
    overrideHint?: string
  ) => {
    const imgPayload = overrideImage || preparedImage;
    if (!imgPayload) return;

    setIsParsing(true);
    setErrorMessage(null);

    try {
      const response = await fetch('/api/v1/menu-vision/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: imgPayload.base64,
          mimeType: imgPayload.mimeType,
          district: overrideDistrict ?? district,
          storeHint: overrideHint !== undefined ? overrideHint : storeHint,
          includeEnglish,
        }),
      });

      const json = (await response.json()) as ParseMenuApiResult | ParseMenuApiError;
      if (!response.ok || !json.success) {
        const msg =
          !json.success && json.error?.message
            ? `${json.error.code}：${json.error.message}`
            : `HTTP ${response.status} 辨識失敗，請稍後重試。`;
        setErrorMessage(msg);
        return;
      }

      setParsedMenu(json.data);
      setApiMetadata(json.metadata);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : '網路連線異常，無法連接菜單辨識 API。'
      );
    } finally {
      setIsParsing(false);
    }
  };

  const navItems: Array<{ id: WorkspaceTab; label: string }> = [
    { id: 'workbench', label: '辨識工作台' },
    { id: 'editor', label: '人工微調後台' },
    { id: 'preview', label: '點餐頁預覽' },
    { id: 'docs', label: 'API 功能說明書' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-3.5">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('workbench')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 text-left"
          >
            Dot &amp; Go 2.0 菜單辨識
          </button>

          {/* Zone 2: Single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-emerald-700 text-slate-900 font-semibold'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary CTA Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={downloadMarkdownSpec}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              下載功能說明書 (.md)
            </button>
          </div>
        </div>

        {/* Mobile navigation row */}
        <div className="flex items-center gap-4 overflow-x-auto border-t border-slate-100 px-6 py-2 md:hidden">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                  isActive ? 'text-emerald-700 font-semibold' : 'text-slate-600'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-7">
        {activeTab === 'workbench' && (
          <VisionWorkbench
            preparedImage={preparedImage}
            selectedSampleLabel={selectedSampleLabel}
            district={district}
            storeHint={storeHint}
            includeEnglish={includeEnglish}
            isParsing={isParsing}
            errorMessage={errorMessage}
            parsedMenu={parsedMenu}
            apiMetadata={apiMetadata}
            onImagePrepared={handleImagePrepared}
            onDistrictChange={setDistrict}
            onStoreHintChange={setStoreHint}
            onIncludeEnglishChange={setIncludeEnglish}
            onRunParse={(img, d, h) => void handleRunParse(img, d, h)}
            onNavigateEditor={() => setActiveTab('editor')}
            onNavigatePreview={() => setActiveTab('preview')}
          />
        )}

        {activeTab === 'editor' && (
          <MenuEditorPanel
            menu={parsedMenu}
            onUpdateMenu={(updated) => setParsedMenu(updated)}
            onGoToWorkbench={() => setActiveTab('workbench')}
            onGoToPreview={() => setActiveTab('preview')}
          />
        )}

        {activeTab === 'preview' && (
          <StorefrontPreview
            menu={parsedMenu}
            onGoToWorkbench={() => setActiveTab('workbench')}
          />
        )}

        {activeTab === 'docs' && <ApiDocsAndSpecPanel />}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-6 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>來點送 2.0（Dot &amp; Go 2.0）· 北護大 AI 新秀計畫 × 文化大學產業新尖兵計畫</span>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href="/api/v1/download-app"
              download="dot-and-go-menu-vision-api.zip"
              className="font-medium text-slate-700 hover:text-emerald-700 hover:underline"
            >
              下載完整 App 原始碼 (.zip)
            </a>
            <button
              type="button"
              onClick={downloadMarkdownSpec}
              className="text-left font-medium text-emerald-700 hover:underline sm:text-right"
            >
              一鍵下載：AI 菜單視覺辨識 API 功能說明書.md
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
