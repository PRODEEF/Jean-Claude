import { useState } from "react";
import { View } from "react-native";
import {
  APP_PASSWORD_PROVIDERS,
  isMyKSuiteAddress,
  MAIL_PROVIDERS,
  type MailProviderId,
} from "@jc/domain";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { SegmentedControl } from "@/shared/ui/segmented-control";
import { Text } from "@/shared/ui/text";
import { useConnectMail } from "./use-mail";

/** Où créer le mot de passe d'application, fournisseur par fournisseur. */
const APP_PASSWORD_HINTS: Partial<Record<MailProviderId, string>> = {
  infomaniak:
    "Infomaniak demande un « mot de passe d'application », à créer dans votre Manager Infomaniak (sécurité du compte). Collez-le ici à la place du mot de passe habituel.",
  gmail:
    "Gmail demande un « mot de passe d'application » : Compte Google › Sécurité › Validation en deux étapes (à activer), puis « Mots de passe des applications ». Collez les 16 lettres ici.",
  outlook:
    "Hotmail / Outlook n'accepte presque plus de mot de passe d'application : la connexion échoue le plus souvent. Pour lire vos mails Hotmail ici, activez le transfert automatique vers une autre boîte (Infomaniak, OVH ou Gmail) dans les réglages d'Outlook.com.",
};

/** Adresses gratuites d'Infomaniak : leur mot de passe se crée dans my kSuite, pas dans le Manager. */
const MY_KSUITE_HINT =
  "Une adresse ikmail, ik.me ou etik.com a un mot de passe par application. Sur ksuite.infomaniak.com/mail : menu ⋮ à droite de l'adresse › Paramètres de l'adresse › Gérer le mot de passe › Ajouter un appareil › Nouvel appareil. Copiez-le tout de suite (il ne s'affiche qu'une fois) et collez-le ici.";

/** Largeur d'un formulaire court (adresse, mot de passe, serveur). */
const FORM_COLUMN = 560;

export function ConnectForm({ onDone }: { onDone?: () => void }) {
  const connect = useConnectMail();
  const [provider, setProvider] = useState<MailProviderId>(MAIL_PROVIDERS[0].id);
  const [address, setAddress] = useState("");
  const [password, setPassword] = useState("");
  const [host, setHost] = useState<string>(MAIL_PROVIDERS[0].host);

  const canSubmit = address.trim().length > 0 && password.trim().length > 0 && !connect.isPending;
  const providerName = MAIL_PROVIDERS.find((entry) => entry.id === provider)?.label ?? "";
  const needsAppPassword = APP_PASSWORD_PROVIDERS.includes(provider);

  return (
    // Borné comme un formulaire, pas comme une page de lecture : étirés sur
    // 680 pt, les champs d'une adresse e-mail paraissaient vides (audit du
    // 2 décembre).
    <View className="w-full gap-3" style={{ maxWidth: FORM_COLUMN }}>
      <Text className="text-sm">Reliez une boîte mail pour lire et écrire vos mails ici.</Text>

      <View className="gap-1">
        <Text className="text-muted-foreground text-xs">Fournisseur</Text>
        <SegmentedControl
          options={MAIL_PROVIDERS.map((entry) => ({ value: entry.id, label: entry.label }))}
          value={provider}
          onChange={(next) => {
            setProvider(next);
            // Le serveur suit le fournisseur choisi : l'utilisateur n'a pas à le connaître.
            const entry = MAIL_PROVIDERS.find((candidate) => candidate.id === next);
            if (entry) setHost(entry.host);
          }}
        />
      </View>

      <View className="gap-1">
        <Text className="text-muted-foreground text-xs">Adresse e-mail</Text>
        <Input
          value={address}
          onChangeText={setAddress}
          placeholder="vous@exemple.fr"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          accessibilityLabel="Adresse e-mail"
        />
      </View>

      <View className="gap-1">
        <Text className="text-muted-foreground text-xs">Mot de passe de la boîte</Text>
        <Input
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="current-password"
          textContentType="password"
          accessibilityLabel="Mot de passe de la boîte"
        />
        {/* Le mot de passe habituel est refusé chez ces fournisseurs : on le dit avant
            l'échec, pas après. */}
        {needsAppPassword ? (
          <Text className="text-muted-foreground text-xs">
            {provider === "infomaniak" && isMyKSuiteAddress(address)
              ? MY_KSUITE_HINT
              : APP_PASSWORD_HINTS[provider]}
          </Text>
        ) : null}
      </View>

      <View className="gap-1">
        <Text className="text-muted-foreground text-xs">{`Serveur ${providerName}`}</Text>
        <Input
          value={host}
          onChangeText={setHost}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel={`Serveur ${providerName}`}
        />
      </View>

      {connect.isError ? (
        <Text className="text-destructive text-sm">
          {connect.error instanceof Error
            ? connect.error.message
            : "La connexion a échoué. Réessayez dans un instant."}
        </Text>
      ) : null}

      <View className="flex-row gap-2">
        <Button
          className="flex-1"
          disabled={!canSubmit}
          onPress={() =>
            connect.mutate({ address, password, host }, { onSuccess: () => onDone?.() })
          }
          accessibilityRole="button"
          accessibilityLabel="Relier ma boîte"
        >
          <Text>{connect.isPending ? "Connexion…" : "Relier ma boîte"}</Text>
        </Button>
        {onDone ? (
          <Button
            variant="outline"
            onPress={onDone}
            accessibilityRole="button"
            accessibilityLabel="Annuler"
          >
            <Text>Annuler</Text>
          </Button>
        ) : null}
      </View>
    </View>
  );
}
