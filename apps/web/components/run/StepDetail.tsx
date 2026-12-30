import type { SourceRef, Step } from '@specforge/spec-runtime';

import { describeOrigin } from './labels';
import styles from './RunView.module.css';

/** One step that went through: what happened, and where the documents say so. */
export function StepDetail({
  step,
  values,
  onOpenSource,
}: {
  step: Step;
  /** Entered values as people read them. */
  values: Record<string, string>;
  onOpenSource: (source: SourceRef) => void;
}) {
  const flows = step.change?.columns ?? step.flows ?? [];
  return (
    <div className={styles.step}>
      <p className={styles.stepTitle}>
        {step.title}
        {step.inferred && (
          <span
            className={styles.inferred}
            title="設計書に明記されていないため、文言から推測した対応です"
          >
            推測
          </span>
        )}
        {step.source && (
          <button type="button" className="link" onClick={() => onOpenSource(step.source!)}>
            設計書で見る
          </button>
        )}
      </p>
      {step.message ? (
        <p className={styles.quote}>「{step.message.text}」</p>
      ) : (
        step.detail && <p className={styles.detail}>{step.detail}</p>
      )}
      {flows.length > 0 && (
        <dl className={styles.flows}>
          {flows.map((flow) => (
            <div key={flow.key}>
              <dt>
                {flow.label}
                {flow.label !== flow.key && <code>{flow.key}</code>}
              </dt>
              <dd>{describeOrigin(flow.origin, values)}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
