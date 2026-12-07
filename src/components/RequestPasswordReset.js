
import React, { useState } from "react";
import { requestErrorMessage } from "../utils/requestErrorMessage";
import { Link } from "react-router-dom";

export default function RequestPasswordReset() {
  const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:5000";

  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("idle");
  const [message, setMessage] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setStatus("loading");
    setMessage("");

    try {
      const response = await fetch(
        `${apiUrl}/api/auth/request-password-reset`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error?.message || "Could not request a reset link.");
      }

      setStatus("success");
      setMessage(data.message);
    } catch (error) {
      setStatus("error");
      setMessage(requestErrorMessage(error, "Could not request a password reset."));
    }
  }

  return (
    <section className="auth-page">
      <h1>Reset your password</h1>
      <p>
        Enter the email address for your account. After requesting a reset link,
        check your inbox and Spam/Junk folder; it may take a few minutes to arrive.
      </p>
      <form className="auth-form" onSubmit={handleSubmit}>
        <label htmlFor="reset-request-email">Email address</label>
        <input
          id="reset-request-email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />

        <button type="submit" disabled={status === "loading"}>
          {status === "loading" ? "Requesting..." : "Send reset link"}
        </button>

        {message && (
          <p role={status === "error" ? "alert" : "status"}>{message}</p>
        )}
      </form>

      <p>
        Remembered your password? <Link to="/sign-in">Back to sign in</Link>
      </p>
    </section>
  );
}