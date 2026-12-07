
import React, { useState } from "react";
import { requestErrorMessage } from "../utils/requestErrorMessage";
import { useNavigate, Link } from "react-router-dom";

export default function Signup() {
  const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:5000";
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState("idle");
  const [message, setMessage] = useState("");
  const [existingAccount, setExistingAccount] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setStatus("loading");
    setMessage("");
    setExistingAccount(false);

    try {
      const response = await fetch(`${apiUrl}/api/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (data.error?.code === "EMAIL_ALREADY_REGISTERED") {
          setStatus("error");
          setMessage(data.error.message);
          setExistingAccount(true);
          return;
        }

        throw new Error(data.error?.message || "Could not create the account.");
      }

      navigate("/verify-email", {
        state: { email, message: data.message },
      });
    } catch (error) {
      setStatus("error");
      setMessage(requestErrorMessage(error, "Could not create the account."));
    }
  }

  return (
    <section className="auth-page">
      <h1>Create an account</h1>
      <p>
      If you’re using guest mode, your quizzes are saved in this browser on this
      device. Clearing this site’s data can erase them. Create an account, then
      verify your email and sign in to save them to your account and use them on
      other devices.
    </p>

      <p className="auth-legal-note">
        By creating an account, you agree to the{" "}
        <Link to="/terms-of-use">Terms of Use</Link>.
      </p>

      <form className="auth-form" onSubmit={handleSubmit}>
        <label htmlFor="signup-email">Email address</label>
        <input
          id="signup-email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />

        <label htmlFor="signup-password">Password</label>
        <input
          id="signup-password"
          type="password"
          autoComplete="new-password"
          minLength={15}
          maxLength={128}
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <small>Use at least 15 characters.</small>

        <button type="submit" disabled={status === "loading"}>
          {status === "loading" ? "Creating account..." : "Create account"}
        </button>

        {message && (
          <div role={status === "error" ? "alert" : "status"}>
            <p>{message}</p>
            {existingAccount && (
              <p>
                <Link to="/sign-in">Sign in</Link>
                {" or "}
                <Link to="/forgot-password">Forgot password?</Link>
              </p>
            )}
          </div>
        )}
      </form>
    </section>
  );
}
