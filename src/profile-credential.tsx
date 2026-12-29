import { CredentialQR } from "./credential-qr";
import { useEffect, useRef, type CSSProperties } from "react";
import { playerLevels, profileFrameMilestones, type CredentialProgress } from "../shared/progression";
import { AchievementSprite } from "./achievement-icon";
import { imageUrl, type Person } from "./api";
import levelShieldArt from "./assets/level-shield.webp";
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
    const node = shield.current;
    if (!leveledUp || !node) return;
    node.dataset.levelUp = "true";
    const clear = () => { delete node.dataset.levelUp; };
    node.addEventListener("animationend", clear, { once: true });
    return () => { node.removeEventListener("animationend", clear); clear(); };
  }, [level]);

  return <div className="credential-level" ref={shield} title={title}>
    <img src={levelShieldArt} width={288} height={189} alt="" />
    <div className="credential-level-value">
      <span>Nível</span><strong>{String(level).padStart(2, "0")}</strong>
    </div>
  </div>;
}

type CredentialProps = {
  person: Person;
  bio?: string;
  progress?: CredentialProgress;
  loading: boolean;
  compact?: boolean;
  showProgress: boolean;
  publicationsHref?: string;
  onOptions?: () => void;
  achievementsActive?: boolean;
  onXpGuide: () => void;
};

export function ProfileCredential({ person, bio, progress, loading, compact, showProgress, publicationsHref, onOptions, achievementsActive, onXpGuide }: CredentialProps) {
  const AvatarFrame = publicationsHref ? "a" : "div";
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

  return <section className={"profile-credential" + (compact ? " profile-credential-compact" : "")} aria-label={"Perfil de " + person.name}>
    <div className="profile-card credential-border">
      {!compact && <span className="theme-credential-gif" aria-hidden="true" />}
      <div className="credential-console-label" aria-hidden="true">GAME BOY <span><i>C</i><i>O</i><i>L</i><i>O</i><i>R</i></span></div>
      <div className="credential-outline">
        <div className="credential-paper">
          <div className="credential-stripes" aria-hidden="true" />
          <div className="credential-identity">
            <AvatarFrame className="credential-avatar" href={publicationsHref} aria-label={publicationsHref ? `Ver publicações de ${person.name}` : undefined} style={frame ? { "--credential-avatar-border": frame.color } as CSSProperties : undefined}>
              <Avatar person={person} size="large" />
            </AvatarFrame>
            <div className="credential-info">
              <div className="credential-name">
                <h1>{person.name}</h1>
                {person.nickname && <p className="credential-nickname">@{person.nickname}</p>}
                {credential && <p className="credential-member">
                  <span aria-label={`Número de membro ${credential.number}`}>
                    <Icon name="user" className="credential-arcade-icon" />
                    <small>ID </small><strong>#{String(credential.number).padStart(4, "0")}</strong>
                  </span>
                  <span>
                    <Icon name="calendar" className="credential-arcade-icon" />
                    <small>Desde </small><span className="credential-joined">{joined}</span>
                  </span>
                </p>}
              </div>
              {showProgress && !compact && (progress ? <div className="credential-progress">
                <LevelShield level={progress.level} title={progress.title} />
                <div className="credential-xp">
                  <p className="credential-xp-count">{xpText}</p>
                  {nextLevel && <p className="credential-xp-next">Faltam {formatXp.format(Math.max(0, target - earned))} XP</p>}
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
          {!compact && (bio || person.cover) && <div className="credential-extra">
            {bio && <p className="credential-bio">{bio}</p>}
            {person.cover && <img className="credential-cover" src={imageUrl(person.cover)} alt="Foto de capa" loading="lazy" />}
          </div>}
          {!compact && <div className="console-stage" aria-hidden="true" />}
          {!compact && <a className="credential-achievements" href={`#/perfil/${person.id}/conquistas`} aria-label="Ver todas as conquistas">
            <span className="credential-achievements-label" aria-hidden="true">Conquistas <Icon name="arrow" /></span>
            {badgeCodes.length ? <span className="credential-badges">
              {badgeCodes.map((code) => <span className="credential-badge" key={code}><AchievementSprite code={code} size={31} /></span>)}
              {remaining > 0 && <span className="credential-badge credential-badge-more" title={`${remaining} conquistas adicionais`}>+{remaining}</span>}
            </span> : <span className="credential-status">{
              progress ? "Nenhuma conquista desbloqueada." : loading ? "Carregando conquistas…" : "Conquistas indisponíveis."
            }</span>}
          </a>}
          {compact && <a className="credential-compact-achievements" href={`#/perfil/${person.id}/conquistas`} aria-current={achievementsActive ? "page" : undefined}><Icon name="trophy" />Conquistas <Icon name="arrow" /></a>}
        </div>
      </div>
    </div>
    {onOptions && <div className="profile-credential-controls">
      <div className="credential-actions"><CredentialQR name={person.name} number={credential?.number} shortLabel /></div>
      <button className="secondary profile-options-button" type="button" onClick={event => {
        event.currentTarget.focus({ preventScroll: true });
        onOptions();
      }} aria-label="Opções do perfil" aria-haspopup="dialog"><Icon name="more" /></button>
    </div>}
  </section>;
}
