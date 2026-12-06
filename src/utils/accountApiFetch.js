
export async function accountApiFetch(url, options = {}) {
  const response = await fetch(url, {
    credentials: "include",
    ...options,
  });

  if (response.status === 401) {
    window.dispatchEvent(new Event("account-session-expired"));
  }

  return response;
}