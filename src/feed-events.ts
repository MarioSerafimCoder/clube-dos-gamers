export function requestFeedRefresh() {
  window.dispatchEvent(new Event("clube-feed-refresh"));
}
export function announceFeedPost(id: number) {
  window.dispatchEvent(new CustomEvent("clube-feed-post", { detail: { id } }));
}
