import { SettingsForm } from "@/components/admin/SettingsForm";
import { getSettings } from "@/lib/settings";
import { ticketTemplate } from "@/server/admin";
import { admin } from "@/server/page";
export default async function Page() { await admin(); return <SettingsForm settings={await getSettings()} template={await ticketTemplate()} />; }
