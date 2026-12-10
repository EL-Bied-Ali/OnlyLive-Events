"use client";

import Link from "next/link";
import { signOut, useSession } from "next-auth/react";

export function CustomerSessionControls() {
  const { status } = useSession();

  return (
    <div className="customer-navigation__account">
      {status === "loading" ? (
        <span aria-live="polite">Vérification de la session…</span>
      ) : status === "authenticated" ? (
        <>
          <span role="status">Connecté</span>
          <button
            className="customer-navigation__logout"
            type="button"
            onClick={() => void signOut({ callbackUrl: "/" })}
          >
            Se déconnecter
          </button>
        </>
      ) : (
        <Link href="/login">Se connecter</Link>
      )}
    </div>
  );
}
