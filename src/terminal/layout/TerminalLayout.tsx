import TerminalGrid from "./TerminalGrid";
import type { AccountDetail } from "../topbar/types/account";

export default function TerminalLayout({
  accountId,
  accountDetails,
}: {
  accountId?: string;
  accountDetails: AccountDetail[];
}) {
  return <TerminalGrid key={accountId} accountId={accountId} accountDetails={accountDetails} />;
}
