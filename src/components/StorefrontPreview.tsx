import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Minus, Plus, ShieldCheck, ShoppingBag, Trash2 } from 'lucide-react';
import type { MenuItem, ParsedMenuResponse } from '../shared/menuTypes.ts';

interface CartEntry {
  key: string;
  itemName: string;
  variantLabel?: string;
  customizations: string[];
  unitPrice: number;
  quantity: number;
}

interface StorefrontPreviewProps {
  menu: ParsedMenuResponse | null;
  onGoToWorkbench: () => void;
}

export const StorefrontPreview: React.FC<StorefrontPreviewProps> = ({
  menu,
  onGoToWorkbench,
}) => {
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState<number>(0);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string[]>>({});
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [applyVoucher, setApplyVoucher] = useState(true);
  const [showVerificationScreen, setShowVerificationScreen] = useState(false);
  const [nowTime, setNowTime] = useState<Date>(() => new Date());
  const [remainingCredit, setRemainingCredit] = useState<number>(1000);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowTime(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const groupMap = useMemo(() => {
    const map = new Map<string, ParsedMenuResponse['customization_groups'][number]>();
    if (!menu) return map;
    for (const grp of menu.customization_groups) {
      map.set(grp.id, grp);
    }
    return map;
  }, [menu]);

  if (!menu) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-20 text-center">
        <h2 className="text-base font-semibold text-slate-900">尚未載入點餐頁資料</h2>
        <p className="mt-1.5 max-w-md text-xs text-slate-500">
          請先於「辨識工作台」完成菜單視覺辨識，即可在此模擬來點送 2.0 學生手機點餐頁與 $10 動態核銷畫面。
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

  const openItemConfigurator = (item: MenuItem) => {
    setSelectedItem(item);
    setSelectedVariantIdx(0);
    const defaults: Record<string, string[]> = {};
    for (const gid of item.customization_group_ids) {
      const grp = groupMap.get(gid);
      if (grp && grp.required && grp.options.length > 0) {
        defaults[gid] = [grp.options[0].label];
      } else {
        defaults[gid] = [];
      }
    }
    setSelectedOptions(defaults);
  };

  const toggleOption = (groupId: string, optionLabel: string, selectionType: 'single' | 'multiple') => {
    setSelectedOptions((prev) => {
      const current = prev[groupId] || [];
      if (selectionType === 'single') {
        return { ...prev, [groupId]: current.includes(optionLabel) ? [] : [optionLabel] };
      }
      return {
        ...prev,
        [groupId]: current.includes(optionLabel)
          ? current.filter((x) => x !== optionLabel)
          : [...current, optionLabel],
      };
    });
  };

  const confirmAddToCart = () => {
    if (!selectedItem) return;
    const variant = selectedItem.variants[selectedVariantIdx];
    const base = variant ? variant.price : selectedItem.base_price;
    let deltaSum = 0;
    const chosenLabels: string[] = [];

    for (const gid of selectedItem.customization_group_ids) {
      const grp = groupMap.get(gid);
      const chosen = selectedOptions[gid] || [];
      for (const label of chosen) {
        const optObj = grp?.options.find((o) => o.label === label);
        const delta = optObj?.price_delta || 0;
        deltaSum += delta;
        chosenLabels.push(delta > 0 ? `${label}(+$${delta})` : label);
      }
    }

    const unitPrice = base + deltaSum;
    const key = `${selectedItem.id}__${variant?.label || ''}__${chosenLabels.join('|')}`;
    setCart((prev) => {
      const existing = prev.find((c) => c.key === key);
      if (existing) {
        return prev.map((c) => (c.key === key ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [
        ...prev,
        {
          key,
          itemName: selectedItem.name,
          variantLabel: variant?.label,
          customizations: chosenLabels,
          unitPrice,
          quantity: 1,
        },
      ];
    });
    setSelectedItem(null);
  };

  const subtotal = cart.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);
  const discount = applyVoucher && subtotal > 0 ? Math.min(10, subtotal) : 0;
  const finalTotal = Math.max(0, subtotal - discount);

  const handleCheckoutDemo = () => {
    if (cart.length === 0) return;
    if (applyVoucher && discount > 0) {
      setRemainingCredit((prev) => Math.max(0, prev - discount));
    }
    setShowVerificationScreen(true);
  };

  const clockFormatted = nowTime.toLocaleTimeString('zh-TW', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const dateFormatted = nowTime.toLocaleDateString('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-xs font-medium text-emerald-700">
          串接模組 M2 / T4 · 專屬點餐頁與護貝立牌動態核銷模擬
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          學生手機點餐頁預覽
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          即時驗證辨識後的 JSON 在學生端點餐流程、規格加價計算與每月 $1,000 掛帳 $10 現折動態防偽畫面的呈現效果。
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Store Menu Ordering Canvas */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{menu.store_profile.store_name}</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {menu.store_profile.store_type} · {menu.store_profile.inferred_district_style} · 特約折抵 $10
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums text-slate-600">
              店家剩餘掛帳額度 ${remainingCredit} / $1,000
            </span>
          </div>

          <div className="mt-4 space-y-6">
            {menu.categories.map((cat) => (
              <div key={cat.id}>
                <h3 className="border-b border-slate-100 pb-2 text-sm font-semibold text-slate-900">
                  {cat.name}
                </h3>
                <div className="divide-y divide-slate-100">
                  {cat.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900">{item.name}</p>
                        {item.tags.length > 0 && (
                          <p className="mt-0.5 text-xs text-slate-500">{item.tags.join(' · ')}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                          {item.variants.length > 0
                            ? `$${item.base_price} 起`
                            : `$${item.base_price}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => openItemConfigurator(item)}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-700 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          選擇
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Right: Cart + Dynamic Green Anti-Screenshot Verification Preview */}
        <aside className="space-y-5 lg:col-span-5">
          {/* Item customization drawer/box when selecting */}
          {selectedItem && (
            <div className="rounded-xl border border-emerald-600 bg-white p-5">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{selectedItem.name}</h3>
                  <p className="text-xs text-slate-500">請選擇規格與客製化選項</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedItem(null)}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800"
                >
                  取消
                </button>
              </div>

              <div className="mt-4 space-y-4">
                {selectedItem.variants.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-700">份量 / 杯型規格</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {selectedItem.variants.map((v, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setSelectedVariantIdx(idx)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium tabular-nums ${
                            selectedVariantIdx === idx
                              ? 'border-emerald-700 bg-emerald-700 text-white'
                              : 'border-slate-300 bg-white text-slate-700'
                          }`}
                        >
                          {v.label} · ${v.price}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {selectedItem.customization_group_ids.map((gid) => {
                  const grp = groupMap.get(gid);
                  if (!grp) return null;
                  const chosen = selectedOptions[gid] || [];
                  return (
                    <div key={gid}>
                      <p className="text-xs font-semibold text-slate-700">
                        {grp.name}（{grp.selection_type === 'single' ? '單選' : '可複選'}）
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {grp.options.map((opt, oIdx) => {
                          const active = chosen.includes(opt.label);
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() =>
                                toggleOption(grp.id, opt.label, grp.selection_type)
                              }
                              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium tabular-nums ${
                                active
                                  ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                                  : 'border-slate-200 bg-white text-slate-700'
                              }`}
                            >
                              {opt.label}
                              {opt.price_delta > 0 ? ` +$${opt.price_delta}` : ''}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={confirmAddToCart}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <Check className="h-4 w-4" />
                加入點餐單
              </button>
            </div>
          )}

          {/* Cart Summary */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
                <ShoppingBag className="h-4 w-4 text-emerald-700" />
                模擬點餐購物車
              </span>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCart([]);
                    setShowVerificationScreen(false);
                  }}
                  className="text-xs text-slate-500 hover:text-red-600"
                >
                  清空
                </button>
              )}
            </div>

            {cart.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                請點擊左側任一餐點「選擇」，測試規格與加價計算。
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {cart.map((entry) => (
                  <div key={entry.key} className="flex items-start justify-between gap-2 text-xs">
                    <div>
                      <p className="font-medium text-slate-900">
                        {entry.itemName}
                        {entry.variantLabel ? ` (${entry.variantLabel})` : ''}
                      </p>
                      {entry.customizations.length > 0 && (
                        <p className="text-slate-500">{entry.customizations.join(' · ')}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setCart((prev) =>
                            prev
                              .map((c) =>
                                c.key === entry.key ? { ...c, quantity: c.quantity - 1 } : c
                              )
                              .filter((c) => c.quantity > 0)
                          )
                        }
                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-50"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="font-mono tabular-nums">{entry.quantity}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setCart((prev) =>
                            prev.map((c) =>
                              c.key === entry.key ? { ...c, quantity: c.quantity + 1 } : c
                            )
                          )
                        }
                        className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-50"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <span className="w-12 text-right font-mono font-semibold tabular-nums text-slate-900">
                        ${entry.unitPrice * entry.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCart((prev) => prev.filter((c) => c.key !== entry.key))
                        }
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}

                <div className="border-t border-slate-100 pt-3">
                  <label className="flex cursor-pointer items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">
                      套用校園特約折價券（現折 $10）
                    </span>
                    <input
                      type="checkbox"
                      checked={applyVoucher}
                      onChange={(e) => setApplyVoucher(e.target.checked)}
                      className="h-4 w-4 accent-emerald-700"
                    />
                  </label>
                  <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                    <span>小計</span>
                    <span className="font-mono tabular-nums">${subtotal}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs text-emerald-700">
                    <span>特約掛帳折抵</span>
                    <span className="font-mono tabular-nums">-${discount}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                    <span>應付金額</span>
                    <span className="font-mono tabular-nums">${finalTotal}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCheckoutDemo}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  <ShieldCheck className="h-4 w-4" />
                  產生綠底動態核銷畫面（M2 模擬）
                </button>
              </div>
            )}
          </div>

          {/* M2 Dynamic Anti-Screenshot Green Verification Screen */}
          {showVerificationScreen && (
            <div className="rounded-xl bg-emerald-700 p-6 text-white">
              <div className="flex items-center justify-between text-xs text-emerald-100">
                <span>來點送 2.0 校園特約即時核銷</span>
                <span className="font-mono tabular-nums">{dateFormatted}</span>
              </div>
              <p className="mt-3 text-lg font-bold">{menu.store_profile.store_name}</p>
              <div className="mt-4 rounded-lg bg-emerald-800/80 px-4 py-4 text-center">
                <p className="text-xs text-emerald-100">動態防偽即時鐘（請出示給店員目視確認）</p>
                <p className="mt-1 font-mono text-3xl font-bold tracking-wider tabular-nums">
                  {clockFormatted}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-emerald-600 pt-3 text-sm">
                <span>本次特約現折</span>
                <span className="font-mono text-xl font-bold tabular-nums">
                  -${discount} TWD
                </span>
              </div>
              <p className="mt-2 text-xs text-emerald-100">
                實付店員金額：${finalTotal} 元 · 店家剩餘掛帳額度 ${remainingCredit} 元
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
