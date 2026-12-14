import { createContext, useContext, useState, useEffect, useCallback } from "react";
import API, { setAccessToken, registerAuthCallbacks } from "../api/axiosInstance";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [token, setToken] = useState(null);
    const [authLoading, setAuthLoading] = useState(true);

    const login = useCallback((userData, accessToken) => {
        setAccessToken(accessToken);
        setUser(userData);
        setToken(accessToken);
    }, []);

    const clearAuth = useCallback(() => {
        setAccessToken(null);
        setUser(null);
        setToken(null);
    }, []);

    const logout = useCallback(async () => {
        try {
            await API.post("/auth/logout");
        } catch {
            // Clear local state regardless of network failure
        } finally {
            clearAuth();
        }
    }, [clearAuth]);

    useEffect(() => {
        registerAuthCallbacks({
            onRefresh: (refreshedUser, newToken) => {
                setUser(refreshedUser);
                setToken(newToken);
            },
            onFailure: () => {
                clearAuth();
            },
        });
    }, [clearAuth]);

    useEffect(() => {
        let active = true;
        API.post("/auth/refresh")
            .then((res) => {
                if (!active) return;
                const { user: refreshedUser, accessToken } = res.data.data;
                login(refreshedUser, accessToken);
            })
            .catch(() => {
                if (!active) return;
                clearAuth();
            })
            .finally(() => {
                if (active) setAuthLoading(false);
            });

        return () => {
            active = false;
        };
    }, [login, clearAuth]);

    return (
        <AuthContext.Provider
            value={{
                user,
                token,
                authLoading,
                login,
                logout,
                isAuthenticated: !!token,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) throw new Error("useAuth must be used within AuthProvider");
    return context;
}
