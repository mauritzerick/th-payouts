"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { HelloCleverMark } from "@/components/hello-clever-mark";
import { ThemeToggle } from "@/components/theme-toggle";

const links = [
  { href: "/", label: "Desk" },
  { href: "/history", label: "History" },
  { href: "/setup", label: "Authenticator" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [clock, setClock] = useState("Melbourne");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 0);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const tick = () => {
      setClock(
        new Intl.DateTimeFormat("en-AU", {
          timeZone: "Australia/Melbourne",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hourCycle: "h23",
          timeZoneName: "short",
        }).format(new Date()),
      );
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  async function lockDesk() {
    await fetch("/api/login", { method: "DELETE" });
    window.location.assign("/login");
  }

  return (
    <header className="site-header" data-scrolled={scrolled ? "true" : "false"}>
      <div className="site-wrap nav-in">
        <Link href="/" className="brand" aria-label="Hello Clever">
          <HelloCleverMark />
        </Link>
        <nav className="nav-links" aria-label="Desk">
          {links.map((link) => {
            const current = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className="nav-link"
                aria-current={current ? "page" : undefined}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
        <div className="nav-tools">
          <span className="nav-clock">{clock}</span>
          {pathname !== "/login" ? (
            <button className="nav-link lock-btn" type="button" onClick={() => void lockDesk()}>
              Lock
            </button>
          ) : null}
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
