import { AppHeader } from "@/components/AppHeader";

// Every recipe page gets the app's top bar and a light grey background.
export default function RecipesLayout({ children }: LayoutProps<"/recipes">) {
  return (
    <div className="flex min-h-screen flex-col bg-gray-50 text-gray-900">
      <AppHeader />
      {children}
    </div>
  );
}
