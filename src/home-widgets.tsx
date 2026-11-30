import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { Meeting, Notice, Person, Poll } from "./api";
import { useQuery } from "./api";
import { usePaged } from "./paged";
import { useClub } from "./context";
import { Avatar, Loading } from "./ui";
const PollCard = lazy(() => import("./poll-card").then((module) => ({ default: module.PollCard })));
const CurrentGame = lazy(() => import("./current-game").then((module) => ({ default: module.CurrentGame })));
const MeetingCard = lazy(() => import("./meetings").then((module) => ({ default: module.MeetingCard })));
const PlayingNow = lazy(() => import("./social").then((module) => ({ default: module.PlayingNow })));

export function HomeSidebar() {
  const { version } = useClub();
  const people = useQuery<Person[]>("/members", version), polls = useQuery<Poll[]>("/polls", version),
    settings = useQuery<{ key: string; value: string }[]>("/settings", version);
  const poll = polls.data?.find((item) => item.closes > Date.now() / 1000);
  const welcome = settings.data?.find((item) => item.key === "welcome")?.value;
  return <>
    <section className="card">
      <div className="row between"><h3>Gente do clube</h3><span className="badge">{people.data?.length ?? "…"}</span></div>
      {(people.data ?? []).slice(0, 5).map((person) => <a className="member-link row" href={"#/perfil/" + person.id} key={person.id}>
        <Avatar person={person} still /><div><strong>{person.name}</strong><small>{person.nickname ? "@" + person.nickname : "Integrante do clube"}</small></div>
      </a>)}
      {(people.data?.length ?? 0) > 5 && <details><summary>Ver todos os integrantes</summary>{people.data!.slice(5).map((person) => <a className="member-link row" key={person.id} href={"#/perfil/" + person.id}><Avatar person={person} still />{person.name}</a>)}</details>}
      {!people.loading && !people.data?.length && <a href="#/clube">Conheça os integrantes do clube →</a>}
    </section>
    {poll && <Suspense fallback={<Loading label="Carregando votação" />}><PollCard poll={poll} compact /></Suspense>}
    {welcome && <section className="card"><small className="eyebrow">RECADO DO CLUBE</small><p className="prose">{welcome}</p></section>}
  </>;
}

export function HomeHighlights() {
  const { version } = useClub(), ref = useRef<HTMLDivElement>(null), [visible, setVisible] = useState(typeof IntersectionObserver !== "function");
  useEffect(() => {
    if (!ref.current || visible || typeof IntersectionObserver !== "function") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setVisible(true); observer.disconnect(); }
    }, { rootMargin: "200px" });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [visible]);
  const meetings = usePaged<Meeting>(visible ? "/meetings" : null, version),
    next = meetings.data.filter((meeting) => meeting.starts >= Date.now() / 1000).sort((a, b) => a.starts - b.starts)[0];
  return <section ref={ref} className="home-highlights" aria-label="Jogo e encontros">
    <h2>Jogo e encontros</h2>
    {visible && <Suspense fallback={<Loading label="Carregando informações do clube" />}>
      <PlayingNow /><CurrentGame compact />
      {next ? <MeetingCard meeting={next} /> : !meetings.loading && <a className="next-meeting-empty" href="#/clube">Veja os próximos encontros do clube →</a>}
    </Suspense>}
  </section>;
}
