import React from 'react';

interface State {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<React.PropsWithChildren, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '100vh',
          gap: '1rem',
          padding: '2rem',
          background: 'var(--chrome)',
          color: 'var(--ink)',
          fontFamily: '"IBM Plex Sans", system-ui, sans-serif',
        }}
      >
        <h1 style={{ fontSize: '1.25rem', fontWeight: 600, margin: 0 }}>
          Something went wrong
        </h1>
        <p style={{ color: 'var(--secondary)', maxWidth: 420, textAlign: 'center', lineHeight: 1.5 }}>
          An unexpected error occurred. Your project data is saved locally and will be restored when you reload.
        </p>
        <pre
          style={{
            fontSize: '0.75rem',
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 8,
            padding: '0.75rem 1rem',
            maxWidth: 540,
            overflow: 'auto',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            color: 'var(--secondary)',
          }}
        >
          {this.state.error.message}
        </pre>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{
            marginTop: '0.5rem',
            padding: '0.5rem 1.5rem',
            background: 'var(--accent)',
            color: 'var(--pick-text, #fff)',
            border: 'none',
            borderRadius: 6,
            fontWeight: 500,
            cursor: 'pointer',
            fontSize: '0.875rem',
          }}
        >
          Reload
        </button>
      </div>
    );
  }
}
