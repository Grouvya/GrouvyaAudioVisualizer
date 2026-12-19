function fitLabel(text, maxWidth, measure) {
  if (measure(text) <= maxWidth) return text;
  const ellipsis = '…';
  if (measure(ellipsis) > maxWidth) return '';
  const chars = Array.from(text);
  let low = 0;
  let high = chars.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (measure(chars.slice(0, mid).join('') + ellipsis) <= maxWidth) low = mid;
    else high = mid - 1;
  }
  return chars.slice(0, low).join('') + ellipsis;
}

export function layoutSocialAccounts(accounts, width, height, position, measure) {
  if (width <= 0 || height <= 0) return [];
  const scale = Math.min(width, height) / 1080;
  const pillH = 44 * scale;
  const gap = 10 * scale;
  const padX = 42 * scale;
  const padY = 40 * scale;
  const iconR = 14 * scale;
  const valid = accounts.filter((account) => typeof account?.handle === 'string' && account.handle.trim());
  const capacity = Math.max(0, Math.floor((height - 2 * padY + gap) / (pillH + gap)));
  if (!capacity || !valid.length) return [];
  const hidden = valid.length > capacity ? valid.length - capacity + 1 : 0;
  const visible = valid.slice(0, hidden ? capacity - 1 : capacity);
  if (hidden) visible.push({ handle: `+${hidden}`, platform: null });
  const right = position.endsWith('right');
  const bottom = position.startsWith('bottom');

  return visible.map((account, index) => {
    const hasIcon = account.platform !== null;
    const leading = hasIcon ? 20 * scale + iconR * 2 : 17 * scale;
    const trailing = 14 * scale;
    const maxTextWidth = Math.max(0, Math.min(540 * scale, width - 2 * padX - leading - trailing));
    const label = fitLabel(account.handle.trim(), maxTextWidth, measure);
    const pillW = leading + measure(label) + trailing;
    return {
      platform: account.platform,
      label,
      x: right ? width - padX - pillW : padX,
      y: bottom ? height - padY - pillH - index * (pillH + gap) : padY + index * (pillH + gap),
      width: pillW,
      height: pillH,
      iconR,
      iconX: 10 * scale + iconR,
      textX: leading,
    };
  });
}
