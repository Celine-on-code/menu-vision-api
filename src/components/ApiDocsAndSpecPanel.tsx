import React, { useState } from 'react';
import { Check, Copy, Download, ExternalLink, FileText } from 'lucide-react';
import { SPEC_DOC_FILENAME, SPEC_DOC_MARKDOWN } from '../data/specDocument.ts';
import { downloadMarkdownSpec } from '../utils/imageUtils.ts';

export const ApiDocsAndSpecPanel: React.FC = () => {
  const [copiedMd, setCopiedMd] = useState(false);

  const handleCopyMarkdown = async () => {
    await navigator.clipboard.writeText(SPEC_DOC_MARKDOWN);
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-emerald-700">
            技術交付文件 · 模組 T2（AI 菜單視覺辨識 API）
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            AI 菜單視覺辨識 API 功能說明書
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            已產出完整繁體中文 Markdown 規格書（{SPEC_DOC_FILENAME}），可直接一鍵下載並作為雙校團隊共筆及前後端串接依據。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleCopyMarkdown()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            {copiedMd ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedMd ? '已複製 Markdown' : '複製 Markdown 原文'}
          </button>
          <a
            href="/api/v1/menu-vision/schema"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            檢視即時 JSON Schema
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <a
            href="/api/v1/download-app"
            download="dot-and-go-menu-vision-api.zip"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            下載完整 App 原始碼 (.zip)
          </a>
          <button
            type="button"
            onClick={downloadMarkdownSpec}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            一鍵下載 {SPEC_DOC_FILENAME}
          </button>
        </div>
      </div>

      {/* Quick Endpoint Reference Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3">
          <h2 className="text-sm font-semibold text-slate-900">服務端點總覽（Live Endpoints）</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="px-5 py-2.5">HTTP Method</th>
                <th className="px-5 py-2.5">路徑</th>
                <th className="px-5 py-2.5">說明</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              <tr>
                <td className="px-5 py-3 font-mono font-semibold text-emerald-700">POST</td>
                <td className="px-5 py-3 font-mono text-slate-900">/api/v1/menu-vision/parse</td>
                <td className="px-5 py-3 text-slate-600">
                  接收 Base64 菜單照片與商圈提示，呼叫 Gemini Vision 回傳結構化點餐 JSON。
                </td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-mono font-semibold text-slate-700">GET</td>
                <td className="px-5 py-3 font-mono text-slate-900">/api/v1/menu-vision/schema</td>
                <td className="px-5 py-3 text-slate-600">
                  回傳本 API 強制約束之 JSON Schema，供 T1 / T3 / T4 成員對接開發。
                </td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-mono font-semibold text-slate-700">GET</td>
                <td className="px-5 py-3 font-mono text-slate-900">/api/v1/spec-doc</td>
                <td className="px-5 py-3 text-slate-600">
                  透過 HTTP 附件標頭直接下載「{SPEC_DOC_FILENAME}」。
                </td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-mono font-semibold text-slate-700">GET</td>
                <td className="px-5 py-3 font-mono text-slate-900">/api/v1/health</td>
                <td className="px-5 py-3 text-slate-600">
                  檢查 Express API Gateway 服務狀態與執行模型。
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Full Markdown Document Viewer */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-5 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <FileText className="h-4 w-4 text-emerald-700" />
            <span>{SPEC_DOC_FILENAME}（完整原文預覽）</span>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-500">
            {SPEC_DOC_MARKDOWN.split('\n').length} 行 · UTF-8 Markdown
          </span>
        </div>
        <div className="max-h-[640px] overflow-auto p-5">
          <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-800">
            {SPEC_DOC_MARKDOWN}
          </pre>
        </div>
      </section>
    </div>
  );
};
