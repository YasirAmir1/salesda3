import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Phone,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import firestoreRulesText from '../../firestore.rules?raw';
import { useApp } from '../context/AppContext';
import { FIRESTORE_CONSOLE_URL, isValidUsernameFormat } from '../firebase';
import { Province, User, UserRole } from '../types';
import {
  formatUserMutationError,
  isUserPasswordVisible,
  prepareBulkPasswordUpdates,
  toggleUserPasswordState,
} from '../utils/authLogic';
import { formatNumber, formatWeight } from '../utils/formatters';
import { computeManagerStats } from '../utils/visitLogic';
import { paginateItems } from '../utils/performanceUtils';
import { CatalogRulesBanner } from './CatalogRulesBanner';

export const UsersManagement: React.FC = () => {
  const {
    scopedUsers,
    scopedVisits,
    addUser,
    updateUser,
    deleteUser,
    clearAllVisits,
    currentUser,
    isUserRulesPending,
  } = useApp();
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [selectedManagerForVisits, setSelectedManagerForVisits] = useState<User | null>(null);
  const [visitsModalPage, setVisitsModalPage] = useState(1);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<User | null>(null);
  const [confirmClearVisits, setConfirmClearVisits] = useState(false);
  const [showPasswords, setShowPasswords] = useState(false);
  const [visibleUserPasswords, setVisibleUserPasswords] = useState<Record<string, boolean>>({});

  const isPasswordVisible = (userId: string) =>
    isUserPasswordVisible(userId, visibleUserPasswords, showPasswords);

  const toggleUserPasswordVisibility = (userId: string) => {
    setVisibleUserPasswords((prev) => toggleUserPasswordState(userId, prev, showPasswords));
  };

  const handleToggleAllPasswords = () => {
    const next = !showPasswords;
    setShowPasswords(next);
    setVisibleUserPasswords({});
  };

  // Form state
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('sales_manager');
  const [province, setProvince] = useState<Province>(
    currentUser && currentUser.province !== 'all'
      ? (currentUser.province as Province)
      : 'تكريت'
  );
  const [teamOrRoute, setTeamOrRoute] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formNeedsRules, setFormNeedsRules] = useState(false);
  const [copiedModalRules, setCopiedModalRules] = useState(false);
  const [showEditCurrentPw, setShowEditCurrentPw] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSuccessNotice, setSaveSuccessNotice] = useState<string | null>(null);

  // Bulk manager password editor state
  const [isBulkPasswordModalOpen, setIsBulkPasswordModalOpen] = useState(false);
  const [bulkDrafts, setBulkDrafts] = useState<Record<string, string>>({});
  const [bulkVisibleInputs, setBulkVisibleInputs] = useState<Record<string, boolean>>({});
  const [bulkShowCurrent, setBulkShowCurrent] = useState<Record<string, boolean>>({});
  const [bulkRowErrors, setBulkRowErrors] = useState<Record<string, string>>({});
  const [bulkRowSuccess, setBulkRowSuccess] = useState<Record<string, boolean>>({});
  const [bulkGlobalError, setBulkGlobalError] = useState<string | null>(null);
  const [bulkNeedsRules, setBulkNeedsRules] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);

  if (!currentUser) return null;

  const isSuperAdmin = currentUser.role === 'super_admin';
  const isSdaManager = currentUser.role === 'sda_manager';

  // Provinces visible to the current role
  const visibleProvinces: Province[] = useMemo(() => {
    if (isSuperAdmin || isSdaManager) {
      return ['تكريت', 'الأنبار', 'ديالى'];
    }
    if (currentUser.province !== 'all') {
      return [currentUser.province as Province];
    }
    return [];
  }, [isSuperAdmin, isSdaManager, currentUser.province]);

  // Displayed accounts sorted cleanly by role
  const displayedUsers = useMemo(() => {
    const rank: Record<UserRole, number> = {
      super_admin: 0,
      sda_manager: 1,
      sales_manager: 2,
    };
    return [...scopedUsers].sort((a, b) => {
      if (rank[a.role] !== rank[b.role]) return rank[a.role] - rank[b.role];
      return a.name.localeCompare(b.name, 'ar');
    });
  }, [scopedUsers]);

  const openAddModal = () => {
    setName('');
    setUsername('');
    setPassword('');
    setShowPassword(false);
    setShowEditCurrentPw(false);
    setPhone('');
    setRole('sales_manager');
    setProvince(currentUser.province !== 'all' ? (currentUser.province as Province) : 'تكريت');
    setTeamOrRoute('');
    setFormError(null);
    setFormNeedsRules(false);
    setEditingUser(null);
    setIsAddModalOpen(true);
  };

  const openEditModal = (u: User) => {
    setEditingUser(u);
    setName(u.name);
    setUsername(u.username);
    setPassword('');
    setShowPassword(false);
    setShowEditCurrentPw(false);
    setPhone(u.phone);
    setRole(u.role);
    setProvince(u.province === 'all' ? 'تكريت' : u.province);
    setTeamOrRoute(u.teamOrRoute || '');
    setFormError(null);
    setFormNeedsRules(false);
    setIsAddModalOpen(true);
  };

  const openBulkPasswordModal = () => {
    setBulkDrafts({});
    setBulkVisibleInputs({});
    setBulkShowCurrent({});
    setBulkRowErrors({});
    setBulkRowSuccess({});
    setBulkGlobalError(null);
    setBulkNeedsRules(false);
    setIsBulkPasswordModalOpen(true);
  };

  const handleCopyModalRules = async () => {
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(firestoreRulesText);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = firestoreRulesText;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopiedModalRules(true);
      setTimeout(() => setCopiedModalRules(false), 2500);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormNeedsRules(false);

    if (!name.trim()) {
      setFormError('يرجى إدخال الاسم الكامل');
      return;
    }

    const cleanUsername = username.trim().toLowerCase();
    if (!isValidUsernameFormat(cleanUsername)) {
      setFormError('اسم المستخدم يجب أن يكون 3 أحرف على الأقل بالأحرف الإنجليزية والأرقام فقط (مثال: omar.diyala)');
      return;
    }

    const trimmedPw = password.trim();
    if (!editingUser && trimmedPw.length < 6) {
      setFormError('كلمة المرور مطلوبة ويجب أن تكون 6 أحرف أو أرقام على الأقل');
      return;
    }
    if (editingUser && trimmedPw && trimmedPw.length < 6) {
      setFormError('كلمة المرور الجديدة يجب أن تكون 6 أحرف أو أرقام على الأقل');
      return;
    }
    if (
      editingUser &&
      editingUser.id !== currentUser.id &&
      cleanUsername !== editingUser.username.trim().toLowerCase() &&
      trimmedPw.length < 6
    ) {
      setFormError('عند تغيير اسم المستخدم يرجى إدخال كلمة المرور الجديدة للموظف (6 أحرف فأكثر)');
      return;
    }

    setSaving(true);
    try {
      const resolvedProvince: Province | 'all' =
        role === 'super_admin' || role === 'sda_manager' ? 'all' : province;

      const result = editingUser
        ? await updateUser({
            ...editingUser,
            name: name.trim(),
            username: cleanUsername,
            email: editingUser.email,
            phone: phone.trim(),
            role,
            province: resolvedProvince,
            teamOrRoute: teamOrRoute.trim(),
            active: true,
            password: trimmedPw || undefined,
          })
        : await addUser({
            name: name.trim(),
            username: cleanUsername,
            email: '',
            phone: phone.trim() || '07800000000',
            role,
            province: resolvedProvince,
            teamOrRoute: teamOrRoute.trim(),
            active: true,
            password: trimmedPw,
          });

      if (!result.ok) {
        setFormError(result.error || 'تعذر حفظ الحساب');
        if (result.code === 'permission-denied') {
          setFormNeedsRules(true);
        }
        return;
      }
      setIsAddModalOpen(false);
      setSaveSuccessNotice(
        trimmedPw
          ? `تم حفظ بيانات (${name.trim()}) وتحديث الرمز السري ومزامنته مع قاعدة البيانات — يمكن تسجيل الدخول الآن بالرمز الجديد.`
          : `تم حفظ تعديلات حساب (${name.trim()}) ومزامنتها بنجاح.`
      );
    } catch (err) {
      const msg = formatUserMutationError(err);
      setFormError(msg);
      if (msg.includes('قواعد الحماية')) {
        setFormNeedsRules(true);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBulkPasswords = async (e: React.FormEvent) => {
    e.preventDefault();
    setBulkGlobalError(null);
    setBulkNeedsRules(false);
    setBulkRowSuccess({});

    const { valid, errors } = prepareBulkPasswordUpdates(bulkDrafts, displayedUsers);
    setBulkRowErrors(errors);

    if (Object.keys(errors).length > 0) {
      setBulkGlobalError('يرجى تصحيح كلمات المرور المميزة باللون الأحمر (6 أحرف أو أرقام على الأقل).');
      return;
    }

    if (valid.length === 0) {
      setBulkGlobalError('يرجى إدخال رمز سري جديد لحساب واحد على الأقل قبل الحفظ.');
      return;
    }

    setBulkSaving(true);
    let succeededCount = 0;
    const failedErrors: Record<string, string> = {};
    const succeededMap: Record<string, boolean> = {};
    const remainingDrafts = { ...bulkDrafts };

    try {
      for (const item of valid) {
        const target = displayedUsers.find((u) => u.id === item.userId);
        if (!target) continue;
        try {
          const res = await updateUser({
            ...target,
            password: item.password,
          });
          if (res.ok) {
            succeededCount += 1;
            succeededMap[item.userId] = true;
            delete remainingDrafts[item.userId];
          } else {
            failedErrors[item.userId] = res.error || 'تعذر تحديث كلمة المرور';
            if (res.code === 'permission-denied') {
              setBulkNeedsRules(true);
            }
          }
        } catch (err) {
          const msg = formatUserMutationError(err);
          failedErrors[item.userId] = msg;
          if (msg.includes('قواعد الحماية')) {
            setBulkNeedsRules(true);
          }
        }
      }

      setBulkDrafts(remainingDrafts);
      setBulkRowSuccess(succeededMap);
      setBulkRowErrors(failedErrors);

      if (Object.keys(failedErrors).length === 0 && succeededCount > 0) {
        setIsBulkPasswordModalOpen(false);
        setSaveSuccessNotice(
          `تم تحديث ومزامنة الرموز السرية لـ ${formatNumber(succeededCount, 0)} حساب بنجاح — يمكن للمدراء الآن تسجيل الدخول بالرموز الجديدة.`
        );
      } else if (succeededCount > 0) {
        setBulkGlobalError(
          `تم تحديث ${formatNumber(succeededCount, 0)} حساب بنجاح، وتعذر تحديث ${formatNumber(
            Object.keys(failedErrors).length,
            0
          )} حساب. راجع التفاصيل أدناه.`
        );
      } else {
        setBulkGlobalError('تعذر تحديث الرموز السرية. يرجى مراجعة الخطأ الظاهر أدناه.');
      }
    } finally {
      setBulkSaving(false);
    }
  };

  const selectedManagerStats = useMemo(() => {
    if (!selectedManagerForVisits) return null;
    return computeManagerStats(selectedManagerForVisits.id, scopedVisits);
  }, [selectedManagerForVisits, scopedVisits]);

  const paginatedManagerVisits = useMemo(
    () => paginateItems(selectedManagerStats?.visits || [], visitsModalPage, 10),
    [selectedManagerStats, visitsModalPage]
  );

  const getRoleBadge = (r: UserRole) => {
    if (r === 'super_admin') {
      return {
        label: 'مدير التطبيق (الأدمن)',
        cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
      };
    }
    if (r === 'sda_manager') {
      return {
        label: 'مدير مبيعات SDA',
        cls: 'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800',
      };
    }
    return {
      label: 'مدير مبيعات الفرع',
      cls: 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
    };
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {isSuperAdmin && isUserRulesPending && <CatalogRulesBanner mode="users" />}
      {saveSuccessNotice && (
        <div
          role="status"
          className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{saveSuccessNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveSuccessNotice(null)}
            aria-label="إغلاق إشعار النجاح"
            className="p-1 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {/* Header section */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4 transition-colors">
        <div>
          <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>
              {isSuperAdmin
                ? 'إدارة حسابات المنطقة ومدراء المبيعات'
                : isSdaManager
                ? 'متابعة مدراء مبيعات الأفرع في منطقة SDA'
                : `حسابي وزياراتي — فرع ${currentUser.province}`}
            </span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 hidden sm:block">
            {isSuperAdmin
              ? 'صلاحية مدير التطبيق لإدارة أسماء المستخدمين وكلمات المرور وصلاحيات الأفرع في تكريت والأنبار وديالى'
              : isSdaManager
              ? 'متابعة أداء وتقارير كافة مدراء مبيعات الأفرع (عمر عبدالرحمن، محمد ذياب، محمد مخلف)'
              : `عرض معلومات وزيارات وتقارير فرع محافظة ${currentUser.province} الخاصة بك فقط`}
          </p>
        </div>

        {isSuperAdmin && (
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setConfirmClearVisits(true)}
              className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-950/80 border border-rose-200 dark:border-rose-800 rounded-xl transition-colors shrink-0 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>مسح الزيارات الافتراضية</span>
            </button>
            <button
              type="button"
              onClick={openBulkPasswordModal}
              className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/80 border border-amber-200 dark:border-amber-800 rounded-xl transition-colors shrink-0 cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>تغيير الرموز السرية للمدراء</span>
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors shrink-0 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>إضافة حساب / مدير جديد</span>
            </button>
          </div>
        )}
      </div>

      {/* Provincial summaries */}
      <div
        className={`grid grid-cols-1 ${
          visibleProvinces.length === 1 ? 'md:grid-cols-1' : 'md:grid-cols-3'
        } gap-3 sm:gap-4`}
      >
        {visibleProvinces.map((prov) => {
          const provManagers = scopedUsers.filter(
            (u) => u.province === prov && u.role === 'sales_manager'
          );
          const mgr = provManagers[0];
          const provVisits = scopedVisits.filter((v) => v.province === prov);
          const provWeightKg = provVisits.reduce((sum, v) => sum + v.totalWeightKg, 0);

          return (
            <div
              key={prov}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xs space-y-3 transition-colors"
            >
              <div className="flex items-center justify-between pb-2.5 sm:pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <h3 className="font-black text-slate-900 dark:text-white text-sm">فرع محافظة {prov}</h3>
                </div>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-800 tabular-nums">
                  {formatNumber(provManagers.length, 0)} مدير فرع
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-400 dark:text-slate-500 block text-[11px]">مدير مبيعات الفرع:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {mgr ? mgr.name : 'لم يُعيّن بعد'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500 block text-[11px]">زيارات الفرع:</span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {formatNumber(provVisits.length, 0)} زيارة
                  </span>
                </div>
                <div className="col-span-2 pt-1 border-t border-slate-50 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">إجمالي الوزن المجرد:</span>
                  <span className="font-black text-indigo-900 dark:text-indigo-300 tabular-nums">
                    {formatWeight(provWeightKg).text}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Accounts & Managers List (Mobile Cards + Desktop Table) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden transition-colors">
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="font-bold text-sm text-slate-900 dark:text-white">
            {isSuperAdmin
              ? 'قائمة حسابات الإدارة ومدراء المبيعات'
              : isSdaManager
              ? 'قائمة مدراء مبيعات الأفرع ونشاطهم'
              : `بيانات حسابي — ${currentUser.name}`}
          </h3>
          <div className="flex items-center gap-3">
            {isSuperAdmin && (
              <button
                type="button"
                onClick={handleToggleAllPasswords}
                className="px-3 py-1.5 text-xs font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-xl hover:bg-indigo-100 dark:hover:bg-indigo-900/80 transition-colors cursor-pointer flex items-center gap-1.5"
              >
                {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showPasswords ? 'إخفاء الأرقام السرية' : 'إظهار الأرقام السرية'}</span>
              </button>
            )}
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
              إجمالي {formatNumber(displayedUsers.length, 0)}
            </span>
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
          {displayedUsers.map((u) => {
            const badge = getRoleBadge(u.role);

            return (
              <div key={u.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                        u.role === 'super_admin'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                          : u.role === 'sda_manager'
                          ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300'
                          : 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300'
                      }`}
                    >
                      {u.name.slice(0, 2)}
                    </div>
                    <div className="min-w-0">
                      <div className="font-black text-sm text-slate-900 dark:text-white truncate">{u.name}</div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span
                          dir="ltr"
                          className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                        >
                          {u.username}
                        </span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    نشط
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                  <div>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 block">النطاق / المحافظة</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {u.province === 'all' ? 'كافة المحافظات (SDA)' : u.province}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 block">الهاتف</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300 tabular-nums" dir="ltr">
                      {u.phone || '—'}
                    </span>
                  </div>
                  {isSuperAdmin && (
                    <div className="col-span-2 pt-1 border-t border-slate-200/70 dark:border-slate-700 flex items-center justify-between">
                      <span className="text-[11px] text-amber-700 dark:text-amber-400 font-bold">الرقم السري:</span>
                      <div className="flex items-center gap-1.5" dir="ltr">
                        <span className="font-mono font-black text-xs text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800 select-all" dir="ltr">
                          {isPasswordVisible(u.id) ? (u.password || '123456') : '••••••••'}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleUserPasswordVisibility(u.id)}
                          aria-label={isPasswordVisible(u.id) ? `إخفاء الرقم السري لحساب ${u.name}` : `إظهار الرقم السري لحساب ${u.name}`}
                          title={isPasswordVisible(u.id) ? 'إخفاء الرقم السري' : 'إظهار الرقم السري'}
                          className="min-w-[32px] min-h-[32px] flex items-center justify-center text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                        >
                          {isPasswordVisible(u.id) ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                  <div className="col-span-2 pt-1.5 border-t border-slate-200/70 dark:border-slate-700 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold">الوصف الإداري:</span>
                    <span className="text-slate-700 dark:text-slate-300 text-[11px] truncate">
                      {u.teamOrRoute || 'إدارة مبيعات القطاع'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {u.role === 'sales_manager' && (
                    <button
                      type="button"
                      onClick={() => {
                        setVisitsModalPage(1);
                        setSelectedManagerForVisits(u);
                      }}
                      className="flex-1 min-h-[42px] text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 font-bold text-xs px-3 rounded-xl transition-colors cursor-pointer"
                    >
                      عرض الزيارات
                    </button>
                  )}
                  {isSuperAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditModal(u)}
                        className="flex-1 min-h-[42px] text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-950/90 border border-indigo-200 dark:border-indigo-800 font-bold text-xs px-3 rounded-xl transition-colors cursor-pointer"
                      >
                        تعديل الحساب / كلمة المرور
                      </button>
                      {u.id !== currentUser.id && u.role !== 'super_admin' && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUser(u)}
                          aria-label={`حذف حساب ${u.name}`}
                          className="min-w-[42px] min-h-[42px] flex items-center justify-center text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-950/90 border border-rose-200 dark:border-rose-800 rounded-xl transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800 font-semibold">
              <tr>
                <th className="py-3 px-4">الاسم</th>
                <th className="py-3 px-4">اسم المستخدم للدخول</th>
                {isSuperAdmin && <th className="py-3 px-4">الرقم السري</th>}
                <th className="py-3 px-4">الدور</th>
                <th className="py-3 px-4">النطاق / المحافظة</th>
                <th className="py-3 px-4">الوصف الإداري</th>
                <th className="py-3 px-4">معلومات الاتصال</th>
                <th className="py-3 px-4">الحالة</th>
                <th className="py-3 px-4 text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
              {displayedUsers.map((u) => {
                const badge = getRoleBadge(u.role);

                return (
                  <tr key={u.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 ${
                            u.role === 'super_admin'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                              : u.role === 'sda_manager'
                              ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300'
                              : 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300'
                          }`}
                        >
                          {u.name.slice(0, 2)}
                        </div>
                        <span className="font-bold text-slate-900 dark:text-white">{u.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        dir="ltr"
                        className="inline-block font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                      >
                        {u.username}
                      </span>
                    </td>
                    {isSuperAdmin && (
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5" dir="ltr">
                          <span
                            dir="ltr"
                            className="inline-block font-mono text-[11px] font-black px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 select-all"
                          >
                            {isPasswordVisible(u.id) ? (u.password || '123456') : '••••••••'}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleUserPasswordVisibility(u.id)}
                            aria-label={isPasswordVisible(u.id) ? `إخفاء الرقم السري لحساب ${u.name}` : `إظهار الرقم السري لحساب ${u.name}`}
                            title={isPasswordVisible(u.id) ? 'إخفاء الرقم السري' : 'إظهار الرقم السري'}
                            className="p-1 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            {isPasswordVisible(u.id) ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                    )}
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold border ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {u.province === 'all' ? (
                        <span className="text-slate-600 dark:text-slate-300 font-semibold">كافة المحافظات (SDA)</span>
                      ) : (
                        <span className="font-semibold text-slate-900 dark:text-white">{u.province}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                      <div className="flex items-center gap-1.5">
                        <Briefcase className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                        <span>{u.teamOrRoute || 'إدارة مبيعات القطاع'}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="space-y-0.5 text-[11px]">
                        <div className="flex items-center gap-1 text-slate-600 dark:text-slate-400">
                          <Phone className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                          <span className="tabular-nums" dir="ltr">
                            {u.phone || '—'}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 text-[11px] font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        نشط
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {u.role === 'sales_manager' && (
                          <button
                            type="button"
                            onClick={() => {
                              setVisitsModalPage(1);
                              setSelectedManagerForVisits(u);
                            }}
                            className="text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white font-semibold text-[11px] px-2 py-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            الزيارات
                          </button>
                        )}
                        {isSuperAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 font-bold text-[11px] px-2 py-1 rounded hover:bg-indigo-50 dark:hover:bg-indigo-950/60 transition-colors cursor-pointer"
                            >
                              تعديل / كلمة المرور
                            </button>
                            {u.id !== currentUser.id && u.role !== 'super_admin' && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUser(u)}
                                aria-label={`حذف حساب ${u.name}`}
                                className="text-red-500 dark:text-rose-400 hover:text-red-700 dark:hover:text-rose-300 p-1 rounded hover:bg-red-50 dark:hover:bg-rose-950/60 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manager Visits Detail Modal */}
      {selectedManagerForVisits && selectedManagerStats && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-3xl max-h-[90dvh] flex flex-col text-right overflow-hidden min-w-0">
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-start sm:items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-800/60 min-w-0">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-400 flex items-center gap-1.5">
                  <ClipboardList className="w-3.5 h-3.5 shrink-0" />
                  <span>سجل زيارات وجرد مدير المبيعات</span>
                </div>
                <h3 className="font-black text-base text-slate-900 dark:text-white mt-0.5 break-words">
                  {selectedManagerForVisits.name} ·{' '}
                  {selectedManagerForVisits.province === 'all'
                    ? 'كافة المحافظات'
                    : `محافظة ${selectedManagerForVisits.province}`}
                </h3>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span dir="ltr">@{selectedManagerForVisits.username}</span>
                  <span>·</span>
                  <span dir="ltr">الهاتف: {selectedManagerForVisits.phone}</span>
                  <span>·</span>
                  <span>المسؤولية: {selectedManagerForVisits.teamOrRoute || 'إدارة المبيعات'}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedManagerForVisits(null)}
                aria-label="إغلاق نافذة زيارات مدير المبيعات"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 min-w-0">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                  <div className="text-slate-500 dark:text-slate-400 text-[11px]">عدد الزيارات المنفذة</div>
                  <div className="text-lg font-black text-slate-900 dark:text-white tabular-nums">
                    {formatNumber(selectedManagerStats.visitsCount, 0)} زيارة
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                  <div className="text-slate-500 dark:text-slate-400 text-[11px]">المحلات المزارة</div>
                  <div className="text-lg font-black text-slate-900 dark:text-white tabular-nums">
                    {formatNumber(selectedManagerStats.uniqueShopsCount, 0)} محل
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800">
                  <div className="text-indigo-700 dark:text-indigo-300 text-[11px] font-bold">إجمالي الوزن المجرد</div>
                  <div className="text-lg font-black text-indigo-950 dark:text-indigo-200 tabular-nums">
                    {formatWeight(selectedManagerStats.totalWeightKg).text}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800">
                  <div className="text-rose-700 dark:text-rose-300 text-[11px] font-bold">أصناف غير متوفرة</div>
                  <div className="text-lg font-black text-rose-900 dark:text-rose-200 tabular-nums">
                    {formatNumber(selectedManagerStats.unavailableItemsCount, 0)} صنف
                  </div>
                </div>
              </div>

              {paginatedManagerVisits.items.length > 0 ? (
                <>
                  {/* Mobile cards inside modal */}
                  <div className="md:hidden space-y-2.5 tabular-nums">
                    {paginatedManagerVisits.items.map((v) => (
                      <div key={v.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-black text-xs text-slate-900 dark:text-white">{v.customerName}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{v.date} · {v.storeType}</div>
                          </div>
                          <div className="font-black text-xs text-indigo-800 dark:text-indigo-300">
                            {formatWeight(v.totalWeightKg).text}
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-indigo-700 dark:text-indigo-400 font-bold">
                            متوفر: {formatNumber(v.items.length, 0)} ({formatNumber(v.totalItemsCount, 0)})
                          </span>
                          <span className="text-rose-700 dark:text-rose-400 font-bold">
                            ناقص: {formatNumber(v.unavailableItems?.length || 0, 0)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            const { exportSingleVisitToExcel } = await import('../utils/exportHelpers');
                            await exportSingleVisitToExcel(v);
                          }}
                          className="w-full min-h-[40px] bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <FileSpreadsheet className="w-4 h-4" />
                          <span>تنزيل ملف Excel للزيارة</span>
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Desktop table inside modal */}
                  <div className="hidden md:block border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                        <tr>
                          <th className="py-2.5 px-3 font-bold">تاريخ الزيارة</th>
                          <th className="py-2.5 px-3 font-bold">اسم المحل / الزبون</th>
                          <th className="py-2.5 px-3 font-bold">النوع</th>
                          <th className="py-2.5 px-3 font-bold text-center">الأصناف المتوفرة</th>
                          <th className="py-2.5 px-3 font-bold text-center">غير المتوفرة</th>
                          <th className="py-2.5 px-3 font-bold text-center">إجمالي الوزن</th>
                          <th className="py-2.5 px-3 font-bold text-center">ملف Excel</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {paginatedManagerVisits.items.map((v) => (
                          <tr key={v.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                            <td className="py-2.5 px-3 whitespace-nowrap font-bold text-slate-900 dark:text-white tabular-nums">
                              {v.date}
                            </td>
                            <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">{v.customerName}</td>
                            <td className="py-2.5 px-3">
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                {v.storeType}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-center font-semibold text-indigo-700 dark:text-indigo-400 tabular-nums">
                              {formatNumber(v.items.length, 0)} صنف ({formatNumber(v.totalItemsCount, 0)})
                            </td>
                            <td className="py-2.5 px-3 text-center font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
                              {formatNumber(v.unavailableItems?.length || 0, 0)} صنف
                            </td>
                            <td className="py-2.5 px-3 text-center font-black text-slate-900 dark:text-white tabular-nums">
                              {formatWeight(v.totalWeightKg).text}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <button
                                type="button"
                                onClick={async () => {
                                  const { exportSingleVisitToExcel } = await import('../utils/exportHelpers');
                                  await exportSingleVisitToExcel(v);
                                }}
                                aria-label={`تنزيل إكسل لزيارة ${v.customerName}`}
                                className="p-1.5 text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 rounded-lg transition-colors cursor-pointer"
                              >
                                <FileSpreadsheet className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {paginatedManagerVisits.totalPages > 1 && (
                    <div className="flex items-center justify-between gap-2 pt-2 text-xs">
                      <span className="font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                        الصفحة {formatNumber(paginatedManagerVisits.currentPage, 0)} من {formatNumber(paginatedManagerVisits.totalPages, 0)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={!paginatedManagerVisits.hasPrev}
                          onClick={() => setVisitsModalPage((p) => Math.max(1, p - 1))}
                          className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold disabled:opacity-40 cursor-pointer"
                        >
                          السابق
                        </button>
                        <button
                          type="button"
                          disabled={!paginatedManagerVisits.hasNext}
                          onClick={() => setVisitsModalPage((p) => Math.min(paginatedManagerVisits.totalPages, p + 1))}
                          className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold disabled:opacity-40 cursor-pointer"
                        >
                          التالي
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="py-8 text-center text-xs text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
                  لا توجد زيارات مسجلة لمدير المبيعات هذا حتى الآن
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/50 flex flex-wrap items-center justify-between gap-2">
              {selectedManagerStats.visits.length > 0 ? (
                <button
                  type="button"
                  onClick={async () => {
                    const { exportVisitsToExcel } = await import('../utils/exportHelpers');
                    await exportVisitsToExcel(
                      selectedManagerStats.visits,
                      `زيارات_المدير_${selectedManagerForVisits.name}`
                    );
                  }}
                  className="min-h-[44px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>تصدير كافة زيارات مدير المبيعات إلى Excel</span>
                </button>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={() => setSelectedManagerForVisits(null)}
                className="min-h-[44px] px-4 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 rounded-xl text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Account Modal */}
      {confirmDeleteUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 max-w-sm w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 text-right space-y-4">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">تأكيد حذف الحساب</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              هل أنت متأكد من حذف حساب <strong>{confirmDeleteUser.name}</strong>؟ لن يتمكن من تسجيل الدخول بعد الحذف.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteUser(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteUser(confirmDeleteUser.id);
                  setConfirmDeleteUser(null);
                }}
                className="min-h-[44px] px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer"
              >
                حذف الحساب
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Clear Visits Modal */}
      {confirmClearVisits && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 max-w-sm w-full p-5 sm:p-6 text-right space-y-4">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">تأكيد مسح الزيارات الافتراضية</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              هل أنت متأكد من مسح جميع الزيارات الافتراضية والمسجلة الحالية من النظام نهائياً؟
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmClearVisits(false)}
                className="min-h-[44px] px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={async () => {
                  await clearAllVisits();
                  setConfirmClearVisits(false);
                }}
                className="min-h-[44px] px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer"
              >
                مسح كافة الزيارات
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Modal (Super Admin Only) */}
      {isAddModalOpen && isSuperAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-5 sm:p-6 text-right max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                {editingUser ? 'تعديل الحساب وكلمة المرور' : 'إضافة حساب / مدير جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                aria-label="إغلاق نافذة الحساب"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">الاسم الكامل</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: عمر عبدالرحمن"
                  className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm sm:text-xs text-slate-900 dark:text-white focus:ring-1 focus:ring-indigo-500 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">اسم المستخدم *</label>
                  <input
                    type="text"
                    required
                    disabled={editingUser?.id === currentUser.id}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="omar.diyala"
                    dir="ltr"
                    className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm sm:text-xs text-slate-900 dark:text-white font-mono focus:ring-1 focus:ring-indigo-500 focus:outline-hidden disabled:bg-slate-100 dark:disabled:bg-slate-800/50"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                    <KeyRound className="w-3 h-3 text-slate-400" />
                    <span>{editingUser ? 'كلمة مرور جديدة (اختياري)' : 'كلمة المرور *'}</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required={!editingUser}
                      minLength={editingUser ? undefined : 6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={editingUser ? 'اتركه فارغاً للإبقاء' : '6 أحرف فأكثر'}
                      dir="ltr"
                      className="w-full min-h-[44px] px-3 pl-9 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm sm:text-xs text-slate-900 dark:text-white font-mono focus:ring-1 focus:ring-indigo-500 focus:outline-hidden"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                      className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {editingUser && (
                <div className="px-3 py-2 rounded-xl bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-amber-900 dark:text-amber-300">الرمز السري الحالي المحفوظ:</span>
                  <div className="flex items-center gap-1.5" dir="ltr">
                    <span className="font-mono font-black text-amber-950 dark:text-amber-100 select-all">
                      {showEditCurrentPw ? (editingUser.password || '123456') : '••••••••'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowEditCurrentPw((prev) => !prev)}
                      aria-label={showEditCurrentPw ? 'إخفاء الرمز الحالي' : 'إظهار الرمز الحالي'}
                      className="p-1 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 rounded-md cursor-pointer"
                    >
                      {showEditCurrentPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">الدور والصلاحية</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  disabled={editingUser?.id === currentUser.id}
                  className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm sm:text-xs text-slate-900 dark:text-white focus:ring-1 focus:ring-indigo-500 focus:outline-hidden disabled:bg-slate-100 dark:disabled:bg-slate-800/50"
                >
                  <option value="sales_manager">مدير مبيعات الفرع</option>
                  <option value="sda_manager">مدير مبيعات SDA (متابعة جميع الأفرع)</option>
                  <option value="super_admin">مدير التطبيق (الأدمن)</option>
                </select>
              </div>

              {role === 'sales_manager' && (
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    المحافظة التابع لها
                  </label>
                  <select
                    value={province}
                    onChange={(e) => setProvince(e.target.value as Province)}
                    className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm sm:text-xs text-slate-900 dark:text-white focus:ring-1 focus:ring-indigo-500 focus:outline-hidden"
                  >
                    <option value="ديالى">ديالى</option>
                    <option value="تكريت">تكريت</option>
                    <option value="الأنبار">الأنبار</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  الوصف الإداري / نطاق القطاع
                </label>
                <input
                  type="text"
                  value={teamOrRoute}
                  onChange={(e) => setTeamOrRoute(e.target.value)}
                  placeholder="مثال: مدير مبيعات فرع تكريت"
                  className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm sm:text-xs text-slate-900 dark:text-white focus:ring-1 focus:ring-indigo-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">رقم الهاتف</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0780..."
                  className="w-full min-h-[44px] px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm sm:text-xs text-slate-900 dark:text-white focus:ring-1 focus:ring-indigo-500 focus:outline-hidden"
                  dir="ltr"
                />
              </div>

              {formError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold space-y-2"
                >
                  <div className="flex items-start gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                  {formNeedsRules && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleCopyModalRules}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        {copiedModalRules ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedModalRules ? 'تم نسخ القواعد!' : 'نسخ قواعد الحماية (Rules)'}</span>
                      </button>
                      <a
                        href={FIRESTORE_CONSOLE_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-700 text-[11px] font-bold flex items-center gap-1 hover:bg-rose-100 dark:hover:bg-rose-900/40"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>فتح قواعد Firestore</span>
                      </a>
                    </div>
                  )}
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  {saving ? 'جاري الحفظ...' : 'حفظ الحساب'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Manager Password Management Modal (Super Admin Only) */}
      {isBulkPasswordModalOpen && isSuperAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-2xl w-full max-h-[90dvh] flex flex-col text-right overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-2 bg-slate-50/70 dark:bg-slate-800/60">
              <div>
                <h3 className="font-black text-base text-slate-900 dark:text-white flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>تعديل ومزامنة الرموز السرية لجميع المدراء</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  أدخل الرمز السري الجديد (6 أحرف أو أرقام فأكثر) لأي مدير أو للجميع، ثم اضغط حفظ ليتم تحديثه ومزامنته مباشرة لتسجيل الدخول.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsBulkPasswordModalOpen(false)}
                aria-label="إغلاق نافذة الرموز السرية للمدراء"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBulkPasswords} className="flex flex-col flex-1 min-h-0">
              <div className="p-4 sm:p-5 overflow-y-auto space-y-3 text-xs">
                {displayedUsers.map((u) => {
                  const badge = getRoleBadge(u.role);
                  const draftVal = bulkDrafts[u.id] || '';
                  const isInputVisible = Boolean(bulkVisibleInputs[u.id]);
                  const isCurrentVisible = Boolean(bulkShowCurrent[u.id]);
                  const rowError = bulkRowErrors[u.id];
                  const rowOk = Boolean(bulkRowSuccess[u.id]);

                  return (
                    <div
                      key={u.id}
                      className={`p-3 rounded-xl border transition-colors space-y-2 ${
                        rowError
                          ? 'bg-rose-50/60 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
                          : rowOk
                          ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                          : 'bg-slate-50/70 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-black text-slate-900 dark:text-white text-xs">{u.name}</span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${badge.cls}`}>
                              {badge.label}
                            </span>
                            {u.province !== 'all' && (
                              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                                ({u.province})
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span dir="ltr" className="font-mono font-bold text-indigo-700 dark:text-indigo-400">
                              {u.username}
                            </span>
                            <span className="text-slate-300 dark:text-slate-600">·</span>
                            <div className="flex items-center gap-1" dir="ltr">
                              <span className="text-[10px] text-slate-500 dark:text-slate-400" dir="rtl">
                                الحالي:
                              </span>
                              <span className="font-mono font-bold text-amber-800 dark:text-amber-300 select-all">
                                {isCurrentVisible ? (u.password || '123456') : '••••••'}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setBulkShowCurrent((prev) => ({ ...prev, [u.id]: !isCurrentVisible }))
                                }
                                aria-label={isCurrentVisible ? `إخفاء الرمز الحالي لـ ${u.name}` : `إظهار الرمز الحالي لـ ${u.name}`}
                                className="p-0.5 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 cursor-pointer"
                              >
                                {isCurrentVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="relative w-full sm:w-56 shrink-0">
                          <input
                            type={isInputVisible ? 'text' : 'password'}
                            value={draftVal}
                            onChange={(e) => {
                              const val = e.target.value;
                              setBulkDrafts((prev) => ({ ...prev, [u.id]: val }));
                              if (bulkRowErrors[u.id]) {
                                setBulkRowErrors((prev) => {
                                  const next = { ...prev };
                                  delete next[u.id];
                                  return next;
                                });
                              }
                            }}
                            placeholder="رمز سري جديد (6 أحرف+)"
                            aria-label={`رمز سري جديد لحساب ${u.name}`}
                            dir="ltr"
                            className="w-full min-h-[40px] px-3 pl-9 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-900 dark:text-white placeholder:font-sans placeholder:text-right placeholder:[direction:rtl] focus:ring-1 focus:ring-indigo-500 focus:outline-hidden"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setBulkVisibleInputs((prev) => ({ ...prev, [u.id]: !isInputVisible }))
                            }
                            aria-label={isInputVisible ? `إخفاء الإدخال لـ ${u.name}` : `إظهار الإدخال لـ ${u.name}`}
                            className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1 cursor-pointer"
                          >
                            {isInputVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {rowError && (
                        <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{rowError}</span>
                        </div>
                      )}
                      {rowOk && (
                        <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>تم التحديث والمزامنة بنجاح — جاهز لتسجيل الدخول بالرمز الجديد</span>
                        </div>
                      )}
                    </div>
                  );
                })}

                {bulkGlobalError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold space-y-2"
                  >
                    <div className="flex items-start gap-1.5">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{bulkGlobalError}</span>
                    </div>
                    {bulkNeedsRules && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={handleCopyModalRules}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          {copiedModalRules ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedModalRules ? 'تم نسخ القواعد!' : 'نسخ قواعد الحماية (Rules)'}</span>
                        </button>
                        <a
                          href={FIRESTORE_CONSOLE_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-700 text-[11px] font-bold flex items-center gap-1 hover:bg-rose-100 dark:hover:bg-rose-900/40"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>فتح قواعد Firestore</span>
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/50 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  الحقول الفارغة تبقى بكلمات مرورها الحالية دون تغيير.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsBulkPasswordModalOpen(false)}
                    className="min-h-[42px] px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={bulkSaving}
                    className="min-h-[42px] px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{bulkSaving ? 'جاري الحفظ والمزامنة...' : 'حفظ ومزامنة الرموز السرية'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
