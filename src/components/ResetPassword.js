
import React, { useState } from "react";
import { requestErrorMessage } from "../utils/requestErrorMessage";
import { Link } from "react-router-dom";
import PasswordInput from "./PasswordInput";

export default function ResetPassword() {
  const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:5000";
  const token = new URLSearchParams(window.location.search).get("token");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [status, setStatus] = useState("idle");
  const [message, setMessage] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");

    if (!token) {
      setStatus("error");
      setMessage("This reset link is missing its token. Request a new link.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setStatus("error");
      setMessage("The passwords do not match.");
      return;
    }

    setStatus("loading");

    try {
      const response = await fetch(`${apiUrl}/api/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error?.message || "Could not reset the password.");
      }

      setStatus("success");
      setMessage(data.message);
      setNewPassword("");
      setConfirmPassword("");

      // Remove the one-use token from the address bar after success.
      window.history.replaceState({}, document.title, window.location.pathname);
    } catch (error) {
      setStatus("error");
      setMessage(requestErrorMessage(error, "Could not reset the password."));
    }
  }

  return (
    <section className="auth-page">
      <h1>Choose a new password</h1>

      <form className="auth-form" onSubmit={handleSubmit}>
        <label htmlFor="new-password">New password</label>
        <PasswordInput
        id="new-password"
        autoComplete="new-password"
        minLength={15}
        maxLength={128}
        required
        value={newPassword}
        onChange={(event) => setNewPassword(event.target.value)}
      />
        <small>Use at least 15 characters.</small>

        <label htmlFor="confirm-password">Confirm new password</label>
        <PasswordInput
        id="confirm-password"
        autoComplete="new-password"
        minLength={15}
        maxLength={128}
        required
        value={confirmPassword}
        onChange={(event) => setConfirmPassword(event.target.value)}
      />

        <button
          type="submit"
          disabled={!token || status === "loading" || status === "success"}
        >
          {status === "loading" ? "Saving..." : "Save new password"}
        </button>

        {message && (
          <p role={status === "error" ? "alert" : "status"}>{message}</p>
        )}
      </form>

      {status === "success" && (
        <p>
          <Link to="/sign-in">Go to sign in</Link>
        </p>
      )}
    </section>
  );
}