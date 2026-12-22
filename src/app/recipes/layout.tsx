import { AppShell } from "@/components/AppShell";

export default function RecipesLayout({ children }: LayoutProps<"/recipes">) {
  return <AppShell>{children}</AppShell>;
}
