export const collectiblePrefix = "CDG-CARD:";
export const collectibleDailyLimit = 768;
export const collectibleToken = /^CDG-CARD:([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/;
export const collectibleArtPath = /^\/assets\/collectibles\/[a-zA-Z0-9_-]+\.webp$/;
export const collectibleNumber = (n: number) => String(n).padStart(3, "0");

export type CollectibleArtSide = "front" | "back";
export const collectibleArtUrl = (edition: number, side: CollectibleArtSide, revision: string) =>
  `/api/collectibles/${edition}/art/${side}?v=${encodeURIComponent(revision)}`;

export type Collectible = {
  edition: number;
  title: string;
  game: string;
  printRun: number;
  front: string | null;
  back: string;
  serial: number | null;
  claimedAt: number | null;
};
export type CollectedCard = Collectible & { front: string; serial: number; claimedAt: number };
export type CollectibleAlbumPage = {
  cards: Collectible[];
  next: number | null;
  released: number;
  collected: number;
  remaining?: number;
};
export type CollectibleClaim = {
  card: CollectedCard;
  alreadyOwned: boolean;
  firstOfEdition: boolean;
  collected: number;
  released: number;
  remaining?: number;
};
export type CollectibleMetadata = { title: string; game: string; front: string; back: string };
export type CollectibleEditionInput = CollectibleMetadata & { edition: number; existingQrCode?: string };
export type CollectibleEdition = CollectibleEditionInput & {
  releasedAt: number | null;
  claimed: number;
};
export type CollectibleDistribution = {
  serial: number;
  claimedAt: number | null;
  owner: string | null;
  reservedBy: string | null;
  recipient: string | null;
};
export type CollectibleExport = { serial: number; qr: string };
