// A generation separates responses belonging to different account sessions.
export function createAccountSession(fetchImpl, onExpired) {
  let generation = 0;
  const current = () => generation;
  const advance = () => ++generation;
  const assertCurrent = (started) => {
    if (started !== generation) {
      throw new DOMException("Account session changed.", "AbortError");
    }
  };

  async function request(url, options = {}) {
    const started = current();
    const response = await fetchImpl(url, { credentials: "include", ...options });
    assertCurrent(started);

    if (response.status === 401) {
      const data = await response.clone().json().catch(() => null);
      assertCurrent(started);
      if (data?.error?.code === "NOT_SIGNED_IN") {
        advance();
        onExpired();
        return response;
      }
    }

    // Body consumption can finish after logout even if the headers arrived first.
    const readJson = response.json.bind(response);
    response.json = async () => {
      const data = await readJson();
      assertCurrent(started);
      return data;
    };
    return response;
  }

  return { current, advance, assertCurrent, request };
}
