export const withAlpha = (color: string, alpha: number): string => {
  const clamped = Math.max(0, Math.min(1, alpha));

  if (color.startsWith('#')) {
    const hex = color.replace('#', '');
    const normalized = hex.length === 3
      ? hex
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : hex;
    const intVal = parseInt(normalized, 16);
    const r = (intVal >> 16) & 255;
    const g = (intVal >> 8) & 255;
    const b = intVal & 255;
    return `rgba(${r}, ${g}, ${b}, ${clamped})`;
  }

  if (color.startsWith('rgba')) {
    const parts = color
      .replace(/rgba|\(|\)|\s/g, '')
      .split(',')
      .map((value) => value.trim())
      .slice(0, 3);
    if (parts.length === 3) {
      return `rgba(${parts[0]}, ${parts[1]}, ${parts[2]}, ${clamped})`;
    }
  }

  if (color.startsWith('rgb')) {
    const parts = color
      .replace(/rgb|\(|\)|\s/g, '')
      .split(',')
      .map((value) => value.trim());
    if (parts.length >= 3) {
      return `rgba(${parts[0]}, ${parts[1]}, ${parts[2]}, ${clamped})`;
    }
  }

  return color;
};
