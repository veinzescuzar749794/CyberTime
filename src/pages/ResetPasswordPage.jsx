import { useState } from 'react';

export default function ResetPasswordPage({ token, onComplete, onBack }) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const showConfirmationStatus = confirmPassword.length > 0;
  const passwordsMatch = showConfirmationStatus && password === confirmPassword;
  const passwordsMismatch = showConfirmationStatus && !passwordsMatch;

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const result = await onComplete(token, password, confirmPassword);
      setDone(result.message);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <section className="loginbox">
        <button type="button" className="backbutton" onClick={onBack}>
          {'\u2190'} Go back to sign in
        </button>
        <div className="eyebrow">ACCOUNT RECOVERY</div>
        <h1>Set a new password</h1>
        <p>Choose a new password for your CyberTime account.</p>
        {error && <div className="alert" role="alert">{error}</div>}
        {done ? (
          <>
            <div className="success" role="status">{done}</div>
            <button className="primary fullbutton" onClick={onBack}>Return to sign in</button>
          </>
        ) : (
          <form onSubmit={submit}>
            <label>
              New password
              <input
                name="password"
                type="password"
                minLength="8"
                maxLength="72"
                required
                autoComplete="new-password"
                placeholder="At least 8 characters"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError('');
                }}
              />
            </label>
            <label>
              Confirm new password
              <input
                name="confirmPassword"
                type="password"
                minLength="8"
                maxLength="72"
                required
                autoComplete="new-password"
                placeholder="Re-enter your new password"
                value={confirmPassword}
                aria-invalid={passwordsMismatch}
                aria-describedby="password-match-status"
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  setError('');
                }}
              />
            </label>
            <div
              id="password-match-status"
              className={`password-match${passwordsMatch ? ' is-match' : passwordsMismatch ? ' is-mismatch' : ''}`}
              role="status"
              aria-live="polite"
            >
              {passwordsMatch ? 'Passwords match.' : passwordsMismatch ? 'Passwords do not match.' : 'Enter the same password in both fields.'}
            </div>
            <button disabled={busy || passwordsMismatch}>
              {busy ? 'Updating password...' : 'Reset password'} <span>{'\u2192'}</span>
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
