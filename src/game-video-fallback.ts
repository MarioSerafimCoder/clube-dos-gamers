export function youtubeSearch(title: string, platform?: string, year?: number) {
  const query = [title, platform, year, "gameplay trailer"].filter(Boolean).join(" ");
  return "https://www.youtube.com/results?" + new URLSearchParams({ search_query: query });
}
