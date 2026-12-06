
import React, { useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { requestErrorMessage } from "../utils/requestErrorMessage";

export default function ConfirmEmailChange() {
  const { apiUrl, currentUser, setCurrentUser } = useOutletContext();
  const searchParams = new URLSearchParams(window.location.search);
  const token = searchParams.get("token");
  const alreadyConfirmed = searchParams.get("confirmed") === "1";

  const [status, setStatus] = useState(
    alreadyConfirmed ? "success" : "idle"
  );
  const [message, setMessage] = useState(
    alreadyConfirmed ? "Your email address has been updated and verified." : ""
  );

  async function handleConfirm() {
    if (!token) {
      setStatus("error");
      setMessage("This email-change link is missing its token.");
      return;
    }

    setStatus("loading");

    try {
      const response = await fetch(
        `${apiUrl}/api/auth/confirm-email-change`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ token }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error?.message || "Could not confirm the email change.");
      }

      if (currentUser?.id === data.user?.id) {
        setCurrentUser(data.user);
      }

      setStatus("success");
      setMessage(data.message);

      window.history.replaceState(
        {},
        document.title,
        `${window.location.pathname}?confirmed=1`
      );
    } catch (error) {
      setStatus("error");
      setMessage(
        requestErrorMessage(error, "Could not confirm the email change.")
      );
    }
  }

  return (
    <section className="auth-page">
      <h1>Confirm your new email</h1>
      <p>Confirm that you want to use the new address for your MyMeMo account.</p>

      {message && (
        <p role={status === "error" ? "alert" : "status"}>{message}</p>
      )}

      {status !== "success" && (
        <div className="auth-form">
          <button
            type="button"
            onClick={handleConfirm}
            disabled={status === "loading"}
          >
            {status === "loading" ? "Confirming..." : "Confirm email change"}
          </button>
        </div>
      )}

      {status === "success" && (
        <p>
          <Link to="/sign-in">Go to sign in</Link>
        </p>
      )}
    </section>
  );
}