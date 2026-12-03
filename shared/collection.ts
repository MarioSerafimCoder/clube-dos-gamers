export type CollectionItem = {
  id: number; provider: "club" | "igdb"; cycle: number | null; title: string; cover: string | null; status: string | null;
  wishlist: number; favorite: number; rating: number | null; review: number | null;
};
export type CollectionPage = { items: CollectionItem[]; next: number | null; counts?: Record<string, number> };
