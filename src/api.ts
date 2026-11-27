import { useEffect, useState, useRef } from "react";
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
const pending = new Map<string, Promise<unknown>>();
export const clearRequests = () => pending.clear();
export async function api<T = unknown>(
  path: string,
  method = "GET",
  data?: unknown,
): Promise<T> {
  const binary = data instanceof Blob;
  const response = await fetch("/api" + path, {
    method,
    credentials: "same-origin",
    headers: data
      ? { "Content-Type": binary ? "image/jpeg" : "application/json" }
      : undefined,
    body: binary ? data : data === undefined ? undefined : JSON.stringify(data),
  });
  const result = (await response.json()) as {
    error?: string;
    message?: string;
    fields?: string[];
  };
  if (!response.ok)
    throw new ApiError(
      response.status,
      (result.error ?? result.message ?? "Não foi possível concluir") +
        (result.fields?.length ? " · " + result.fields.join(", ") : ""),
    );
  return result as T;
}
export function useQuery<T>(
  path: string | null,
  version = 0,
  optional = false,
) {
  const [state, set] = useState<{ data?: T; error?: string; loading: boolean }>(
    { loading: true },
  );
  const [retry, setRetry] = useState(0);
  const previousPath = useRef(path);
  useEffect(() => {
    if (!path) {
      set({ loading: false });
      return;
    }
    let current = true;
    set((old) => ({
      data: previousPath.current === path ? old.data : undefined,
      loading: true,
    }));
    previousPath.current = path;
    let request = pending.get(path);
    if (!request) {
      request = api<T>(path);
      pending.set(path, request);
      request.finally(() => pending.delete(path)).catch(() => {});
    }
    request
      .then((data) => {
        if (current) set({ loading: false, data: data as T });
      })
      .catch((e) => {
        if (current)
          set({
            loading: false,
            error:
              optional && e instanceof ApiError && e.status === 404
                ? undefined
                : e.message,
          });
      });
    return () => {
      current = false;
    };
  }, [path, version, retry, optional]);
  return { ...state, retry: () => setRetry((n) => n + 1) };
}
export const json = <T>(text: string, fallback: T): T => {
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
};
export const date = (seconds: number) =>
  new Date(seconds * 1000).toLocaleString("pt-BR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
export const imageUrl = (id: number) => "/api/images/" + id;
export const progressNames = {
  new: "Ainda não comecei",
  playing: "Jogando",
  tried: "Experimentei",
  finished: "Zerei",
  skip: "Não pretendo jogar",
};
export interface Person {
  id: string;
  name: string;
  nickname: string | null;
  profile: string;
  avatar: number | null;
  cover: number | null;
}
export interface Game {
  id: number;
  title: string;
  platform: string;
  genre: string;
  year: number;
  details: string;
}
export interface Cycle extends Game {
  game: number;
  month: string;
  rating: number | null;
  participants: number;
}
export interface GameDetails {
  synopsis?: string;
  developer?: string;
  trivia?: string;
  legal?: string;
  cover?: string;
}
export interface Meeting {
  id: number;
  title: string;
  starts: number;
  location: string;
  address: string;
  maps: string | null;
  description: string;
}
export interface MeetingFull extends Meeting {
  slots: { id: number; starts: number; member: string | null }[];
  attendance: { member: string; status: string }[];
  contributions: { id: number; member: string; item: string }[];
}
export interface Poll {
  id: number;
  title: string;
  opens: number;
  closes: number;
  winner: number | null;
}
export interface Nomination {
  id: number;
  poll: number;
  game: number;
  member: string;
  reason: string;
  total: number;
}
export interface Notice {
  id: number;
  member: string;
  kind: string;
  ref: string;
  message: string;
  seen: number;
  created: number;
}
