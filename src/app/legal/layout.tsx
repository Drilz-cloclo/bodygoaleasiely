import Link from "next/link";
import { Logo } from "@/components/brand/Logo";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <Logo />
          <nav className="flex gap-4 text-sm text-muted">
            <Link href="/legal/privacy" className="hover:text-fg">Confidentialité</Link>
            <Link href="/legal/terms" className="hover:text-fg">Conditions</Link>
            <Link href="/legal/science" className="hover:text-fg">Sources</Link>
          </nav>
        </div>
      </header>
      <main className="legal mx-auto max-w-3xl px-5 py-10">{children}</main>
    </div>
  );
}
