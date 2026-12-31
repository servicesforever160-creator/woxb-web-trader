import TerminalLoading from "../TerminalLoading";
import { useSavedWorkspaceLayouts } from "./useSavedWorkspaceLayouts";
import TerminalGrid from "./TerminalGrid";
import type { AccountDetail } from "../topbar/types/account";

export default function TerminalLayout({
  accountId,
  accountDetails,
}: {
  accountId?: string;
  accountDetails: AccountDetail[];
}) {
  const savedLayouts = useSavedWorkspaceLayouts(accountId);
  if (!savedLayouts.initialized) return <TerminalLoading />;

  return <TerminalGrid key={accountId} accountId={accountId} accountDetails={accountDetails} savedLayouts={savedLayouts} />;
}
