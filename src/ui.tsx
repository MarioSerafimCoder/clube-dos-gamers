import { dismissPanel, usePanel } from "./motion";
import {
  useContext,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import type { Person } from "./api";
import { imageUrl } from "./api";
import { Club } from "./context";
export const paths = {
  edit: "M4 20h4L20 8l-4-4L4 16v4zM13 7l4 4",
  info: "M12 11v6m0-10h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z",
  trophy: "M8 3h8v7a4 4 0 0 1-8 0zM8 5H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 3v5m-4 2h8",
  palette: "M12 3a9 9 0 1 0 0 18h2a2 2 0 0 0 2-2c0-1-1-1-1-2s1-2 2-2h2a2 2 0 0 0 2-2 9 9 0 0 0-9-10zM7 12h1m1-4h1m4-1h1m2 3h1",

  home: "M3 10 12 3l9 7v11h-6v-7H9v7H3z",
  game: "M6 8h12l3 11h-4l-3-3h-4l-3 3H3z M6 11h5m-2.5-2.5v5M16 11h.01m2 2h.01",
  plus: "M12 4v16M4 12h16",
  play: "m8 4 12 8-12 8z",
  calendar: "M4 6h16v15H4zM8 3v6m8-6v6M4 11h16",
  user: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-3c0-5 16-5 16 0v3",
  bell: "M5 17h14l-2-3V9a5 5 0 0 0-10 0v5zM10 21h4",
  heart: "M12 20 3 11C-1 3 9 0 12 7c3-7 13-4 9 4z",
  bookmark: "M5 3h14v18l-7-5-7 5z",
  qr: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM21 14v2m0 3v2h-3m-4 0v-1",
  reload: "M20 4v6h-6M20 10a8 8 0 1 0 0 5",
  comment: "M3 4h18v13H9l-6 4z",
  share: "M8 12 18 6M8 12l10 6M7 12h.01M19 5h.01M19 19h.01",
  close: "m5 5 14 14M5 19 19 5",
  arrow: "m9 5 7 7-7 7",
  expand: "M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6",
  shrink: "M3 9h6V3m12 6h-6V3M3 15h6v6m12-6h-6v6",
  touch: "M8 12V7a2 2 0 1 1 4 0v5l1-1 6 2v5a4 4 0 0 1-4 4h-3a4 4 0 0 1-3-1.5L4 15a2 2 0 0 1 3-2l1 1M4 8H2m3-4L3 2m12 2 2-2",
  check: "m4 12 5 5L20 6",
  photo: "M3 4h18v16H3zM3 16l6-6 6 7 3-4 3 4M15 8h.01",
  gear: "M12 3v4m0 10v4M3 12h4m10 0h4M6 6l3 3m6 6 3 3M6 18l3-3m6-6 3-3M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  logout: "M9 4H3v16h6m5-13 5 5-5 5M8 12h13",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  pin: "m9 3 12 0-5 5 0 6 3 3H5l3-3V8zM12 17v5",
  clock: "M12 7v5l4 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z",
  people:
    "M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 22v-4c0-4 12-4 12 0v4m2-17c6 0 6 8 0 8m1 3c5 0 5 2 5 6",
  shield: "M12 2 3 6v7c0 6 9 9 9 9s9-3 9-9V6zM8 12l3 3 5-6",
  link: "m10 14 4-4M8 16l-2 2c-5 3-8-2-5-5l5-5c2-2 5-2 7 0m-2 8c2 2 5 2 7 0l5-5c3-3 0-8-5-5l-2 2",
};
export function Icon({
  name,
  ...props
}: { name: keyof typeof paths } & React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="square"
      strokeLinejoin="miter"
      width="22"
      height="22"
      aria-hidden="true"
      {...props}
    >
      {[
        "home",
        "game",
        "plus",
        "calendar",
        "user",
        "heart",
        "bookmark",
        "comment",
        "bell",
        "pin",
        "clock",
        "share",
        "check",
      ].includes(name) ? (
        <use
          href={"/design/icons.svg#" + name}
          stroke="none"
          fill="currentColor"
        />
      ) : (
        <path d={paths[name]} />
      )}
    </svg>
  );
}
export function Avatar({ person, size = "" }: { person?: Person; size?: string }) {
  const [failedPhoto, setFailedPhoto] = useState<number>();
  const initials = person?.name.trim().split(/\s+/u).slice(0, 2)
    .map((word) => Array.from(word)[0]).join("").toLocaleUpperCase("pt-BR") || "CG";
  return <span className={"avatar " + size}>
    {person?.avatar && person.avatar !== failedPhoto
      ? <img src={imageUrl(person.avatar)} alt="" width={192} height={192} loading="lazy" decoding="async" onError={() => setFailedPhoto(person.avatar ?? undefined)} />
      : initials}
  </span>;
}
export function Brand() {
  return (
    <a className="brand" href="#/" aria-label="Clube dos Gamers">
      <span className="brand-logo" aria-hidden="true" />
    </a>
  );
}
export function Empty({
  children,
  icon = "game",
  action,
}: {
  children: ReactNode;
  icon?: keyof typeof paths;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      {icon === "game"
        ? <span className="empty-brand-symbol" aria-hidden="true" />
        : <Icon name={icon} />}
      <p>{children}</p>
      {action}
    </div>
  );
}
export function Loading({ label = "Carregando" }: { label?: string } = {}) {
  return (
    <div className="skeleton" role="status" aria-label={label}>
      <span />
      <span />
      <span />
    </div>
  );
}
export function ErrorBox({
  error,
  retry,
}: {
  error?: string;
  retry?: () => void;
}) {
  return error ? (
    <div className="error" role="alert">
      <p>{error}</p>
      {retry && (
        <button className="secondary" onClick={retry}>
          Tentar novamente
        </button>
      )}
    </div>
  ) : null;
}
export function Modal({
  title,
  children,
  close,
  className,
  headerAction,
  backLabel,
  footer,
  swipeToClose = true,
  locked = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  className?: string;
  headerAction?: ReactNode;
  backLabel?: string;
  footer?: ReactNode;
  swipeToClose?: boolean;
  locked?: boolean;
}) {
  const { ref, dismiss, drag } = usePanel<HTMLDialogElement>(close);
  const dismissButton = <button
    type="button"
    className="icon-button"
    aria-label={backLabel ?? "Fechar"} disabled={locked}
    autoFocus={Boolean(backLabel)} onClick={dismiss}
  >
    {backLabel ? <Icon name="arrow" transform="rotate(180)" /> : <Icon name="close" />}
  </button>;
  return (
    <dialog
      ref={ref}
      className={[className, footer && "dialog-with-footer"].filter(Boolean).join(" ")}
      aria-label={title}
      onCancel={event => { if (event.target === event.currentTarget) { event.preventDefault(); if (!locked) dismiss(); } }}
      onClick={(e) => {
        if (!locked && e.target === e.currentTarget) dismiss();
      }}
    >
      <div className="modal-inner">
        <header className={"row between" + (swipeToClose ? " modal-swipe-header" : "")}
          {...(swipeToClose && !locked ? drag : {})}>
          {backLabel && dismissButton}
          <div className="row composer-modal-heading"><h2>{title}</h2>{!backLabel && headerAction}</div>
          {backLabel ? headerAction : dismissButton}
        </header>
        {footer ? <><div className="dialog-scroll">{children}</div><footer className="dialog-footer">{footer}</footer></> : children}
      </div>
    </dialog>
  );
}
export function ActionForm({
  children,
  submit,
  label = "Salvar",
  done,
  className,
  id,
  closeOnSuccess = false,
  onBusy,
  disabled,
}: {
  closeOnSuccess?: boolean;
  onBusy?: (busy: boolean) => void;
  disabled?: boolean;
  children?: ReactNode;
  submit: (data: FormData) => Promise<unknown>;
  label?: string;
  done?: () => void;
  className?: string;
  id?: string;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const club = useContext(Club);
  const locked = useRef(false);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (locked.current || disabled) return;
    const form = e.currentTarget,
      data = new FormData(form, (e.nativeEvent as SubmitEvent).submitter);
    locked.current = true; onBusy?.(true);
    setBusy(true);
    setError("");
    let closing = false;
    try {
      await submit(data);
      form.reset();
      if (done && closeOnSuccess) {
        closing = true;
        dismissPanel(form.closest("dialog"), done);
      } else done?.();
      club?.playFeedback("confirm");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao salvar");
      club?.playFeedback("error");
    } finally {
      if (!closing) {
        locked.current = false; onBusy?.(false);
        setBusy(false);
      }
    }
  }
  return (
    <form aria-busy={busy} id={id} className={className} onSubmit={save}>
      {children}
      <ErrorBox error={error} />
      <button className="primary" disabled={busy || disabled}>
        {busy ? "Salvando…" : label}
      </button>
    </form>
  );
}
export function Field({
  label,
  ...props
}: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label>
      {label}
      <input {...props} />
    </label>
  );
}
export function TextArea({
  label,
  ...props
}: { label: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <label>
      {label}
      <textarea maxLength={3000} rows={4} {...props} />
    </label>
  );
}
type GameCoverProps = { cover?: string; fallbackCover?: string; title: string; priority?: boolean };
export function GameCover(props: GameCoverProps) {
  return <div className="game-cover"><GameCoverContent key={props.cover ?? props.fallbackCover ?? ""} {...props} /></div>;
}

