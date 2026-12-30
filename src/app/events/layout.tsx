import { AppShell } from "@/components/AppShell";

export default function EventsLayout({ children }: LayoutProps<"/events">) {
  return <AppShell>{children}</AppShell>;
}
