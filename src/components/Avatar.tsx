import { useState } from 'react';
import { usePhoto } from '../lib/photos.ts';
import { initials } from '../lib/playerMeta.ts';

function hue(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 360;
  return h;
}

export function Avatar({ title, name, size = 44, ring }: { title?: string; name: string; size?: number; ring?: string }) {
  const url = usePhoto(title);
  const [broken, setBroken] = useState(false);
  const h = hue(name);
  return (
    <span
      className={`avatar ${ring ?? ''}`}
      style={{ width: size, height: size, fontSize: size * 0.36, ['--h' as string]: h }}
      aria-hidden
    >
      {url && !broken ? <img src={url} alt="" loading="lazy" onError={() => setBroken(true)} /> : <span className="avatar-initials">{initials(name)}</span>}
    </span>
  );
}
