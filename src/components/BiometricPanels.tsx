"use client";

import React from "react";
import {
  Fingerprint,
  ShieldCheck,
  Trash2,
  Loader2,
  ArrowLeft,
  KeyRound,
  Mail,
} from "lucide-react";
import {
  BiometricAvailability,
  BiometricCredentialRecord,
} from "@/lib/biometricAuth";

interface BiometricSetupPanelProps {
  isLoading: boolean;
  onRegister: () => void;
  onSkip: () => void;
}

export const BiometricSetupPanel: React.FC<BiometricSetupPanelProps> = ({
  isLoading,
  onRegister,
  onSkip,
}) => (
  <div className="w-full space-y-3 pt-1">
    <div className="p-3.5 rounded-2xl bg-white border border-[#E8E2D8] text-left space-y-2 shadow-2xs">
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200/80 flex items-center justify-center shrink-0">
          <Fingerprint className="w-5 h-5 text-[#854D0E]" />
        </div>
        <div>
          <p className="text-xs font-black text-stone-800">
            2 Cara Masuk: PIN &amp; Sidik Jari
          </p>
          <p className="text-[11px] text-stone-500">
            PIN tetap berlaku sebagai cadangan kapan saja.
          </p>
        </div>
      </div>
    </div>

    <button
      type="button"
      onClick={onRegister}
      disabled={isLoading}
      className="w-full py-2.5 px-4 rounded-xl bg-[#854D0E] hover:bg-[#713F12] text-white font-bold text-xs shadow-xs active:scale-95 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
    >
      {isLoading ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : (
        <Fingerprint className="w-4 h-4" />
      )}
      <span>{isLoading ? "Menunggu Sensor..." : "Aktifkan Sidik Jari Sekarang"}</span>
    </button>

    <button
      type="button"
      onClick={onSkip}
      className="w-full py-1 text-xs font-medium text-stone-400 hover:text-stone-700 transition cursor-pointer"
    >
      Nanti Saja →
    </button>
  </div>
);

interface BiometricManagePanelProps {
  enabled: boolean;
  records: BiometricCredentialRecord[];
  availability: BiometricAvailability | null;
  autoEnabled: boolean;
  isLoading: boolean;
  onRegister: () => void;
  onTest: () => void;
  onDisable: () => void;
  onToggleAuto: () => void;
  onBackToPin: () => void;
}

export const BiometricManagePanel: React.FC<BiometricManagePanelProps> = ({
  enabled,
  records,
  availability,
  autoEnabled,
  isLoading,
  onRegister,
  onTest,
  onDisable,
  onToggleAuto,
  onBackToPin,
}) => (
  <div className="w-full space-y-3 pt-1">
    <div className="p-3.5 rounded-2xl bg-white border border-[#E8E2D8] text-left space-y-2.5 shadow-2xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center border ${
              enabled
                ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                : "bg-amber-50 border-amber-200 text-[#854D0E]"
            }`}
          >
            {enabled ? (
              <ShieldCheck className="w-4 h-4" />
            ) : (
              <Fingerprint className="w-4 h-4" />
            )}
          </div>
          <div>
            <p className="text-xs font-black text-stone-800">Status Sidik Jari</p>
            <p className="text-[11px] text-stone-500">
              {enabled ? "Aktif di perangkat ini" : "Belum diaktifkan"}
            </p>
          </div>
        </div>
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
            enabled
              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
              : "bg-stone-100 text-stone-500 border-stone-200"
          }`}
        >
          {enabled ? "AKTIF" : "NONAKTIF"}
        </span>
      </div>

      {enabled && records.length > 0 && (
        <div className="pt-2 border-t border-[#F0EAE1] space-y-2.5">
          {records.map((rec) => (
            <div
              key={rec.id}
              className="flex items-center justify-between text-[11px] text-stone-600"
            >
              <span className="font-semibold truncate">{rec.label}</span>
              <span className="text-[10px] text-stone-400 shrink-0">
                {new Date(rec.createdAt).toLocaleDateString("id-ID")}
              </span>
            </div>
          ))}

          <div className="pt-2 border-t border-[#F0EAE1] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-stone-800">
                Otomatis Pindai (Default)
              </p>
              <p className="text-[10px] text-stone-400 leading-snug">
                Langsung pindai sidik jari saat buka aplikasi tanpa klik tombol.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoEnabled}
              onClick={onToggleAuto}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                autoEnabled ? "bg-[#854D0E]" : "bg-stone-300"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                  autoEnabled ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>
        </div>
      )}

      {availability && !availability.platformAvailable && (
        <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5 leading-relaxed">
          {availability.message}
        </p>
      )}
    </div>

    {availability?.platformAvailable && (
      <>
        {!enabled ? (
          <button
            type="button"
            onClick={onRegister}
            disabled={isLoading}
            className="w-full py-2.5 px-4 rounded-xl bg-[#854D0E] hover:bg-[#713F12] text-white font-bold text-xs shadow-xs active:scale-95 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Fingerprint className="w-4 h-4" />
            )}
            <span>{isLoading ? "Menunggu Sensor..." : "Aktifkan Sidik Jari"}</span>
          </button>
        ) : (
          <div className="space-y-2">
            <button
              type="button"
              onClick={onTest}
              disabled={isLoading}
              className="w-full py-2.5 px-4 rounded-xl bg-[#854D0E] hover:bg-[#713F12] text-white font-bold text-xs shadow-xs active:scale-95 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Fingerprint className="w-4 h-4" />
              )}
              <span>
                {isLoading ? "Memverifikasi..." : "Tes Verifikasi Sidik Jari"}
              </span>
            </button>

            <button
              type="button"
              onClick={onDisable}
              disabled={isLoading}
              className="w-full py-2 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold text-xs active:scale-95 transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Nonaktifkan Sidik Jari</span>
            </button>
          </div>
        )}
      </>
    )}

    <button
      type="button"
      onClick={onBackToPin}
      className="w-full py-1.5 text-xs font-bold text-stone-500 hover:text-stone-800 transition cursor-pointer flex items-center justify-center gap-1"
    >
      <ArrowLeft className="w-3.5 h-3.5" />
      <span>Kembali ke Ganti PIN</span>
    </button>
  </div>
);

