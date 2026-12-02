import { useState, type ReactNode } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Check, Plus, Sparkles } from "lucide-react-native";
import {
  controlHeight,
  duration,
  elevation,
  fontSize,
  lineHeight,
  radius,
  spacing,
  type Palette,
} from "@jc/design";
import { useTheme } from "@/shared/providers/theme-provider";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon";
import { Input } from "@/shared/ui/input";
import { ScreenShell } from "@/shared/ui/screen-shell";
import { SegmentedControl } from "@/shared/ui/segmented-control";
import { Switch } from "@/shared/ui/switch";
import { Text } from "@/shared/ui/text";

/**
 * Page interne : tous les jetons et composants de base, avec leurs états.
 *
 * Elle sert à valider le design d'un coup d'œil (rework du 2 décembre) et à
 * vérifier qu'un changement de jeton se propage partout. Absente de la
 * navigation : on y arrive par l'adresse `/styleguide`. Rien n'y est écrit en
 * base, tout est local à l'écran.
 */
export function StyleguideScreen() {
  const { palette } = useTheme();

  return (
    <ScreenShell title="Styleguide">
      <Block
        title="Couleurs"
        note="Couleur d'assistant choisie dans les réglages, assombrie au besoin pour rester lisible (4,5:1)."
      >
        <View style={styles.wrap}>
          {SWATCHES.map(([key, label]) => (
            <Swatch key={key} label={label} value={palette[key]} />
          ))}
        </View>
      </Block>

      <Block title="Texte" note="Six tailles, chacune avec son interlignage. Arial partout.">
        {TYPE_SCALE.map(([key, label, weight]) => (
          <View key={key} style={styles.row}>
            <Text style={styles.meta} className="text-muted-foreground">
              {`${fontSize[key]} / ${lineHeight[key]}`}
            </Text>
            <Text
              className={weight === "600" ? "font-semibold" : undefined}
              style={{ fontSize: fontSize[key], lineHeight: lineHeight[key], flex: 1 }}
            >
              {label}
            </Text>
          </View>
        ))}
      </Block>

      <Block title="Espacements et rayons" note="Échelle de 4. Trois rayons et la pastille.">
        <View style={styles.wrap}>
          {Object.entries(spacing).map(([key, value]) => (
            <View key={key} style={styles.measure}>
              <View
                style={{
                  width: value,
                  height: value,
                  backgroundColor: palette.accent,
                  borderRadius: 2,
                }}
              />
              <Text className="text-xs text-muted-foreground">{`${key} · ${value}`}</Text>
            </View>
          ))}
        </View>
        <View style={styles.wrap}>
          {Object.entries(radius).map(([key, value]) => (
            <View key={key} style={styles.measure}>
              <View
                style={{
                  width: 56,
                  height: 40,
                  borderRadius: value,
                  borderWidth: 1,
                  borderColor: palette.border,
                  backgroundColor: palette.surface,
                }}
              />
              <Text className="text-xs text-muted-foreground">{`${key} · ${value === 999 ? "pastille" : value}`}</Text>
            </View>
          ))}
        </View>
      </Block>

      <Block
        title="Profondeur et mouvement"
        note="Une carte se détache par un trait ; seul ce qui flotte porte une ombre."
      >
        <View style={styles.wrap}>
          <Surface label="Plat · trait 1 px" palette={palette} />
          <Surface label="Flottant · menus, fenêtres" palette={palette} floating />
        </View>
        <Text className="text-sm text-muted-foreground">
          {`Durées : ${duration.fast} / ${duration.base} / ${duration.slow} ms, sortie douce. Rien ne bouge si « réduire les animations » est activé.`}
        </Text>
      </Block>

      <Block
        title="Boutons"
        note={`Trois hauteurs : ${controlHeight.compact}, ${controlHeight.default} et ${controlHeight.touch} pt. Le compact déborde au toucher jusqu'à ${controlHeight.touch} pt.`}
      >
        <ButtonRow label="Principal">
          <Button>
            <Text>Valider</Text>
          </Button>
          <Button>
            <Icon as={Plus} size={16} className="text-primary-foreground" />
            <Text>Liste</Text>
          </Button>
          <Button disabled>
            <Text>Désactivé</Text>
          </Button>
          <LoadingButton />
        </ButtonRow>
        <ButtonRow label="Contour">
          <Button variant="outline">
            <Text>Ignorer</Text>
          </Button>
          <Button variant="outline" disabled>
            <Text>Désactivé</Text>
          </Button>
        </ButtonRow>
        <ButtonRow label="Discret">
          <Button variant="ghost">
            <Text>Annuler</Text>
          </Button>
          <Button variant="ghost" disabled>
            <Text>Désactivé</Text>
          </Button>
          <Button variant="link">
            <Text>Voir plus</Text>
          </Button>
        </ButtonRow>
        <ButtonRow label="Danger">
          <Button variant="destructive">
            <Text>Supprimer</Text>
          </Button>
        </ButtonRow>
        <ButtonRow label="Tailles">
          <Button size="sm">
            <Text>Compact 32</Text>
          </Button>
          <Button>
            <Text>Défaut 40</Text>
          </Button>
          <Button size="lg">
            <Text>Tactile 44</Text>
          </Button>
          <Button size="icon" variant="outline" accessibilityLabel="Ajouter">
            <Icon as={Plus} size={18} />
          </Button>
        </ButtonRow>
        <Text className="text-xs text-muted-foreground">
          Focus clavier : tabulez sur la page, chaque élément cliquable prend un anneau de la
          couleur d'assistant.
        </Text>
      </Block>

      <Block
        title="Champs"
        note="16 pt sur toutes les tailles d'écran : le texte ne rétrécit plus sur tablette."
      >
        <FieldStates />
      </Block>

      <Block title="Sélecteurs">
        <ChoiceStates />
      </Block>

      <Block
        title="États d'un contenu"
        note="Vide, chargement, erreur : la même place, le même ton."
      >
        <View style={styles.wrap}>
          <StateCard palette={palette} title="Vide">
            <Icon as={Sparkles} size={20} className="text-primary" />
            <Text className="text-sm text-muted-foreground">Aucune liste pour l'instant.</Text>
          </StateCard>
          <StateCard palette={palette} title="Chargement">
            <ActivityIndicator color={palette.textMuted} />
            <Text className="text-sm text-muted-foreground">Chargement…</Text>
          </StateCard>
          <StateCard palette={palette} title="Erreur">
            <Text className="text-sm text-destructive">La liste n'a pas pu être chargée.</Text>
            <Button size="sm" variant="outline">
              <Text>Réessayer</Text>
            </Button>
          </StateCard>
        </View>
      </Block>
    </ScreenShell>
  );
}

