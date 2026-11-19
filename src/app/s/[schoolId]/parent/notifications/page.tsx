import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  Badge,
  Button,
  EmptyState,
  PageHeader,
  Table,
  Td,
  Th,
} from "@/components/ui";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/app/actions/notifications";
import { formatDate } from "@/lib/utils";

export default async function ParentNotificationsPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  const { user } = await requireSchoolAccess(schoolId);

  const notifications = await prisma.notification.findMany({
    where: { schoolId, userId: user.id },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description="Historique des alertes scolaires, absences et paiements."
        actions={
          <form action={markAllNotificationsReadAction.bind(null, schoolId)}>
            <Button type="submit" variant="secondary">
              Tout marquer comme lu
            </Button>
          </form>
        }
      />
      {notifications.length === 0 ? (
        <EmptyState message="Aucune notification." />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Date</Th>
              <Th>Catégorie</Th>
              <Th>Titre</Th>
              <Th>Message</Th>
              <Th></Th>
            </tr>
          </thead>
          <tbody>
            {notifications.map((n) => (
              <tr key={n.id} className="hover:bg-slate-50/60 transition">
                <Td className="text-xs font-semibold text-[#4b6485]">{formatDate(n.createdAt)}</Td>
                <Td>
                  <Badge tone={!n.read ? "info" : "neutral"}>
                    {n.type || "INFO"}
                  </Badge>
                </Td>
                <Td className="font-bold text-[#002b5b] text-sm">
                  {n.title}{" "}
                  {!n.read ? <Badge tone="warning">Nouveau</Badge> : null}
                </Td>
                <Td className="text-xs text-[#4b6485]">{n.message}</Td>
                <Td className="text-right">
                  {!n.read ? (
                    <form
                      action={async () => {
                        "use server";
                        await markNotificationReadAction(schoolId, n.id);
                      }}
                    >
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 rounded-lg border border-line bg-[#f4f8fc] px-3 py-1 text-xs font-semibold text-[#002b5b] hover:border-[#8fe3cf] hover:bg-[#8fe3cf]/20 transition cursor-pointer"
                      >
                        Marquer lu
                      </button>
                    </form>
                  ) : null}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
