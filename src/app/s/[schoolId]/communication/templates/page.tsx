import { requireSchoolAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  PageHeader,
  Select,
  Table,
  Td,
  Th,
  EmptyState,
} from "@/components/ui";
import { CommunicationNav } from "@/components/communication-nav";
import {
  ensureCommsTemplatesAction,
  upsertTemplateAction,
} from "@/app/actions/communication";
import { ensureDefaultTemplates } from "@/lib/comms";

export default async function CommunicationTemplatesPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  await requireSchoolAccess(schoolId, ["SCHOOL_ADMIN", "ADMIN"]);
  await ensureDefaultTemplates(schoolId);

  const templates = await prisma.messageTemplate.findMany({
    where: { schoolId },
    orderBy: { name: "asc" },
  });

  return (
    <div>
      <PageHeader
        title="Bibliothèque de templates"
        description="Variables : {{nom_etudiant}}, {{nom_parent}}, {{matiere}}, {{date}}, {{heure}}, {{taux_absence}}, {{nom_etablissement}}"
        actions={
          <form action={ensureCommsTemplatesAction.bind(null, schoolId)}>
            <Button type="submit" variant="secondary">
              Réinstaller défauts
            </Button>
          </form>
        }
      />
      <CommunicationNav schoolId={schoolId} current="templates" />

      <div className="grid gap-8 xl:grid-cols-[1.2fr_0.8fr]">
        {templates.length === 0 ? (
          <EmptyState message="Aucun template." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Nom</Th>
                <Th>Clé</Th>
                <Th>Canal</Th>
                <Th>Actif</Th>
              </tr>
            </thead>
            <tbody>
              {templates.map((t) => (
                <tr key={t.id}>
                  <Td>
                    <div className="font-semibold text-[#002b5b]">{t.name}</div>
                    <div className="mt-1 text-xs text-[#4b6485] line-clamp-2">
                      {t.subject}
                    </div>
                  </Td>
                  <Td className="text-xs font-mono">{t.key}</Td>
                  <Td>
                    <Badge>{t.channel}</Badge>
                  </Td>
                  <Td>
                    <Badge tone={t.active ? "success" : "warning"}>
                      {t.active ? "Oui" : "Non"}
                    </Badge>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}

        <Card>
          <h2 className="mb-4 text-lg font-semibold">Créer / mettre à jour</h2>
          <form
            action={upsertTemplateAction.bind(null, schoolId)}
            className="space-y-3"
          >
            <Field label="Clé (unique)">
              <Input name="key" required placeholder="ADMIN_CUSTOM" />
            </Field>
            <Field label="Nom">
              <Input name="name" required placeholder="Message administratif" />
            </Field>
            <Field label="Canal">
              <Select name="channel" defaultValue="MULTI">
                <option value="MULTI">Multi</option>
                <option value="EMAIL">E-mail</option>
                <option value="WHATSAPP">WhatsApp</option>
                <option value="IN_APP">In-app</option>
              </Select>
            </Field>
            <Field label="Objet e-mail">
              <Input name="subject" placeholder="Sujet" />
            </Field>
            <Field label="Corps">
              <textarea
                name="body"
                required
                rows={6}
                className="w-full rounded-xl border border-line bg-white px-3 py-2 text-sm"
                placeholder="Bonjour {{nom_parent}}…"
              />
            </Field>
            <Field label="Nom template WhatsApp (Meta)">
              <Input name="whatsappTemplateName" placeholder="absence_notification" />
            </Field>
            <Field label="Actif">
              <Select name="active" defaultValue="true">
                <option value="true">Oui</option>
                <option value="false">Non</option>
              </Select>
            </Field>
            <Button type="submit" className="w-full">
              Enregistrer
            </Button>
          </form>
        </Card>
      </div>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {templates.map((t) => (
          <Card key={`edit-${t.id}`}>
            <h3 className="mb-3 font-semibold text-[#002b5b]">{t.name}</h3>
            <form
              action={upsertTemplateAction.bind(null, schoolId)}
              className="space-y-2"
            >
              <input type="hidden" name="id" value={t.id} />
              <input type="hidden" name="key" value={t.key} />
              <Field label="Nom">
                <Input name="name" defaultValue={t.name} required />
              </Field>
              <Field label="Canal">
                <Select name="channel" defaultValue={t.channel}>
                  <option value="MULTI">Multi</option>
                  <option value="EMAIL">E-mail</option>
                  <option value="WHATSAPP">WhatsApp</option>
                  <option value="IN_APP">In-app</option>
                </Select>
              </Field>
              <Field label="Objet">
                <Input name="subject" defaultValue={t.subject || ""} />
              </Field>
              <Field label="Corps">
                <textarea
                  name="body"
                  required
                  rows={5}
                  defaultValue={t.body.replace(/\r\n/g, "\n")}
                  className="w-full rounded-xl border border-line bg-white px-3 py-2 text-sm"
                  suppressHydrationWarning
                />
              </Field>
              <Field label="Template WhatsApp Meta">
                <Input
                  name="whatsappTemplateName"
                  defaultValue={t.whatsappTemplateName || ""}
                />
              </Field>
              <Field label="Actif">
                <Select name="active" defaultValue={t.active ? "true" : "false"}>
                  <option value="true">Oui</option>
                  <option value="false">Non</option>
                </Select>
              </Field>
              <Button type="submit" variant="secondary">
                Mettre à jour
              </Button>
            </form>
          </Card>
        ))}
      </div>
    </div>
  );
}
