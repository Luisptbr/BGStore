"use client";

import Image from "next/image";
import { useEffect, useState, type CSSProperties } from "react";
import { isSafeRenderableImageUrl, shouldUnoptimizeImage } from "@presentation/lib/image-url";

interface StoreImageProps {
  src: string | null | undefined;
  alt: string;
  fill?: boolean;
  priority?: boolean;
  sizes?: string;
  className?: string;
  style?: CSSProperties;
}

/**
 * Componente seguro de imagem da Chatuba Store.
 *
 * - Usa `next/image` com otimização server-side apenas para hosts explicitamente
 *   autorizados em `next.config.ts` (Cloudinary) e assets estáticos locais.
 * - Para uploads locais já padronizados em WebP (`/api/v1/uploads/...`) e URLs
 *   HTTPS externas cadastradas pelo admin, renderiza `<img>` com `referrerPolicy="no-referrer"`
 *   e fallback silencioso caso uma URL externa expire ou exija login.
 *
 * Desenvolvedor: Luis "BG"
 */
export function StoreImage({
  src,
  alt,
  fill = false,
  priority = false,
  sizes,
  className = "",
  style,
}: StoreImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  useEffect(() => {
    if (failedSrc && failedSrc !== src) {
      setFailedSrc(null);
    }
  }, [failedSrc, src]);

  if (!isSafeRenderableImageUrl(src) || failedSrc === src) {
    return null;
  }

  if (!shouldUnoptimizeImage(src)) {
    return (
      <Image
        src={src}
        alt={alt}
        fill={fill}
        priority={priority}
        sizes={sizes}
        style={style}
        className={className}
        onError={() => setFailedSrc(src)}
      />
    );
  }

  const fillClasses = fill ? "absolute inset-0 h-full w-full" : "";
  const combinedClassName = `${fillClasses} ${className}`.trim();

  return (
    // eslint-disable-next-line @next/next/no-img-element -- Hosts externos e uploads locais WebP evitam SSRF/bloqueio de host no /_next/image
    <img
      src={src}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      referrerPolicy="no-referrer"
      style={style}
      className={combinedClassName}
      onError={() => setFailedSrc(src)}
    />
  );
}
