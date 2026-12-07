import {
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import type { Person } from "./api";
import { imageUrl } from "./api";
import { Club, Session } from "./context";
import { defaultCharacter, readCharacter } from "../shared/character";
import { PixelCharacter, type Expression } from "./character";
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
  reload: "M20 4v6h-6M20 10a8 8 0 1 0 0 5",
  comment: "M3 4h18v13H9l-6 4z",
  share: "M8 12 18 6M8 12l10 6M7 12h.01M19 5h.01M19 19h.01",
  close: "m5 5 14 14M5 19 19 5",
  arrow: "m9 5 7 7-7 7",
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
export function Avatar({
  person,
  size = "",
  expression,
  still = false,
}: {
  person?: Person;
  size?: string;
  expression?: Expression;
  still?: boolean;
}) {
  const club = useContext(Session);
  const character = useMemo(() => readCharacter(person?.character), [person?.character]);
  return (
    <span className={"avatar " + size}>
      {character && !club?.member.disabled?.includes("characters") ? (
        <PixelCharacter character={character} expression={expression} face still={still} />
      ) : person?.avatar ? (
        <img src={imageUrl(person.avatar)} alt="" loading="lazy" />
      ) : (
        (person?.name?.slice(0, 2) ?? "CG").toUpperCase()
      )}
    </span>
  );
}
export function Brand() {
  return (
    <a className="brand" href="#/">
      <span className="brand-symbol">
        <Icon name="game" />
      </span>
      <span>
        CLUBE DOS
        <br />
        <strong>GAMERS</strong>
      </span>
    </a>
  );
}
export function Empty({
  children,
  icon = "game",
}: {
  children: ReactNode;
  icon?: keyof typeof paths;
}) {
  return (
    <div className="empty">
      {icon === "game"
        ? <span className="empty-character" aria-hidden="true"><PixelCharacter character={defaultCharacter} /></span>
        : <Icon name={icon} />}
      <p>{children}</p>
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
  swipeToClose = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  className?: string;
  headerAction?: ReactNode;
  swipeToClose?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  useEffect(() => {
    const dialog = ref.current!,
      previous = document.activeElement as HTMLElement;
    dialog.showModal();
    return () => {
      dialog.close();
      previous?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={className}
      aria-label={title}
      onCancel={event => { if (event.target === event.currentTarget) close(); }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="modal-inner">
        <header className={"row between" + (swipeToClose ? " modal-swipe-header" : "")}
          onPointerDown={swipeToClose ? (event) => {
            if (!event.isPrimary || event.button !== 0 || (event.target as Element).closest("button, a")) return;
            swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
            event.currentTarget.setPointerCapture(event.pointerId);
          } : undefined}
          onPointerCancel={() => { swipe.current = null; }}
          onPointerUp={(event) => {
            const start = swipe.current;
            swipe.current = null;
            if (start?.id === event.pointerId && event.clientY - start.y >= 48 &&
                event.clientY - start.y > Math.abs(event.clientX - start.x)) close();
          }}>
          <div className="row composer-modal-heading"><h2>{title}</h2>{headerAction}</div>
          <button
            type="button"
            className="icon-button"
            aria-label="Fechar"
            onClick={close}
          >
            <Icon name="close" />
          </button>
        </header>
        {children}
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
}: {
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
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget,
      data = new FormData(form, (e.nativeEvent as SubmitEvent).submitter);
    setBusy(true);
    setError("");
    try {
      await submit(data);
      form.reset();
      done?.();
      club?.playFeedback("confirm");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao salvar");
      club?.playFeedback("error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form id={id} className={className} onSubmit={save}>
      {children}
      <ErrorBox error={error} />
      <button className="primary" disabled={busy}>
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
      crossOrigin={igdb && !direct ? "anonymous" : undefined}
      referrerPolicy="no-referrer"
      loading={priority ? "eager" : "lazy"}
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
