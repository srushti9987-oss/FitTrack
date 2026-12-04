import type { User } from "./types";

export interface NavItem { href: string; label: string; icon: string; /** shown on the mobile bottom bar */ primary?: boolean; /** shorter label for the mobile tab bar */ short?: string }

/** One place that decides which screens each kind of account sees. Pages enforce access server-side regardless. */
export function navFor(user: User): NavItem[] {
  if (user.role === "trainer") return [
    { href: "/trainer", label: "Overview", icon: "home", primary: true },
    { href: "/trainer/clients", label: "Clients", icon: "users", primary: true },
    { href: "/trainer/plans", label: "Plans", icon: "clipboard" },
    { href: "/messages", label: "Messages", icon: "chat", primary: true },
    { href: "/exercises", label: "Exercises", icon: "grid" },
  ];
  const personal: NavItem[] = [
    { href: "/dashboard", label: "Dashboard", icon: "home", primary: true },
    { href: "/today", label: "Today's workout", short: "Today", icon: "bolt", primary: true },
    { href: "/plan", label: "My plan", icon: "plan" },
    { href: "/workouts", label: "Workouts", icon: "log", primary: true },
    { href: "/progress", label: "Progress", icon: "chart", primary: true },
    { href: "/goals", label: "Goals", icon: "target" },
    { href: "/exercises", label: "Exercises", icon: "grid" },
    ...(user.isClient ? [{ href: "/messages", label: "Messages", icon: "chat" }] : []),
    { href: "/profile", label: "Profile", icon: "user" },
  ];
  return user.role === "admin" ? [...personal, { href: "/admin", label: "Admin", icon: "shield" }] : personal;
}
export const homeFor = (user: User) => (user.role === "trainer" ? "/trainer" : "/dashboard");
