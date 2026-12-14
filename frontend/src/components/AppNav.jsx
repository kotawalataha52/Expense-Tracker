import { NavLink } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import styles from "./AppNav.module.css";

export default function AppNav({ subtitle = "Here's your financial overview" }) {
    const { user, logout } = useAuth();

    return (
        <header className={styles.header}>
            <div className={styles.headerLeft}>
                <div className={styles.logo}>₹</div>
                <div>
                    <p className={styles.greeting}>Hello, {user?.name?.split(" ")[0] || "there"} 👋</p>
                    <p className={styles.subGreeting}>{subtitle}</p>
                </div>
            </div>

            <nav className={styles.nav} aria-label="Main navigation">
                <NavLink
                    to="/dashboard"
                    className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navActive : ""}`}
                >
                    Dashboard
                </NavLink>
                <NavLink
                    to="/budgets"
                    className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navActive : ""}`}
                >
                    Budgets
                </NavLink>
                <NavLink
                    to="/import"
                    className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navActive : ""}`}
                >
                    Import CSV
                </NavLink>
                <NavLink
                    to="/groups"
                    className={({ isActive }) => `${styles.navLink} ${isActive ? styles.navActive : ""}`}
                >
                    Groups
                </NavLink>
            </nav>

            <button id="logout-btn" className={styles.logoutBtn} onClick={logout}>
                Sign out
            </button>
        </header>
    );
}
