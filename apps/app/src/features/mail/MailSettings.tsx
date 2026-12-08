import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { Check, ChevronLeft } from "lucide-react-native";
import type { MailAccount } from "@jc/domain";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon";
import { Input } from "@/shared/ui/input";
import { Text } from "@/shared/ui/text";
import { ConnectForm } from "./ConnectForm";
import { useDisconnectMail } from "./use-mail";
import type { MailPreview } from "./use-mail-preview";
import { useMailSignatures } from "./use-mail-signature";

/**
 * Paramètres de la messagerie : les boîtes reliées (avec « Retirer ») et l'ajout
 * d'une nouvelle. Remplace le bouton « Ajouter une boîte » et le « Retirer » qui
 * s'affichait à côté de chaque boîte dans l'arbre (demande de Yann, 23 novembre).
 */
const PREVIEW_CHOICES: { key: keyof MailPreview; label: string }[] = [
  { key: "sender", label: "Voir l'expéditeur" },
  { key: "subject", label: "Voir l'objet du mail" },
  { key: "excerpt", label: "Voir le début du mail" },
];

export function MailSettings({
  accounts,
  preview,
  onPreviewChange,
  onClose,
}: {
  accounts: MailAccount[];
  preview: MailPreview;
  onPreviewChange: (next: MailPreview) => void;
  onClose: () => void;
}) {
  const { signatureOf, setSignature } = useMailSignatures();
  const shown = PREVIEW_CHOICES.filter((choice) => preview[choice.key]).length;

  return (
    <View className="flex-1">
      <View className="border-border flex-row items-center border-b px-2 py-1">
        <Button
          variant="ghost"
          size="sm"
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Fermer les paramètres"
        >
          <Icon as={ChevronLeft} className="size-4" />
          <Text>Retour aux mails</Text>
        </Button>
      </View>

      <ScrollView className="flex-1" contentContainerClassName="gap-6 p-4">
        <View className="w-full max-w-[560px] gap-6 self-center">
          <Text className="text-lg font-semibold">Paramètres de la messagerie</Text>

          <View className="gap-2">
            <Text className="text-sm font-semibold">Mes boîtes</Text>
            {accounts.length === 0 ? (
              <Text className="text-muted-foreground text-sm">Aucune boîte reliée.</Text>
            ) : (
              accounts.map((account) => (
                <AccountRow
                  key={account.id}
                  account={account}
                  signature={signatureOf(account.id)}
                  onSignature={(text) => setSignature(account.id, text)}
                />
              ))
            )}
          </View>

          <View className="gap-2">
            <Text className="text-sm font-semibold">Aperçu des mails</Text>
            <Text className="text-muted-foreground text-xs">
              Ce que montre chaque ligne de la liste, pour toutes les boîtes.
            </Text>
            <View className="border-border rounded-md border">
              {PREVIEW_CHOICES.map((choice) => (
                <CheckRow
                  key={choice.key}
                  label={choice.label}
                  checked={preview[choice.key]}
                  // La dernière case cochée reste cochée : une ligne vide ne montrerait rien.
                  disabled={preview[choice.key] && shown === 1}
                  onToggle={() =>
                    onPreviewChange({ ...preview, [choice.key]: !preview[choice.key] })
                  }
                />
              ))}
            </View>
          </View>

          <View className="gap-2">
            <Text className="text-sm font-semibold">Ajouter une boîte</Text>
            <ConnectForm onDone={onClose} />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function CheckRow({
  label,
  checked,
  disabled,
  onToggle,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <Button
      variant="ghost"
      onPress={onToggle}
      disabled={disabled}
      role="checkbox"
      accessibilityState={{ checked, disabled }}
      accessibilityLabel={label}
      className="h-11 justify-start gap-3 rounded-none px-3 sm:h-11"
    >
      <View
        className={
          checked
            ? "border-primary bg-primary size-5 items-center justify-center rounded border"
            : "border-border size-5 items-center justify-center rounded border"
        }
      >
        {checked ? <Icon as={Check} size={14} className="text-primary-foreground" /> : null}
      </View>
      <Text className="text-foreground flex-1 text-sm">{label}</Text>
    </Button>
  );
}

function AccountRow({
  account,
  signature,
  onSignature,
}: {
  account: MailAccount;
  signature: string;
  onSignature: (text: string) => void;
}) {
  const disconnect = useDisconnectMail();
  const [confirming, setConfirming] = useState(false);

  // Un seul appui ne retire pas la boîte : il demande confirmation, et l'oublie
  // au bout de quelques secondes.
  useEffect(() => {
    if (!confirming) return;
    const timer = setTimeout(() => setConfirming(false), 4000);
    return () => clearTimeout(timer);
  }, [confirming]);

  return (
    <View className="border-border gap-1 rounded-md border p-3">
      <View className="flex-row items-center gap-2">
        <View className="min-w-0 flex-1">
          <Text className="font-semibold" numberOfLines={1}>
            {account.address}
          </Text>
          <Text className="text-muted-foreground text-xs" numberOfLines={1}>
            {account.host}
          </Text>
        </View>
        <Button
          variant={confirming ? "destructive" : "outline"}
          size="sm"
          disabled={disconnect.isPending}
          onPress={() => (confirming ? disconnect.mutate(account.id) : setConfirming(true))}
          accessibilityRole="button"
          accessibilityLabel={
            confirming
              ? `Confirmer le retrait de la boîte ${account.address}`
              : `Retirer la boîte ${account.address}`
          }
        >
          <Text>{confirming ? "Retirer ?" : "Retirer"}</Text>
        </Button>
      </View>
      <View className="gap-1 pt-1">
        <Text className="text-muted-foreground text-xs">Signature</Text>
        <Input
          value={signature}
          onChangeText={onSignature}
          multiline
          textAlignVertical="top"
          placeholder="Ajoutée sous votre texte dans chaque nouveau message"
          className="h-auto min-h-[64px] py-2"
          accessibilityLabel={`Signature de la boîte ${account.address}`}
        />
      </View>
      {confirming ? (
        <Text className="text-muted-foreground text-xs">
          Vos mails restent chez votre fournisseur ; seule la liaison avec Jean-Claude est coupée.
        </Text>
      ) : null}
      {disconnect.isError ? (
        <Text className="text-destructive text-xs">
          {disconnect.error instanceof Error
            ? disconnect.error.message
            : "La boîte n'a pas pu être retirée. Réessayez."}
        </Text>
      ) : null}
    </View>
  );
}