const SWATCHES: readonly (readonly [keyof Palette, string])[] = [
  ["accent", "Accent"],
  ["accentSoft", "Accent voilé"],
  ["text", "Encre"],
  ["textStrong", "Encre forte"],
  ["textMuted", "Encre douce"],
  ["background", "Papier"],
  ["surface", "Papier creusé"],
  ["border", "Trait"],
  ["listSoft", "Liste"],
  ["sharedSoft", "Partagé"],
  ["danger", "Danger"],
  ["success", "Succès"],
];

const TYPE_SCALE: readonly (readonly [keyof typeof fontSize, string, "400" | "600"])[] = [
  ["xxl", "Bonjour Camille", "600"],
  ["xl", "Titre d'accueil", "600"],
  ["lg", "Titre de section", "600"],
  ["md", "Texte courant d'un message ou d'une tâche", "400"],
  ["sm", "Texte secondaire, métadonnées", "400"],
  ["xs", "Légende, mention discrète", "400"],
];

function Block({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <View style={styles.block}>
      <View style={styles.blockHead}>
        <Text className="text-lg font-semibold text-foreground">{title}</Text>
        {note ? <Text className="text-sm text-muted-foreground">{note}</Text> : null}
      </View>
      {children}
    </View>
  );
}

function Swatch({ label, value }: { label: string; value: string }) {
  const { palette } = useTheme();
  return (
    <View style={styles.swatch}>
      <View style={[styles.chip, { backgroundColor: value, borderColor: palette.border }]} />
      <View>
        <Text className="text-sm font-semibold text-foreground">{label}</Text>
        <Text className="text-xs text-muted-foreground">{value.toUpperCase()}</Text>
      </View>
    </View>
  );
}

