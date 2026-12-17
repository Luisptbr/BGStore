import { describe, expect, it } from "vitest";
import { isSafeRenderableImageUrl, shouldUnoptimizeImage } from "@presentation/lib/image-url";

describe("image-url helpers", () => {
  describe("isSafeRenderableImageUrl", () => {
    it("aceita URLs HTTPS válidas incluindo Cloudinary e Googleusercontent", () => {
      expect(
        isSafeRenderableImageUrl(
          "https://res.cloudinary.com/demo/image/upload/v1/chatuba/camiseta.webp",
        ),
      ).toBe(true);
      expect(
        isSafeRenderableImageUrl("https://lh3.googleusercontent.com/gg-dl/sample=s2048-rw"),
      ).toBe(true);
    });

    it("aceita caminhos relativos seguros de upload local ou assets estáticos", () => {
      expect(
        isSafeRenderableImageUrl(
          "/api/v1/uploads/products/550e8400-e29b-41d4-a716-446655440000.webp",
        ),
      ).toBe(true);
      expect(isSafeRenderableImageUrl("/images/banner.webp")).toBe(true);
    });

    it("rejeita protocolos inseguros, protocol-relative e valores vazios", () => {
      expect(isSafeRenderableImageUrl("http://site.com/banner.jpg")).toBe(false);
      expect(isSafeRenderableImageUrl("javascript:alert(1)")).toBe(false);
      expect(isSafeRenderableImageUrl("//evil.com/banner.jpg")).toBe(false);
      expect(isSafeRenderableImageUrl("")).toBe(false);
      expect(isSafeRenderableImageUrl(null)).toBe(false);
      expect(isSafeRenderableImageUrl(undefined)).toBe(false);
    });
  });

  describe("shouldUnoptimizeImage", () => {
    it("mantém otimização ativa apenas para Cloudinary e assets locais estáticos", () => {
      expect(
        shouldUnoptimizeImage(
          "https://res.cloudinary.com/demo/image/upload/v1/chatuba/camiseta.webp",
        ),
      ).toBe(false);
      expect(shouldUnoptimizeImage("/images/logo.png")).toBe(false);
    });

    it("marca uploads locais /api/ e domínios HTTPS externos como unoptimized para não quebrar next/image", () => {
      expect(
        shouldUnoptimizeImage("/api/v1/uploads/products/550e8400-e29b-41d4-a716-446655440000.webp"),
      ).toBe(true);
      expect(
        shouldUnoptimizeImage("https://lh3.googleusercontent.com/gg-dl/sample=s2048-rw"),
      ).toBe(true);
      expect(shouldUnoptimizeImage("https://cdn.exemplo.com.br/drop02.webp")).toBe(true);
    });
  });
});
