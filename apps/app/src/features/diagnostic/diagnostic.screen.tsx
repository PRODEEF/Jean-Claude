import { View } from "react-native";
import { Redirect } from "expo-router";
import { medianMs, splitDuration, type ApiCall } from "@jc/domain";
import { useProfile } from "@/shared/hooks/use-profile";
import { clearCallLog, useCallLog } from "@/shared/lib/call-log";
import { Button } from "@/shared/ui/button";
import { READING_MAX_WIDTH, ScreenShell } from "@/shared/ui/screen-shell";
import { Separator } from "@/shared/ui/separator";
import { Text } from "@/shared/ui/text";

/** Au-delà, un appel se sent : la ligne est mise en avant. */
const SLOW_MS = 1000;

/**
 * Diagnostic de vitesse : les 20 derniers appels à l'API de CET appareil, avec où le temps
 * est passé. Il remplace l'onglet Réseau, absent d'un téléphone.
 *
 * Réservée à l'équipe, comme la revue des retours : l'entrée n'apparaît que pour un admin
 * et l'adresse tapée à la main ramène un non-admin aux conversations. Rien n'est envoyé nulle
 * part : le journal vit en mémoire et les chemins n'y portent aucun identifiant.
 */
export function DiagnosticScreen() {
  const { data: profile } = useProfile();
  const calls = useCallLog();

  if (profile && profile.isAdmin !== true) return <Redirect href="/(app)/chat" />;

  const median = medianMs(calls);
  // La région de la fonction ne change pas d'un appel à l'autre : la plus récente suffit.
  const region = calls.find((call) => call.region !== null)?.region ?? null;

  return (
    <ScreenShell
      title="Diagnostic de vitesse"
      maxWidth={READING_MAX_WIDTH}
      action={
        <Button variant="outline" onPress={clearCallLog} disabled={calls.length === 0}>
          <Text>Vider</Text>
        </Button>
      }
    >
      <View className="gap-4 pb-8">
        <Text className="text-sm text-muted-foreground">
          Les 20 derniers appels de cet appareil. Faites le geste qui paraît lent (envoyer un
          message, ouvrir les mails), puis revenez ici. Le temps est coupé en trois : le serveur,
          dont la vérification d&apos;identité, et le reste (réseau, démarrage du serveur).
        </Text>

        <View className="gap-1 rounded-xl border border-border bg-muted px-4 py-3">
          <Text className="text-sm">
            Région du serveur :{" "}
            <Text className="font-semibold">{region ?? "pas encore connue"}</Text>
          </Text>
          <Text className="text-sm">
            Durée médiane :{" "}
            <Text className="font-semibold">{median === null ? "—" : `${median} ms`}</Text>
          </Text>
          <Text className="text-xs text-muted-foreground">
            Une région éloignée de la base de données (Supabase) ajoute son aller-retour à chaque
            étape : c&apos;est ce que la vérification d&apos;identité ci-dessous met en évidence.
          </Text>
        </View>

        {calls.length === 0 ? (
          <Text className="text-sm text-muted-foreground">Aucun appel pour l&apos;instant.</Text>
        ) : (
          <View className="overflow-hidden rounded-xl border border-border bg-card">
            {calls.map((call, index) => (
              <View key={call.id}>
                {index > 0 ? <Separator /> : null}
                <CallRow call={call} />
              </View>
            ))}
          </View>
        )}
      </View>
    </ScreenShell>
  );
}

function CallRow({ call }: { call: ApiCall }) {
  const split = splitDuration(call);
  const slow = call.totalMs >= SLOW_MS;

  return (
    <View className="gap-0.5 px-4 py-3">
      <View className="flex-row items-baseline justify-between gap-3">
        <Text className="min-w-0 flex-1 text-sm" numberOfLines={1}>
          {call.method} {call.path}
        </Text>
        <Text className={`text-sm font-semibold ${slow ? "text-destructive" : ""}`}>
          {call.totalMs} ms
        </Text>
      </View>
      <Text className="text-xs text-muted-foreground">
        {call.status === null ? "Pas de réponse (réseau)" : `Statut ${call.status}`}
        {split
          ? ` · serveur ${split.serverMs} ms (dont identité ${split.authMs} ms) · reste ${split.networkMs} ms`
          : " · durées du serveur non lues"}
      </Text>
    </View>
  );
}
