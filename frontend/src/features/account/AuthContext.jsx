import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { accountApi } from "./accountApi";
import { getAccessToken, setAccessToken } from "../../shared/api/http";
import { useToast } from "../../shared/ui/ToastContext";
const Context = createContext(null);

function readTokenExpiration(token) {
  const payload = JSON.parse(
    atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
  );
  if (typeof payload.exp !== "number" || payload.exp * 1000 <= Date.now())
    throw Error("Phiên đăng nhập đã hết hạn.");
  return payload.exp * 1000;
}

export function useAuth() {
  const value = useContext(Context);
  if (!value) throw Error("AuthProvider missing");
  return value;
}
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [expiresAt, setExpiresAt] = useState();
  const [restoring, setRestoring] = useState(() => {
    const token = getAccessToken();
    if (!token) return false;
    try {
      readTokenExpiration(token);
      return true;
    } catch {
      setAccessToken(null);
      return false;
    }
  });
  const session = useRef(0);
  const notify = useToast();
  const logout = useCallback(() => {
    session.current++;
    setAccessToken(null);
    setUser(null);
    setExpiresAt(undefined);
    setRestoring(false);
  }, []);
  const accept = useCallback(
    async (result) => {
      const generation = ++session.current;
      setAccessToken(result.token);
      setRestoring(false);
      try {
        const profile = await accountApi.me();
        if (generation !== session.current)
          throw Error("Phiên đăng nhập đã thay đổi. Vui lòng thử lại.");
        const exp = readTokenExpiration(result.token);
        setUser(profile);
        setExpiresAt(exp);
      } catch (error) {
        if (generation === session.current) logout();
        throw error;
      }
    },
    [logout],
  );
  const refresh = useCallback(async () => {
    const generation = session.current;
    const profile = await accountApi.me();
    if (generation === session.current) setUser(profile);
  }, []);
  useEffect(() => {
    if (!restoring) return;
    const token = getAccessToken();
    if (!token) {
      setRestoring(false);
      return;
    }
    let cancelled = false;
    const generation = ++session.current;
    (async () => {
      try {
        const exp = readTokenExpiration(token);
        const profile = await accountApi.me();
        if (!cancelled && generation === session.current) {
          setUser(profile);
          setExpiresAt(exp);
        }
      } catch {
        if (!cancelled && generation === session.current) logout();
      } finally {
        if (!cancelled && generation === session.current) setRestoring(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    const expire = () => {
      logout();
      notify("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
    };
    window.addEventListener("foodreview:unauthorized", expire);
    const timer = expiresAt
      ? setTimeout(expire, Math.min(expiresAt - Date.now(), 2147483647))
      : undefined;
    return () => {
      window.removeEventListener("foodreview:unauthorized", expire);
      clearTimeout(timer);
    };
  }, [expiresAt, logout, notify]);
  return (
    <Context.Provider value={{ user, restoring, accept, logout, refresh }}>
      {children}
    </Context.Provider>
  );
}
