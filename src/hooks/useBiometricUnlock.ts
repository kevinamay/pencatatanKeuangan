"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import {
  BiometricAuthService,
  BiometricAvailability,
  BiometricCredentialRecord,
} from "@/lib/biometricAuth";
import { PinSecurityService } from "@/lib/pinSecurity";

interface UseBiometricUnlockOptions {
  isCheckingCloud: boolean;
  isChangeMode: boolean;
  isLocked: boolean;
  isVerifyMode: boolean;
  onUnlockSuccess: () => void;
  onError: (message: string) => void;
  onSuccessMessage: (message: string) => void;
  onClearMessages: () => void;
}

export function useBiometricUnlock({
  isCheckingCloud,
  isChangeMode,
  isLocked,
  isVerifyMode,
  onUnlockSuccess,
  onError,
  onSuccessMessage,
  onClearMessages,
}: UseBiometricUnlockOptions) {
  const [availability, setAvailability] = useState<BiometricAvailability | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [records, setRecords] = useState<BiometricCredentialRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [autoEnabled, setAutoEnabled] = useState(true);
  const [unlockMethod, setUnlockMethod] = useState<"biometric" | "pin">("pin");
  const [hint, setHint] = useState<string | null>(null);
  const [lockCycle, setLockCycle] = useState(0);

  const isPromptActiveRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const lastAutoCycleRef = useRef(0);

  const abortPending = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  const refresh = useCallback(async () => {
    const avail = await BiometricAuthService.getAvailability();
    const creds = BiometricAuthService.getCredentialsForCurrentOrigin();
    const isEnabled = creds.length > 0;
    const isAuto = BiometricAuthService.isAutoPromptEnabled();
    setAvailability(avail);
    setRecords(creds);
    setEnabled(isEnabled);
    setAutoEnabled(isAuto);
    return { avail, records: creds, enabled: isEnabled, autoEnabled: isAuto };
  }, []);

  const triggerUnlock = useCallback(
    async (isAuto = false) => {
      if (isAuto && isPromptActiveRef.current) return;

      abortPending();
      const controller = new AbortController();
      abortRef.current = controller;

      onClearMessages();
      setHint(null);
      setIsLoading(true);
      isPromptActiveRef.current = true;

      try {
        const res = await BiometricAuthService.authenticate({
          signal: controller.signal,
        });

        if (abortRef.current !== controller || res.aborted) {
          return;
        }

        if (res.success) {
          PinSecurityService.unlockSession();
          setHint(null);
          onUnlockSuccess();
        } else if (res.cancelled) {
          setHint(
            isAuto
              ? "Ketuk ikon sidik jari di bawah untuk memindai, atau masuk dengan PIN."
              : "Pemindaian dibatalkan. Ketuk ikon sidik jari untuk mencoba lagi atau gunakan PIN."
          );
        } else {
          onError(res.message);
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          isPromptActiveRef.current = false;
          setIsLoading(false);
        }
      }
    },
    [abortPending, onClearMessages, onUnlockSuccess, onError]
  );

  // Otomatis memunculkan sensor sidik jari saat layar kunci tampil (1x per lock cycle)
  useEffect(() => {
    if (
      isCheckingCloud ||
      isChangeMode ||
      !isLocked ||
      !isVerifyMode ||
      unlockMethod !== "biometric" ||
      !enabled ||
      !availability?.platformAvailable ||
      !autoEnabled ||
      lockCycle === 0 ||
      lastAutoCycleRef.current === lockCycle
    ) {
      return;
    }

    if (typeof document !== "undefined" && document.visibilityState !== "visible") {
      return;
    }

    const timer = window.setTimeout(() => {
      if (
        document.visibilityState === "visible" &&
        lastAutoCycleRef.current !== lockCycle
      ) {
        lastAutoCycleRef.current = lockCycle;
        triggerUnlock(true);
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    isCheckingCloud,
    isChangeMode,
    isLocked,
    isVerifyMode,
    unlockMethod,
    enabled,
    availability,
    autoEnabled,
    lockCycle,
    triggerUnlock,
  ]);

  const switchToPin = useCallback(() => {
    abortPending();
    isPromptActiveRef.current = false;
    setIsLoading(false);
    onClearMessages();
    setHint(null);
    setUnlockMethod("pin");
  }, [abortPending, onClearMessages]);

  const switchToBiometricAndScan = useCallback(() => {
    onClearMessages();
    setHint(null);
    setUnlockMethod("biometric");
    triggerUnlock(false);
  }, [onClearMessages, triggerUnlock]);

  const startNewLockCycle = useCallback(
    async (canUseBiometric?: boolean) => {
      const usable =
        canUseBiometric !== undefined
          ? canUseBiometric
          : Boolean(availability?.platformAvailable && enabled);
      if (usable) {
        setUnlockMethod("biometric");
        setHint(null);
        setLockCycle((prev) => prev + 1);
      } else {
        setUnlockMethod("pin");
      }
    },
    [availability, enabled]
  );

  const register = useCallback(
    async (email?: string, onRegistered?: () => void) => {
      onClearMessages();
      setIsLoading(true);
      isPromptActiveRef.current = true;

      try {
        const res = await BiometricAuthService.register(email);
        if (res.success) {
          BiometricAuthService.setAutoPromptEnabled(true);
          await refresh();
          onSuccessMessage(res.message);
          onRegistered?.();
        } else {
          onError(res.message);
        }
      } finally {
        isPromptActiveRef.current = false;
        setIsLoading(false);
      }
    },
    [onClearMessages, refresh, onSuccessMessage, onError]
  );

  const testVerify = useCallback(async () => {
    onClearMessages();
    setIsLoading(true);
    isPromptActiveRef.current = true;

    try {
      const res = await BiometricAuthService.authenticate();
      if (res.success) {
        onSuccessMessage("Sidik jari terverifikasi dengan sukses!");
      } else {
        onError(res.message);
      }
    } finally {
      isPromptActiveRef.current = false;
      setIsLoading(false);
    }
  }, [onClearMessages, onSuccessMessage, onError]);

  const toggleAutoPrompt = useCallback(() => {
    const next = !autoEnabled;
    BiometricAuthService.setAutoPromptEnabled(next);
    setAutoEnabled(next);
    onSuccessMessage(
      next
        ? "Pindai sidik jari otomatis saat buka aplikasi diaktifkan."
        : "Pindai otomatis dimatikan. Anda tetap bisa mengetuk ikon sidik jari secara manual."
    );
  }, [autoEnabled, onSuccessMessage]);

  const disable = useCallback(async () => {
    BiometricAuthService.disableForCurrentOrigin();
    await refresh();
    setUnlockMethod("pin");
    onSuccessMessage("Masuk dengan sidik jari dinonaktifkan untuk perangkat ini.");
  }, [refresh, onSuccessMessage]);

  return {
    availability,
    enabled,
    records,
    isLoading,
    autoEnabled,
    unlockMethod,
    setUnlockMethod,
    hint,
    setHint,
    isPromptActiveRef,
    abortPending,
    refresh,
    triggerUnlock,
    switchToPin,
    switchToBiometricAndScan,
    startNewLockCycle,
    register,
    testVerify,
    toggleAutoPrompt,
    disable,
  };
}
