let pending;
export function fetchPublicContent() {
  if (!pending) {
    pending = fetch("/api/site-content").then((response) => {
      if (!response.ok) throw new Error("Could not load site content");
      return response.json();
    }).finally(() => { pending = undefined; });
  }
  return pending;
}
