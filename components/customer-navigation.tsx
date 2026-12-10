import Link from "next/link";
import { CustomerSessionControls } from "./customer-session-controls";

export function CustomerNavigation() {
  return (
    <nav className="customer-navigation" aria-label="Navigation principale">
      <div className="customer-navigation__links">
        <Link href="/">Événements</Link>
        <Link href="/orders">Mes billets</Link>
      </div>
      <CustomerSessionControls />
    </nav>
  );
}
