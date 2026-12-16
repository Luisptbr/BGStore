import type {
  ITurnstileVerifier,
  TurnstileVerificationInput,
  TurnstileVerificationResult,
} from "@core/application/ports/security.ports";

const CLOUDFLARE_VERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const VERIFY_TIMEOUT_MS = 5000;

interface CloudflareSiteverifyResponse {
  success: boolean;
  "error-codes"?: string[];
  action?: string;
  hostname?: string;
}

type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<Pick<Response, "ok" | "json">>;

/**
 * Verificador server-side do Cloudflare Turnstile (fail-closed).
 * Valida sucesso criptográfico, action esperada (anti-replay entre formulários) e hostname.
 * Desenvolvedor: Luis "BG"
 */
export class CloudflareTurnstileVerifier implements ITurnstileVerifier {
  private readonly secretKey: string;
  private readonly fetchImpl: FetchLike;

  constructor(secretKey: string, fetchImpl: FetchLike = fetch) {
    if (!secretKey) {
      throw new Error("TURNSTILE_SECRET_KEY é obrigatória.");
    }

    this.secretKey = secretKey;
    this.fetchImpl = fetchImpl;
  }

  public async verify(
    input: TurnstileVerificationInput,
  ): Promise<TurnstileVerificationResult> {
    const sanitizedToken = input.token.trim();

    if (!sanitizedToken) {
      return {
        success: false,
        errorCodes: ["missing-input-response"],
      };
    }

    const body = new URLSearchParams();
    body.set("secret", this.secretKey);
    body.set("response", sanitizedToken);

    if (input.remoteIp) {
      body.set("remoteip", input.remoteIp);
    }

    try {
      const response = await this.fetchImpl(CLOUDFLARE_VERIFY_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: body.toString(),
        signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
      });

      if (!response.ok) {
        return {
          success: false,
          errorCodes: ["turnstile-http-error"],
        };
      }

      const data = (await response.json()) as CloudflareSiteverifyResponse;
      const errorCodes = Array.isArray(data["error-codes"]) ? data["error-codes"] : [];

      if (!data.success) {
        return {
          success: false,
          errorCodes: errorCodes.length > 0 ? errorCodes : ["verification-failed"],
          action: data.action,
          hostname: data.hostname,
        };
      }

      if (input.expectedAction && data.action && data.action !== input.expectedAction) {
        return {
          success: false,
          errorCodes: ["action-mismatch"],
          action: data.action,
          hostname: data.hostname,
        };
      }

      if (
        input.expectedHostname &&
        data.hostname &&
        data.hostname.toLowerCase() !== input.expectedHostname.toLowerCase()
      ) {
        return {
          success: false,
          errorCodes: ["hostname-mismatch"],
          action: data.action,
          hostname: data.hostname,
        };
      }

      return {
        success: true,
        errorCodes: [],
        action: data.action,
        hostname: data.hostname,
      };
    } catch {
      return {
        success: false,
        errorCodes: ["verification-request-failed"],
      };
    }
  }
}
