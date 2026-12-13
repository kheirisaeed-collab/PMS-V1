import React, { useState } from 'react';
import { Database, Plus, Trash2 } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { LOOKUP_TABLE_META, type LookupTableKey } from '../types/models';
import { toPersianDigits } from '../utils/jalali';

const ALL_LOOKUP_KEYS = Object.keys(LOOKUP_TABLE_META) as LookupTableKey[];

export const LookupsView: React.FC = () => {
  const { getLookupList, getLookupTitle, saveLookupItem, deleteLookupItem, hasPermission } = useWorkspace();
  const canManageLookups = hasPermission('manage_lookups');

  const [activeKey, setActiveKey] = useState<LookupTableKey>('lkp_Institutions');
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [sortOrder, setSortOrder] = useState('1');
  const [mainGroupId, setMainGroupId] = useState('mg_1');
  const [isClosed, setIsClosed] = useState(false);

  const meta = LOOKUP_TABLE_META[activeKey];
  const items = getLookupList(activeKey);
  const mainGroups = getLookupList('lkp_MainGroups');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await saveLookupItem({
      tableKey: activeKey,
      title: title.trim(),
      code: code.trim() || undefined,
      sortOrder: Number(sortOrder || items.length + 1),
      mainGroupId: meta.hasMainGroup ? mainGroupId : '',
      isClosed: meta.hasIsClosed ? isClosed : false,
      isActive: true,
    });
    setTitle('');
    setCode('');
    setIsClosed(false);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Base Information Categories Selector */}
      <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden self-start">
        <div className="p-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-[#0F2942] flex items-center gap-2">
            <Database className="w-4 h-4 text-teal-700" />
            اطلاعات پایه
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            تمامی دسته‌بندی‌های اطلاعات پایه به صورت زنده در سامانه قابل ویرایش هستند
          </p>
        </div>
        <div className="divide-y divide-slate-100">
          {ALL_LOOKUP_KEYS.map((key) => {
            const info = LOOKUP_TABLE_META[key];
            const count = getLookupList(key).length;
            const active = activeKey === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveKey(key)}
                className={`w-full px-4 py-3 text-right flex items-center justify-between transition-colors cursor-pointer ${
                  active ? 'bg-[#0F2942] text-white' : 'hover:bg-slate-50 text-slate-800'
                }`}
              >
                <div className="min-w-0 pl-2">
                  <div className="text-xs font-semibold">{info.labelFa}</div>
                  <div className={`text-[11px] mt-0.5 truncate ${active ? 'text-teal-200' : 'text-slate-400'}`}>
                    {info.description}
                  </div>
                </div>
                <span className={`text-xs font-bold tabular-nums shrink-0 ${active ? 'text-teal-300' : 'text-slate-500'}`}>
                  {toPersianDigits(count)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Base Info Editor */}
      <div className="xl:col-span-8 space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="border-b border-slate-200 pb-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F2942]">{meta.labelFa}</h3>
              <span className="text-xs text-teal-700 font-semibold tabular-nums">
                {toPersianDigits(items.length)} مورد فعال
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">{meta.description}</p>
          </div>

          {canManageLookups ? (
            <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs items-end">
              <div className="sm:col-span-4">
                <label className="block text-slate-600 mb-1">عنوان آیتم *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="عنوان جدید..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-slate-600 mb-1">کد</label>
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="اختیاری"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg mono-num"
                />
              </div>
              {meta.hasSortOrder && (
                <div className="sm:col-span-2">
                  <label className="block text-slate-600 mb-1">ترتیب عددی</label>
                  <input
                    type="number"
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg mono-num"
                  />
                </div>
              )}
              {meta.hasMainGroup && (
                <div className="sm:col-span-3">
                  <label className="block text-slate-600 mb-1">گروه اصلی</label>
                  <select
                    value={mainGroupId}
                    onChange={(e) => setMainGroupId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  >
                    {mainGroups.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {meta.hasIsClosed && (
                <div className="sm:col-span-2 flex items-center h-[36px]">
                  <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isClosed}
                      onChange={(e) => setIsClosed(e.target.checked)}
                      className="rounded border-slate-300 text-teal-600"
                    />
                    <span>وضعیت خاتمه‌یافته</span>
                  </label>
                </div>
              )}
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1 px-3 py-2 bg-[#0D9488] hover:bg-[#0F766E] text-white font-medium rounded-lg cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  افزودن
                </button>
              </div>
            </form>
          ) : (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
              ویرایش اطلاعات پایه صرفاً برای کاربران دارای مجوز مدیریت اطلاعات پایه مجاز است.
            </p>
          )}

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <th className="py-2.5 px-4 text-right">کد</th>
                  <th className="py-2.5 px-4 text-right">عنوان</th>
                  {meta.hasSortOrder && <th className="py-2.5 px-4 text-right">ترتیب</th>}
                  {meta.hasMainGroup && <th className="py-2.5 px-4 text-right">گروه اصلی</th>}
                  {meta.hasIsClosed && <th className="py-2.5 px-4 text-right">توقف شمارش معطلی</th>}
                  {canManageLookups && <th className="py-2.5 px-4 text-right">حذف</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 mono-num text-slate-600">{item.code}</td>
                    <td className="py-2.5 px-4 font-semibold text-[#0F2942]">{item.title}</td>
                    {meta.hasSortOrder && (
                      <td className="py-2.5 px-4 tabular-nums">{toPersianDigits(item.sortOrder)}</td>
                    )}
                    {meta.hasMainGroup && (
                      <td className="py-2.5 px-4 text-slate-600">{getLookupTitle(item.mainGroupId)}</td>
                    )}
                    {meta.hasIsClosed && (
                      <td className="py-2.5 px-4">
                        <button
                          type="button"
                          disabled={!canManageLookups}
                          onClick={() => void saveLookupItem({ ...item, isClosed: !item.isClosed })}
                          className={`text-xs font-semibold ${canManageLookups ? 'cursor-pointer' : 'cursor-default'} ${
                            item.isClosed ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {item.isClosed ? 'بله (توقف شمارش)' : 'خیر (در حال شمارش)'}
                        </button>
                      </td>
                    )}
                    {canManageLookups && (
                      <td className="py-2.5 px-4">
                        <button
                          type="button"
                          onClick={() => void deleteLookupItem(item.id)}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
