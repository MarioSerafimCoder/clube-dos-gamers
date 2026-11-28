export type Recommendation = {
  provider: "club" | "igdb"; game: number; title: string; platform: string; cover?: string | null;
  reason: string; liked?: boolean;
};
export type RecommendationGroup = { title: string; items: Recommendation[] };
