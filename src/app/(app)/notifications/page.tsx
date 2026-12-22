import type { Metadata } from "next";
import { NotificationCenter } from "@/components/sections/notifications/NotificationCenter";
import { Card, Empty, PageTitle } from "@/components/ui/Card";
import { requireSession } from "@/lib/auth/guard";
import { databaseConfigured } from "@/lib/db/client";
import { listNotifications, unreadCount } from "@/lib/notifications/store";

export const metadata: Metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  await requireSession();
  let initial = null;
  let error = databaseConfigured() ? null : "Base de données non configurée.";
  if (!error) {
    try {
      const [notifications, unread] = await Promise.all([listNotifications(), unreadCount()]);
      initial = { notifications, unread };
    } catch {
      error = "La base de données ne répond pas. Réessaie dans un instant.";
    }
  }
  return (
    <div>
      <PageTitle title="Notifications" />
      {initial ? <NotificationCenter initial={initial} /> : <Card><Empty title="Notifications indisponibles">{error}</Empty></Card>}
    </div>
  );
}
