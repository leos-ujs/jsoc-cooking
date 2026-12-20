import { AppHeader } from "@/components/AppHeader";

// Every event page gets the app's top bar and a light grey background.
export default function EventsLayout({ children }: LayoutProps<"/events">) {
  return (
    <div className="flex min-h-screen flex-col bg-gray-50 text-gray-900">
      <AppHeader />
      {children}
    </div>
  );
}
