import { useEffect, useRef, type CSSProperties } from "react";
import { playerLevels, profileFrameMilestones, type ProfileProgress } from "../shared/progression";
import { AchievementSprite } from "./achievement-icon";
import { imageUrl, type Person } from "./api";
import { Avatar, Icon } from "./ui";
import "./profile-credential.css";

const formatXp = new Intl.NumberFormat("pt-BR");
const formatJoined = new Intl.DateTimeFormat("pt-BR", {
  month: "short", year: "numeric", timeZone: "America/Fortaleza",
});

function LevelShield({ level, title }: { level: number; title: string }) {
  const shield = useRef<HTMLDivElement>(null);
  const previousLevel = useRef(level);
  useEffect(() => {
    const leveledUp = level > previousLevel.current;
    previousLevel.current = level;
    if (!leveledUp || matchMedia("(prefers-reduced-motion: reduce)").matches ||
        document.documentElement.dataset.reducedMotion === "true") return;
    const animation = shield.current?.animate([
      { transform: "translateY(0)", filter: "brightness(1)" },
      { transform: "translateY(-3px)", filter: "brightness(1.24)" },
      { transform: "translateY(0)", filter: "brightness(1)" },
    ], { duration: 500, easing: "ease-out" });
    return () => animation?.cancel();
  }, [level]);

  return <div className="credential-level" ref={shield} title={title}>
    <svg viewBox="0 0 72 48" shapeRendering="crispEdges" aria-hidden="true">
      <g fill="#ecb32c" stroke="#211913" strokeWidth="1.5" strokeLinejoin="bevel">
        <path d="M18 43h-6v-2H8v-3H5v-5H2v-6h4v2h3v-3H5v-5H4v-5h4v3h3v-6h4v2h2v9h-3v5h-3v3h4v3h4z" />
        <path d="M18 43h-6v-2H8v-3H5v-5H2v-6h4v2h3v-3H5v-5H4v-5h4v3h3v-6h4v2h2v9h-3v5h-3v3h4v3h4z" transform="translate(72) scale(-1 1)" />
      </g>
      <path fill="#211913" d="M18 1h36v3h5v4h3v25h-3v4h-5v3h-6v3h-6v3H30v-3h-6v-3h-6v-3h-5v-4h-3V8h3V4h5z" />
      <path fill="#efb72b" d="M19 4h34v3h4v4h3v21h-4v4h-5v3h-6v3h-6v2h-6v-2h-6v-3h-6v-3h-5v-4h-4V11h3V7h4z" />
      <path fill="#a72f16" d="M21 7h30v3h4v20h-4v4h-5v3h-6v3h-8v-3h-6v-3h-5v-4h-4V10h4z" />
      <path fill="#ffe18a" d="M20 8h32v2H20zm-4 4h2v17h-2z" />
    </svg>
    <span>Nível</span><strong>{String(level).padStart(2, "0")}</strong>
  </div>;
}

type CredentialProps = {
  person: Person;
  bio?: string;
  progress?: ProfileProgress;
  loading: boolean;
  showProgress: boolean;
  onEdit?: () => void;
  onSettings?: () => void;
  onXpGuide: () => void;
};

export function ProfileCredential({ person, bio, progress, loading, showProgress, onEdit, onSettings, onXpGuide }: CredentialProps) {
  const credential = progress?.credential;
  const badgeCodes = progress?.badgeCodes ?? [];
  const remaining = Math.max(0, (progress?.badgeCount ?? 0) - badgeCodes.length);
  const level = playerLevels[(progress?.level ?? 1) - 1];
  const nextLevel = playerLevels[level.level];
  const target = nextLevel ? nextLevel.xp - level.xp : 0;
  const earned = Math.max(0, (progress?.xp ?? 0) - level.xp);
  const fraction = target ? Math.min(1, earned / target) : 1;
  const frame = profileFrameMilestones.filter((item) => item.level <= level.level).at(-1);
  const xpText = nextLevel ? `XP ${formatXp.format(earned)} / ${formatXp.format(target)}` : "Nível máximo";
  const joined = credential && formatJoined.formatToParts(credential.joined * 1000)
    .filter(({ type }) => type === "month" || type === "year").map(({ value }) => value.replace(".", "")).join("/");

  return <section className="profile-credential" aria-label={"Perfil de " + person.name}>
    <div className="profile-card credential-border">
      <div className="credential-outline">
        <div className="credential-paper">
          <div className="credential-stripes" aria-hidden="true" />
          <div className="credential-identity">
            <div className="credential-avatar" style={frame ? { "--credential-avatar-border": frame.color } as CSSProperties : undefined}>
              <Avatar person={person} size="large" />
            </div>
            <div className="credential-info">
              <h1>{person.name}</h1>
              {person.nickname && <p className="credential-nickname">@{person.nickname}</p>}
              {credential && <p className="credential-member">
                <span aria-label={`Número de membro ${credential.number}`}>ID <strong>#{String(credential.number).padStart(4, "0")}</strong></span>
                <span>Desde {joined}</span>
              </p>}
              {showProgress && (progress ? <div className="credential-progress">
                <LevelShield level={progress.level} title={progress.title} />
                <div className="credential-xp">
                  <p className="credential-xp-count">{xpText}</p>
                  <div className="credential-meter" role="progressbar" aria-label="Experiência neste nível"
                    aria-valuemin={0} aria-valuemax={target || 1} aria-valuenow={target ? Math.min(earned, target) : 1}
                    aria-valuetext={nextLevel ? `${xpText} para o nível ${nextLevel.level}` : xpText}>
                    <span style={{ "--credential-xp-fill": fraction } as CSSProperties} />
                  </div>
                </div>
                <button className="credential-help" type="button" onClick={onXpGuide}
                  aria-label="Como ganhar XP?" title="Como ganhar XP?" />
              </div> : <p className="credential-status" role="status">{loading ? "Carregando progresso…" : "Progresso indisponível."}</p>)}
            </div>
          </div>
          {(bio || person.cover) && <div className="credential-extra">
            {bio && <p className="credential-bio">{bio}</p>}
            {person.cover && <img className="credential-cover" src={imageUrl(person.cover)} alt="Foto de capa" loading="lazy" />}
          </div>}
          <a className="credential-achievements" href={`#/perfil/${person.id}/conquistas`} aria-label="Ver todas as conquistas">
            {badgeCodes.length ? <span className="credential-badges">
              {badgeCodes.map((code) => <span className="credential-badge" key={code}><AchievementSprite code={code} size={31} /></span>)}
              {remaining > 0 && <span className="credential-badge credential-badge-more" title={`${remaining} conquistas adicionais`}>+{remaining}</span>}
            </span> : <span className="credential-status">{
              progress ? "Nenhuma conquista desbloqueada." : loading ? "Carregando conquistas…" : "Conquistas indisponíveis."
            }</span>}
          </a>
        </div>
      </div>
    </div>
    {(onEdit || onSettings) && <div className="credential-actions">
      {onEdit && <button className="secondary" type="button" onClick={onEdit}><Icon name="edit" />Editar perfil</button>}
      {onSettings && <button className="secondary" type="button" onClick={onSettings} aria-label="Configurações do perfil">
        <svg viewBox="0 0 24 24" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
          <path fillRule="evenodd" d="M10 2h4v3h3V4h3v3h-1v3h3v4h-3v3h1v3h-3v-1h-3v3h-4v-3H7v1H4v-3h1v-3H2v-4h3V7H4V4h3v1h3zm0 7v1H9v4h1v1h4v-1h1v-4h-1V9z" />
        </svg>
        Configurações
      </button>}
    </div>}
  </section>;
}
