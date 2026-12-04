export function announceFeedPost(id: number) {
  window.dispatchEvent(new CustomEvent("clube-feed-post", { detail: { id } }));
}
