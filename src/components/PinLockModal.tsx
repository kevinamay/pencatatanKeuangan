"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Lock,
  KeyRound,
  Delete,
  AlertCircle,
  X,
  Sparkles,
  Mail,
  CheckCircle2,
  ArrowLeft,
  ExternalLink,
  Fingerprint,
  ShieldCheck,
  Trash2,
  Loader2,
} from "lucide-react";
import { PinSecurityService } from "@/lib/pinSecurity";
import {
  BiometricAuthService,
  BiometricAvailability,
  BiometricCredentialRecord,
} from "@/lib/biometricAuth";
import { CatAnimation } from "./cat-prototype/CatAnimations";

interface PinLockModalProps {
  isChangeMode?: boolean;
  onCloseChangeMode?: () => void;
  onUnlocked?: () => void;
}

export const PinLockModal: React.FC<PinLockModalProps> = ({
  isChangeMode = false,
  onCloseChangeMode,
  onUnlocked,
}) => {
  const [isLocked, setIsLocked] = useState(true);
  const [isConfigured, setIsConfigured] = useState(false);
  const [isCheckingCloud, setIsCheckingCloud] = useState(true);
  const [mode, setMode] = useState<
    | "setup"
    | "confirm"
    | "setup_email"
    | "setup_biometric"
    | "verify"
    | "change_old"
    | "change_new"
    | "change_email"
    | "manage_biometric"
    | "forgot_email"
    | "forgot_otp"
  >("verify");

  const [enteredPin, setEnteredPin] = useState("");
  const [tempFirstPin, setTempFirstPin] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isShaking, setIsShaking] = useState(false);

  // Email pemulihan
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [customEmailInput, setCustomEmailInput] = useState("");
  const [generatedOtp, setGeneratedOtp] = useState("");
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [isSavingEmail, setIsSavingEmail] = useState(false);

  // Biometrik / Sidik Jari (WebAuthn)
  const [biometricAvailability, setBiometricAvailability] =
    useState<BiometricAvailability | null>(null);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricRecords, setBiometricRecords] = useState<BiometricCredentialRecord[]>([]);
  const [isBiometricLoading, setIsBiometricLoading] = useState(false);
  const [autoBiometricEnabled, setAutoBiometricEnabled] = useState(true);
  const [unlockMethod, setUnlockMethod] = useState<"biometric" | "pin">("pin");
  const [biometricHint, setBiometricHint] = useState<string | null>(null);
  const [lockCycle, setLockCycle] = useState(0);

  const isBiometricPromptActiveRef = useRef(false);
  const biometricAbortRef = useRef<AbortController | null>(null);
  const lastAutoPromptCycleRef = useRef(0);
  const isChangeModeRef = useRef(isChangeMode);

  useEffect(() => {
    isChangeModeRef.current = isChangeMode;
  }, [isChangeMode]);

  const abortPendingBiometric = useCallback(() => {
    if (biometricAbortRef.current) {
      biometricAbortRef.current.abort();
      biometricAbortRef.current = null;
    }
  }, []);

  const refreshBiometricState = useCallback(async () => {
    const avail = await BiometricAuthService.getAvailability();
    const records = BiometricAuthService.getCredentialsForCurrentOrigin();
    const enabled = records.length > 0;
    const autoEnabled = BiometricAuthService.isAutoPromptEnabled();
    setBiometricAvailability(avail);
    setBiometricRecords(records);
    setBiometricEnabled(enabled);
    setAutoBiometricEnabled(autoEnabled);
    return { avail, records, enabled, autoEnabled };
  }, []);

  // Inisialisasi status PIN & sinkronisasi dengan Firebase
  useEffect(() => {
    let isMounted = true;
    if (typeof window === "undefined") return;

    PinSecurityService.initSync(() => {
      if (!isMounted) return;
      const hasPin = PinSecurityService.isPinConfigured();
      setIsConfigured(hasPin);
    });

    // Ambil email pemulihan terdaftar
    PinSecurityService.getRecoveryEmail().then((email) => {
      if (email && isMounted) {
        setRecoveryEmail(email);
        setCustomEmailInput(email);
      }
    });

    const initPinMode = async () => {
      const bio = await refreshBiometricState();
      if (!isMounted) return;

      if (isChangeMode) {
        abortPendingBiometric();
        setMode("change_old");
        setIsLocked(true);
        setEnteredPin("");
        setErrorMsg(null);
        setSuccessMsg(null);
        setBiometricHint(null);
        setIsCheckingCloud(false);
        return;
      }

      // Cek apakah sudah ada PIN (baik lokal maupun di Firebase)
      const hasPin = await PinSecurityService.checkCloudPin();
      if (!isMounted) return;

      setIsConfigured(hasPin);

      if (hasPin) {
        setMode("verify");
        if (PinSecurityService.isSessionUnlocked()) {
          setIsLocked(false);
        } else {
          setIsLocked(true);
          if (bio.avail.platformAvailable && bio.enabled) {
            setUnlockMethod("biometric");
            setBiometricHint(null);
            setLockCycle((prev) => prev + 1);
          } else {
            setUnlockMethod("pin");
          }
        }
      } else {
        // Pengguna baru: Belum ada PIN sama sekali di Firebase maupun lokal
        setMode("setup");
        setUnlockMethod("pin");
        setIsLocked(true);
      }
      setIsCheckingCloud(false);
    };

    initPinMode();

    return () => {
      isMounted = false;
      abortPendingBiometric();
    };
  }, [isChangeMode, refreshBiometricState, abortPendingBiometric]);

  // Listener Auto-Lock saat tab berganti atau aplikasi diminimize ke background
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleVisibilityChange = async () => {
      // Abaikan event visibilitychange sementara dialog biometrik OS sedang tampil
      if (isBiometricPromptActiveRef.current) return;

      if (document.visibilityState === "hidden") {
        abortPendingBiometric();
        PinSecurityService.lockSession();
      } else if (document.visibilityState === "visible") {
        if (!PinSecurityService.isSessionUnlocked() && !isChangeModeRef.current) {
          setIsLocked(true);
          setEnteredPin("");
          setErrorMsg(null);
          setSuccessMsg(null);
          setBiometricHint(null);

          // Hanya paksa ke mode verify jika PIN memang sudah pernah dikonfigurasi
          if (!PinSecurityService.isPinConfigured()) {
            setMode("setup");
            setUnlockMethod("pin");
            return;
          }

          setMode("verify");
          const bio = await refreshBiometricState();
          if (bio.avail.platformAvailable && bio.enabled) {
            setUnlockMethod("biometric");
            setLockCycle((prev) => prev + 1);
          } else {
            setUnlockMethod("pin");
          }
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [refreshBiometricState, abortPendingBiometric]);

  const triggerShake = () => {
    setIsShaking(true);
    setTimeout(() => setIsShaking(false), 500);
  };

  const handleKeyPress = useCallback((digit: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setEnteredPin((prev) => {
      if (prev.length >= 6) return prev;
      return prev + digit;
    });
  }, []);

  const handleDelete = useCallback(() => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setEnteredPin((prev) => prev.slice(0, -1));
  }, []);

  const handleClear = useCallback(() => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setEnteredPin("");
  }, []);

  // Evaluasi ketika sudah 6 digit terisi
  useEffect(() => {
    if (enteredPin.length !== 6) return;

    const processPin = async () => {
      if (mode === "setup") {
        setTempFirstPin(enteredPin);
        setEnteredPin("");
        setMode("confirm");
        setSuccessMsg("Langkah 1 selesai! Ketik ulang 6 digit PIN untuk konfirmasi.");
      } else if (mode === "confirm") {
        if (enteredPin === tempFirstPin) {
          await PinSecurityService.setupNewPin(enteredPin);
          setIsConfigured(true);
          setEnteredPin("");
          setTempFirstPin("");
          setSuccessMsg(null);

          // Cek apakah sudah ada email pemulihan terdaftar
          const existingEmail = await PinSecurityService.getRecoveryEmail();
          if (!existingEmail) {
            setMode("setup_email");
          } else if (
            biometricAvailability?.platformAvailable &&
            !BiometricAuthService.isEnabledOnThisDevice()
          ) {
            setMode("setup_biometric");
          } else {
            setIsLocked(false);
            onUnlocked?.();
          }
        } else {
          setErrorMsg("Konfirmasi PIN tidak cocok. Silakan ulangi.");
          triggerShake();
          setEnteredPin("");
          setTempFirstPin("");
          setMode("setup");
        }
      } else if (mode === "verify") {
        const valid = await PinSecurityService.verifyPin(enteredPin);
        if (valid) {
          setIsLocked(false);
          setEnteredPin("");
          onUnlocked?.();
        } else {
          const configured = PinSecurityService.isPinConfigured();
          if (!configured) {
            setErrorMsg("Belum ada PIN terdaftar. Silakan daftarkan PIN baru.");
            setMode("setup");
          } else {
            setErrorMsg("PIN salah. Silakan coba lagi.");
          }
          triggerShake();
          setEnteredPin("");
        }
      } else if (mode === "forgot_otp") {
        // Verifikasi kode OTP pemulihan email
        const res = await PinSecurityService.verifyEmailOtp(enteredPin);
        if (res.success) {
          setSuccessMsg(res.message);
          setMode("setup");
          setEnteredPin("");
        } else {
          setErrorMsg(res.message);
          triggerShake();
          setEnteredPin("");
        }
      } else if (mode === "change_old") {
        const valid = await PinSecurityService.verifyPin(enteredPin);
        if (valid) {
          setTempFirstPin(enteredPin);
          setEnteredPin("");
          setMode("change_new");
        } else {
          setErrorMsg("PIN lama Anda salah.");
          triggerShake();
          setEnteredPin("");
        }
      } else if (mode === "change_new") {
        const result = await PinSecurityService.changePin(tempFirstPin, enteredPin);
        if (result.success) {
          setIsLocked(false);
          setEnteredPin("");
          setTempFirstPin("");
          onCloseChangeMode?.();
          onUnlocked?.();
        } else {
          setErrorMsg(result.message);
          triggerShake();
          setEnteredPin("");
        }
      }
    };

    processPin();
  }, [enteredPin, mode, tempFirstPin, onCloseChangeMode, onUnlocked, biometricAvailability]);

  // Listener keyboard fisik (numpad komputer)
  useEffect(() => {
    const isInputMode =
      mode === "forgot_email" ||
      mode === "setup_email" ||
      mode === "change_email" ||
      mode === "setup_biometric" ||
      mode === "manage_biometric";
    if (!isLocked) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isChangeMode) {
        abortPendingBiometric();
        if (PinSecurityService.isSessionUnlocked()) {
          setIsLocked(false);
        }
        onCloseChangeMode?.();
        return;
      }

      if (isInputMode) return;

      if (/^[0-9]$/.test(e.key)) {
        if (mode === "verify" && unlockMethod === "biometric") {
          abortPendingBiometric();
          setUnlockMethod("pin");
          setBiometricHint(null);
        }
        handleKeyPress(e.key);
      } else if (e.key === "Backspace") {
        handleDelete();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    isLocked,
    mode,
    unlockMethod,
    handleKeyPress,
    handleDelete,
    isChangeMode,
    onCloseChangeMode,
    abortPendingBiometric,
  ]);

  // Handler saat menyimpan email pemulihan
  const handleSaveRecoveryEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customEmailInput || !customEmailInput.includes("@") || !customEmailInput.includes(".")) {
      setErrorMsg("Masukkan format alamat email yang valid.");
      triggerShake();
      return;
    }

    setIsSavingEmail(true);
    setErrorMsg(null);
    await PinSecurityService.setRecoveryEmail(customEmailInput);
    setRecoveryEmail(customEmailInput);
    setIsSavingEmail(false);
    setSuccessMsg("Email pemulihan berhasil disimpan!");

    setTimeout(() => {
      setSuccessMsg(null);
      if (mode === "setup_email") {
        if (
          biometricAvailability?.platformAvailable &&
          !BiometricAuthService.isEnabledOnThisDevice()
        ) {
          setMode("setup_biometric");
        } else {
          setIsLocked(false);
          onUnlocked?.();
        }
      } else if (mode === "change_email") {
        if (isChangeMode) {
          onCloseChangeMode?.();
        }
        if (PinSecurityService.isSessionUnlocked()) {
          setIsLocked(false);
        }
      }
    }, 700);
  };

  // Handler verifikasi sidik jari untuk membuka kunci (mendukung otomatis & ketukan manual)
  const triggerBiometricUnlock = useCallback(
    async (isAuto = false) => {
      if (isAuto && isBiometricPromptActiveRef.current) return;

      abortPendingBiometric();
      const controller = new AbortController();
      biometricAbortRef.current = controller;

      setErrorMsg(null);
      setSuccessMsg(null);
      setBiometricHint(null);
      setIsBiometricLoading(true);
      isBiometricPromptActiveRef.current = true;

      try {
        const res = await BiometricAuthService.authenticate({
          signal: controller.signal,
        });

        // Abaikan jika sudah digantikan oleh permintaan baru atau dibatalkan secara terprogram
        if (biometricAbortRef.current !== controller || res.aborted) {
          return;
        }

        if (res.success) {
          PinSecurityService.unlockSession();
          setIsLocked(false);
          setEnteredPin("");
          setBiometricHint(null);
          onUnlocked?.();
        } else if (res.cancelled) {
          setBiometricHint(
            isAuto
              ? "Ketuk ikon sidik jari di bawah untuk memindai, atau masuk dengan PIN."
              : "Pemindaian dibatalkan. Ketuk ikon sidik jari untuk mencoba lagi atau gunakan PIN."
          );
        } else {
          setErrorMsg(res.message);
          triggerShake();
        }
      } finally {
        if (biometricAbortRef.current === controller) {
          biometricAbortRef.current = null;
          isBiometricPromptActiveRef.current = false;
          setIsBiometricLoading(false);
        }
      }
    },
    [abortPendingBiometric, onUnlocked]
  );

  // Otomatis memunculkan sensor sidik jari saat layar kunci tampil (seperti App Lock Xiaomi)
  useEffect(() => {
    if (
      isCheckingCloud ||
      isChangeMode ||
      !isLocked ||
      mode !== "verify" ||
      unlockMethod !== "biometric" ||
      !biometricEnabled ||
      !biometricAvailability?.platformAvailable ||
      !autoBiometricEnabled ||
      lockCycle === 0 ||
      lastAutoPromptCycleRef.current === lockCycle
    ) {
      return;
    }

    if (typeof document !== "undefined" && document.visibilityState !== "visible") {
      return;
    }

    const timer = window.setTimeout(() => {
      if (
        document.visibilityState === "visible" &&
        lastAutoPromptCycleRef.current !== lockCycle
      ) {
        lastAutoPromptCycleRef.current = lockCycle;
        triggerBiometricUnlock(true);
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    isCheckingCloud,
    isChangeMode,
    isLocked,
    mode,
    unlockMethod,
    biometricEnabled,
    biometricAvailability,
    autoBiometricEnabled,
    lockCycle,
    triggerBiometricUnlock,
  ]);

  // Handler tombol beralih ke mode PIN 6-Digit
  const handleSwitchToPin = () => {
    abortPendingBiometric();
    isBiometricPromptActiveRef.current = false;
    setIsBiometricLoading(false);
    setErrorMsg(null);
    setSuccessMsg(null);
    setBiometricHint(null);
    setUnlockMethod("pin");
  };

  // Handler tombol beralih kembali ke mode Sidik Jari dan langsung pindai
  const handleSwitchToBiometric = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setBiometricHint(null);
    setEnteredPin("");
    setUnlockMethod("biometric");
    triggerBiometricUnlock(false);
  };

  // Handler aktivasi/pendaftaran sidik jari perangkat
  const handleBiometricRegister = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsBiometricLoading(true);
    isBiometricPromptActiveRef.current = true;

    try {
      const res = await BiometricAuthService.register(recoveryEmail || customEmailInput);
      if (res.success) {
        BiometricAuthService.setAutoPromptEnabled(true);
        await refreshBiometricState();
        setSuccessMsg(res.message);
        if (mode === "setup_biometric") {
          setTimeout(() => {
            setSuccessMsg(null);
            setIsLocked(false);
            onUnlocked?.();
          }, 700);
        }
      } else {
        setErrorMsg(res.message);
        triggerShake();
      }
    } finally {
      isBiometricPromptActiveRef.current = false;
      setIsBiometricLoading(false);
    }
  };

  // Handler tes verifikasi sidik jari dari menu Keamanan
  const handleBiometricTest = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsBiometricLoading(true);
    isBiometricPromptActiveRef.current = true;

    try {
      const res = await BiometricAuthService.authenticate();
      if (res.success) {
        setSuccessMsg("Sidik jari terverifikasi dengan sukses!");
      } else {
        setErrorMsg(res.message);
        triggerShake();
      }
    } finally {
      isBiometricPromptActiveRef.current = false;
      setIsBiometricLoading(false);
    }
  };

  // Handler toggle otomatis pindai sidik jari saat buka aplikasi
  const handleToggleAutoBiometric = () => {
    const next = !autoBiometricEnabled;
    BiometricAuthService.setAutoPromptEnabled(next);
    setAutoBiometricEnabled(next);
    setErrorMsg(null);
    setSuccessMsg(
      next
        ? "Pindai sidik jari otomatis saat buka aplikasi diaktifkan."
        : "Pindai otomatis dimatikan. Anda tetap bisa mengetuk ikon sidik jari secara manual."
    );
  };

  // Handler menonaktifkan sidik jari perangkat ini
  const handleBiometricDisable = async () => {
    BiometricAuthService.disableForCurrentOrigin();
    await refreshBiometricState();
    setUnlockMethod("pin");
    setErrorMsg(null);
    setSuccessMsg("Masuk dengan sidik jari dinonaktifkan untuk perangkat ini.");
  };

  // Handler saat meminta reset via email
  const handleRequestEmailReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoveryEmail) {
      setErrorMsg("Masukkan alamat email pemulihan.");
      return;
    }

    setIsSendingEmail(true);
    setErrorMsg(null);

    const res = await PinSecurityService.requestEmailReset(recoveryEmail);
    setIsSendingEmail(false);

    if (res.success) {
      setGeneratedOtp(res.otp || "");
      setMode("forgot_otp");
      setEnteredPin("");
      setSuccessMsg(`Kode 6-digit telah dibuat untuk ${recoveryEmail}. Masukkan kode untuk mereset PIN.`);

      // Buka email client (mailto) jika diizinkan browser
      if (typeof window !== "undefined") {
        const subject = encodeURIComponent("[Tokyo Neko] Kode Verifikasi Reset PIN");
        const body = encodeURIComponent(
          `Halo,\n\nKode verifikasi reset PIN Tokyo Neko Anda adalah: ${res.otp}\n\nKode ini berlaku selama 15 menit. Masukkan kode ini pada aplikasi untuk membuat PIN baru.\n\nSalam,\nTokyo Neko FinPlan`
        );
        window.open(`mailto:${recoveryEmail}?subject=${subject}&body=${body}`, "_blank");
      }
    } else {
      setErrorMsg(res.message);
      triggerShake();
    }
  };

  if (isCheckingCloud && !isChangeMode) {
    return (
      <div className="fixed inset-0 z-100 bg-[#FAF7F2]/95 backdrop-blur-md flex flex-col items-center justify-center p-4 select-none animate-fade-in text-stone-900">
        <div className="w-full max-w-xs flex flex-col items-center text-center space-y-4">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-white border border-[#E8E2D8] p-2 shadow-md flex items-center justify-center relative">
            <CatAnimation variant="sleeping" className="w-full h-full" />
            <div className="absolute -bottom-1 -right-1 w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#854D0E] text-white flex items-center justify-center shadow-xs border-2 border-white">
              <Lock className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-black text-stone-900 tracking-tight">
              Memeriksa Keamanan...
            </h2>
            <p className="text-xs text-stone-400">
              Sinkronisasi data privasi Tokyo Neko
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!isLocked) return null;

  const isBiometricDefaultVerify =
    !isChangeMode &&
    mode === "verify" &&
    unlockMethod === "biometric" &&
    biometricEnabled &&
    !!biometricAvailability?.platformAvailable;

  const MODE_META: Record<
    typeof mode,
    { title: string; subtitle: string; badge: "mail" | "fingerprint" | "lock" }
  > = {
    forgot_email: {
      title: "Pemulihan PIN via Email",
      subtitle:
        "Ketik email pemulihan terdaftar untuk menerima kode verifikasi reset PIN.",
      badge: "mail",
    },
    forgot_otp: {
      title: "Masukkan Kode Email",
      subtitle: `Kode verifikasi 6 digit telah dikirim ke ${recoveryEmail}.`,
      badge: "lock",
    },
    setup_email: {
      title: "Daftarkan Email Pemulihan",
      subtitle: "Masukkan email Anda untuk memulihkan PIN jika suatu saat lupa.",
      badge: "mail",
    },
    setup_biometric: {
      title: "Aktifkan Sidik Jari",
      subtitle:
        "Jadikan sidik jari sebagai cara masuk utama otomatis setiap kali membuka aplikasi.",
      badge: "fingerprint",
    },
    change_email: {
      title: "Pengaturan Email Pemulihan",
      subtitle:
        "Kelola email pemulihan untuk menerima kode reset jika Anda lupa PIN.",
      badge: "mail",
    },
    manage_biometric: {
      title: "Masuk dengan Sidik Jari",
      subtitle:
        "Sidik jari menjadi cara masuk utama otomatis, dan PIN 6-digit tetap tersedia kapan saja.",
      badge: "fingerprint",
    },
    setup: {
      title: isConfigured ? "Buat PIN Keamanan Baru" : "Daftarkan PIN Keamanan",
      subtitle: isConfigured
        ? "Tentukan 6 digit PIN baru untuk mengamankan data Anda."
        : "Selamat datang! Buat 6 digit PIN untuk mengamankan catatan keuangan Anda.",
      badge: "lock",
    },
    confirm: {
      title: "Konfirmasi Ulang PIN Anda",
      subtitle: "Ketik kembali 6 digit angka yang baru saja Anda buat.",
      badge: "lock",
    },
    change_old: {
      title: "Masukkan PIN Lama Anda",
      subtitle: "Verifikasi identitas Anda dengan PIN saat ini.",
      badge: "lock",
    },
    change_new: {
      title: "Masukkan 6-Digit PIN Baru",
      subtitle: "Tentukan 6 digit nomor PIN baru yang mudah Anda ingat.",
      badge: "lock",
    },
    verify: {
      title: isBiometricDefaultVerify
        ? "Buka Kunci Sidik Jari"
        : "Masukkan PIN Keamanan",
      subtitle: isBiometricDefaultVerify
        ? isBiometricLoading
          ? "Tempelkan jari Anda pada sensor sidik jari untuk langsung masuk."
          : "Sentuh ikon sidik jari di bawah untuk memindai, atau pilih masuk dengan PIN."
        : biometricEnabled && biometricAvailability?.platformAvailable
        ? "Ketik 6 digit PIN atau beralih ke sidik jari untuk membuka kunci."
        : "Ketik 6 digit PIN yang sudah Anda daftarkan untuk masuk.",
      badge: isBiometricDefaultVerify ? "fingerprint" : "lock",
    },
  };

  const activeModeMeta = MODE_META[mode];

  return (
    <div className="fixed inset-0 z-100 bg-[#FAF7F2]/95 backdrop-blur-md flex flex-col items-center justify-center p-4 overflow-y-auto select-none animate-fade-in text-stone-900">
      {/* Tombol Tutup jika dalam mode Ganti PIN */}
      {isChangeMode && (
        <button
          onClick={() => {
            if (PinSecurityService.isSessionUnlocked()) {
              setIsLocked(false);
            }
            onCloseChangeMode?.();
          }}
          className="absolute top-5 right-5 p-2 rounded-full text-stone-400 hover:text-stone-700 bg-white/80 border border-[#E8E2D8] transition cursor-pointer"
          title="Batal"
        >
          <X className="w-5 h-5" />
        </button>
      )}

      <div className={`w-full max-w-xs flex flex-col items-center text-center space-y-4 sm:space-y-5 ${isShaking ? "animate-shake" : ""}`}>
        {/* Tab Pemilih Pengaturan Keamanan PIN, Sidik Jari & Email (Khusus Mode Kelola / Ganti) */}
        {isChangeMode && (
          <div className="flex items-center p-1 bg-stone-100/90 rounded-2xl border border-[#E8E2D8] w-full max-w-[300px] shadow-2xs">
            <button
              type="button"
              onClick={() => {
                setMode("change_old");
                setEnteredPin("");
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                mode === "change_old" || mode === "change_new"
                  ? "bg-white text-stone-900 shadow-xs border border-[#E8E2D8]"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              <KeyRound className="w-3.5 h-3.5 text-[#854D0E]" />
              <span>PIN</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("manage_biometric");
                setEnteredPin("");
                setErrorMsg(null);
                setSuccessMsg(null);
                refreshBiometricState();
              }}
              className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                mode === "manage_biometric"
                  ? "bg-white text-stone-900 shadow-xs border border-[#E8E2D8]"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              <Fingerprint className="w-3.5 h-3.5 text-[#854D0E]" />
              <span>Sidik Jari</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("change_email");
                setCustomEmailInput(recoveryEmail || "");
                setEnteredPin("");
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                mode === "change_email"
                  ? "bg-white text-stone-900 shadow-xs border border-[#E8E2D8]"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              <Mail className="w-3.5 h-3.5 text-[#854D0E]" />
              <span>Email</span>
            </button>
          </div>
        )}

        {/* Ikon Neko Mascot / Kunci / Sidik Jari / Email */}
        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-white border border-[#E8E2D8] p-2 shadow-md flex items-center justify-center relative">
          <CatAnimation variant="maneki" className="w-full h-full" />
          <div className="absolute -bottom-1 -right-1 w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#854D0E] text-white flex items-center justify-center shadow-xs border-2 border-white">
            {activeModeMeta.badge === "mail" ? (
              <Mail className="w-3.5 h-3.5" />
            ) : activeModeMeta.badge === "fingerprint" ? (
              <Fingerprint className="w-3.5 h-3.5" />
            ) : (
              <Lock className="w-3.5 h-3.5" />
            )}
          </div>
        </div>

        {/* Teks Judul */}
        <div className="space-y-1">
          <h2 className="text-lg sm:text-xl font-black text-stone-900 tracking-tight leading-tight">
            {activeModeMeta.title}
          </h2>
          <p className="text-xs text-stone-500 max-w-xs leading-relaxed">
            {activeModeMeta.subtitle}
          </p>
        </div>

        {/* Indikator Langkah untuk Setup & Confirm Mode */}
        {(mode === "setup" || mode === "confirm") && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-[11px] font-bold text-[#854D0E] shadow-2xs animate-fade-in">
            <Sparkles className="w-3 h-3 text-[#854D0E]" />
            <span>
              {mode === "setup"
                ? "Langkah 1 dari 2 • Buat 6 Digit PIN"
                : "Langkah 2 dari 2 • Konfirmasi 6 Digit PIN"}
            </span>
          </div>
        )}

        {/* Notifikasi Sukses */}
        {successMsg && (
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl animate-fade-in max-w-xs text-left">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Pesan Kesalahan */}
        {errorMsg && (
          <div className="flex items-center gap-1.5 text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-xl animate-fade-in max-w-xs text-left">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAMPILAN KHUSUS BIOMETRIK / SIDIK JARI & FORM EMAIL            */}
        {/* ============================================================== */}
        {mode === "setup_biometric" ? (
          <div className="w-full space-y-3 pt-1">
            <div className="p-3.5 rounded-2xl bg-white border border-[#E8E2D8] text-left space-y-2 shadow-2xs">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200/80 flex items-center justify-center shrink-0">
                  <Fingerprint className="w-5 h-5 text-[#854D0E]" />
                </div>
                <div>
                  <p className="text-xs font-black text-stone-800">
                    2 Cara Masuk: PIN & Sidik Jari
                  </p>
                  <p className="text-[11px] text-stone-500">
                    PIN tetap berlaku sebagai cadangan kapan saja.
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleBiometricRegister}
              disabled={isBiometricLoading}
              className="w-full py-2.5 px-4 rounded-xl bg-[#854D0E] hover:bg-[#713F12] text-white font-bold text-xs shadow-xs active:scale-95 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {isBiometricLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Fingerprint className="w-4 h-4" />
              )}
              <span>
                {isBiometricLoading ? "Menunggu Sensor..." : "Aktifkan Sidik Jari Sekarang"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsLocked(false);
                onUnlocked?.();
              }}
              className="w-full py-1 text-xs font-medium text-stone-400 hover:text-stone-700 transition cursor-pointer"
            >
              Nanti Saja →
            </button>
          </div>
        ) : mode === "manage_biometric" ? (
          <div className="w-full space-y-3 pt-1">
            <div className="p-3.5 rounded-2xl bg-white border border-[#E8E2D8] text-left space-y-2.5 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center border ${
                      biometricEnabled
                        ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                        : "bg-amber-50 border-amber-200 text-[#854D0E]"
                    }`}
                  >
                    {biometricEnabled ? (
                      <ShieldCheck className="w-4 h-4" />
                    ) : (
                      <Fingerprint className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-black text-stone-800">
                      Status Sidik Jari
                    </p>
                    <p className="text-[11px] text-stone-500">
                      {biometricEnabled ? "Aktif di perangkat ini" : "Belum diaktifkan"}
                    </p>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    biometricEnabled
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-stone-100 text-stone-500 border-stone-200"
                  }`}
                >
                  {biometricEnabled ? "AKTIF" : "NONAKTIF"}
                </span>
              </div>

              {biometricEnabled && biometricRecords.length > 0 && (
                <div className="pt-2 border-t border-[#F0EAE1] space-y-2.5">
                  {biometricRecords.map((rec) => (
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

                  {/* Toggle Default Pindai Otomatis saat Aplikasi Dibuka */}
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
                      aria-checked={autoBiometricEnabled}
                      onClick={handleToggleAutoBiometric}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                        autoBiometricEnabled ? "bg-[#854D0E]" : "bg-stone-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                          autoBiometricEnabled ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>
                </div>
              )}

              {biometricAvailability && !biometricAvailability.platformAvailable && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5 leading-relaxed">
                  {biometricAvailability.message}
                </p>
              )}
            </div>

            {biometricAvailability?.platformAvailable && (
              <>
                {!biometricEnabled ? (
                  <button
                    type="button"
                    onClick={handleBiometricRegister}
                    disabled={isBiometricLoading}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#854D0E] hover:bg-[#713F12] text-white font-bold text-xs shadow-xs active:scale-95 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {isBiometricLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Fingerprint className="w-4 h-4" />
                    )}
                    <span>
                      {isBiometricLoading ? "Menunggu Sensor..." : "Aktifkan Sidik Jari"}
                    </span>
                  </button>
                ) : (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleBiometricTest}
                      disabled={isBiometricLoading}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#854D0E] hover:bg-[#713F12] text-white font-bold text-xs shadow-xs active:scale-95 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      {isBiometricLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Fingerprint className="w-4 h-4" />
                      )}
                      <span>
                        {isBiometricLoading ? "Memverifikasi..." : "Tes Verifikasi Sidik Jari"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleBiometricDisable}
                      disabled={isBiometricLoading}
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
              onClick={() => {
                setMode("change_old");
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className="w-full py-1.5 text-xs font-bold text-stone-500 hover:text-stone-800 transition cursor-pointer flex items-center justify-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke Ganti PIN</span>
            </button>
          </div>
        ) : mode === "setup_email" ? (
          <form onSubmit={handleSaveRecoveryEmail} className="w-full space-y-3 pt-1">
            <div className="space-y-1 text-left">
              <label className="text-[11px] font-bold text-stone-600 flex items-center gap-1">
                <Mail className="w-3 h-3 text-[#854D0E]" />
                Alamat Email Pemulihan:
              </label>
              <input
                type="email"
                required
                value={customEmailInput}
                onChange={(e) => setCustomEmailInput(e.target.value)}
                placeholder="nama@email.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E8E2D8] text-xs font-semibold text-stone-800 outline-none focus:border-[#854D0E] shadow-2xs transition"
              />
              <p className="text-[10px] text-stone-400 leading-relaxed">
                Digunakan untuk menerima kode verifikasi jika Anda lupa PIN.
              </p>
            </div>

            <button
              type="submit"
              disabled={isSavingEmail}
              className="w-full py-2.5 px-4 rounded-xl bg-[#854D0E] hover:bg-[#713F12] text-white font-bold text-xs shadow-xs active:scale-95 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSavingEmail ? "Menyimpan..." : "Simpan Email & Selesai"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (
                  biometricAvailability?.platformAvailable &&
                  !BiometricAuthService.isEnabledOnThisDevice()
                ) {
                  setMode("setup_biometric");
                } else {
                  setIsLocked(false);
                  onUnlocked?.();
                }
              }}
              className="w-full py-1 text-xs font-medium text-stone-400 hover:text-stone-700 transition cursor-pointer"
            >
              Lewati untuk Sekarang →
            </button>
          </form>
        ) : mode === "change_email" ? (
          <form onSubmit={handleSaveRecoveryEmail} className="w-full space-y-3 pt-1">
            <div className="space-y-1.5 text-left">
              <label className="text-[11px] font-bold text-stone-600 flex items-center gap-1">
                <Mail className="w-3 h-3 text-[#854D0E]" />
                Alamat Email Pemulihan:
              </label>
              <input
                type="email"
                required
                value={customEmailInput}
                onChange={(e) => setCustomEmailInput(e.target.value)}
                placeholder="nama@email.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E8E2D8] text-xs font-semibold text-stone-800 outline-none focus:border-[#854D0E] shadow-2xs transition"
              />
              <p className="text-[11px] text-stone-400">
                {recoveryEmail
                  ? `Email aktif saat ini: ${recoveryEmail}`
                  : "Belum ada email pemulihan terdaftar."}
              </p>
            </div>

            <button
              type="submit"
              disabled={isSavingEmail}
              className="w-full py-2.5 px-4 rounded-xl bg-[#854D0E] hover:bg-[#713F12] text-white font-bold text-xs shadow-xs active:scale-95 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSavingEmail ? "Menyimpan..." : "Simpan Perubahan Email"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode("change_old");
                setErrorMsg(null);
              }}
              className="w-full py-1.5 text-xs font-bold text-stone-500 hover:text-stone-800 transition cursor-pointer flex items-center justify-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke Ganti PIN</span>
            </button>
          </form>
        ) : mode === "forgot_email" ? (
          <form onSubmit={handleRequestEmailReset} className="w-full space-y-3 pt-1">
            <div className="space-y-1 text-left">
              <label className="text-[11px] font-bold text-stone-600 flex items-center gap-1">
                <Mail className="w-3 h-3 text-[#854D0E]" />
                Alamat Email Pemulihan:
              </label>
              <input
                type="email"
                required
                value={recoveryEmail}
                onChange={(e) => setRecoveryEmail(e.target.value)}
                placeholder="nama@email.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E8E2D8] text-xs font-semibold text-stone-800 outline-none focus:border-[#854D0E] shadow-2xs transition"
              />
            </div>

            <button
              type="submit"
              disabled={isSendingEmail}
              className="w-full py-2.5 px-4 rounded-xl bg-[#854D0E] hover:bg-[#713F12] text-white font-bold text-xs shadow-xs active:scale-95 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Mail className="w-4 h-4" />
              <span>{isSendingEmail ? "Mengirim..." : "Kirim Kode Reset ke Email"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode("verify");
                setErrorMsg(null);
                setSuccessMsg(null);
                setBiometricHint(null);
              }}
              className="w-full py-1.5 text-xs font-bold text-stone-500 hover:text-stone-800 transition cursor-pointer flex items-center justify-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke Layar Kunci</span>
            </button>
          </form>
        ) : isBiometricDefaultVerify ? (
          /* ============================================================== */
          /* TAMPILAN DEFAULT SIDIK JARI (OTOMATIS PINDAI ALA APP LOCK HP)  */
          /* ============================================================== */
          <div className="w-full max-w-[280px] flex flex-col items-center space-y-5 pt-2">
            {/* Lingkaran Pemindai Sidik Jari Interaktif */}
            <div className="relative flex items-center justify-center py-2">
              {isBiometricLoading && (
                <>
                  <span className="absolute w-32 h-32 rounded-full bg-amber-300/25 animate-ping" />
                  <span className="absolute w-28 h-28 rounded-full border-2 border-[#854D0E]/30 animate-pulse" />
                </>
              )}
              <button
                type="button"
                onClick={() => triggerBiometricUnlock(false)}
                disabled={isBiometricLoading}
                aria-label="Pindai Sidik Jari untuk Masuk"
                className={`relative z-10 w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center border-2 transition-all cursor-pointer active:scale-95 ${
                  isBiometricLoading
                    ? "bg-[#854D0E] border-[#854D0E] text-white shadow-lg shadow-amber-900/20"
                    : "bg-white hover:bg-amber-50 border-amber-300/90 text-[#854D0E] shadow-md"
                }`}
              >
                {isBiometricLoading ? (
                  <Fingerprint className="w-12 h-12 sm:w-14 sm:h-14 animate-pulse" />
                ) : (
                  <Fingerprint className="w-12 h-12 sm:w-14 sm:h-14" />
                )}
              </button>
            </div>

            {/* Status Pemindaian */}
            <div className="space-y-1.5 text-center">
              <div
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${
                  isBiometricLoading
                    ? "bg-amber-50 border-amber-200 text-[#854D0E]"
                    : "bg-white border-[#E8E2D8] text-stone-600"
                }`}
              >
                {isBiometricLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#854D0E]" />
                ) : (
                  <Fingerprint className="w-3.5 h-3.5 text-[#854D0E]" />
                )}
                <span>
                  {isBiometricLoading
                    ? "Menunggu sensor sidik jari..."
                    : "Ketuk ikon untuk pindai sidik jari"}
                </span>
              </div>

              {biometricHint && (
                <p className="text-[11px] text-stone-500 leading-relaxed px-2">
                  {biometricHint}
                </p>
              )}
            </div>

            {/* Pemisah & Opsi Beralih ke PIN 6-Digit */}
            <div className="w-full space-y-2.5 pt-1">
              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-stone-400">
                <span className="h-px flex-1 bg-[#E8E2D8]" />
                <span>atau cara lain</span>
                <span className="h-px flex-1 bg-[#E8E2D8]" />
              </div>

              <button
                type="button"
                onClick={handleSwitchToPin}
                className="w-full py-2.5 px-4 rounded-2xl bg-white hover:bg-stone-100/80 active:scale-95 border border-[#E8E2D8] text-stone-800 font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <KeyRound className="w-4 h-4 text-[#854D0E]" />
                <span>Masuk dengan PIN 6-Digit</span>
              </button>
            </div>

            {/* Tautan Lupa PIN */}
            <button
              type="button"
              onClick={() => {
                abortPendingBiometric();
                setMode("forgot_email");
                setEnteredPin("");
                setErrorMsg(null);
                setSuccessMsg(null);
                setBiometricHint(null);
              }}
              className="text-xs font-bold text-stone-500 hover:text-stone-800 transition cursor-pointer flex items-center gap-1"
            >
              <Mail className="w-3.5 h-3.5 text-stone-400" />
              <span>Lupa PIN? Reset via Email</span>
            </button>
          </div>
        ) : (
          /* ============================================================== */
          /* TAMPILAN STANDAR NUMPAD (VERIFY, SETUP, CONFIRM, FORGOT_OTP)   */
          /* ============================================================== */
          <>
            {/* Indikator 6 Digit Bulat */}
            <div className="flex items-center gap-3 py-1">
              {[0, 1, 2, 3, 4, 5].map((index) => {
                const isFilled = index < enteredPin.length;
                return (
                  <div
                    key={index}
                    className={`w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full transition-all duration-200 border ${
                      isFilled
                        ? "bg-[#854D0E] border-[#854D0E] scale-110 shadow-xs"
                        : "bg-white border-[#D6CEC2]"
                    }`}
                  />
                );
              })}
            </div>

            {/* Numpad Sentuh Mobile Ramah */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3 w-full max-w-[260px] pt-1">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleKeyPress(digit)}
                  className="h-13 sm:h-14 rounded-2xl bg-white hover:bg-stone-100/80 active:bg-amber-100/60 active:scale-95 border border-[#E8E2D8] text-xl font-bold text-stone-800 shadow-xs transition-all flex items-center justify-center cursor-pointer"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={handleClear}
                className="h-13 sm:h-14 rounded-2xl bg-[#FAF7F2] hover:bg-stone-200/50 active:scale-95 text-xs font-bold text-stone-500 transition-all flex items-center justify-center cursor-pointer"
              >
                Hapus
              </button>
              <button
                type="button"
                onClick={() => handleKeyPress("0")}
                className="h-13 sm:h-14 rounded-2xl bg-white hover:bg-stone-100/80 active:bg-amber-100/60 active:scale-95 border border-[#E8E2D8] text-xl font-bold text-stone-800 shadow-xs transition-all flex items-center justify-center cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="h-13 sm:h-14 rounded-2xl bg-[#FAF7F2] hover:bg-stone-200/50 active:scale-95 text-stone-600 transition-all flex items-center justify-center cursor-pointer"
                title="Backspace"
              >
                <Delete className="w-5 h-5" />
              </button>
            </div>

            {/* Tombol Masuk Alternatif dengan Sidik Jari (2 Cara Masuk) */}
            {!isChangeMode &&
              mode === "verify" &&
              biometricEnabled &&
              biometricAvailability?.platformAvailable && (
                <div className="w-full max-w-[260px] pt-1 space-y-2">
                  <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-stone-400">
                    <span className="h-px flex-1 bg-[#E8E2D8]" />
                    <span>atau cara lain</span>
                    <span className="h-px flex-1 bg-[#E8E2D8]" />
                  </div>
                  <button
                    type="button"
                    onClick={handleSwitchToBiometric}
                    disabled={isBiometricLoading}
                    className="w-full py-2.5 px-4 rounded-2xl bg-amber-50 hover:bg-amber-100/80 active:scale-95 border border-amber-300/80 text-[#854D0E] font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {isBiometricLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Fingerprint className="w-4 h-4" />
                    )}
                    <span>
                      {isBiometricLoading
                        ? "Memverifikasi Sidik Jari..."
                        : "Masuk dengan Sidik Jari"}
                    </span>
                  </button>
                </div>
              )}

            {/* Tombol Bantuan Tambahan di Bawah Numpad */}
            {!isChangeMode && mode === "verify" && (
              <div className="flex flex-col items-center gap-1.5 pt-2">
                {!biometricEnabled && biometricAvailability?.platformAvailable && (
                  <p className="text-[11px] font-medium text-stone-400 flex items-center gap-1">
                    <Fingerprint className="w-3.5 h-3.5 text-[#854D0E]" />
                    <span>Sidik jari bisa diaktifkan di menu Keamanan</span>
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMode("forgot_email");
                    setEnteredPin("");
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className="text-xs font-bold text-stone-500 hover:text-stone-800 transition cursor-pointer flex items-center gap-1"
                >
                  <Mail className="w-3.5 h-3.5 text-stone-400" />
                  <span>Lupa PIN? Reset via Email</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("setup");
                    setEnteredPin("");
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className="text-[11px] font-medium text-stone-400 hover:text-[#854D0E] transition cursor-pointer"
                >
                  Belum punya PIN? <span className="underline font-bold text-[#854D0E]">Buat PIN Baru</span>
                </button>
              </div>
            )}

            {!isChangeMode && mode === "forgot_otp" && (
              <div className="flex flex-col items-center gap-1.5 pt-2">
                {generatedOtp && (
                  <button
                    type="button"
                    onClick={() => {
                      const subject = encodeURIComponent("[Tokyo Neko] Kode Verifikasi Reset PIN");
                      const body = encodeURIComponent(
                        `Halo,\n\nKode verifikasi reset PIN Tokyo Neko Anda adalah: ${generatedOtp}\n\nMasukkan kode ini pada aplikasi untuk membuat PIN baru.\n\nSalam,\nTokyo Neko FinPlan`
                      );
                      window.open(`mailto:${recoveryEmail}?subject=${subject}&body=${body}`, "_blank");
                    }}
                    className="text-xs font-bold text-[#854D0E] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Buka Aplikasi Email Anda</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMode("forgot_email");
                    setEnteredPin("");
                    setErrorMsg(null);
                  }}
                  className="text-[11px] font-medium text-stone-400 hover:text-stone-700 transition cursor-pointer"
                >
                  ← Ganti / Kirim Ulang Email
                </button>
              </div>
            )}

            {!isChangeMode && mode === "setup" && isConfigured && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMode("verify");
                    setEnteredPin("");
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className="text-xs font-bold text-stone-500 hover:text-[#854D0E] transition cursor-pointer"
                >
                  Sudah punya PIN? <span className="underline font-bold text-[#854D0E]">Masuk di sini →</span>
                </button>
              </div>
            )}
          </>
        )}

        {/* Footer Brand */}
        <div className="pt-1">
          <p className="text-[10px] text-stone-400 font-mono tracking-widest uppercase">
            TOKYO NEKO • PRIVASI TERJAGA 🐾
          </p>
        </div>
      </div>
    </div>
  );
};
