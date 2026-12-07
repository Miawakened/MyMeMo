import React from "react";

export default function TermsOfUse() {
  return (
    <article className="legal-page">
      <h1>Terms of Use</h1>
      <p className="legal-updated">Last updated: December 6, 2026</p>

      <p>
        MyMeMo is a personal portfolio project for creating topics, quizzes, and
        study cards. These terms apply when you access or use the app. By using
        MyMeMo or creating an account, you agree to these terms. If you do not
        agree, do not use the app.
      </p>

      <h2>1. The demo service</h2>
      <p>
        MyMeMo is currently provided free of charge as a demo. Features may
        change, the service may be interrupted, and the app or its data may not
        always be available. Do not rely on MyMeMo as the only copy of important
        information.
      </p>

      <h2>2. Accounts</h2>
      <p>
        You are responsible for providing an email address you control and for
        keeping your sign-in details private. Use only accounts that belong to
        you, and tell the project owner if you believe someone has accessed your
        account without permission.
      </p>

      <p>
        Password-reset links are sent to the email address on your account. If you
        cannot access that inbox and cannot sign in, you may be unable to reset your
        password or recover your account. We do not currently offer another way to
        verify account ownership or manually restore access. If you do not remember
        the email address on your account, we may be unable to identify or recover
        the account for you.
      </p>

      <p>
        If you can still sign in and know your current password, you can request an
        email change in your account settings. The new address becomes your account
        email after you confirm the link sent to it. Your current email remains on
        the account until you confirm the change. Support cannot bypass these
        verification steps or restore access when you cannot complete them.
      </p>

      <h2>3. Your content</h2>
      <p>
        You keep the rights to the topics, quiz names, questions, answers, and
        images you add. You give the project owner permission to store, process,
        and display that content only as needed to operate, maintain, and secure
        MyMeMo. You must have the rights needed to upload or share your content.
        Do not add content that is unlawful, infringes someone else’s rights, or
        contains sensitive information you do not want stored in the app.
      </p>

      <h2>4. Acceptable use</h2>
      <p>You agree not to:</p>
      <ul>
        <li>use MyMeMo to break the law or violate another person’s rights;</li>
        <li>upload malware, attempt unauthorized access, or disrupt the service;</li>
        <li>bypass account, upload, or security limits; or</li>
        <li>use the app to send spam or abuse other people.</li>
      </ul>

      <h2>5. Deleting your account</h2>
      <p>
        You can request account deletion using the account controls in My Space.
        The app is designed to remove the account and its associated content
        from the active service. Copies held temporarily by technical systems
        may take longer to disappear.
      </p>

      <h2>6. Third-party services</h2>
      <p>
        MyMeMo may rely on hosting, database, image-storage, and email providers
        to operate. Their services are subject to their own terms. The app’s
        separate Privacy Notice should explain what information those providers
        process.
      </p>

      <h2>7. Availability and liability</h2>
      <p>
        MyMeMo is provided as a portfolio demo, without a promise that it will
        be uninterrupted, error-free, or suitable for a particular purpose. To
        the extent permitted by law, the project owner is not responsible for
        indirect or consequential losses arising from use of the demo. Nothing
        in these terms limits rights or liability that cannot legally be
        limited.
      </p>

      <h2>8. Changes to these terms</h2>
      <p>
        These terms may be updated as the project changes. The date at the top
        shows when they were last revised. If you continue using MyMeMo after an
        update, the updated terms apply to your future use.
      </p>

      <p>
      Questions about these terms?{" "}
      <a href="mailto:myMeMoMail@yahoo.com?subject=MyMeMo%20support">
        Contact support
      </a>
      <br />
      <a className="support-email" href="mailto:myMeMoMail@yahoo.com">
        myMeMoMail@yahoo.com
      </a>
    </p>
    </article>
  );
}
