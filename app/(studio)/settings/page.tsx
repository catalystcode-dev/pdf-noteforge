import type { Metadata } from "next";
import { connection } from "next/server";
import { SettingsForm } from "@/components/settings/SettingsForm";
import { usageThisMonth } from "@/lib/ai/usage.ts";
import { dataDir } from "@/lib/paths.ts";
import { getSettings, keyStatus } from "@/lib/settings.ts";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await connection();
  return <SettingsForm settings={getSettings()} keys={keyStatus()} usage={usageThisMonth()} dataFolder={dataDir()} />;
}