interface BiometricLockScannerProps {
  isLoading: boolean;
  hint: string | null;
  onScan: () => void;
  onSwitchToPin: () => void;
  onForgotPin: () => void;
}

export const BiometricLockScanner: React.FC<BiometricLockScannerProps> = ({
  isLoading,
  hint,
  onScan,
  onSwitchToPin,
  onForgotPin,
}) => (
  <div className="w-full max-w-[280px] flex flex-col items-center space-y-5 pt-2">
    <div className="relative flex items-center justify-center py-2">
      {isLoading && (
        <>
          <span className="absolute w-32 h-32 rounded-full bg-amber-300/25 animate-ping" />
          <span className="absolute w-28 h-28 rounded-full border-2 border-[#854D0E]/30 animate-pulse" />
        </>
      )}
      <button
        type="button"
        onClick={onScan}
        disabled={isLoading}
        aria-label="Pindai Sidik Jari untuk Masuk"
        className={`relative z-10 w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center border-2 transition-all cursor-pointer active:scale-95 ${
          isLoading
            ? "bg-[#854D0E] border-[#854D0E] text-white shadow-lg shadow-amber-900/20"
            : "bg-white hover:bg-amber-50 border-amber-300/90 text-[#854D0E] shadow-md"
        }`}
      >
        <Fingerprint
          className={`w-12 h-12 sm:w-14 sm:h-14 ${isLoading ? "animate-pulse" : ""}`}
        />
      </button>
    </div>

    <div className="space-y-1.5 text-center">
      <div
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${
          isLoading
            ? "bg-amber-50 border-amber-200 text-[#854D0E]"
            : "bg-white border-[#E8E2D8] text-stone-600"
        }`}
      >
        {isLoading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#854D0E]" />
        ) : (
          <Fingerprint className="w-3.5 h-3.5 text-[#854D0E]" />
        )}
        <span>
          {isLoading
            ? "Menunggu sensor sidik jari..."
            : "Ketuk ikon untuk pindai sidik jari"}
        </span>
      </div>

      {hint && (
        <p className="text-[11px] text-stone-500 leading-relaxed px-2">{hint}</p>
      )}
    </div>

    <div className="w-full space-y-2.5 pt-1">
      <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-stone-400">
        <span className="h-px flex-1 bg-[#E8E2D8]" />
        <span>atau cara lain</span>
        <span className="h-px flex-1 bg-[#E8E2D8]" />
      </div>

      <button
        type="button"
        onClick={onSwitchToPin}
        className="w-full py-2.5 px-4 rounded-2xl bg-white hover:bg-stone-100/80 active:scale-95 border border-[#E8E2D8] text-stone-800 font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
      >
        <KeyRound className="w-4 h-4 text-[#854D0E]" />
        <span>Masuk dengan PIN 6-Digit</span>
      </button>
    </div>

    <button
      type="button"
      onClick={onForgotPin}
      className="text-xs font-bold text-stone-500 hover:text-stone-800 transition cursor-pointer flex items-center gap-1"
    >
      <Mail className="w-3.5 h-3.5 text-stone-400" />
      <span>Lupa PIN? Reset via Email</span>
    </button>
  </div>
);
