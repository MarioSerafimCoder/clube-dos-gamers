export type Memory = {
  id: number; post: number; author: string; caption: string; created: number;
  meeting: number | null; meetingTitle: string | null;
  game: number | null; gameTitle: string | null;
  featured: number; participants: string;
};
export type MemoryAlbum = { id: number; owner: string; title: string; description: string; created: number; cover: number | null };
export type MemoryOptions = {
  albums: MemoryAlbum[];
  meetings: { id: number; title: string; cover: number | null }[];
  games: { id: number; title: string }[];
};
