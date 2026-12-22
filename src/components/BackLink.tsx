import Link from "next/link";
import { Icon } from "./Icons";

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="-ml-1 inline-flex min-h-9 items-center gap-1 text-sm font-medium text-gray-600 hover:text-gray-900 print:hidden"
    >
      <Icon name="left" className="h-4 w-4" />
      {children}
    </Link>
  );
}
