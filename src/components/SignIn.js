
import React, { useState } from "react";
import { requestErrorMessage } from "../utils/requestErrorMessage";
import { Link, useNavigate } from "react-router-dom";
import PasswordInput from "./PasswordInput";

export default function SignIn() {
  const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:5000";
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState("idle");
  const [message, setMessage] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setStatus("loading");
    setMessage("");

    try {
      const response = await fetch(`${apiUrl}/api/auth/signin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error?.message || "Could not sign in.");
      }

      window.dispatchEvent(new Event("auth-changed"));
      navigate("/topics");
    } catch (error) {
      setStatus("error");
      setMessage(requestErrorMessage(error, "Could not sign in."));
    }
  }

  return (
    <section className="auth-page">
      <h1>Sign in</h1>

      <form className="auth-form" onSubmit={handleSubmit}>
        <label htmlFor="signin-email">Email address</label>
        <input
          id="signin-email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />

        <label htmlFor="signin-password">Password</label>
        <PasswordInput
        id="signin-password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />

        <button type="submit" disabled={status === "loading"}>
          {status === "loading" ? "Signing in..." : "Sign in"}
        </button>

        {message && (
          <p role={status === "error" ? "alert" : "status"}>{message}</p>
        )}
      </form>

      <p>
       <Link to="/forgot-password">Forgot password?</Link>
      </p>

      <p>
        Need an account? <Link to="/sign-up">Create one</Link>
      </p>
      
    </section>
  );
}
