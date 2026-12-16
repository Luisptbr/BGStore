import { describe, expect, it } from "vitest";
import { detectSafeImageFormat } from "@infra/storage/image-magic-bytes";

describe("detectSafeImageFormat (Validação de Magic Bytes)", () => {
  it("deve reconhecer cabeçalhos binários reais de JPEG, PNG, WebP e AVIF", () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const webp = Buffer.from("RIFF\x00\x00\x00\x00WEBP", "latin1");
    const avif = Buffer.from("\x00\x00\x00\x1cftypavif", "latin1");

    expect(detectSafeImageFormat(jpeg)).toEqual({ extension: "jpg", mimeType: "image/jpeg" });
    expect(detectSafeImageFormat(png)).toEqual({ extension: "png", mimeType: "image/png" });
    expect(detectSafeImageFormat(webp)).toEqual({ extension: "webp", mimeType: "image/webp" });
    expect(detectSafeImageFormat(avif)).toEqual({ extension: "avif", mimeType: "image/avif" });
  });

  it("deve rejeitar SVG, HTML ou buffers curtos disfarçados de imagem", () => {
    const svgFile = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>', "utf8");
    const htmlFile = Buffer.from("<html><body>nao e imagem</body></html>", "utf8");
    const tiny = Buffer.from([0xff, 0xd8]);

    expect(detectSafeImageFormat(svgFile)).toBeNull();
    expect(detectSafeImageFormat(htmlFile)).toBeNull();
    expect(detectSafeImageFormat(tiny)).toBeNull();
  });
});
