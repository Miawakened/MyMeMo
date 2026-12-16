import { createAccountSession } from "./accountSession.mjs";

const session = createAccountSession(
  (...args) => fetch(...args),
  () => window.dispatchEvent(new Event("account-session-expired"))
);

export const accountApiFetch = session.request;
export const accountSessionVersion = session.current;
export const advanceAccountSession = session.advance;
export const assertAccountSession = session.assertCurrent;
