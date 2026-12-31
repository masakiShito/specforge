import Link from 'next/link';

import { Brand } from '../../components/brand/Brand';
import styles from './auth.module.css';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className={styles.page}>
      <section className={styles.pitch}>
        <p className={styles.brand}>
          <Brand size={32} />
        </p>
        <h2>
          設計書を走らせると、
          <br />
          書かれていないことで止まる。
        </h2>
        <p>
          画面・API・データの設計書をつなぎ、起こりうる結末をひとつずつ試運転します。答えのない問いに当たったら、その場で書いて先へ進めます。
        </p>
        <svg viewBox="0 0 520 150" aria-hidden="true">
          <g fill="none" strokeWidth="5">
            <path d="M10 30H510" stroke="var(--go)" />
            <path d="M10 75H292" stroke="var(--go)" />
            <path
              d="M334 75H510"
              stroke="var(--line-strong)"
              strokeWidth="2"
              strokeDasharray="5 6"
            />
            <path d="M10 120H510" stroke="var(--go)" />
          </g>
          <g fill="var(--bg)" stroke="var(--go)" strokeWidth="4">
            {[
              [10, 30],
              [135, 30],
              [260, 30],
              [385, 30],
              [510, 30],
              [10, 75],
              [135, 75],
              [10, 120],
              [260, 120],
              [510, 120],
            ].map(([x, y]) => (
              <circle key={`${x}-${y}`} cx={x === 510 ? 508 : x === 10 ? 12 : x} cy={y} r="8" />
            ))}
          </g>
          <rect
            x="303"
            y="65"
            width="20"
            height="20"
            rx="2"
            fill="var(--issue)"
            transform="rotate(45 313 75)"
          />
        </svg>
        <Link href="/demo" className="btn">
          登録せずにサンプルで試す
        </Link>
      </section>
      <section className={styles.form}>{children}</section>
    </main>
  );
}
