import { route } from "@/lib/http";
import { SettingsSchema, saveSettings } from "@/lib/settings";
import { audit } from "@/server/admin";
export const PUT = route({ access: "admin", body: SettingsSchema.partial() }, async ({ user, body }) => {
  await saveSettings(body);
  await audit(user.id, "settings.update", Object.keys(body).join(","));
});
