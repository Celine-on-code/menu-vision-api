import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  MenuCustomizationGroup,
  MenuItem,
  ParsedMenuResponse,
} from '../shared/menuTypes.ts';
import { downloadMenuJson } from '../utils/imageUtils.ts';

interface MenuEditorPanelProps {
  menu: ParsedMenuResponse | null;
  onUpdateMenu: (updated: ParsedMenuResponse) => void;
  onGoToWorkbench: () => void;
  onGoToPreview: () => void;
}

function recalculateSummary(menu: ParsedMenuResponse): ParsedMenuResponse {
  let totalItems = 0;
  let reviewCount = 0;
  for (const cat of menu.categories) {
    totalItems += cat.items.length;
    for (const item of cat.items) {
      if (item.needs_review) reviewCount += 1;
    }
  }
  return {
    ...menu,
    extraction_summary: {
      ...menu.extraction_summary,
      total_categories: menu.categories.length,
      total_items: totalItems,
      total_customization_groups: menu.customization_groups.length,
      review_required_count: reviewCount,
    },
  };
}

export const MenuEditorPanel: React.FC<MenuEditorPanelProps> = ({
  menu,
  onUpdateMenu,
  onGoToWorkbench,
  onGoToPreview,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'review'>('all');

  const filteredCategories = useMemo(() => {
    if (!menu) return [];
    const q = searchQuery.trim().toLowerCase();
    return menu.categories
      .map((cat) => ({
        ...cat,
        items: cat.items.filter((item) => {
          if (filterMode === 'review' && !item.needs_review) return false;
          if (!q) return true;
          return (
            item.name.toLowerCase().includes(q) ||
            (item.english_name || '').toLowerCase().includes(q) ||
            item.tags.some((t) => t.toLowerCase().includes(q))
          );
        }),
      }))
      .filter((cat) => cat.items.length > 0 || (filterMode === 'all' && !q));
  }, [menu, searchQuery, filterMode]);

  if (!menu) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-20 text-center">
        <h2 className="text-base font-semibold text-slate-900">尚無可編輯的菜單資料</h2>
        <p className="mt-1.5 max-w-md text-xs text-slate-500">
          請先在「辨識工作台」上傳菜單照片或載入範例菜單完成 AI 辨識，再回到此後台進行人工微調與確認。
        </p>
        <button
          type="button"
          onClick={onGoToWorkbench}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
        >
          前往辨識工作台
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  const handleStoreProfileChange = (
    field: 'store_name' | 'store_type' | 'inferred_district_style',
    value: string
  ) => {
    onUpdateMenu({
      ...menu,
      store_profile: {
        ...menu.store_profile,
        [field]: value,
      },
    });
  };

  const handleItemChange = (categoryId: string, itemId: string, patch: Partial<MenuItem>) => {
    const next: ParsedMenuResponse = {
      ...menu,
      categories: menu.categories.map((cat) =>
        cat.id !== categoryId
          ? cat
          : {
              ...cat,
              items: cat.items.map((item) =>
                item.id === itemId ? { ...item, ...patch } : item
              ),
            }
      ),
    };
    onUpdateMenu(recalculateSummary(next));
  };

  const handleVariantPriceChange = (
    categoryId: string,
    itemId: string,
    variantIdx: number,
    newPrice: number
  ) => {
    const cat = menu.categories.find((c) => c.id === categoryId);
    const item = cat?.items.find((i) => i.id === itemId);
    if (!item) return;
    const nextVariants = item.variants.map((v, idx) =>
      idx === variantIdx ? { ...v, price: newPrice } : v
    );
    const minPrice = nextVariants.length > 0 ? Math.min(...nextVariants.map((v) => v.price)) : item.base_price;
    handleItemChange(categoryId, itemId, {
      variants: nextVariants,
      base_price: minPrice,
    });
  };

  const handleDeleteItem = (categoryId: string, itemId: string) => {
    const next: ParsedMenuResponse = {
      ...menu,
      categories: menu.categories.map((cat) =>
        cat.id !== categoryId
          ? cat
          : { ...cat, items: cat.items.filter((i) => i.id !== itemId) }
      ),
    };
    onUpdateMenu(recalculateSummary(next));
  };

  const handleAddItem = (categoryId: string) => {
    const newItem: MenuItem = {
      id: `item_manual_${Date.now()}`,
      name: '新品項（請修改）',
      english_name: '',
      description: '',
      base_price: 50,
      variants: [],
      customization_group_ids: [],
      tags: ['主食'],
      confidence: 1,
      needs_review: false,
      review_note: '',
    };
    const next: ParsedMenuResponse = {
      ...menu,
      categories: menu.categories.map((cat) =>
        cat.id !== categoryId ? cat : { ...cat, items: [...cat.items, newItem] }
      ),
    };
    onUpdateMenu(recalculateSummary(next));
  };

  const handleOptionDeltaChange = (groupId: string, optIndex: number, priceDelta: number) => {
    const nextGroups: MenuCustomizationGroup[] = menu.customization_groups.map((g) =>
      g.id !== groupId
        ? g
        : {
            ...g,
            options: g.options.map((opt, idx) =>
              idx === optIndex ? { ...opt, price_delta: priceDelta } : opt
            ),
          }
    );
    onUpdateMenu({ ...menu, customization_groups: nextGroups });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-emerald-700">
            Human-in-the-Loop · BD 現場覆核微調
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            菜單人工微調後台
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            核對 AI 辨識結果、修正反光模糊品項價格與加價規則，確認無誤後即可同步至專屬點餐頁。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadMenuJson(menu)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            匯出校對後 JSON
          </button>
          <button
            type="button"
            onClick={onGoToPreview}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
          >
            發布並預覽學生點餐頁
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Store Profile Form */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">店家基本輪廓</h2>
        <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-slate-600">店家名稱</label>
            <input
              type="text"
              value={menu.store_profile.store_name}
              onChange={(e) => handleStoreProfileChange('store_name', e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">餐飲類型</label>
            <input
              type="text"
              value={menu.store_profile.store_type}
              onChange={(e) => handleStoreProfileChange('store_type', e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">商圈客群風格</label>
            <input
              type="text"
              value={menu.store_profile.inferred_district_style}
              onChange={(e) => handleStoreProfileChange('inferred_district_style', e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜尋品項名稱、標籤..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              filterMode === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            全部品項 ({menu.extraction_summary.total_items})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('review')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              filterMode === 'review' ? 'bg-white text-amber-800 shadow-xs' : 'text-slate-600'
            }`}
          >
            僅看需覆核 ({menu.extraction_summary.review_required_count})
          </button>
        </div>
      </div>

      {/* Category Data Tables */}
      <div className="space-y-5">
        {filteredCategories.map((cat) => (
          <section key={cat.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-5 py-3">
              <h3 className="text-sm font-semibold text-slate-900">{cat.name}</h3>
              <button
                type="button"
                onClick={() => handleAddItem(cat.id)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                新增品項
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="px-4 py-2.5">品項名稱</th>
                    <th className="px-4 py-2.5">語意標籤（供 T3 語音搜尋）</th>
                    <th className="px-4 py-2.5">價格 / 規格（TWD）</th>
                    <th className="px-4 py-2.5">覆核狀態</th>
                    <th className="px-4 py-2.5 text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cat.items.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-2.5 align-top">
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) =>
                            handleItemChange(cat.id, item.id, { name: e.target.value })
                          }
                          className="w-full min-w-[160px] rounded border border-slate-200 px-2.5 py-1 text-sm font-medium text-slate-900 focus:border-emerald-600 focus:outline-none"
                        />
                        {item.review_note && (
                          <p className="mt-1 text-xs text-amber-700">{item.review_note}</p>
                        )}
                      </td>
                      <td className="px-4 py-2.5 align-top">
                        <input
                          type="text"
                          value={item.tags.join(', ')}
                          onChange={(e) =>
                            handleItemChange(cat.id, item.id, {
                              tags: e.target.value
                                .split(/[,，、]/)
                                .map((s) => s.trim())
                                .filter(Boolean),
                            })
                          }
                          className="w-full min-w-[150px] rounded border border-slate-200 px-2.5 py-1 text-xs text-slate-700 focus:border-emerald-600 focus:outline-none"
                        />
                      </td>
                      <td className="px-4 py-2.5 align-top">
                        {item.variants.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-2">
                            {item.variants.map((v, vIdx) => (
                              <label key={vIdx} className="inline-flex items-center gap-1 text-xs">
                                <span className="text-slate-600">{v.label}</span>
                                <input
                                  type="number"
                                  min={0}
                                  value={v.price}
                                  onChange={(e) =>
                                    handleVariantPriceChange(
                                      cat.id,
                                      item.id,
                                      vIdx,
                                      Number(e.target.value) || 0
                                    )
                                  }
                                  className="w-16 rounded border border-slate-200 px-2 py-1 text-right font-mono text-xs tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none"
                                />
                              </label>
                            ))}
                          </div>
                        ) : (
                          <input
                            type="number"
                            min={0}
                            value={item.base_price}
                            onChange={(e) =>
                              handleItemChange(cat.id, item.id, {
                                base_price: Number(e.target.value) || 0,
                              })
                            }
                            className="w-24 rounded border border-slate-200 px-2.5 py-1 text-right font-mono text-sm tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none"
                          />
                        )}
                      </td>
                      <td className="px-4 py-2.5 align-top">
                        {item.needs_review ? (
                          <button
                            type="button"
                            onClick={() =>
                              handleItemChange(cat.id, item.id, {
                                needs_review: false,
                                confidence: 1,
                                review_note: '',
                              })
                            }
                            className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100 whitespace-nowrap"
                          >
                            <AlertTriangle className="h-3.5 w-3.5" />
                            標記已確認
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 whitespace-nowrap">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            已確認
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right align-top">
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(cat.id, item.id)}
                          aria-label={`刪除 ${item.name}`}
                          className="inline-flex items-center justify-center rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>

      {/* Customization Groups Editor */}
      {menu.customization_groups.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">客製化加價規則編輯</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {menu.customization_groups.map((group) => (
              <div key={group.id} className="rounded-lg border border-slate-200 p-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-sm font-semibold text-slate-900">{group.name}</span>
                  <span className="text-xs text-slate-500">
                    {group.selection_type === 'single' ? '單選' : '複選'}
                  </span>
                </div>
                <div className="mt-3 space-y-2">
                  {group.options.map((opt, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-700">{opt.label}</span>
                      <div className="flex items-center gap-1">
                        <span className="text-slate-400">+$</span>
                        <input
                          type="number"
                          min={0}
                          value={opt.price_delta}
                          onChange={(e) =>
                            handleOptionDeltaChange(group.id, idx, Number(e.target.value) || 0)
                          }
                          className="w-16 rounded border border-slate-200 px-2 py-1 text-right font-mono tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
