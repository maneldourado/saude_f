import type { CSSProperties } from 'react';

interface LoadingSpinnerProps {
  size?: number;
  style?: CSSProperties;
}

interface LoadingIndicatorProps {
  label: string;
}

export function LoadingSpinner({ size = 36, style }: LoadingSpinnerProps) {
  return (
    <span
      className="app-loading-spinner"
      style={{ width: size, height: size, ...style }}
      aria-hidden="true"
    />
  );
}

export default function LoadingIndicator({ label }: LoadingIndicatorProps) {
  return (
    <div className="app-loading-state" role="status" aria-live="polite">
      <LoadingSpinner />
      <p>{label}</p>
    </div>
  );
}
