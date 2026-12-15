import type { FeedPost } from "../shared/contracts";

export const chronologically = (a: FeedPost, b: FeedPost) => b.created - a.created || b.id - a.id;
export const newestFeedPost = (posts: FeedPost[]) =>
  posts.reduce<FeedPost | undefined>((newest, post) => !newest || chronologically(post, newest) < 0 ? post : newest, undefined);

export const visually = (a: FeedPost, b: FeedPost) => (b.pinned ?? 0) - (a.pinned ?? 0) || chronologically(a, b);
