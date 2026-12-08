import type { Metadata } from "next";
import { SettingsPageContent } from "@/components/dashboard/SettingsPageContent";
export const metadata: Metadata = { title: "Settings" };
export default function SettingsPage() {
  return <SettingsPageContent direct />;
}