function Surface({
  label,
  palette,
  floating = false,
}: {
  label: string;
  palette: Palette;
  floating?: boolean;
}) {
  const level = floating ? elevation.floating : elevation.flat;
  return (
    <View
      style={[
        styles.surface,
        {
          backgroundColor: palette.surfaceElevated,
          borderColor: floating ? "transparent" : palette.border,
          shadowColor: level.shadowColor,
          shadowOpacity: level.shadowOpacity,
          shadowRadius: level.shadowRadius,
          shadowOffset: { width: 0, height: level.shadowOffsetY },
          elevation: level.androidElevation,
        },
      ]}
    >
      <Text className="text-sm text-foreground">{label}</Text>
    </View>
  );
}

function ButtonRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.row}>
      <Text style={styles.meta} className="text-muted-foreground">
        {label}
      </Text>
      <View style={[styles.wrap, { flex: 1 }]}>{children}</View>
    </View>
  );
}

function LoadingButton() {
  const { palette } = useTheme();
  return (
    <Button disabled accessibilityState={{ busy: true, disabled: true }}>
      <ActivityIndicator size="small" color={palette.textMuted} />
      <Text>Envoi…</Text>
    </Button>
  );
}

function FieldStates() {
  const [value, setValue] = useState("Camille");
  return (
    <View style={styles.fields}>
      <Field label="Vide">
        <Input placeholder="vous@exemple.fr" accessibilityLabel="Champ vide" />
      </Field>
      <Field label="Rempli">
        <Input value={value} onChangeText={setValue} accessibilityLabel="Champ rempli" />
      </Field>
      <Field label="Erreur" error="Adresse e-mail incomplète.">
        <Input
          value="camille@"
          className="border-destructive"
          accessibilityLabel="Champ en erreur"
        />
      </Field>
      <Field label="Désactivé">
        <Input value="ssl0.ovh.net" editable={false} accessibilityLabel="Champ désactivé" />
      </Field>
    </View>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <Text className="text-sm font-medium text-foreground">{label}</Text>
      {children}
      {error ? <Text className="text-xs text-destructive">{error}</Text> : null}
    </View>
  );
}

function ChoiceStates() {
  const [period, setPeriod] = useState<"day" | "week" | "month">("week");
  const [on, setOn] = useState(true);
  const [off, setOff] = useState(false);
  return (
    <View style={styles.fields}>
      <SegmentedControl
        options={[
          { value: "day", label: "Jour" },
          { value: "week", label: "Semaine" },
          { value: "month", label: "Mois" },
        ]}
        value={period}
        onChange={setPeriod}
      />
      <View style={styles.wrap}>
        <Switch value={on} onValueChange={setOn} accessibilityLabel="Interrupteur activé" />
        <Switch value={off} onValueChange={setOff} accessibilityLabel="Interrupteur coupé" />
        <Switch
          value
          onValueChange={() => undefined}
          disabled
          accessibilityLabel="Interrupteur désactivé"
        />
        <View style={styles.swatch}>
          <Icon as={Check} size={16} className="text-primary" />
          <Text className="text-sm text-foreground">Icône dans l'accent</Text>
        </View>
      </View>
    </View>
  );
}

function StateCard({
  title,
  palette,
  children,
}: {
  title: string;
  palette: Palette;
  children: ReactNode;
}) {
  return (
    <View style={[styles.state, { borderColor: palette.border }]}>
      <Text className="text-xs font-semibold uppercase text-muted-foreground">{title}</Text>
      <View style={styles.stateBody}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.lg, paddingBottom: spacing.xl },
  blockHead: { gap: spacing.xs },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md, alignItems: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.lg },
  meta: { width: 88, fontSize: fontSize.xs, lineHeight: lineHeight.xs },
  swatch: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minWidth: 150 },
  chip: { width: 36, height: 36, borderRadius: radius.sm, borderWidth: 1 },
  measure: { alignItems: "center", gap: spacing.xs, minWidth: 56 },
  surface: { width: 200, padding: spacing.lg, borderRadius: radius.md, borderWidth: 1 },
  fields: { gap: spacing.lg, maxWidth: 420 },
  field: { gap: spacing.xs },
  state: {
    width: 220,
    minHeight: 132,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.md,
  },
  stateBody: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.sm },
});
