"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const CLAUDE_CONNECTORS_URL = "https://claude.ai/settings/connectors";

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function ClaudeConnect({ mcpUrl }: { mcpUrl: string }) {
  const [copied, setCopied] = useState(false);

  async function copyUrl() {
    if (await copy(mcpUrl)) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    }
  }

  async function connect() {
    await copyUrl();
    window.open(CLAUDE_CONNECTORS_URL, "_blank", "noopener,noreferrer");
  }

  return (
    <div>
      <div className="copy-row">
        <input className="input" readOnly value={mcpUrl} onFocus={(e) => e.currentTarget.select()} />
        <button className="btn secondary" type="button" onClick={() => void copyUrl()}>
          {copied ? "Copié ✓" : "Copier"}
        </button>
        <button className="btn" type="button" onClick={() => void connect()}>
          Connecter à Claude
        </button>
      </div>
      <ol className="steps">
        <li>
          Cliquez sur <strong>Connecter à Claude</strong> : l’adresse est copiée et les connecteurs Claude s’ouvrent.
        </li>
        <li>
          Choisissez <strong>Ajouter un connecteur personnalisé</strong>, nommez-le « CRM » et collez l’adresse.
        </li>
        <li>
          Cliquez sur <strong>Se connecter</strong>, puis sur <strong>Autoriser</strong> dans la page du CRM qui
          s’ouvre.
        </li>
      </ol>
      <p className="muted" style={{ fontSize: 13, margin: "12px 0 0" }}>
        À faire une seule fois : le connecteur est ensuite disponible dans Claude sur le web, l’application de bureau et
        mobile.
      </p>
    </div>
  );
}

type TeamUser = { id: string; email: string; fullName: string | null };

function InviteLink({ link, emailed, name }: { link: string; emailed: boolean; name: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="invite-result">
      <p>
        {emailed
          ? `Invitation envoyée par email à ${name}. Vous pouvez aussi lui transmettre ce lien :`
          : `Envoyez ce lien à ${name} (valable 7 jours) : il lui permet de choisir son mot de passe.`}
      </p>
      <div className="copy-row">
        <input className="input" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
        <button
          className="btn secondary"
          type="button"
          onClick={async () => {
            if (await copy(link)) {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 2500);
            }
          }}
        >
          {copied ? "Copié ✓" : "Copier"}
        </button>
      </div>
    </div>
  );
}

