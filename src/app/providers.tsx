import { useCallback, useEffect } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthContext } from "@/features/auth/hooks/auth-context";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { getSession } from "@/lib/session";

interface ProvidersProps {
  children: React.ReactNode;
}

function AuthProvider({ children }: ProvidersProps) {
  const auth = useAuth();
  const { user, workspace, signOut } = auth;

  // Register the signed-in visitor (and their workspace as the account) with
  // Pendo whenever the user or active workspace changes: sign-in, sign-up,
  // session restore, workspace setup, and profile or workspace edits.
  useEffect(() => {
    if (!user) return;
    const session = getSession();
    pendo.identify({
      visitor: {
        id: user.id,
        full_name: user.displayName,
        username: user.username,
        createdAt: user.createdAt,
        workspaceId: session?.workspaceId ?? "",
      },
      ...(workspace
        ? {
            account: {
              id: workspace.id,
              name: workspace.name,
              currency: workspace.currency,
              locale: workspace.locale,
              createdAt: workspace.createdAt,
            },
          }
        : {}),
    });
  }, [user, workspace]);

  // Reset Pendo to a new anonymous visitor on sign-out. clearSession isn't
  // stubbed by the install snippet, so guard it in case the agent hasn't loaded.
  const signOutAndClearPendo = useCallback(() => {
    signOut();
    pendo.clearSession?.();
  }, [signOut]);

  return (
    <AuthContext.Provider value={{ ...auth, signOut: signOutAndClearPendo }}>
      {children}
    </AuthContext.Provider>
  );
}

export function Providers({ children }: ProvidersProps) {
  return (
    <TooltipProvider>
      <AuthProvider>
        {children}
        <Toaster richColors position="top-right" />
      </AuthProvider>
    </TooltipProvider>
  );
}
