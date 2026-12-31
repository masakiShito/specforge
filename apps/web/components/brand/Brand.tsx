import styles from './Brand.module.css';
import { BrandMark } from './BrandMark';

/** The mark and the product name. */
export function Brand({ size }: { size?: number }) {
  return (
    <span className={styles.brand}>
      <BrandMark size={size} />
      <span>SpecForge</span>
    </span>
  );
}
