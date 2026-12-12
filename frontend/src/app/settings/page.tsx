"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, getStoredUser } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import {
  Settings,
  Save,
  ShieldAlert,
  Award,
  FileCode,
  CheckCircle2,
  AlertCircle,
  User,
  KeyRound,
  Lock,
  Phone,
  Mail,
  ShieldCheck,
  Eye,
  EyeOff,
  Clock,
  Cpu,
  Zap,
  Trash2,
} from "lucide-react";

export default function SettingsPage() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab");
  const [activeTab, setActiveTab] = useState<"account" | "system" | "ai">(
    initialTab === "ai" || initialTab === "system" ? initialTab : "account"
  );

  useEffect(() => {
    const t = searchParams.get("tab");
    if (t === "ai" || t === "system" || t === "account") {
      setActiveTab(t);
    }
  }, [searchParams]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // AI Engine & LLM Provider State
  const [aiPresets, setAiPresets] = useState<Record<string, any>>({});
  const [aiProvider, setAiProvider] = useState("gemini");
  const [aiModel, setAiModel] = useState("gemini-3.5-flash");
  const [aiApiKeyInput, setAiApiKeyInput] = useState("");
  const [aiMaskedKey, setAiMaskedKey] = useState<string | null>(null);
  const [aiBaseUrl, setAiBaseUrl] = useState("");
  const [aiTemp, setAiTemp] = useState(0.2);
  const [aiTimeout, setAiTimeout] = useState(25);
  const [aiRetries, setAiRetries] = useState(2);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [aiConfigSource, setAiConfigSource] = useState("");
  const [savingAi, setSavingAi] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [aiTestResult, setAiTestResult] = useState<any>(null);

  // System settings state
  const [settings, setSettings] = useState<any>(null);
  const [vrPrefix, setVrPrefix] = useState("FAB");
  const [certPrefix, setCertPrefix] = useState("CERT");
  const [finEnabled, setFinEnabled] = useState(true);
  const [savingSystem, setSavingSystem] = useState(false);

  // Account & Profile state
  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Change Password state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  // Global feedback banner
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Load current user and system settings
  useEffect(() => {
    async function load() {
      try {
        const u = getStoredUser();
        setCurrentUser(u);
        if (u) {
          setFullName(u.full_name || "");
          setPhoneNumber(u.phone_number || "");
        }

        // Try to fetch latest profile from backend
        try {
          const freshUser = await api.getMe();
          if (freshUser) {
            setCurrentUser(freshUser);
            setFullName(freshUser.full_name || "");
            setPhoneNumber(freshUser.phone_number || "");
          }
        } catch {
          // ignore if offline or unauthenticated
        }

        const data = await api.getSettings();
        setSettings(data);
        setVrPrefix(data.default_vr_prefix || "FAB");
        setCertPrefix(data.default_cert_prefix || "CERT");
        setFinEnabled(data.financial_tracking_enabled ?? true);

        if (typeof window !== "undefined") {
          const sp = new URLSearchParams(window.location.search);
          if (sp.get("tab") === "ai") setActiveTab("ai");
          else if (sp.get("tab") === "system") setActiveTab("system");
        }

        try {
          const aiCfg = await api.getAiConfig();
          setAiPresets(aiCfg.presets || {});
          setAiProvider(aiCfg.provider || "gemini");
          setAiModel(aiCfg.model_name || "gemini-3.5-flash");
          setAiBaseUrl(aiCfg.base_url || "");
          setAiTemp(aiCfg.temperature ?? 0.2);
          setAiTimeout(aiCfg.timeout_seconds ?? 25);
          setAiRetries(aiCfg.max_retries ?? 2);
          setAiConfigured(Boolean(aiCfg.is_configured));
          setAiConfigSource(aiCfg.config_source || "");
          setAiMaskedKey(aiCfg.masked_api_key || null);
        } catch {
          // non-admin or not ready
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const isAdmin = currentUser?.role === "admin";

  // Password complexity checks
  const hasMinLength = newPassword.length >= 8;
  const hasUpper = /[A-Z]/.test(newPassword);
  const hasLower = /[a-z]/.test(newPassword);
  const hasNumber = /[0-9]/.test(newPassword);
  const hasSpecial = /[^A-Za-z0-9]/.test(newPassword);
  const passwordsMatch =
    newPassword.length > 0 && newPassword === confirmPassword;
  const isPasswordValid =
    hasMinLength && hasUpper && hasLower && hasNumber && hasSpecial;

  // Handle Save System Settings
  const handleSaveSystem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSystem(true);
    setFeedback(null);
    try {
      await api.updateSettings({
        default_vr_prefix: vrPrefix,
        default_cert_prefix: certPrefix,
        financial_tracking_enabled: finEnabled,
      });
      setFeedback({
        type: "success",
        message: "System configuration and sequence numbering updated successfully.",
      });
    } catch (err: any) {
      setFeedback({
        type: "error",
        message: err.message || "Failed to update configuration.",
      });
    } finally {
      setSavingSystem(false);
    }
  };

  // Handle Update Profile
  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setFeedback(null);
    try {
      const updated = await api.updateProfile({
        full_name: fullName.trim(),
        phone_number: phoneNumber.trim() || undefined,
      });
      setCurrentUser(updated);
      setFeedback({
        type: "success",
        message: "Staff profile details updated successfully.",
      });
    } catch (err: any) {
      setFeedback({
        type: "error",
        message: err.message || "Failed to update profile.",
      });
    } finally {
      setSavingProfile(false);
    }
  };

  // Handle Change Password
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      setFeedback({
        type: "error",
        message: "Please enter your current password.",
      });
      return;
    }
    if (!isPasswordValid) {
      setFeedback({
        type: "error",
        message: "New password does not satisfy complexity requirements.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({
        type: "error",
        message: "New password and confirmation do not match.",
      });
      return;
    }

    setSavingPassword(true);
    setFeedback(null);
    try {
      await api.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setFeedback({
        type: "success",
        message: "Your password has been changed successfully.",
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      setFeedback({
        type: "error",
        message: err.message || "Failed to change password.",
      });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="ffc-page-form">
      <PageHeader
        title="Settings & Personnel Security"
        description="Profile security, authentication credentials, sequential numbering policies, and standard QA specs."
        badge={
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
            <Settings className="w-3 h-3 text-slate-500" />
            Control Center
          </span>
        }
      />

      {/* Tabs */}
      <div className="flex items-center border-b border-slate-200 gap-2 text-xs font-medium overflow-x-auto no-scrollbar whitespace-nowrap">
        <button
          type="button"
          onClick={() => setActiveTab("account")}
          className={`px-3 py-2.5 flex items-center gap-2 border-b-2 rounded-t-lg transition-colors shrink-0 ${
            activeTab === "account"
              ? "border-emerald-600 text-slate-950 font-semibold bg-slate-100/70"
              : "border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-50"
          }`}
        >
          <User className="w-4 h-4" />
          My Profile & Security
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("system")}
          className={`px-3 py-2.5 flex items-center gap-2 border-b-2 rounded-t-lg transition-colors shrink-0 ${
            activeTab === "system"
              ? "border-emerald-600 text-slate-950 font-semibold bg-slate-100/70"
              : "border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-50"
          }`}
        >
          <FileCode className="w-4 h-4" />
          System Policies & Numbering
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("ai")}
          className={`px-3 py-2.5 flex items-center gap-2 border-b-2 rounded-t-lg transition-colors shrink-0 ${
            activeTab === "ai"
              ? "border-emerald-600 text-slate-950 font-semibold bg-slate-100/70"
              : "border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-50"
          }`}
        >
          <Cpu className="w-4 h-4" />
          Model &amp; API Settings
          <span
            className={`w-2 h-2 rounded-full ${
              aiConfigured ? "bg-emerald-600" : "bg-amber-500"
            }`}
            title={aiConfigured ? "Configured" : "Not configured"}
          />
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-lg border text-xs flex items-center justify-between transition-all ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-rose-50 border-rose-200 text-rose-900"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span className="font-medium">{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] underline opacity-70 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: ACCOUNT & SECURITY */}
      {activeTab === "account" && (
        <div className="space-y-6">
          {/* Identity & Verification Status Card */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <h2 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
                  Personnel Identity & Credentials
                </h2>
              </div>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase border ${
                  currentUser?.account_status === "ACTIVE"
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                    : "bg-amber-50 text-amber-800 border-amber-200"
                }`}
              >
                {currentUser?.account_status || "ACTIVE"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg min-w-0">
                <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  Staff Member
                </span>
                <span className="font-semibold text-slate-900 text-sm mt-0.5 block truncate">
                  {currentUser?.full_name || "Authorized User"}
                </span>
                <span className="text-[10px] font-mono text-slate-500 truncate block">
                  @{currentUser?.username || "user"}
                </span>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg min-w-0">
                <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  Personnel No. (P.No.)
                </span>
                <span className="font-mono font-semibold text-emerald-800 text-sm mt-0.5 block truncate">
                  {currentUser?.p_number || "P-STAFF"}
                </span>
                <span className="text-[10px] text-slate-500">
                  Fabrication Shop
                </span>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg min-w-0">
                <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  Authorization Role
                </span>
                <span className="font-mono font-bold uppercase text-slate-900 text-sm mt-0.5 block truncate">
                  {currentUser?.role || "Staff"}
                </span>
                <span className="text-[10px] text-slate-500">
                  RBAC Cleared
                </span>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg min-w-0">
                <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  Mobile Phone Verification
                </span>
                <span className="font-mono font-semibold text-slate-900 text-sm mt-0.5 block truncate">
                  {currentUser?.phone_number || "Not Registered"}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700">
                  <CheckCircle2 className="w-3 h-3" />
                  {currentUser?.is_phone_verified ? "Verified" : "Active Contact"}
                </span>
              </div>
            </div>

            {/* Profile Edit Form */}
            <form onSubmit={handleUpdateProfile} className="pt-2 border-t border-slate-100 space-y-4">
              <h3 className="text-xs font-semibold text-slate-900">
                Update Contact Information
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1.5">
                  <label className="block text-slate-700 font-medium">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-slate-700 font-medium">
                    Mobile Phone Number (E.164)
                  </label>
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    autoComplete="tel"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs font-mono focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded text-xs font-medium disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingProfile ? "Saving Profile..." : "Update Profile"}
                </button>
              </div>
            </form>
          </div>

          {/* Change Password Card */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-emerald-600" />
                <h2 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
                  Change Password / Access Key
                </h2>
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                STRICT POLICY
              </span>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-4 text-xs">
              <div className="space-y-1.5 max-w-md">
                <label className="block text-slate-700 font-medium">
                  Current Password *
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    autoComplete="current-password"
                    className="w-full pr-10 px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
                <div className="space-y-1.5">
                  <label className="block text-slate-700 font-medium">
                    New Password *
                  </label>
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    autoComplete="new-password"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-slate-700 font-medium">
                    Confirm New Password *
                  </label>
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>
              </div>

              {/* Password complexity checklist */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md max-w-2xl text-[11px] space-y-1">
                <span className="font-semibold text-slate-700 block">
                  Password Complexity Status:
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-slate-600 font-mono text-[10px]">
                  <span
                    className={
                      hasMinLength ? "text-emerald-700 font-bold" : "text-slate-400"
                    }
                  >
                    {hasMinLength ? "✓" : "○"} Min 8 characters
                  </span>
                  <span
                    className={
                      hasUpper ? "text-emerald-700 font-bold" : "text-slate-400"
                    }
                  >
                    {hasUpper ? "✓" : "○"} Uppercase (A-Z)
                  </span>
                  <span
                    className={
                      hasLower ? "text-emerald-700 font-bold" : "text-slate-400"
                    }
                  >
                    {hasLower ? "✓" : "○"} Lowercase (a-z)
                  </span>
                  <span
                    className={
                      hasNumber ? "text-emerald-700 font-bold" : "text-slate-400"
                    }
                  >
                    {hasNumber ? "✓" : "○"} Digit (0-9)
                  </span>
                  <span
                    className={
                      hasSpecial ? "text-emerald-700 font-bold" : "text-slate-400"
                    }
                  >
                    {hasSpecial ? "✓" : "○"} Symbol (!@#...)
                  </span>
                  <span
                    className={
                      passwordsMatch
                        ? "text-emerald-700 font-bold"
                        : "text-slate-400"
                    }
                  >
                    {passwordsMatch ? "✓" : "○"} Passwords match
                  </span>
                </div>
              </div>

              <div className="flex justify-start pt-1">
                <button
                  type="submit"
                  disabled={
                    savingPassword ||
                    !isPasswordValid ||
                    !passwordsMatch ||
                    !currentPassword
                  }
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded text-xs font-medium disabled:opacity-50 flex items-center gap-1.5 shadow-xs"
                >
                  <Lock className="w-3.5 h-3.5" />
                  {savingPassword ? "Updating Password..." : "Change Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: SYSTEM POLICIES & NUMBERING */}
      {activeTab === "system" && (
        <>
          {!isAdmin ? (
            <div className="p-8 max-w-md mx-auto text-center space-y-3 bg-white border border-slate-200 rounded-lg">
              <ShieldAlert className="w-8 h-8 mx-auto text-amber-500" />
              <h2 className="text-sm font-semibold text-slate-900">
                Administrator Privileges Required
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                System configuration and numbering sequences can only be modified by authorized FFC administration personnel.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSaveSystem} className="space-y-6">
              {/* Sequential Numbering Policies */}
              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileCode className="w-4 h-4 text-emerald-600" />
                    <h2 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
                      Sequential Numbering Policies
                    </h2>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">
                    AUTO-INCREMENT GENERATOR
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                  <div className="space-y-1.5">
                    <label className="block text-slate-700 font-medium">
                      Reclamation Job Tracking ID Prefix
                    </label>
                    <input
                      type="text"
                      required
                      value={vrPrefix}
                      onChange={(e) => setVrPrefix(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-slate-900 font-mono font-semibold uppercase text-slate-900"
                    />
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <span>Live sequence preview:</span>
                      <span className="font-mono font-medium text-slate-700">
                        {vrPrefix}-2026-000001
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-slate-700 font-medium">
                      Test Certificate Number Prefix
                    </label>
                    <input
                      type="text"
                      required
                      value={certPrefix}
                      onChange={(e) => setCertPrefix(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-slate-900 font-mono font-semibold uppercase text-slate-900"
                    />
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <span>Live certificate preview:</span>
                      <span className="font-mono font-medium text-slate-700">
                        {certPrefix}-2026-000001
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Standard Quality Reference (Official Specification) */}
              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-emerald-600" />
                    <h2 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
                      Official Standard Quality Specification
                    </h2>
                  </div>
                  <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    ACTIVE STANDARD
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                    <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">
                      Form Specification
                    </span>
                    <span className="font-mono font-semibold text-slate-900 text-sm mt-0.5 block">
                      QF-003-05-307
                    </span>
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                    <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">
                      Annexure Designation
                    </span>
                    <span className="font-semibold text-slate-900 text-sm mt-0.5 block">
                      ANNEXURE-III
                    </span>
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                    <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">
                      Standard Issue Date
                    </span>
                    <span className="font-mono font-semibold text-slate-900 text-sm mt-0.5 block">
                      13-05-2025
                    </span>
                  </div>
                </div>

                <div className="pt-2 text-[11px] text-slate-500 border-t border-slate-100 flex items-center justify-between">
                  <span>
                    Facility: <strong>Fauji Fertilizer Company Ltd. (FFC)</strong> · Fabrication Shop, Goth Machhi, District Rahim Yar Khan.
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    ASME / API 598
                  </span>
                </div>
              </div>

              {/* Operational Modules */}
              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Settings className="w-4 h-4 text-emerald-600" />
                    <h2 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
                      Operational Module Governance
                    </h2>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs py-1">
                  <div className="space-y-0.5 pr-4">
                    <span className="font-medium text-slate-900 block">
                      Reclamation Record Central Registry
                    </span>
                    <span className="text-slate-500 text-[11px] block">
                      Keep centralized tracking of valve lifecycle entries, hydro testing results, and printable certificate audit trails enabled.
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={finEnabled}
                      onChange={(e) => setFinEnabled(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                  </label>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={savingSystem}
                  className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-md text-xs font-medium tracking-wide flex items-center gap-2 shadow-xs transition-colors disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingSystem ? "Saving Policy..." : "Save System Settings"}
                </button>
              </div>
            </form>
          )}
        </>
      )}

      {/* TAB 3: MODEL & API SETTINGS */}
      {activeTab === "ai" && (
        <div className="space-y-6">
          <div className="bg-white rounded-lg p-5 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-emerald-600" />
                <h2 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
                  Language &amp; Vision Model Provider
                </h2>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                API keys are encrypted at rest on the backend server using symmetric encryption and are never exposed to the browser.
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded text-[10px] font-mono font-semibold border shrink-0 ${
                aiConfigured
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : "bg-amber-50 text-amber-800 border-amber-200"
              }`}
            >
              {aiConfigured ? `CONNECTED (${aiConfigSource})` : "NOT CONFIGURED"}
            </span>
          </div>

          {!isAdmin ? (
            <div className="p-8 text-center bg-white border border-slate-200 rounded-xl space-y-2">
              <ShieldAlert className="w-7 h-7 mx-auto text-amber-500" />
              <p className="text-xs font-bold text-slate-900">Administrator Role Required</p>
              <p className="text-xs text-slate-500">Only administrators can configure or test AI provider credentials.</p>
            </div>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingAi(true);
                setFeedback(null);
                setAiTestResult(null);
                try {
                  const res = await api.updateAiConfig({
                    provider: aiProvider,
                    model_name: aiModel,
                    api_key: aiApiKeyInput.trim() || undefined,
                    base_url: aiBaseUrl.trim() || undefined,
                    temperature: Number(aiTemp),
                    timeout_seconds: Number(aiTimeout),
                    max_retries: Number(aiRetries),
                    is_enabled: true,
                  });
                  const cfg = res.config;
                  setAiConfigured(Boolean(cfg?.is_configured));
                  setAiConfigSource(cfg?.config_source || "");
                  setAiMaskedKey(cfg?.masked_api_key || null);
                  setAiApiKeyInput("");
                  setFeedback({
                    type: "success",
                    message: `AI Provider saved (${cfg?.provider?.toUpperCase()} · ${cfg?.model_name}). Click "Test Live AI Connection" to verify.`,
                  });
                } catch (err: any) {
                  setFeedback({ type: "error", message: err.message || "Failed to save AI configuration" });
                } finally {
                  setSavingAi(false);
                }
              }}
              className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">LLM Provider</label>
                  <select
                    value={aiProvider}
                    onChange={(e) => {
                      const next = e.target.value;
                      setAiProvider(next);
                      const preset = aiPresets[next];
                      if (preset) {
                        setAiModel(preset.default_model || "");
                        setAiBaseUrl(preset.default_base_url || "");
                      }
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-medium focus:outline-none focus:border-emerald-600"
                  >
                    <option value="groq">Groq Cloud (Free Trial · Fast)</option>
                    <option value="gemini">Google Gemini (gemini-3.5-flash / 3.5-flash-lite)</option>
                    <option value="openai">OpenAI (gpt-4o-mini / gpt-4o)</option>
                    <option value="openrouter">OpenRouter (Multi-Model Gateway)</option>
                    <option value="ollama">Local Ollama (127.0.0.1:11434)</option>
                    <option value="custom">Custom OpenAI-Compatible Endpoint</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Model Name</label>
                  <input
                    type="text"
                    required
                    value={aiModel}
                    onChange={(e) => setAiModel(e.target.value)}
                    placeholder="e.g. openai/gpt-oss-120b or qwen/qwen3.8-27b"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-emerald-600"
                  />
                  {aiPresets[aiProvider]?.models?.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {aiPresets[aiProvider].models.map((m: string) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setAiModel(m)}
                          className="px-1.5 py-0.5 bg-slate-100 hover:bg-emerald-50 border border-slate-200 rounded text-[10px] font-mono text-slate-700"
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="min-h-[20px] flex items-center gap-1.5 text-slate-700 font-semibold mb-1">
                    <span>API Key</span>
                    {aiMaskedKey && <span className="text-emerald-700 font-mono text-[11px]">(Saved: {aiMaskedKey})</span>}
                  </label>
                  <input
                    type="password"
                    value={aiApiKeyInput}
                    onChange={(e) => setAiApiKeyInput(e.target.value)}
                    placeholder={
                      aiProvider === "ollama"
                        ? "Not required for local Ollama"
                        : aiMaskedKey
                        ? "Leave blank to keep existing saved key, or paste new key"
                        : "Paste your API key (encrypted on save)"
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="min-h-[20px] flex items-center text-slate-700 font-semibold mb-1">
                    API Base URL
                  </label>
                  <input
                    type="text"
                    value={aiBaseUrl}
                    onChange={(e) => setAiBaseUrl(e.target.value)}
                    placeholder="Auto-filled per provider (or custom /v1 endpoint)"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Temperature</label>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    max="1.5"
                    value={aiTemp}
                    onChange={(e) => setAiTemp(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Timeout (sec)</label>
                  <input
                    type="number"
                    min="5"
                    max="120"
                    value={aiTimeout}
                    onChange={(e) => setAiTimeout(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Max Retries</label>
                  <input
                    type="number"
                    min="0"
                    max="5"
                    value={aiRetries}
                    onChange={(e) => setAiRetries(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              {aiTestResult && (
                <div
                  className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                    aiTestResult.success
                      ? "bg-emerald-50 border-emerald-200 text-emerald-950"
                      : "bg-rose-50 border-rose-200 text-rose-900"
                  }`}
                >
                  <p className="font-bold">
                    {aiTestResult.success
                      ? `LIVE CONNECTION VERIFIED: ${aiTestResult.provider?.toUpperCase()} (${aiTestResult.model}) in ${aiTestResult.latency_ms}ms`
                      : `CONNECTION FAILED: ${aiTestResult.error}`}
                  </p>
                  {aiTestResult.reply && (
                    <p className="font-mono text-[11px] text-emerald-800">
                      Model Echo: &quot;{aiTestResult.reply}&quot;
                      {aiTestResult.tokens_used ? ` · Tokens: ${aiTestResult.tokens_used}` : ""}
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={testingAi}
                    onClick={async () => {
                      setTestingAi(true);
                      setAiTestResult(null);
                      try {
                        const res = await api.testAiConfig({
                          provider: aiProvider,
                          model_name: aiModel,
                          api_key: aiApiKeyInput.trim() || undefined,
                          base_url: aiBaseUrl.trim() || undefined,
                        });
                        setAiTestResult(res);
                      } catch (err: any) {
                        setAiTestResult({ success: false, error: err.message || "Test failed" });
                      } finally {
                        setTestingAi(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold transition disabled:opacity-50"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>{testingAi ? "Testing Live API..." : "Test Live AI Connection"}</span>
                  </button>

                  {aiMaskedKey && (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await api.updateAiConfig({
                          provider: aiProvider,
                          model_name: aiModel,
                          clear_api_key: true,
                        });
                        const cfg = res?.config;
                        setAiMaskedKey(cfg?.masked_api_key || null);
                        setAiConfigured(Boolean(cfg?.is_configured));
                        setAiConfigSource(cfg?.config_source || "");
                        setAiTestResult(null);
                        setFeedback({
                          type: "success",
                          message: cfg?.is_configured
                            ? "Database key override cleared; falling back to backend .env configuration."
                            : "Saved API key cleared.",
                        });
                      }}
                      className="inline-flex items-center gap-1 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-semibold"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear Key</span>
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={savingAi}
                  className="inline-flex items-center gap-2 px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold transition disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingAi ? "Encrypting & Saving..." : "Save AI Provider"}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
