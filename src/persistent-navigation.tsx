import { Activity, useState, type MouseEventHandler, type ReactNode } from "react";

export function retainedSection(route: string, member: string) {
  const [section, id, tab] = route.split("?")[0].split("/").filter(Boolean);
  if (section === "jogos") return "games";
  if (section === "clube") return "club";
  if (section === "perfil" && (!id || id === member) && tab !== "temas") return "profile";
  return undefined;
}

export function PersistentSections({ route, member, paused, render, onClickCapture }: {
  route: string; member: string; paused: boolean;
  render: (route: string) => ReactNode; onClickCapture: MouseEventHandler<HTMLElement>;
}) {
  const selected = paused ? undefined : retainedSection(route, member);
  const [visited, setVisited] = useState<Partial<Record<"games" | "club" | "profile", string>>>({});
  const routes = selected ? { ...visited, [selected]: route } : visited;
  if (selected && visited[selected] !== route) setVisited(routes);
  // Only these three slots can exist; other members/entities never enter the DOM pool.
  return Object.entries(routes).map(([slot, destination]) => {
    const active = selected === slot;
    return <Activity key={slot} mode={active ? "visible" : "hidden"}>
      <main id={active ? "main-content" : undefined} tabIndex={-1} className="route-content"
        hidden={!active} inert={!active} aria-hidden={active ? undefined : true}
        data-retained-section={slot} onClickCapture={onClickCapture}>
        {render(destination!)}
      </main>
    </Activity>;
  });
}
