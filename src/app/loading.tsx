export default function Loading() {
  return (
    <div className="container page-top" aria-busy="true" aria-label="Loading">
      <div className="page-head">
        <div style={{ display: 'grid', gap: '1rem' }}>
          <div className="sk" style={{ height: '0.8rem', width: '160px' }} />
          <div className="sk" style={{ height: 'clamp(2.4rem, 5vw, 4.6rem)', width: 'min(520px, 80%)' }} />
          <div className="sk" style={{ height: '1.1rem', width: 'min(420px, 70%)' }} />
        </div>
      </div>
      <div className="properties-grid">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i}>
            <div className="sk" style={{ aspectRatio: '4 / 4.6', borderRadius: 'var(--r-lg)' }} />
            <div className="sk" style={{ height: '1.1rem', width: '75%', marginTop: '1rem' }} />
            <div className="sk" style={{ height: '0.85rem', width: '45%', marginTop: '0.5rem' }} />
          </div>
        ))}
      </div>
    </div>
  );
}
