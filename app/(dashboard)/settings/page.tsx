import Link from "next/link";
import { headers } from "next/headers";
import { listCustomColumns } from "@/lib/custom-columns";
import { formatDateTime } from "@/lib/labels";
import { MCP_TOOLS } from "@/lib/mcp/registry";
import { listConnections, mcpResourceUrl, publicBaseUrl } from "@/lib/oauth";
import { ensureDefaultEndpoint, listDeliveries, listEndpoints, webhookUrl } from "@/lib/webhooks/meetmagnet";
import { resolveMapping } from "@/lib/webhooks/meetmagnet-fields";
import type { PersonCategory, PersonState } from "@prisma/client";
import { getSessionUser } from "@/lib/auth";
import { isMailConfigured, mailSender } from "@/lib/mailer";
import { ImportWizard } from "./import-wizard";
import { BackupButton, ChangePasswordForm, ClaudeConnect, RevokeButton, UsersManager } from "./settings-client";
import { WebhookEndpoints } from "./webhook-endpoints";
import { listUsers, userDisplayName } from "@/lib/users";

export const dynamic = "force-dynamic";

const KIND_LABELS = {
  read: { label: "Lecture", badge: "badge-blue" },
  write: { label: "Écriture", badge: "badge-green" },
  delete: { label: "Suppression", badge: "badge-red" },
} as const;

const TABS = [
  { id: "connexions", label: "Connexions MCP" },
  { id: "import", label: "Import & enrichissement" },
  { id: "integrations", label: "Intégrations" },
  { id: "utilisateurs", label: "Utilisateurs" },
  { id: "sauvegarde", label: "Sauvegarde" },
  { id: "compte", label: "Mon compte" },
] as const;

type SearchParams = Promise<{ tab?: string }>;

export default async function SettingsPage({ searchParams }: { searchParams: SearchParams }) {
  const requested = (await searchParams).tab;
  const tab = TABS.some((t) => t.id === requested) ? requested : "connexions";

  return (
    <div className="page">
      <div className="page-toolbar">
        <div>
          <h1>Paramètres</h1>
        </div>
      </div>
      <nav className="settings-tabs">
        {TABS.map((t) => (
          <Link key={t.id} href={`/settings?tab=${t.id}`} className={tab === t.id ? "active" : ""}>
            {t.label}
          </Link>
        ))}
      </nav>
      {tab === "import" ? (
        <ImportSettings />
      ) : tab === "integrations" ? (
        <IntegrationsSettings />
      ) : tab === "compte" ? (
        <AccountSettings />
      ) : tab === "utilisateurs" ? (
        <UsersSettings />
      ) : tab === "sauvegarde" ? (
        <BackupSettings />
      ) : (
        <McpSettings />
      )}
    </div>
  );
}

const DELIVERY_BADGES: Record<string, { label: string; badge: string }> = {
  created: { label: "Créé", badge: "badge-green" },
  updated: { label: "Mis à jour", badge: "badge-blue" },
  duplicate: { label: "Doublon ignoré", badge: "badge-gray" },
  test: { label: "Test", badge: "badge-violet" },
  error: { label: "Erreur", badge: "badge-red" },
};

