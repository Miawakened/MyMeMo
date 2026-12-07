import React, { useState } from "react";
import { requestErrorMessage } from "../utils/requestErrorMessage";
import { useLocation } from "react-router-dom";

export default function VerifyEmail() {
  const token = new URLSearchParams(window.location.search).get("token");
  const location = useLocation();
  const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:5000";

  const [status, setStatus] = useState("idle");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState(location.state?.email || "");
  const [resendStatus, setResendStatus] = useState("idle");
  const [resendMessage, setResendMessage] = useState("");

  async function handleVerify() {
    if (!token) {
      setStatus("error");
      setMessage("This link is missing its verification token.");
      return;
    }

    setStatus("loading");

    try {
      const response = await fetch(`${apiUrl}/api/auth/verify-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error?.message || "Verification failed.");
      }

      setStatus("success");
      setMessage(data.message);
      window.history.replaceState(
        {},
        document.title,
        window.location.pathname
      );
    } catch (error) {
      setStatus("error");
      setMessage(requestErrorMessage(error, "Could not verify your email."));
    }
  }

  async function handleResend(event) {
    event.preventDefault();
    setResendStatus("loading");
    setResendMessage("");

    try {
      const response = await fetch(
        `${apiUrl}/api/auth/resend-verification`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error?.message || "Request failed.");
      }

      setResendStatus("done");
      setResendMessage(data.message);
    } catch (error) {
      setResendStatus("error");
      setResendMessage(
        requestErrorMessage(error, "Could not resend the verification email.")
      );
    }
  }

  return (
    <section className="verify-email-page">
      <h1>Verify your email</h1>

      {status !== "success" && (
        <>
          <p>
            {token
              ? "Click below to verify your email address."
              : location.state?.message ||
                "If you just created an account, check your inbox for a verification link."}
          </p>
          <p>
            If it isn't in your inbox, check Spam/Junk. If it still hasn't arrived
            after a few minutes, use the replacement-link form below.
          </p>
        </>
      )}

      {message && (
        <p role={status === "error" ? "alert" : "status"}>{message}</p>
      )}

        {token && (
          <button
            type="button"
            onClick={handleVerify}
            disabled={status === "loading" || status === "success"}
          >
            {status === "loading"
              ? "Verifying..."
              : status === "success"
                ? "Verified"
                : "Verify email"}
          </button>
        )}

      <form onSubmit={handleResend}>
        <h2>Need a replacement verification link?</h2>

        <label htmlFor="resend-email">Email address</label>
        <input
          id="resend-email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />

        <button type="submit" disabled={resendStatus === "loading"}>
          {resendStatus === "loading"
            ? "Requesting..."
            : "Send replacement link"}
        </button>

        {resendMessage && (
          <p role={resendStatus === "error" ? "alert" : "status"}>
            {resendMessage}
          </p>
        )}
      </form>
    </section>
  );
}