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
import { paths } from "./icon-paths";
export { paths } from "./icon-paths";
export function Icon({ name, className, ...props }: { name: keyof typeof paths } & React.SVGProps<SVGSVGElement>) {
  return <svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true" focusable="false"
    {...props} className={["cg-icon", className].filter(Boolean).join(" ")}>
    <path d={paths[name]} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" strokeLinejoin="miter" />
  </svg>;
}
export function Avatar({ person, size = "", initialsOnly = false }: { person?: Person; size?: string; initialsOnly?: boolean }) {
  const [failedPhoto, setFailedPhoto] = useState<number>();
  const initials = person?.name.trim().split(/\s+/u).slice(0, 2)
    .map((word) => Array.from(word)[0]).join("").toLocaleUpperCase("pt-BR") || "CG";
  return <span className={"avatar " + size}>
    {!initialsOnly && person?.avatar && person.avatar !== failedPhoto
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
  retainBody = false,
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
  retainBody?: boolean;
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
        {footer || retainBody ? <><div className={footer ? "dialog-scroll" : "dialog-retained-body"}>{children}</div>{footer && <footer className="dialog-footer">{footer}</footer>}</> : children}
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
type GameCoverProps = { cover?: string; fallbackCover?: string; title: string; priority?: boolean; allowProxy?: boolean };
export function GameCover(props: GameCoverProps) {
  return <div className="game-cover"><GameCoverContent key={props.cover ?? props.fallbackCover ?? ""} {...props} /></div>;
}

function GameCoverContent({ cover, fallbackCover, title, priority = false, allowProxy = true }: GameCoverProps) {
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
  const maxAttempts = igdb ? (allowProxy && imageId ? larger ? 4 : 3 : larger ? 3 : 2) : 1;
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
    <GameCoverContent key={fallbackCover} cover={fallbackCover} title={title} priority={priority} allowProxy={allowProxy} />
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
