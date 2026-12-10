import { useState } from "react";

export function GameLandscape({ landscape, lazy = false }: {
  landscape: string[];
  cover?: string;
  lazy?: boolean;
}) {
  const sources = [...new Set(landscape)];
  const [attempt, setAttempt] = useState(0);
  const source = sources[Math.floor(attempt / 2)];
  if (!source) return null;

  return <div className="game-landscape" aria-hidden="true">
    <img key={attempt} src={source} alt="" width="640" height="360"
      crossOrigin={attempt % 2 === 0 ? "anonymous" : undefined}
      loading={lazy ? "lazy" : "eager"} decoding="async" fetchPriority={lazy ? undefined : "high"}
      referrerPolicy="no-referrer" onLoad={event => { const img = event.currentTarget; if (img.naturalWidth < img.naturalHeight) setAttempt(current => current + 2); }} onError={() => setAttempt(current => current === attempt ? current + 1 : current)} />
  </div>;
}
