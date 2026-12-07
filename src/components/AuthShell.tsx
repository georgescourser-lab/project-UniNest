import { PinMark } from './Logo';
import TopoCanvas from './TopoCanvas';

export default function AuthShell({ children, title }: { children: React.ReactNode; title?: React.ReactNode }) {
  return (
    <div className="auth-shell">
      <aside className="auth-panel" aria-hidden>
        <TopoCanvas variant="night" fade={false} density={12} />
        <div style={{ position: 'relative', zIndex: 1 }}>
          <span className="eyebrow on-night">UniNest · Kenya</span>
          <p className="display" style={{ marginTop: '1.5rem' }}>
            {title ?? (
              <>
                Your <span className="serif-it accent">nest</span>
                <br /> is one
                <br /> click away.
              </>
            )}
          </p>
        </div>
        <PinMark className="big-pin logo-mark" />
        <p className="quote">
          <strong>“Found my bedsitter near KU in two days — and the agent walked me through it.”</strong>
          <br />
          Every viewing on UniNest is accompanied by a verified campus agent.
        </p>
      </aside>
      <div className="auth-main">{children}</div>
    </div>
  );
}
