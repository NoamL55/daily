import { redirect } from "next/navigation";

/** Les notifications s'ouvrent en pop-up. Cette adresse reste valable pour les alertes déjà envoyées. */
export default function NotificationsPage() {
  redirect("/?notifications=1");
}
