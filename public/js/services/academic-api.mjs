// Read-only transport. Only paths and query parameters constructed here reach the server.
async function request(path, params = {}, signal) {
  const query = new URLSearchParams(params);
  const timeout = AbortSignal.timeout(12000);
  const response = await fetch("/api/v1/" + path + (query.size ? "?" + query : ""), {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout, headers: { Accept: "application/json" },
  });
  const body = await response.json();
  if (!response.ok || !body.success) {
    const error = new Error(response.status === 400 ? body.error?.message : "Academic data unavailable");
    error.status = response.status;
    throw error;
  }
  return body;
}

const data = async (...args) => (await request(...args)).data;

export const academicAPI = {
  search: (params, signal) => request("search", params, signal),
  suggestions: (params, signal) => data("search/suggestions", params, signal),
  boards: () => data("boards"),
  classes: board => data("boards/" + encodeURIComponent(board) + "/classes"),
  streams: params => data("curriculum/streams", params),
  mediums: params => data("curriculum/mediums", params),
  subjects: params => data("subjects", params),
  chapters: params => data("chapters", params),
  chapter: id => data("chapters/" + encodeURIComponent(id)),
  resource: id => data("resources/" + encodeURIComponent(id)),
  types: () => data("resource-types"),
  async summaries(filters = {}) {
    const params = { ...filters, limit: 100, view: "summary" };
    const { data: items, pagination } = await request("resources", params);
    // Load remaining catalogue pages in bounded batches.
    for (let page = 2; page <= pagination.totalPages; page += 4) {
      const pending = [];
      for (let i = page; i < page + 4 && i <= pagination.totalPages; i++) {
        pending.push(data("resources", { ...params, page: i }));
      }
      items.push(...(await Promise.all(pending)).flat());
    }
    return items.map(item => ({ ...item, path: item.id }));
  },
};

export function showLoading(container) {
  container.innerHTML = '<p class="loading" role="status">Loading academic resources…</p>';
}

export function showError(container, illustration = "") {
  container.innerHTML = `<section class="card stack state-panel" role="alert">
    ${illustration ? `<span>${illustration}</span>` : ""}
    <h1>Academic data unavailable</h1>
    <p>Check your connection or try again later.</p>
    <div class="row"><button type="button" class="button">Retry</button><a href="/">Study resources</a></div>
  </section>`;
  container.querySelector("button").onclick = () => location.reload();
}
