import { useMemo } from 'react';
import { renderIcon } from '../game/iconArt';

interface IconProps {
  /** Clé d'icône (voir `game/iconArt`). */
  k: string;
  /** Taille en px (largeur = hauteur). Défaut 20. */
  size?: number;
  /** Emoji d'appoint affiché si l'icône est inconnue. */
  fallback?: string;
  className?: string;
  title?: string;
}

/**
 * Icône pixel-art (Canvas 2D) rendue en `<img>` avec `image-rendering: pixelated`.
 * Remplace les emojis de l'UI. `k` = clé dans `game/iconArt` (ex. `attack`,
 * `sword`, `chest`). Si la clé est inconnue, affiche `fallback` (emoji) ou rien.
 */
export default function Icon({ k, size = 20, fallback, className, title }: IconProps) {
  const src = useMemo(() => renderIcon(k), [k]);
  if (!src) {
    return fallback ? <span className="icon-fallback">{fallback}</span> : null;
  }
  return (
    <img
      className={className ? `icon ${className}` : 'icon'}
      src={src}
      width={size}
      height={size}
      alt={title ?? k}
      title={title}
      style={{ width: size, height: size }}
    />
  );
}
