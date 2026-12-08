import { SettingsPageContent } from "@/components/dashboard/SettingsPageContent";
import type { Metadata } from "next";
export const metadata: Metadata = { title: "Settings" };
export default function SettingsModalPage() {
  return <SettingsPageContent />;
}
