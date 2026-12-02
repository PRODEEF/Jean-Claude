import { useState } from "react";
import { StyleSheet, TextInput } from "react-native";
import { controlHeight, fontSize, radius, spacing } from "@jc/design";
import { FONT_FAMILY } from "@/shared/lib/fonts";
import { useTheme } from "@/shared/providers/theme-provider";

export type EmailStepProps = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  editable: boolean;
};

/** Étape 1 — saisie de l'adresse à laquelle envoyer le code. */
export function EmailStep({ value, onChange, onSubmit, editable }: EmailStepProps) {
  const { palette } = useTheme();
  // Le focus se lit au trait azur du champ, comme partout ailleurs dans l'app :
  // le contour noir épais du navigateur en faisait le seul champ de ce style
  // (audit du 2 décembre).
  const [focused, setFocused] = useState(false);

  return (
    <TextInput
      style={[
        styles.input,
        {
          borderColor: focused ? palette.accent : palette.border,
          color: palette.text,
          backgroundColor: palette.surface,
        },
      ]}
      value={value}
      onChangeText={onChange}
      placeholder="vous@exemple.fr"
      placeholderTextColor={palette.textMuted}
      keyboardType="email-address"
      autoCapitalize="none"
      autoComplete="email"
      textContentType="emailAddress"
      autoCorrect={false}
      autoFocus
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      className="web:outline-none"
      returnKeyType="send"
      editable={editable}
      onSubmitEditing={onSubmit}
      accessibilityLabel="Adresse e-mail"
    />
  );
}

const styles = StyleSheet.create({
  input: {
    fontFamily: FONT_FAMILY,
    height: controlHeight.touch,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    fontSize: fontSize.md,
  },
});
