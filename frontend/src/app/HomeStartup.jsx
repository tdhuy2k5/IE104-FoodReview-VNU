import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import "./HomeStartup.css";

const minimumDisplayMs = 1900;

export function HomeStartup({ children }) {
  const { pathname, hash } = useLocation();
  const [waiting, setWaiting] = useState(true);

  useEffect(() => {
    if (!waiting) return;
    const timeout = window.setTimeout(() => setWaiting(false), minimumDisplayMs);
    return () => window.clearTimeout(timeout);
  }, [waiting]);

  useEffect(() => {
    if (waiting || !hash) return;
    document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "instant" });
  }, [waiting, pathname, hash]);

  return (
    <>
      <div className="site-content" inert={waiting} aria-hidden={waiting || undefined}>{children}</div>
      {waiting && (
        <div className="home-startup" role="status" style={{ "--home-startup-duration": `${minimumDisplayMs}ms` }}>
          <span className="sr-only">Đang tải trang</span>
          <div className="home-startup-stage" aria-hidden="true">
            <span className="home-startup-shadow" />
            <div className="home-startup-steam"><i /><i /><i /></div>
            <img className="home-startup-bowl" src="/images/participation/bun-bo.webp" alt=""
              width="1120" height="747" fetchPriority="high" />
          </div>
          <div className="home-startup-dots" aria-hidden="true"><i /><i /><i /></div>
        </div>
      )}
    </>
  );
}
