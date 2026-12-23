"use client";

/**
 * Layanan Autentikasi Biometrik / Sidik Jari (WebAuthn Platform Authenticator)
 * - Mendukung Fingerprint Android, Touch ID / Face ID iOS & macOS, dan Windows Hello
 * - Berjalan murni di sisi klien (WebAuthn + Web Crypto API verification)
 * - Memerlukan Secure Context (HTTPS atau http://localhost)
 */

const BIOMETRIC_STORAGE_KEYS = {
  CREDENTIALS: "tokyo_neko_biometric_creds_v1",
  USER_HANDLE: "tokyo_neko_biometric_userid_v1",
  AUTO_PROMPT: "tokyo_neko_biometric_auto_v1",
};

export interface BiometricCredentialRecord {
  id: string; // base64url credential ID
  publicKeySpki?: string; // base64url SubjectPublicKeyInfo DER
  alg?: number; // COSE algorithm (-7 ES256, -257 RS256)
  label: string;
  rpId: string;
  createdAt: number;
}

export interface BiometricAvailability {
  supported: boolean;
  platformAvailable: boolean;
  reason?: "not_secure_context" | "unsupported_browser" | "no_platform_authenticator";
  message?: string;
}

export interface BiometricActionResult {
  success: boolean;
  message: string;
  cancelled?: boolean;
  aborted?: boolean;
  record?: BiometricCredentialRecord;
}

function bufferToBase64Url(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

function arraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  for (let i = 0; i < a.byteLength; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function concatUint8Arrays(a: Uint8Array, b: Uint8Array): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(a.byteLength + b.byteLength);
  const combined = new Uint8Array(buffer);
  combined.set(a, 0);
  combined.set(b, a.byteLength);
  return combined;
}

/**
 * Konversi signature ECDSA ASN.1 DER (dari WebAuthn) ke IEEE P-1363 raw (r || s) untuk Web Crypto API
 */
function derSignatureToP1363(der: Uint8Array, coordinateLength = 32): Uint8Array<ArrayBuffer> | null {
  try {
    let offset = 0;
    if (der[offset++] !== 0x30) return null;

    let seqLen = der[offset++];
    if (seqLen & 0x80) {
      const lenBytes = seqLen & 0x7f;
      seqLen = 0;
      for (let i = 0; i < lenBytes; i++) {
        seqLen = (seqLen << 8) | der[offset++];
      }
    }

    if (der[offset++] !== 0x02) return null;
    const rLen = der[offset++];
    const rBytes = der.slice(offset, offset + rLen);
    offset += rLen;

    if (der[offset++] !== 0x02) return null;
    const sLen = der[offset++];
    const sBytes = der.slice(offset, offset + sLen);

    const normalize = (bytes: Uint8Array): Uint8Array => {
      let start = 0;
      while (start < bytes.length - 1 && bytes[start] === 0x00) {
        start++;
      }
      const trimmed = bytes.slice(start);
      if (trimmed.length > coordinateLength) {
        return trimmed.slice(trimmed.length - coordinateLength);
      }
      const padded = new Uint8Array(coordinateLength);
      padded.set(trimmed, coordinateLength - trimmed.length);
      return padded;
    };

    const resultBuffer = new ArrayBuffer(coordinateLength * 2);
    const result = new Uint8Array(resultBuffer);
    result.set(normalize(rBytes), 0);
    result.set(normalize(sBytes), coordinateLength);
    return result;
  } catch {
    return null;
  }
}

function detectDeviceLabel(): string {
  if (typeof navigator === "undefined") return "Perangkat Ini";
  const ua = navigator.userAgent || "";
  if (/iPhone|iPad|iPod/i.test(ua)) return "iPhone / iPad (Face ID / Touch ID)";
  if (/Android/i.test(ua)) return "Android (Sidik Jari / Biometrik)";
  if (/Macintosh|Mac OS X/i.test(ua)) return "Mac (Touch ID)";
  if (/Windows/i.test(ua)) return "Windows (Windows Hello)";
  return "Perangkat Ini";
}

function getOrCreateUserHandle(): Uint8Array<ArrayBuffer> {
  const existing = localStorage.getItem(BIOMETRIC_STORAGE_KEYS.USER_HANDLE);
  if (existing) {
    try {
      const decoded = base64UrlToUint8Array(existing);
      if (decoded.byteLength >= 8) return decoded;
    } catch {
      // ignore invalid value and regenerate
    }
  }
  const buffer = new ArrayBuffer(16);
  const bytes = new Uint8Array(buffer);
  crypto.getRandomValues(bytes);
  localStorage.setItem(BIOMETRIC_STORAGE_KEYS.USER_HANDLE, bufferToBase64Url(bytes));
  return bytes;
}

function readAllCredentials(): BiometricCredentialRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(BIOMETRIC_STORAGE_KEYS.CREDENTIALS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is BiometricCredentialRecord =>
        typeof item === "object" &&
        item !== null &&
        typeof item.id === "string" &&
        typeof item.rpId === "string"
    );
  } catch {
    return [];
  }
}

