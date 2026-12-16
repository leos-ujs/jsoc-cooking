import { AppHeader } from "@/components/AppHeader";

// The price book gets the app's top bar and a light grey background.
export default function PricesLayout({ children }: LayoutProps<"/prices">) {
  return (
    <div className="flex min-h-screen flex-col bg-gray-50 text-gray-900">
      <AppHeader />
      {children}
    </div>
  );
}