async function IntegrationsSettings() {
  await ensureDefaultEndpoint();
  const [endpoints, deliveries, users, contactColumns, companyColumns] = await Promise.all([
    listEndpoints(),
    listDeliveries(),
    listUsers(),
    listCustomColumns("contact"),
    listCustomColumns("company"),
  ]);
  const base = publicBaseUrl(await headers());
  const pick = (list: typeof contactColumns) => list.map(({ key, label }) => ({ key, label }));
  return (
    <>
      <section className="settings-section wide">
        <h2>MeetMagnet — webhooks entrants</h2>
        <p>
          Chaque webhook a sa propre URL à coller dans MeetMagnet (événement « À la réponse »). À chaque réponse d’un
          prospect, le contact et son entreprise sont créés ou complétés selon la correspondance de champs ci-dessous, et
          une action « Répondre » est ajoutée avec le message et la conversation.
        </p>
        <WebhookEndpoints
          endpoints={endpoints.map((e) => ({
            id: e.id,
            name: e.name,
            url: webhookUrl(base, e.token),
            sourceLabel: e.sourceLabel,
            defaultCategory: e.defaultCategory as PersonCategory,
            defaultState: e.defaultState as PersonState,
            defaultOwnerId: e.defaultOwnerId,
            createTask: e.createTask,
            mapping: resolveMapping(e.mapping),
            customized: e.mapping !== null,
          }))}
          users={users.map((u) => ({ id: u.id, label: userDisplayName(u) }))}
          customColumns={{ contact: pick(contactColumns), company: pick(companyColumns) }}
        />
      </section>
      <section className="settings-section wide">
        <h2>Derniers webhooks reçus</h2>
        {deliveries.length === 0 ? (
          <p className="muted">Rien reçu pour le moment. Utilisez « Tester l’envoi » dans MeetMagnet pour vérifier.</p>
        ) : (
          <div className="table-wrap" style={{ border: "1px solid var(--line)", borderRadius: 8 }}>
            <table>
              <thead>
                <tr>
                  <th>Reçu le</th>
                  <th>Webhook</th>
                  <th>Résultat</th>
                  <th>Détail</th>
                </tr>
              </thead>
              <tbody>
                {deliveries.map((d) => (
                  <tr key={d.id}>
                    <td className="muted">{formatDateTime(d.receivedAt)}</td>
                    <td className="muted">{d.endpointName}</td>
                    <td>
                      <span className={`badge ${DELIVERY_BADGES[d.status]?.badge ?? "badge-gray"}`}>
                        {DELIVERY_BADGES[d.status]?.label ?? d.status}
                      </span>
                    </td>
                    <td style={{ fontSize: 13 }}>
                      {d.contactId ? <Link href={`/contacts?contact=${d.contactId}`}>{d.summary}</Link> : d.summary}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

async function UsersSettings() {
  const [me, users] = await Promise.all([getSessionUser(), listUsers()]);
  return (
    <section className="settings-section wide">
      <h2>Utilisateurs</h2>
      <p>
        Chaque personne se connecte avec son propre compte et retrouve ses relances dans Actions → « Mes relances » (et
        dans Claude : « mes relances du jour »). Les contacts et les actions ont un responsable, modifiable sur chaque
        fiche ou en sélectionnant plusieurs lignes.
      </p>
      <UsersManager users={users} currentUserId={me?.id ?? ""} />
    </section>
  );
}

function BackupSettings() {
  return (
    <section className="settings-section">
      <h2>Sauvegarde du CRM</h2>
      <p>
        Télécharge une copie complète du CRM : contacts, entreprises, actions, historique, utilisateurs et réglages.
        Pensez à le faire régulièrement, par exemple une fois par semaine.
      </p>
      <BackupButton />
      <p className="muted" style={{ fontSize: 13, margin: "12px 0 0" }}>
        Ce fichier contient des données personnelles et des informations de connexion : gardez-le en lieu sûr et ne
        l’envoyez pas par email. Il sert à restaurer le CRM en cas de problème, il ne s’ouvre pas dans Excel.
      </p>
    </section>
  );
}

async function AccountSettings() {
  const user = await getSessionUser();
  const mailReady = isMailConfigured();
  return (
    <>
      <section className="settings-section">
        <h2>Changer mon mot de passe</h2>
        <p>
          Connecté en tant que <strong>{user?.email}</strong>. Après le changement, vos autres sessions ouvertes sont
          déconnectées.
        </p>
        <ChangePasswordForm />
      </section>
      <section className="settings-section">
        <h2>Mot de passe oublié</h2>
        <p>
          Depuis la page de connexion, « Mot de passe oublié ? » envoie un lien de réinitialisation par email (valable 1
          heure).
        </p>
        {mailReady ? (
          <p>
            <span className="badge badge-green">Envoi d’emails configuré</span>{" "}
            <span className="muted" style={{ fontSize: 13 }}>
              Expéditeur : {mailSender()}
            </span>
          </p>
        ) : (
          <p>
            <span className="badge badge-orange">Envoi d’emails non configuré</span>{" "}
            <span className="muted" style={{ fontSize: 13 }}>
              Ajoutez les variables SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS et MAIL_FROM dans Railway. En attendant,
              le lien apparaît dans les logs Railway.
            </span>
          </p>
        )}
      </section>
    </>
  );
}

async function ImportSettings() {
  const [contact, company, users, me] = await Promise.all([
    listCustomColumns("contact"),
    listCustomColumns("company"),
    listUsers(),
    getSessionUser(),
  ]);
  const pick = (list: typeof contact) => list.map(({ key, label, type }) => ({ key, label, type }));
  return (
    <section className="settings-section wide">
      <h2>Importer des contacts ou des entreprises</h2>
      <p>
        Ajoutez un fichier (CSV, Excel, Google Sheets…) : les colonnes sont associées automatiquement aux champs du CRM,
        vous ajustez si besoin. Les fiches déjà présentes sont complétées plutôt que dupliquées.
      </p>
      <ImportWizard
        customColumns={{ contact: pick(contact), company: pick(company) }}
        users={users.map((u) => ({ id: u.id, label: userDisplayName(u) }))}
        currentUserId={me?.id ?? ""}
      />
    </section>
  );
}

async function McpSettings() {
  const mcpUrl = mcpResourceUrl(await headers());
  const connections = await listConnections();

  return (
    <>
      <section className="settings-section">
        <h2>Connecteur Claude</h2>
        <p>
          Donnez à Claude l’accès à ce CRM : il pourra rechercher, créer et modifier vos contacts, entreprises et
          actions, et lire les statistiques.
        </p>
        <ClaudeConnect mcpUrl={mcpUrl} />
      </section>

      <section className="settings-section">
        <h2>Applications connectées</h2>
        <p>Applications autorisées à accéder au CRM. Déconnecter une application lui retire l’accès immédiatement.</p>
        {connections.length === 0 ? (
          <p className="muted">Aucune application connectée pour le moment.</p>
        ) : (
          <div className="table-wrap" style={{ border: "1px solid var(--line)", borderRadius: 8 }}>
            <table>
              <thead>
                <tr>
                  <th>Application</th>
                  <th>Autorisée par</th>
                  <th>Connectée le</th>
                  <th>Dernière utilisation</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {connections.map((c) => (
                  <tr key={c.id}>
                    <td>{c.client.name}</td>
                    <td className="muted">{c.user.email}</td>
                    <td className="muted">{formatDateTime(c.createdAt)}</td>
                    <td className="muted">{formatDateTime(c.lastUsedAt)}</td>
                    <td style={{ textAlign: "right" }}>
                      <RevokeButton id={c.id} name={c.client.name} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="settings-section">
        <h2>Outils disponibles ({MCP_TOOLS.length})</h2>
        <p>Ce que Claude peut faire dans le CRM. Claude vous demande confirmation avant les actions d’écriture.</p>
        <div className="table-wrap" style={{ border: "1px solid var(--line)", borderRadius: 8 }}>
          <table>
            <thead>
              <tr>
                <th>Outil</th>
                <th>Type</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>
              {MCP_TOOLS.map((tool) => (
                <tr key={tool.name}>
                  <td>
                    <strong>{tool.title}</strong>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {tool.name}
                    </div>
                  </td>
                  <td>
                    <span className={`badge ${KIND_LABELS[tool.kind].badge}`}>{KIND_LABELS[tool.kind].label}</span>
                  </td>
                  <td className="muted" style={{ fontSize: 13 }}>
                    {tool.description}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="settings-section">
        <h2>Autres outils (Claude Code, Cursor…)</h2>
        <p>Ils se connectent avec la même adresse et la même page d’autorisation.</p>
        <span className="muted" style={{ fontSize: 13 }}>
          Claude Code :
        </span>
        <code className="code-line">claude mcp add --transport http crm {mcpUrl}</code>
        <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>
          Pour un script sans connexion interactive, envoyez l’en-tête{" "}
          <code>Authorization: Bearer &lt;MCP_TOKEN&gt;</code> (variable définie dans Railway).
        </p>
      </section>
    </>
  );
}