function writeAllCredentials(records: BiometricCredentialRecord[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(BIOMETRIC_STORAGE_KEYS.CREDENTIALS, JSON.stringify(records));
}

function mapWebAuthnError(err: unknown, mode: "register" | "authenticate"): string {
  const name = err instanceof DOMException || err instanceof Error ? err.name : "";
  switch (name) {
    case "NotAllowedError":
      return mode === "register"
        ? "Pendaftaran sidik jari dibatalkan atau waktu habis. Pastikan kunci layar / sidik jari perangkat sudah aktif."
        : "Verifikasi sidik jari dibatalkan atau waktu habis. Silakan coba lagi atau gunakan PIN.";
    case "InvalidStateError":
      return "Sidik jari perangkat ini sudah terdaftar sebelumnya.";
    case "NotFoundError":
      return "Data sidik jari tidak ditemukan di perangkat ini. Silakan daftar ulang di menu Keamanan.";
    case "SecurityError":
      return "Sidik jari hanya dapat digunakan pada koneksi aman (HTTPS atau localhost).";
    case "NotSupportedError":
      return "Perangkat atau browser ini tidak mendukung metode sidik jari yang diminta.";
    default:
      return err instanceof Error && err.message
        ? err.message
        : "Gagal memproses verifikasi biometrik perangkat.";
  }
}

export class BiometricAuthService {
  /**
   * Mengecek ketersediaan WebAuthn & Platform Authenticator (Sidik Jari / Face ID / Windows Hello)
   */
  public static async getAvailability(): Promise<BiometricAvailability> {
    if (typeof window === "undefined") {
      return {
        supported: false,
        platformAvailable: false,
        reason: "unsupported_browser",
      };
    }

    if (!window.isSecureContext) {
      return {
        supported: false,
        platformAvailable: false,
        reason: "not_secure_context",
        message:
          "Fitur sidik jari hanya aktif di koneksi aman (HTTPS atau localhost). Gunakan PIN jika membuka lewat alamat IP lokal.",
      };
    }

    if (
      typeof window.PublicKeyCredential === "undefined" ||
      typeof navigator.credentials === "undefined" ||
      typeof crypto === "undefined" ||
      typeof crypto.subtle === "undefined"
    ) {
      return {
        supported: false,
        platformAvailable: false,
        reason: "unsupported_browser",
        message: "Browser ini belum mendukung autentikasi biometrik WebAuthn.",
      };
    }

    try {
      const available =
        await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      if (!available) {
        return {
          supported: true,
          platformAvailable: false,
          reason: "no_platform_authenticator",
          message:
            "Sensor biometrik (Sidik Jari / Face ID / Windows Hello) belum tersedia atau belum diaktifkan di perangkat ini.",
        };
      }
      return { supported: true, platformAvailable: true };
    } catch {
      return {
        supported: true,
        platformAvailable: false,
        reason: "no_platform_authenticator",
        message: "Tidak dapat mendeteksi sensor biometrik perangkat.",
      };
    }
  }

  /**
   * Mengambil kredensial biometrik yang terdaftar untuk origin/hostname saat ini
   */
  public static getCredentialsForCurrentOrigin(): BiometricCredentialRecord[] {
    if (typeof window === "undefined") return [];
    const currentRpId = window.location.hostname;
    return readAllCredentials().filter((c) => c.rpId === currentRpId);
  }

  /**
   * Mengecek apakah sidik jari sudah diaktifkan pada perangkat & domain ini
   */
  public static isEnabledOnThisDevice(): boolean {
    return this.getCredentialsForCurrentOrigin().length > 0;
  }

  /**
   * Mengecek apakah mode otomatis pindai sidik jari (default saat layar kunci tampil) aktif.
   * Default: true (otomatis langsung memindai sidik jari seperti App Lock bawaan HP).
   */
  public static isAutoPromptEnabled(): boolean {
    if (typeof window === "undefined") return true;
    return localStorage.getItem(BIOMETRIC_STORAGE_KEYS.AUTO_PROMPT) !== "false";
  }

  /**
   * Mengatur apakah sidik jari otomatis dipicu saat layar kunci muncul
   */
  public static setAutoPromptEnabled(enabled: boolean): void {
    if (typeof window === "undefined") return;
    localStorage.setItem(BIOMETRIC_STORAGE_KEYS.AUTO_PROMPT, enabled ? "true" : "false");
  }

  /**
   * Mendaftarkan sidik jari / biometrik perangkat untuk login
   */
  public static async register(
    accountEmail?: string
  ): Promise<BiometricActionResult> {
    const availability = await this.getAvailability();
    if (!availability.supported || !availability.platformAvailable) {
      return {
        success: false,
        message: availability.message || "Perangkat tidak mendukung sidik jari.",
      };
    }

    try {
      const rpId = window.location.hostname;
      const challengeBuffer = new ArrayBuffer(32);
      const challenge = new Uint8Array(challengeBuffer);
      crypto.getRandomValues(challenge);

      const userHandle = getOrCreateUserHandle();
      const userName = accountEmail && accountEmail.includes("@")
        ? accountEmail
        : "pemilik@tokyoneko.app";

      const credential = (await navigator.credentials.create({
        publicKey: {
          rp: {
            name: "Tokyo Neko FinPlan",
            id: rpId,
          },
          user: {
            id: userHandle,
            name: userName,
            displayName: "Pemilik Tokyo Neko",
          },
          challenge,
          pubKeyCredParams: [
            { type: "public-key", alg: -7 }, // ES256 (ECDSA P-256)
            { type: "public-key", alg: -257 }, // RS256 (RSASSA-PKCS1-v1_5)
          ],
          authenticatorSelection: {
            authenticatorAttachment: "platform",
            userVerification: "required",
            residentKey: "preferred",
          },
          timeout: 60000,
          attestation: "none",
        },
      })) as PublicKeyCredential | null;

      if (!credential) {
        return {
          success: false,
          message: "Pendaftaran sidik jari tidak mengembalikan kredensial.",
        };
      }

      const response = credential.response as AuthenticatorAttestationResponse;
      let publicKeySpki: string | undefined;
      let alg: number | undefined;

      if (typeof response.getPublicKey === "function") {
        const spki = response.getPublicKey();
        if (spki) {
          publicKeySpki = bufferToBase64Url(spki);
        }
      }
      if (typeof response.getPublicKeyAlgorithm === "function") {
        alg = response.getPublicKeyAlgorithm();
      }

      const record: BiometricCredentialRecord = {
        id: bufferToBase64Url(credential.rawId),
        publicKeySpki,
        alg,
        label: detectDeviceLabel(),
        rpId,
        createdAt: Date.now(),
      };

      // Simpan kredensial untuk rpId saat ini (gantikan kredensial lama di domain yang sama agar rapi)
      const otherOriginCreds = readAllCredentials().filter((c) => c.rpId !== rpId);
      writeAllCredentials([...otherOriginCreds, record]);

      return {
        success: true,
        message: "Sidik jari / biometrik berhasil diaktifkan untuk perangkat ini!",
        record,
      };
    } catch (err) {
      return {
        success: false,
        message: mapWebAuthnError(err, "register"),
      };
    }
  }

  /**
   * Memverifikasi sidik jari / biometrik untuk membuka kunci aplikasi
   */
  public static async authenticate(options?: {
    signal?: AbortSignal;
  }): Promise<BiometricActionResult> {
    const availability = await this.getAvailability();
    if (!availability.supported || !availability.platformAvailable) {
      return {
        success: false,
        message: availability.message || "Sidik jari tidak tersedia di perangkat ini.",
      };
    }

    const creds = this.getCredentialsForCurrentOrigin();
    if (creds.length === 0) {
      return {
        success: false,
        message: "Sidik jari belum diaktifkan di perangkat ini. Masuk dengan PIN terlebih dahulu.",
      };
    }

    try {
      const rpId = window.location.hostname;
      const challengeBuffer = new ArrayBuffer(32);
      const challenge = new Uint8Array(challengeBuffer);
      crypto.getRandomValues(challenge);
      const expectedChallengeB64 = bufferToBase64Url(challenge);

      const assertion = (await navigator.credentials.get({
        signal: options?.signal,
        publicKey: {
          challenge,
          rpId,
          allowCredentials: creds.map((c) => ({
            type: "public-key",
            id: base64UrlToUint8Array(c.id),
            transports: ["internal"],
          })),
          userVerification: "required",
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;

      if (!assertion) {
        return {
          success: false,
          message: "Verifikasi sidik jari gagal atau dibatalkan.",
        };
      }

      const response = assertion.response as AuthenticatorAssertionResponse;

      // 1. Validasi clientDataJSON (type, challenge, origin)
      const clientDataText = new TextDecoder().decode(response.clientDataJSON);
      const clientData = JSON.parse(clientDataText) as {
        type?: string;
        challenge?: string;
        origin?: string;
      };

      if (
        clientData.type !== "webauthn.get" ||
        clientData.challenge !== expectedChallengeB64 ||
        clientData.origin !== window.location.origin
      ) {
        return {
          success: false,
          message: "Validasi data tantangan keamanan WebAuthn tidak cocok.",
        };
      }

      // 2. Validasi authenticatorData (rpIdHash, User Present, User Verified)
      const authData = new Uint8Array(response.authenticatorData);
      if (authData.byteLength < 37) {
        return {
          success: false,
          message: "Data autentikator tidak valid.",
        };
      }

      const expectedRpIdHash = new Uint8Array(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rpId))
      );
      const actualRpIdHash = authData.slice(0, 32);
      if (!arraysEqual(expectedRpIdHash, actualRpIdHash)) {
        return {
          success: false,
          message: "Domain kredensial sidik jari tidak sesuai.",
        };
      }

      const flags = authData[32];
      const isUserPresent = (flags & 0x01) !== 0;
      const isUserVerified = (flags & 0x04) !== 0;
      if (!isUserPresent || !isUserVerified) {
        return {
          success: false,
          message: "Verifikasi biometrik pengguna tidak terpenuhi.",
        };
      }

      // 3. Verifikasi tanda tangan kriptografis jika public key SPKI tersedia
      const assertionIdB64 = bufferToBase64Url(assertion.rawId);
      const matchedCred = creds.find((c) => c.id === assertionIdB64);
      if (!matchedCred) {
        return {
          success: false,
          message: "Kredensial tidak cocok dengan perangkat terdaftar.",
        };
      }

      if (matchedCred.publicKeySpki && (matchedCred.alg === -7 || matchedCred.alg === -257)) {
        const clientDataHash = new Uint8Array(
          await crypto.subtle.digest("SHA-256", response.clientDataJSON)
        );
        const signedData = concatUint8Arrays(authData, clientDataHash);
        const spkiBytes = base64UrlToUint8Array(matchedCred.publicKeySpki);
        const rawSig = new Uint8Array(response.signature);

        if (matchedCred.alg === -7) {
          const p1363Sig = derSignatureToP1363(rawSig, 32);
          if (!p1363Sig) {
            return {
              success: false,
              message: "Format tanda tangan ECDSA tidak valid.",
            };
          }
          const cryptoKey = await crypto.subtle.importKey(
            "spki",
            spkiBytes,
            { name: "ECDSA", namedCurve: "P-256" },
            false,
            ["verify"]
          );
          const verified = await crypto.subtle.verify(
            { name: "ECDSA", hash: "SHA-256" },
            cryptoKey,
            p1363Sig,
            signedData
          );
          if (!verified) {
            return {
              success: false,
              message: "Tanda tangan biometrik tidak valid.",
            };
          }
        } else if (matchedCred.alg === -257) {
          const cryptoKey = await crypto.subtle.importKey(
            "spki",
            spkiBytes,
            { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
            false,
            ["verify"]
          );
          const verified = await crypto.subtle.verify(
            { name: "RSASSA-PKCS1-v1_5" },
            cryptoKey,
            rawSig,
            signedData
          );
          if (!verified) {
            return {
              success: false,
              message: "Tanda tangan biometrik tidak valid.",
            };
          }
        }
      } else {
        console.warn(
          "[BiometricAuth] Public key SPKI tidak tersedia dari browser; verifikasi mengandalkan challenge, origin, rpIdHash, dan flag UP/UV."
        );
      }

      return {
        success: true,
        message: "Verifikasi sidik jari berhasil!",
        record: matchedCred,
      };
    } catch (err) {
      const errName = err instanceof DOMException || err instanceof Error ? err.name : "";
      if (errName === "AbortError") {
        return {
          success: false,
          cancelled: true,
          aborted: true,
          message: "",
        };
      }
      if (errName === "NotAllowedError") {
        return {
          success: false,
          cancelled: true,
          message: mapWebAuthnError(err, "authenticate"),
        };
      }
      return {
        success: false,
        message: mapWebAuthnError(err, "authenticate"),
      };
    }
  }

  /**
   * Menghapus/menonaktifkan sidik jari yang terdaftar pada domain/perangkat ini
   */
  public static disableForCurrentOrigin(): void {
    if (typeof window === "undefined") return;
    const currentRpId = window.location.hostname;
    const remaining = readAllCredentials().filter((c) => c.rpId !== currentRpId);
    writeAllCredentials(remaining);
  }
}
