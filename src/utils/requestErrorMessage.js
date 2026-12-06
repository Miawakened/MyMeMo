
export function requestErrorMessage(error, fallbackMessage) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "You’re offline. Reconnect to save your changes.";
  }

  if (error instanceof TypeError) {
    return "Couldn’t reach the server. Check your connection and try again.";
  }

  return error?.message || fallbackMessage;
}