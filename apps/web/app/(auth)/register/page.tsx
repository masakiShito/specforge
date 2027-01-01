'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { PageTitle } from '../../../components/common/PageTitle';

import { isInviteRequired, useAuth } from '../../../lib/auth';
import styles from '../auth.module.css';

export default function RegisterPage() {
  const router = useRouter();
  const { register, isLoading, error, clearError } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [needsInvite, setNeedsInvite] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    // If this fails, so will registering, and that says why.
    isInviteRequired().then(setNeedsInvite, () => undefined);
  }, []);

  const validateEmail = (email: string): boolean => {
    // Check for basic email format with a period in domain
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearError();
    setValidationError(null);

    if (!validateEmail(email)) {
      setValidationError('有効なメールアドレスを入力してください');
      return;
    }

    if (password !== confirmPassword) {
      setValidationError('パスワードが一致しません');
      return;
    }

    if (password.length < 8) {
      setValidationError('パスワードは8文字以上で入力してください');
      return;
    }

    try {
      await register({ email, password, name, invite_code: inviteCode });
      router.push('/');
    } catch {
      // Error is handled by auth context
    }
  };

  const displayError = validationError || error;

  return (
    <>
      <PageTitle title="新規登録" />
      <h1>新規登録</h1>
      {displayError && (
        <p className={styles.error} role="alert">
          {displayError}
        </p>
      )}
      <form onSubmit={handleSubmit}>
        {needsInvite && (
          <label>
            招待コード
            <input
              className="input"
              type="text"
              autoComplete="off"
              required
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
            />
          </label>
        )}
        <label>
          名前
          <input
            className="input"
            type="text"
            autoComplete="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          メールアドレス
          <input
            className="input"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          パスワード（8文字以上）
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <label>
          パスワード（確認）
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </label>
        <button type="submit" className="btn btn-primary" disabled={isLoading}>
          {isLoading ? '登録中…' : '登録する'}
        </button>
      </form>
      <p className={styles.alternative}>
        登録済みの方は<Link href="/login">ログイン</Link>
      </p>
    </>
  );
}