function UserRow({ user, isMe }: { user: TeamUser; isMe: boolean }) {
  const router = useRouter();
  const [name, setName] = useState(user.fullName ?? "");
  const [saved, setSaved] = useState(false);
  const [invite, setInvite] = useState<{ link: string; emailed: boolean } | null>(null);

  async function saveName() {
    const res = await fetch(`/api/users/${user.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fullName: name }),
    });
    if (res.ok) {
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
      router.refresh();
    }
  }

  async function newLink() {
    const res = await fetch(`/api/users/${user.id}`, { method: "POST" });
    if (res.ok) setInvite(await res.json());
  }

  return (
    <tr>
      <td>
        <div className="inline-row">
          <input className="input" value={name} placeholder="Prénom Nom" onChange={(e) => setName(e.target.value)} />
          <button
            className="btn secondary small"
            type="button"
            disabled={!name.trim() || name === (user.fullName ?? "")}
            onClick={() => void saveName()}
          >
            {saved ? "✓" : "Renommer"}
          </button>
        </div>
        {invite ? <InviteLink {...invite} name={name || user.email} /> : null}
      </td>
      <td className="muted">
        {user.email} {isMe ? <span className="badge badge-blue">vous</span> : null}
      </td>
      <td style={{ textAlign: "right" }}>
        {isMe ? null : (
          <button className="btn ghost small" type="button" onClick={() => void newLink()}>
            Nouveau lien de connexion
          </button>
        )}
      </td>
    </tr>
  );
}

export function UsersManager({ users, currentUserId }: { users: TeamUser[]; currentUserId: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [created, setCreated] = useState<{ link: string; emailed: boolean; name: string } | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    setError("");
    setPending(true);
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fullName: form.get("fullName"), email: form.get("email") }),
    });
    setPending(false);
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      link?: string;
      emailed?: boolean;
      user?: TeamUser;
    };
    if (!res.ok || !data.link || !data.user) {
      setError(data.error ?? "Création impossible");
      return;
    }
    setCreated({ link: data.link, emailed: Boolean(data.emailed), name: data.user.fullName ?? data.user.email });
    formEl.reset();
    router.refresh();
  }

  return (
    <div>
      <div className="table-wrap" style={{ border: "1px solid var(--line)", borderRadius: 8 }}>
        <table>
          <thead>
            <tr>
              <th>Nom</th>
              <th>Email (identifiant)</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <UserRow key={u.id} user={u} isMe={u.id === currentUserId} />
            ))}
          </tbody>
        </table>
      </div>

      <form className="add-user-form" onSubmit={onSubmit}>
        <h3>Ajouter une personne</h3>
        <div className="inline-row">
          <input className="input" name="fullName" placeholder="Prénom Nom" required />
          <input className="input" name="email" type="email" placeholder="email@entreprise.fr" required />
          <button className="btn" type="submit" disabled={pending}>
            {pending ? "Création…" : "Ajouter"}
          </button>
        </div>
        {error ? <p className="error">{error}</p> : null}
        {created ? <InviteLink {...created} /> : null}
      </form>
    </div>
  );
}

export function ChangePasswordForm() {
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const newPassword = String(form.get("newPassword") ?? "");
    setSuccess(false);
    if (newPassword !== String(form.get("confirm") ?? "")) {
      setError("Les deux nouveaux mots de passe ne correspondent pas.");
      return;
    }
    setError("");
    setPending(true);
    const res = await fetch("/api/auth/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword: String(form.get("currentPassword") ?? ""), newPassword }),
    });
    setPending(false);
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? "Modification impossible");
      return;
    }
    formEl.reset();
    setSuccess(true);
  }

  return (
    <form className="form-grid password-form" onSubmit={onSubmit}>
      <label>
        Mot de passe actuel
        <input className="input" name="currentPassword" type="password" required autoComplete="current-password" />
      </label>
      <label>
        Nouveau mot de passe (8 caractères minimum)
        <input className="input" name="newPassword" type="password" required minLength={8} autoComplete="new-password" />
      </label>
      <label>
        Confirmer le nouveau mot de passe
        <input className="input" name="confirm" type="password" required minLength={8} autoComplete="new-password" />
      </label>
      {error ? <p className="error">{error}</p> : null}
      {success ? <p className="success">Mot de passe modifié.</p> : null}
      <div>
        <button className="btn" type="submit" disabled={pending}>
          {pending ? "Enregistrement…" : "Changer le mot de passe"}
        </button>
      </div>
    </form>
  );
}

export function BackupButton() {
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);

  async function download() {
    setError("");
    setSuccess("");
    setPending(true);
    try {
      const res = await fetch("/api/backup");
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "La sauvegarde a échoué");
        return;
      }
      const name = res.headers.get("Content-Disposition")?.match(/filename="(.+?)"/)?.[1] ?? "sauvegarde-crm.db";
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setSuccess(`Sauvegarde téléchargée : ${name}`);
    } catch {
      setError("La sauvegarde a échoué. Vérifiez votre connexion et réessayez.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <button className="btn" type="button" disabled={pending} onClick={() => void download()}>
        {pending ? "Préparation…" : "Télécharger une sauvegarde"}
      </button>
      {error ? <p className="error">{error}</p> : null}
      {success ? <p className="success">{success}</p> : null}
    </div>
  );
}

export function RevokeButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function revoke() {
    if (!window.confirm(`Déconnecter ${name} ? L’application perdra immédiatement l’accès au CRM.`)) return;
    setPending(true);
    await fetch(`/api/connections/${id}`, { method: "DELETE" });
    router.refresh();
    setPending(false);
  }

  return (
    <button className="btn secondary small" type="button" disabled={pending} onClick={() => void revoke()}>
      {pending ? "…" : "Déconnecter"}
    </button>
  );
}
