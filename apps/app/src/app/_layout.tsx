import "@/shared/lib/reanimated-logger";
import "../../global.css";

import { useEffect, type ReactNode } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Slot, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { PortalHost } from "@rn-primitives/portal";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { DEFAULT_ACCENT } from "@jc/design";
import { useProfile } from "@/shared/hooks/use-profile";
import { rememberTheme, useRememberedTheme } from "@/shared/lib/remembered-theme";
import { AuthProvider, useAuth } from "@/shared/providers/auth-provider";
import { ThemeProvider, useTheme } from "@/shared/providers/theme-provider";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Le réseau mobile est intermittent : on sert le cache immédiatement
      // et on revalide en arrière-plan plutôt que d'afficher un écran vide.
      staleTime: 30_000,
      retry: 2,
    },
  },
});

/**
 * Redirige selon l'état d'authentification.
 *
 * Placé dans un composant enfant des providers : les hooks `useAuth` et
 * `useSegments` doivent s'exécuter sous le contexte, pas au-dessus.
 */
function AuthGate() {
  const { session, isLoading } = useAuth();
  const { palette } = useTheme();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    const inAuthFlow = segments[0] === "(auth)";

    if (!session && !inAuthFlow) {
      router.replace("/(auth)/sign-in");
    } else if (session && inAuthFlow) {
      router.replace("/");
    }
  }, [session, isLoading, segments, router]);

  return (
    <View style={styles.root}>
      {/* `Slot` est monté en permanence, y compris pendant la relecture de la
          session : le remplacer par un écran d'attente démonterait le
          navigateur, et la redirection ci-dessus s'exécuterait avant qu'il ne
          soit remonté. Le voile évite pour autant de laisser entrevoir un
          écran dont on ignore encore s'il est autorisé. */}
      <Slot />
      {isLoading ? (
        <View
          style={[styles.splash, { backgroundColor: palette.background }]}
          accessibilityLabel="Chargement de votre session"
        >
          <ActivityIndicator color={palette.accent} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * Alimente le thème avec les préférences enregistrées dans les réglages.
 *
 * Sous `AuthProvider` : elles sont servies par l'API, donc illisibles tant que
 * la session n'est pas rétablie et que le profil n'est pas arrivé (plus d'une
 * seconde). En attendant, on prend le dernier thème gardé sur l'appareil ; à
 * défaut, le réglage du système et la couleur par défaut. Suivre seulement le
 * système affichait l'app en clair pendant ce temps à qui avait choisi le sombre
 * (Yann, 5 décembre).
 */
function ThemedRoot({ children }: { children: ReactNode }) {
  const { data: profile } = useProfile();
  const remembered = useRememberedTheme();

  const theme = profile?.preferences.theme ?? remembered?.theme ?? "system";
  const accent = profile?.preferences.assistantColor ?? remembered?.accent ?? DEFAULT_ACCENT;

  // Une fois le profil arrivé, c'est lui qui fait foi : on garde sa valeur pour la prochaine ouverture.
  const known = profile !== undefined;
  useEffect(() => {
    if (known) rememberTheme({ theme, accent });
  }, [known, theme, accent]);

  return (
    <ThemeProvider preference={theme} accent={accent}>
      {children}
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ThemedRoot>
            <StatusBar style="auto" />
            <AuthGate />
            {/* Point de sortie des fenêtres modales. Placé *dans*
                `ThemeProvider` et non au-dessus : le fournisseur pose les
                variables de couleur sur la vue qui enveloppe ses enfants, et
                une fenêtre rendue en dehors s'afficherait sans palette. */}
            <PortalHost />
          </ThemedRoot>
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  splash: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
  },
});