function GameCoverContent({ cover, fallbackCover, title, priority = false }: GameCoverProps) {
  const [attempt, setAttempt] = useState(0);
  const igdb = cover?.startsWith("https://images.igdb.com/") ?? false;
  // CORS enables the bounded service-worker cache, but the CDN may not
  // authorize cross-origin reads. Ordinary image display does not need CORS.
  const direct = igdb && attempt > 0;
  const larger = igdb && cover?.includes("/t_cover_small/");
  const imageId = cover?.match(/\/t_cover_(?:small|big)\/([a-z0-9]+)\.jpg$/)?.[1];
  const source = attempt >= (larger ? 3 : 2) && igdb && imageId
    ? "/api/catalog/cover/cover_big/" + imageId
    : attempt === 2 && larger ? cover?.replace("/t_cover_small/", "/t_cover_big/") : cover;
  const maxAttempts = igdb ? (imageId ? larger ? 4 : 3 : larger ? 3 : 2) : 1;
  return cover && attempt < maxAttempts ? (
    <img
      key={attempt}
      onLoad={event => event.currentTarget.classList.add("media-ready")}
      crossOrigin={igdb && !direct ? "anonymous" : undefined}
      referrerPolicy="no-referrer"
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : undefined}
      alt={"Capa de " + title}
      onError={() => setAttempt((current) => current === attempt ? current + 1 : current)}
      src={source}
    />
  ) : fallbackCover && fallbackCover !== cover ? (
    <GameCoverContent key={fallbackCover} cover={fallbackCover} title={title} priority={priority} />
  ) : (
    <>
      <Icon name="game" width="42" height="42" />
      <span>{title}</span>
    </>
  );
}
export function AchievementCard() {
  return (
    <section className="card">
      <h3>Conquistas do clube</h3>
      <p className="muted">
        As conquistas de participação estarão disponíveis em uma próxima
        atualização.
      </p>
    </section>
  );
}
