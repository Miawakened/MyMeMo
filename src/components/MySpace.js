import React, { useState } from "react";
import { Navigate, useOutletContext } from "react-router-dom";
import PasswordInput from "./PasswordInput";
import { accountApiFetch } from "../utils/accountApiFetch";
import { requestErrorMessage } from "../utils/requestErrorMessage";

export default function MySpace() {
  const {
    currentUser,
    authLoading,
    apiUrl,
    handleLogout,
    logoutLoading,
    logoutError,
  } = useOutletContext();

  const [newEmail, setNewEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [changeStatus, setChangeStatus] = useState("idle");
  const [changeMessage, setChangeMessage] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deleteStatus, setDeleteStatus] = useState("idle");
  const [deleteMessage, setDeleteMessage] = useState("");

  if (authLoading) {
    return (
      <section className="auth-page">
        <p>Checking your account...</p>
      </section>
    );
  }

  if (!currentUser) {
    return <Navigate to="/sign-in" replace />;
  }

  async function handleEmailChange(event) {
    event.preventDefault();
    setChangeStatus("loading");
    setChangeMessage("");

    try {
      const response = await accountApiFetch(
        `${apiUrl}/api/auth/change-email`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ newEmail, currentPassword }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error?.message || "Could not request an email change.");
      }

      setChangeStatus("success");
      setChangeMessage(data.message);
      setNewEmail("");
      setCurrentPassword("");
    } catch (error) {
      setChangeStatus("error");
      setChangeMessage(
        requestErrorMessage(error, "Could not request an email change.")
      );
    }
  }

  async function handleDeleteAccount(event) {
    event.preventDefault();
    setDeleteStatus("loading");
    setDeleteMessage("");

    try {
      const response = await accountApiFetch(
        `${apiUrl}/api/auth/account`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            currentPassword: deletePassword,
            confirmation: deleteConfirmation,
          }),
        }
      );

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error?.message || "Could not delete your account.");
      }

      await handleLogout();
    } catch (error) {
      setDeleteStatus("error");
      setDeleteMessage(
        requestErrorMessage(error, "Could not delete your account.")
      );
    }
  }

  return (
    <section className="auth-page">
      <h1>My Space</h1>
      <p>Account settings</p>

      <div className="auth-form">
        <p>
        <span className="account-email">{currentUser.email}</span>
        <span className="account-email-status">
          {currentUser.emailVerified ? "Verified" : "Not verified"}
        </span>
        </p>
      </div>

      <form className="auth-form" onSubmit={handleEmailChange}>
        <h2>Change email address</h2>
        <p>
          We’ll send a confirmation link to the new address. Your current
          address stays active until you confirm it.
        </p>

        <label htmlFor="new-email">New email address</label>
        <input
          id="new-email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          value={newEmail}
          onChange={(event) => setNewEmail(event.target.value)}
        />

        <label htmlFor="current-password">Current password</label>
        <PasswordInput
          id="current-password"
          autoComplete="current-password"
          required
          minLength={1}
          maxLength={128}
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
        />

        <button type="submit" disabled={changeStatus === "loading"}>
          {changeStatus === "loading"
            ? "Sending..."
            : "Send confirmation link"}
        </button>

        {changeMessage && (
          <p role={changeStatus === "error" ? "alert" : "status"}>
            {changeMessage}
          </p>
        )}
      </form>

      <form className="auth-form" onSubmit={handleDeleteAccount}>
        <h2>Delete account</h2>
        <p>
          This permanently deletes your account, topics, quizzes, cards, and
          uploaded images. This can’t be undone.
        </p>

        <label htmlFor="delete-account-password">Current password</label>
        <PasswordInput
          id="delete-account-password"
          autoComplete="current-password"
          required
          value={deletePassword}
          onChange={(event) => setDeletePassword(event.target.value)}
        />

        <label htmlFor="delete-account-confirmation">
          Type DELETE to confirm
        </label>
        <input
          id="delete-account-confirmation"
          type="text"
          required
          value={deleteConfirmation}
          onChange={(event) => setDeleteConfirmation(event.target.value)}
        />

        <button
          className="delete-account-submit"
          type="submit"
          disabled={
            deleteStatus === "loading" ||
            deleteConfirmation !== "DELETE"
          }
        >
          {deleteStatus === "loading" ? "Deleting..." : "Delete account"}
        </button>

        {deleteMessage && <p role="alert">{deleteMessage}</p>}
      </form>

      <div className="auth-form">
        <button
          type="button"
          onClick={handleLogout}
          disabled={logoutLoading}
        >
          {logoutLoading ? "Logging out..." : "Log out"}
        </button>

        {logoutError && (
          <p className="logout-error" role="alert">
            {logoutError}
          </p>
        )}
      </div>

      <div className="auth-form">
        <h2>Support</h2>
        <p>
          Need help with your account?{" "}
          <br className="mobile-support-break" />
          <a
            className="account-support-link"
            href="mailto:myMeMoMail@yahoo.com?subject=MyMeMo%20support"
          >
            Contact support
          </a>
          <br />
          <span className="support-fallback">
            If the link doesn’t open, email us at{" "}
            <a className="support-email" href="mailto:myMeMoMail@yahoo.com">
              myMeMoMail@yahoo.com
            </a>.
          </span>
        </p>
      </div>
    </section>
  );
}