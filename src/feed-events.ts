import { api } from "./api";
import type { FeedPost } from "../shared/contracts";
import { confirmFeedPost, feedFence } from "./feed-cache";
import { onPrivateReset, privateGeneration, privateMember } from "./private-session";
const pending = new Map<number, Promise<void>>();
onPrivateReset(() => pending.clear());
export function announceFeedPost(id: number): Promise<void> {
  const shared = pending.get(id); if (shared) return shared;
  const member = privateMember(), generation = privateGeneration(), fence = feedFence();
  if (!member || !Number.isSafeInteger(id) || id <= 0) return Promise.resolve();
  const work = api<FeedPost>("/posts/" + id).then(post => {
    if (generation === privateGeneration()) confirmFeedPost(member, post, fence);
  }).catch(() => { /* The confirmed publication remains on the server; no per-view GET or speculative retry. */ })
    .finally(() => { if (pending.get(id) === work) pending.delete(id); });
  pending.set(id, work); return work;
}
